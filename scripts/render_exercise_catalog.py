"""Renderiza o catálogo VIGORA com a malha/rig anatômico recebido em character.py.

Uso:
  python scripts/render_exercise_catalog.py --check
  python scripts/render_exercise_catalog.py supino-reto

O personagem não é reconstruído neste arquivo: Character, character.npz e muscles.py
são usados como fonte de verdade para a malha, pesos, anatomia, materiais e músculos.
"""
from __future__ import annotations

import math
import subprocess
import sys
import tempfile
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

from character import Character, Studio, V, unit  # noqa: E402
from muscles import GROUPS  # noqa: E402

FPS = 60
SIZE = 1080
DURATION = 6.2
TOTAL_FRAMES = round(FPS * DURATION)
Y = V(0, 1, 0)
X = V(1, 0, 0)
Z = V(0, 0, 1)

EXERCISES = {
    "supino-reto": "bench",
    "supino-inclinado": "incline-bench",
    "crucifixo": "fly",
    "desenvolvimento-ombros": "shoulder-press",
    "elevacao-lateral": "lateral-raise",
    "triceps-polia": "triceps-pushdown",
    "puxada-alta": "lat-pulldown",
    "remada-baixa": "seated-row",
    "remada-curvada": "bent-row",
    "rosca-direta": "biceps-curl",
    "rosca-martelo": "hammer-curl",
    "leg-press": "leg-press",
    "cadeira-extensora": "leg-extension",
    "mesa-flexora": "leg-curl",
    "stiff": "romanian-deadlift",
    "elevacao-panturrilhas": "calf-raise",
    "abdominal": "abdominal-machine",
    "corrida": "treadmill-run",
    "bicicleta-ergometrica": "stationary-bike",
}

# Grupos que já existem na malha anatômica de Claude. O primeiro item é o alvo
# principal; os demais recebem uma ênfase secundária sem alterar a geometria.
MUSCLE_PROFILE = {
    "supino-reto": (("pecs",), ("delts", "triceps")),
    "supino-inclinado": (("pecs",), ("delts", "triceps")),
    "crucifixo": (("pecs",), ("delts",)),
    "desenvolvimento-ombros": (("delts",), ("triceps",)),
    "elevacao-lateral": (("delts",), ()),
    "triceps-polia": (("triceps",), ()),
    "puxada-alta": (("lats",), ("biceps", "upperback")),
    "remada-baixa": (("lats",), ("biceps", "upperback")),
    "remada-curvada": (("upperback", "lats"), ("biceps", "lowerback")),
    "rosca-direta": (("biceps",), ("forearms",)),
    "rosca-martelo": (("forearms",), ("biceps",)),
    "leg-press": (("quads",), ("glutes",)),
    "cadeira-extensora": (("quads",), ()),
    "mesa-flexora": (("hams",), ("glutes",)),
    "stiff": (("hams",), ("glutes", "lowerback")),
    "elevacao-panturrilhas": (("calves",), ()),
    "abdominal": (("abs",), ("obliques",)),
    "corrida": (("quads", "calves"), ("glutes", "hams")),
    "bicicleta-ergometrica": (("quads",), ("glutes", "calves")),
}

HORIZONTAL_SUPINE = {"bench", "incline-bench", "fly", "leg-press", "abdominal-machine"}
HORIZONTAL_PRONE = {"leg-curl"}
SEATED = {"lat-pulldown", "seated-row", "leg-extension", "stationary-bike"}
DUMBBELLS = {"shoulder-press", "lateral-raise", "biceps-curl", "hammer-curl", "fly"}
BARBELLS = {"bench", "incline-bench", "bent-row", "romanian-deadlift"}


def rot(axis: np.ndarray, angle: float) -> np.ndarray:
    return Rotation.from_rotvec(unit(axis) * angle).as_matrix()


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t: float):
    return (1.0 - t) * np.asarray(a, float) + t * np.asarray(b, float)


def frame(direction: np.ndarray, reference: np.ndarray) -> np.ndarray:
    z = unit(direction)
    x = np.asarray(reference, float) - z * float(np.dot(reference, z))
    if np.linalg.norm(x) < 1e-7:
        fallback = X if abs(float(np.dot(z, X))) < .9 else Y
        x = fallback - z * float(np.dot(fallback, z))
    x = unit(x)
    y = unit(np.cross(z, x))
    return np.column_stack((x, y, z))


def aim(source: np.ndarray, source_ref: np.ndarray, target: np.ndarray, target_ref: np.ndarray) -> np.ndarray:
    return frame(target, target_ref) @ frame(source, source_ref).T


class ExerciseRenderer:
    def __init__(self):
        self.body = Character()
        self.H = self.body.head
        self.HC = (self.H["thigh_l"] + self.H["thigh_r"]) / 2.0
        self.thigh_length = {
            s: float(np.linalg.norm(self.H[f"calf_{s}"] - self.H[f"thigh_{s}"]))
            for s in ("l", "r")
        }
        self.shank_length = {
            s: float(np.linalg.norm(self.H[f"foot_{s}"] - self.H[f"calf_{s}"]))
            for s in ("l", "r")
        }
        self.upper_length = {
            s: float(np.linalg.norm(self.H[f"lowerarm_{s}"] - self.H[f"upperarm_{s}"]))
            for s in ("l", "r")
        }
        self.forearm_length = {
            s: float(np.linalg.norm(self.H[f"hand_{s}"] - self.H[f"lowerarm_{s}"]))
            for s in ("l", "r")
        }
        self.skin_material = np.tile((.16, 22.0), (len(self.body.v), 1)).astype("f4")
        self._paint_cache = {slug: self.paint(slug) for slug in MUSCLE_PROFILE}

    def paint(self, slug: str) -> np.ndarray:
        """Pinta sobre o mapa muscular já esculpido, sem alterar a malha do personagem."""
        primary, secondary = MUSCLE_PROFILE[slug]
        base = np.tile(V(.36, .37, .39), (len(self.body.v), 1))

        def mask_for(names):
            if not names:
                return np.zeros(len(self.body.v), dtype=float)
            indices = [GROUPS.index(name) for name in names]
            selected = (np.isin(self.body.group, indices) & (self.body.dist > 0)).astype(float)
            softened = self.body._soften(selected, 3)
            t = np.clip((softened - .2) / .5, 0.0, 1.0)
            return t * t * (3.0 - 2.0 * t)

        main = mask_for(primary)
        secondary_mask = mask_for(secondary) * (1.0 - main)
        base = base * (1.0 - main[:, None]) + V(.60, .022, .012) * main[:, None]
        base = base * (1.0 - secondary_mask[:, None]) + V(.60, .14, .16) * secondary_mask[:, None]
        base *= (1.0 - (.10 + .45 * main + .20 * secondary_mask) * self.body.crease)[:, None]
        return base.astype("f4")

    def joint_transforms(self, root, world, local):
        R, P = {}, {}
        for name, parent in zip(self.body.names, self.body.parents):
            if parent == "Root":
                R[name] = world.get(name, np.eye(3))
                P[name] = root - R[name] @ (self.HC - self.H[name])
            else:
                R[name] = world[name] if name in world else R[parent] @ local.get(name, np.eye(3))
                P[name] = P[parent] + R[parent] @ (self.H[name] - self.H[parent])
        return R, P

    def map_point(self, root, global_rotation, local_point):
        return root + global_rotation @ (np.asarray(local_point, float) - self.HC)

    def _set_leg(self, side, root, G, world, local, knee_local, ankle_local, foot_direction=None):
        _, joints = self.joint_transforms(root, world, local)
        hip = joints[f"thigh_{side}"]
        knee_target = self.map_point(root, G, knee_local)
        knee_direction = unit(knee_target - hip)
        knee_target = hip + knee_direction * self.thigh_length[side]
        rest_thigh = self.H[f"calf_{side}"] - self.H[f"thigh_{side}"]
        world[f"thigh_{side}"] = aim(rest_thigh, Y, knee_target - hip, G @ Y)

        _, joints = self.joint_transforms(root, world, local)
        knee = joints[f"calf_{side}"]
        ankle_target = self.map_point(root, G, ankle_local)
        ankle_direction = unit(ankle_target - knee)
        ankle_target = knee + ankle_direction * self.shank_length[side]
        rest_shank = self.H[f"foot_{side}"] - self.H[f"calf_{side}"]
        world[f"calf_{side}"] = aim(rest_shank, Y, ankle_target - knee, G @ Y)

        if foot_direction is not None:
            rest_foot = self.H[f"ball_{side}"] - self.H[f"foot_{side}"]
            world[f"foot_{side}"] = aim(rest_foot, Y, G @ np.asarray(foot_direction, float), G @ Y)

    def _set_arm(self, side, root, G, world, local, upper_direction, forearm_direction, grip=True):
        _, joints = self.joint_transforms(root, world, local)
        shoulder = joints[f"upperarm_{side}"]
        d1 = unit(G @ np.asarray(upper_direction, float))
        elbow_target = shoulder + d1 * self.upper_length[side]
        rest_upper = self.H[f"lowerarm_{side}"] - self.H[f"upperarm_{side}"]
        world[f"upperarm_{side}"] = aim(rest_upper, Y, elbow_target - shoulder, G @ Y)

        _, joints = self.joint_transforms(root, world, local)
        elbow = joints[f"lowerarm_{side}"]
        d2 = unit(G @ np.asarray(forearm_direction, float))
        wrist_target = elbow + d2 * self.forearm_length[side]
        rest_forearm = self.H[f"hand_{side}"] - self.H[f"lowerarm_{side}"]
        world[f"lowerarm_{side}"] = aim(rest_forearm, Y, wrist_target - elbow, G @ Y)

        if grip:
            hd0 = self.H[f"middle_01_{side}"] - self.H[f"hand_{side}"]
            across0 = self.H[f"index_01_{side}"] - self.H[f"pinky_01_{side}"]
            hand_target = G @ V(.35, 0, .94)
            world[f"hand_{side}"] = aim(hd0, across0, hand_target, -Y if side == "l" else Y)
            s = 1 if side == "l" else -1
            axis = np.cross(hd0, s * np.cross(hd0, across0))
            thumb = np.cross(
                self.H[f"thumb_03_{side}"] - self.H[f"thumb_01_{side}"],
                s * np.cross(hd0, across0),
            )
            for finger in ("index", "middle", "ring", "pinky", "thumb"):
                for i, degrees in enumerate((60, 75, 55) if finger != "thumb" else (40, 30, 30), 1):
                    local[f"{finger}_0{i}_{side}"] = rot(thumb if finger == "thumb" else axis, math.radians(degrees))

    def movement_progress(self, frame_index: int, kind: str):
        seconds = frame_index / FPS
        if kind in {"treadmill-run", "stationary-bike"}:
            cycle = (seconds / DURATION) * (2 * math.pi * 2)
            return 0.0, cycle
        if seconds < .5:
            return 0.0, 0.0
        if seconds < 3.5:
            return float(smooth((seconds - .5) / 3.0)), 0.0
        if seconds < 3.7:
            return 1.0, 0.0
        if seconds < 5.7:
            return float(1.0 - smooth((seconds - 3.7) / 2.0)), 0.0
        return 0.0, 0.0

    def pose(self, slug: str, p: float, cycle: float):
        kind = EXERCISES[slug]
        angle = -math.pi / 2 if kind in HORIZONTAL_SUPINE else math.pi / 2 if kind in HORIZONTAL_PRONE else 0.0
        if kind == "stationary-bike":
            angle = .10
        G = rot(Y, angle)
        root_z = -.19 if kind in SEATED else -.60 if kind in HORIZONTAL_SUPINE or kind in HORIZONTAL_PRONE else 0.0
        if kind == "leg-press":
            root_z = -.60
        if kind == "abdominal-machine":
            root_z = -.60
        root = self.HC + V(0, 0, root_z)
        world = {"pelvis": G.copy()}
        local = {}

        torso_bend = 0.0
        if kind == "bent-row":
            torso_bend = .48 * p
        elif kind == "romanian-deadlift":
            torso_bend = .44 * p
        elif kind == "abdominal-machine":
            torso_bend = .36 * p
        elif kind == "stationary-bike":
            torso_bend = .18
        if abs(torso_bend) > 1e-8:
            world["spine_01"] = G @ rot(Y, torso_bend)
            world["neck_01"] = G @ rot(Y, torso_bend * .50)

        # As pernas são orientadas pelo comprimento original dos ossos e por alvos
        # de articulação; a malha continua sendo a mesma malha MakeHuman do ZIP.
        for side in ("l", "r"):
            hip = self.H[f"thigh_{side}"]
            knee = self.H[f"calf_{side}"]
            ankle = self.H[f"foot_{side}"]
            foot_dir = self.H[f"ball_{side}"] - ankle
            knee_target, ankle_target = knee.copy(), ankle.copy()

            if kind == "leg-press":
                knee_target = hip + lerp(V(.25, 0, -.34), V(.02, 0, -.43), p)
                ankle_target = hip + lerp(V(.58, 0, -.66), V(.02, 0, -.86), p)
            elif kind == "leg-extension":
                knee_target = hip + V(.30, 0, -.36)
                ankle_target = knee_target + lerp(V(.34, 0, -.28), V(.43, 0, .04), p)
            elif kind == "leg-curl":
                knee_target = hip + V(.02, 0, -.43)
                ankle_target = knee_target + lerp(V(.02, 0, -.42), V(.28, 0, -.23), p)
            elif kind == "calf-raise":
                knee_target = knee.copy()
                ankle_target = ankle + V(0, 0, .075 * p)
                foot_dir = lerp(V(1, 0, -.12), V(1, 0, -.55), p)
            elif kind == "treadmill-run":
                phase = cycle + (0.0 if side == "l" else math.pi)
                knee_target = hip + V(.13 * math.sin(phase), 0, -.40 + .09 * max(0, math.cos(phase)))
                ankle_target = knee_target + V(-.10 * math.sin(phase + .65), 0, -.42 + .06 * math.sin(phase))
            elif kind == "stationary-bike":
                phase = cycle + (0.0 if side == "l" else math.pi)
                knee_target = hip + V(.32 + .08 * math.cos(phase), 0, -.36 + .08 * math.sin(phase))
                ankle_target = knee_target + V(.10 + .21 * math.cos(phase + 1.4), 0, -.31 + .10 * math.sin(phase + 1.4))
            elif kind in {"lat-pulldown", "seated-row"}:
                knee_target = hip + V(.28, 0, -.34)
                ankle_target = knee_target + V(.34, 0, -.28)
            elif kind in {"bench", "incline-bench", "fly", "leg-press", "leg-curl", "abdominal-machine"}:
                knee_target = hip + V(.02, 0, -.43)
                ankle_target = knee_target + V(.02, 0, -.42)

            self._set_leg(side, root, G, world, local, knee_target, ankle_target, foot_dir)

        # Braços: vetores de movimento relativos ao mesmo corpo articulado.
        for side in ("l", "r"):
            s = 1 if side == "l" else -1
            if kind in {"bench", "incline-bench"}:
                upper = V(-.05, s * .88, -.48)
                forearm = lerp(V(.58, -s * .28, .42), V(.72, -s * .24, .18), p)
            elif kind == "fly":
                upper = lerp(V(.05, s * .95, -.12), V(.14, s * .38, -.68), p)
                forearm = lerp(V(.08, s * .92, .12), V(.36, s * .72, .38), p)
            elif kind == "shoulder-press":
                upper = V(.05, s * .50, .86)
                forearm = lerp(V(.10, -s * .50, .78), V(.05, -s * .14, .98), p)
            elif kind == "lateral-raise":
                upper = lerp(V(.04, s * .20, -.95), V(.04, s * .98, .14), p)
                forearm = lerp(V(.08, s * .20, -.95), V(.03, s * .98, .12), p)
            elif kind in {"biceps-curl", "hammer-curl"}:
                upper = V(.02, s * .12, -.99)
                forearm = lerp(V(.54, s * .10, -.83), V(.34, -s * .12, .91), p)
            elif kind == "triceps-pushdown":
                upper = V(.02, s * .12, -.99)
                forearm = lerp(V(.45, s * .10, .88), V(.05, s * .08, -.99), p)
            elif kind == "lat-pulldown":
                upper = lerp(V(.05, s * .55, .83), V(.08, s * .92, -.28), p)
                forearm = lerp(V(.10, -s * .22, .97), V(.12, -s * .30, .94), p)
            elif kind in {"seated-row", "bent-row"}:
                upper = V(.05, s * .82, -.56)
                forearm = lerp(V(.92, -s * .10, -.28), V(-.92, -s * .12, -.28), p)
            elif kind == "romanian-deadlift":
                upper = V(.04, s * .12, -.99)
                forearm = V(.05, s * .08, -.99)
            elif kind == "abdominal-machine":
                upper = V(.45, s * .65, -.60)
                forearm = V(.30, -s * .40, -.86)
            elif kind == "treadmill-run":
                phase = cycle + (0.0 if side == "l" else math.pi)
                upper = V(.05, s * .20, -.97)
                forearm = V(.30 * math.sin(phase), s * .12, .94)
            elif kind == "stationary-bike":
                upper = V(.55, s * .62, -.56)
                forearm = V(.90, -s * .10, -.42)
            else:
                upper = V(.05, s * .20, -.97)
                forearm = V(.05, s * .12, -.99)
            self._set_arm(side, root, G, world, local, upper, forearm, grip=True)

        return root, world, local, G

    @staticmethod
    def cylinder(a, b, radius, color=(.28, .31, .35), specular=.35, shine=48, segments=20):
        a, b = np.asarray(a, float), np.asarray(b, float)
        axis = unit(b - a)
        ref = Z if abs(float(np.dot(axis, Z))) < .9 else X
        e1 = unit(np.cross(axis, ref))
        e2 = np.cross(axis, e1)
        vertices = []
        col = np.asarray(color, float)
        for i in range(segments):
            t0, t1 = 2 * math.pi * i / segments, 2 * math.pi * (i + 1) / segments
            n0 = e1 * math.cos(t0) + e2 * math.sin(t0)
            n1 = e1 * math.cos(t1) + e2 * math.sin(t1)
            for p, n in (
                (a + n0 * radius, n0), (b + n0 * radius, n0), (b + n1 * radius, n1),
                (a + n0 * radius, n0), (b + n1 * radius, n1), (a + n1 * radius, n1),
                (a, -axis), (a + n0 * radius, -axis), (a + n1 * radius, -axis),
                (b, axis), (b + n0 * radius, axis), (b + n1 * radius, axis),
            ):
                vertices.append([*p, *n, *col, specular, shine])
        return np.asarray(vertices, dtype="f4")

    @staticmethod
    def box(center, half, color=(.08, .09, .11), specular=.2, shine=24):
        c, h = np.asarray(center, float), np.asarray(half, float)
        corners = [c + V(x * h[0], y * h[1], z * h[2]) for x, y, z in (
            (-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
            (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1),
        )]
        faces = ((0,2,1,0,3,2),(4,5,6,4,6,7),(0,1,5,0,5,4),
                 (1,2,6,1,6,5),(2,3,7,2,7,6),(3,0,4,3,4,7))
        vertices=[]; col=np.asarray(color,float)
        for fi in range(6):
            ids=faces[fi]; tri=[corners[i] for i in ids]
            normal=unit(np.cross(tri[1]-tri[0],tri[2]-tri[0]))
            for p in tri:
                vertices.append([*p,*normal,*col,specular,shine])
        return np.asarray(vertices,dtype="f4")

    def props(self, kind, joints, G, p, cycle):
        parts=[]
        def rod(a,b,r=.018,c=(.28,.31,.35)):
            parts.append((self.cylinder(a,b,r,c),None))
        def barbell(center):
            rod(center-Y*.72,center+Y*.72,.014,(.72,.75,.79))
            for s in (-1,1):
                rod(center+Y*s*.53,center+Y*s*.72,.12,(.12,.14,.17))
                rod(center+Y*s*.56,center+Y*s*.59,.18,(.22,.24,.27))
        def dumbbell(center):
            rod(center-Y*.12,center+Y*.12,.012,(.72,.75,.79))
            rod(center-Y*.17,center-Y*.12,.055,(.10,.12,.15))
            rod(center+Y*.12,center+Y*.17,.055,(.10,.12,.15))
        if kind in {"bench", "incline-bench", "fly"}:
            parts.append((self.box(V(0,0,.22),V(.78,.22,.055),(.045,.052,.061)),None))
            for x in (-.5,.48): rod(V(x,0,.05),V(x,0,.20),.035,(.13,.15,.18))
            handmid=(joints["hand_l"]+joints["hand_r"])/2
            if kind != "fly": barbell(handmid+V(.04,0,.02))
            else:
                dumbbell(joints["hand_l"]); dumbbell(joints["hand_r"])
        elif kind in BARBELLS:
            barbell((joints["hand_l"]+joints["hand_r"])/2)
        elif kind in DUMBBELLS:
            dumbbell(joints["hand_l"]); dumbbell(joints["hand_r"])
        elif kind in {"triceps-pushdown", "lat-pulldown", "seated-row"}:
            for y in (-.58,.58): rod(V(.50,y,.06),V(.50,y,2.04),.035,(.10,.12,.15))
            rod(V(.50,-.58,2.04),V(.50,.58,2.04),.035)
            h=(joints["hand_l"]+joints["hand_r"])/2
            rod(V(.50,0,2.00),h,.006,(.62,.66,.70))
            rod(h-Y*.38,h+Y*.38,.018,(.72,.75,.79))
            if kind == "seated-row":
                parts.append((self.box(V(.10,0,.48),V(.22,.30,.06)),None))
        elif kind in {"leg-press", "leg-extension", "leg-curl"}:
            parts.append((self.box(V(.10,0,.22),V(.55,.34,.06)),None))
            rod(V(.40,-.40,.10),V(-.30,-.40,.82),.035,(.10,.12,.15))
            rod(V(.40,.40,.10),V(-.30,.40,.82),.035,(.10,.12,.15))
            if kind == "leg-press":
                footmid=(joints["foot_l"]+joints["foot_r"])/2
                parts.append((self.box(footmid+V(.13,0,0),V(.055,.34,.24)),None))
        elif kind == "treadmill-run":
            parts.append((self.box(V(0,0,.06),V(.68,.39,.045),(.045,.052,.061)),None))
            for y in (-.38,.38): rod(V(-.48,y,.06),V(.48,y,.06),.025)
            rod(V(.42,-.36,.08),V(.42,-.36,1.25),.03,(.10,.12,.15))
            rod(V(.42,-.36,1.25),V(.42,.36,1.25),.03)
        elif kind == "stationary-bike":
            rod(V(-.40,0,.08),V(.40,0,.08),.04,(.10,.12,.15))
            rod(V(-.30,0,.12),V(.0,0,.72),.04)
            rod(V(.34,0,.12),V(.12,0,.72),.04)
            rod(V(-.03,-.31,.75),V(-.03,.31,.75),.035)
            rod(V(.12,-.24,.78),V(.12,.24,.78),.025)
        elif kind == "calf-raise":
            parts.append((self.box(V(0,0,.055),V(.38,.30,.05)),None))
        return parts

    def render_frame(self, slug, p, cycle, studio):
        kind=EXERCISES[slug]
        root, world, local, G=self.pose(slug,p,cycle)
        vertices,normals,joints=self.body.pose(root,world,local)
        character_mesh=np.c_[vertices,normals,self._paint_cache[slug],self.skin_material]
        meshes=[(character_mesh.astype("f4"),self.body.tri)]
        meshes.extend(self.props(kind,joints,G,p,cycle))
        return studio.render(meshes)

    def check_pose(self, slug, p, cycle):
        root,world,local,_=self.pose(slug,p,cycle)
        vertices,normals,joints=self.body.pose(root,world,local)
        assert np.isfinite(vertices).all(), f"{slug}: vertices invalid"
        assert np.isfinite(normals).all(), f"{slug}: normals invalid"
        assert len(vertices)==len(self.body.v)
        for side in ("l","r"):
            assert abs(np.linalg.norm(joints[f"calf_{side}"]-joints[f"thigh_{side}"])-self.thigh_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"foot_{side}"]-joints[f"calf_{side}"])-self.shank_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"lowerarm_{side}"]-joints[f"upperarm_{side}"])-self.upper_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"hand_{side}"]-joints[f"lowerarm_{side}"])-self.forearm_length[side]) < 2e-4
        return joints

    def studio_for(self, kind):
        if kind in HORIZONTAL_SUPINE or kind in HORIZONTAL_PRONE:
            return Studio(azimuth=-36, elevation=7, target=(0,0,.10), height=2.0, dist=6.0)
        if kind in SEATED:
            return Studio(azimuth=-36, elevation=7, target=(0,0,.70), height=2.0, dist=6.0)
        return Studio(azimuth=-36, elevation=7)

    def generate(self, slug):
        kind=EXERCISES[slug]
        studio=self.studio_for(kind)
        out=ROOT/"assets"/"exercises"/f"{slug}.mp4"
        out.parent.mkdir(parents=True,exist_ok=True)
        digest=sha256()
        for name in ("character.py","muscles.py","character.npz",Path(__file__).name):
            digest.update((HERE/name).read_bytes())
        cache=Path(tempfile.gettempdir())/f"vigora_character_{slug}_{digest.hexdigest()[:12]}"
        cache.mkdir(exist_ok=True)
        frames=[]
        for i in range(TOTAL_FRAMES):
            p,cycle=self.movement_progress(i,kind)
            filename=cache/f"{i:04d}.png"
            if not filename.exists():
                self.render_frame(slug,p,cycle,studio).save(filename,"PNG",compress_level=1)
            frames.append(filename)
        command=["ffmpeg","-y","-v","error","-f","image2pipe","-framerate",str(FPS),"-i","-",
                 "-vf","scale=out_color_matrix=bt709:out_range=tv,format=yuv420p","-c:v","libx264",
                 "-preset","slow","-crf","17","-profile:v","high","-level","4.2",
                 "-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-movflags","+faststart",str(out)]
        process=subprocess.Popen(command,stdin=subprocess.PIPE)
        assert process.stdin is not None
        try:
            for file in frames:
                process.stdin.write(file.read_bytes())
        finally:
            process.stdin.close()
        status=process.wait()
        if status:
            raise SystemExit(status)
        print(f"Rendered {out} ({SIZE}x{SIZE}, {FPS} FPS, {DURATION:.1f}s)")


def main():
    renderer=ExerciseRenderer()
    if len(sys.argv)==2 and sys.argv[1]=="--check":
        for slug,kind in EXERCISES.items():
            for p,cycle in ((0,0),(.5,0),(1,0),(.0,math.pi/2)):
                renderer.check_pose(slug,p,cycle)
        print(f"Validated {len(EXERCISES)} exercises using the unchanged anatomical character rig.")
        return
    if len(sys.argv)!=2 or sys.argv[1] not in EXERCISES:
        print("Usage: python scripts/render_exercise_catalog.py <exercise-slug> | --check")
        print("Supported: "+", ".join(EXERCISES))
        raise SystemExit(2)
    slug=sys.argv[1]
    for p in (0,.5,1):
        renderer.check_pose(slug,p,0)
    renderer.generate(slug)


if __name__=="__main__":
    main()
