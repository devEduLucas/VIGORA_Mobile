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

HORIZONTAL_SUPINE = {"bench", "fly", "leg-press"}
INCLINED_SUPINE = {"incline-bench"}
HORIZONTAL_PRONE = {"leg-curl"}
SEATED = {"lat-pulldown", "seated-row", "leg-extension", "stationary-bike", "abdominal-machine", "calf-raise"}
DUMBBELLS = {"incline-bench", "shoulder-press", "lateral-raise", "hammer-curl"}
INCLINE_BENCH_ANGLE = math.radians(30)
BARBELLS = {"bench", "bent-row", "biceps-curl", "romanian-deadlift"}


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
        if kind in HORIZONTAL_SUPINE:
            angle = -math.pi / 2
        elif kind in INCLINED_SUPINE:
            angle = -math.pi / 2 + INCLINE_BENCH_ANGLE
        elif kind in HORIZONTAL_PRONE:
            angle = math.pi / 2
        else:
            angle = .10 if kind == "stationary-bike" else 0.0
        G = rot(Y, angle)
        if kind in SEATED:
            root_z = -.19
        elif kind in HORIZONTAL_SUPINE or kind in HORIZONTAL_PRONE:
            root_z = -.60
        elif kind in INCLINED_SUPINE:
            root_z = -.48
        else:
            root_z = 0.0
        # No stiff, o centro do quadril é o pivô da dobradiça. Mantemos uma
        # flexão leve e constante do joelho sem tirar o tornozelo do chão.
        hip_hinge = .82 * p if kind == "romanian-deadlift" else 0.0
        pelvis_rotation = G @ rot(Y, hip_hinge)
        if kind == "romanian-deadlift":
            target_knee_angle = math.radians(170.0)
            target_leg_reach = math.sqrt(
                self.thigh_length["l"] ** 2 + self.shank_length["l"] ** 2
                - 2 * self.thigh_length["l"] * self.shank_length["l"] * math.cos(target_knee_angle)
            )
            hip_drops = []
            for side in ("l", "r"):
                hip_at_pivot = self.HC + pelvis_rotation @ (self.H[f"thigh_{side}"] - self.HC)
                ankle_at_floor = self.H[f"foot_{side}"]
                horizontal = float(np.linalg.norm((ankle_at_floor - hip_at_pivot)[:2]))
                target_vertical = math.sqrt(max(target_leg_reach ** 2 - horizontal ** 2, 1e-8))
                current_vertical = float(hip_at_pivot[2] - ankle_at_floor[2])
                hip_drops.append(current_vertical - target_vertical)
            root_z = -float(np.mean(hip_drops))
        root = self.HC + V(0, 0, root_z)
        world = {"pelvis": pelvis_rotation}
        local = {}

        torso_bend = 0.0
        if kind == "bent-row":
            torso_bend = .48 * p
        elif kind == "romanian-deadlift":
            torso_bend = hip_hinge
        elif kind == "abdominal-machine":
            torso_bend = .50 * p
        elif kind == "stationary-bike":
            torso_bend = .18
        if abs(torso_bend) > 1e-8:
            world["spine_01"] = G @ rot(Y, torso_bend)
            if kind == "romanian-deadlift":
                # A cabeça acompanha o tronco, com discreta extensão cervical.
                world["neck_01"] = G @ rot(Y, torso_bend - .07 * p)
            else:
                world["neck_01"] = G @ rot(Y, torso_bend * .50)

        # As pernas são orientadas pelo comprimento original dos ossos e por alvos
        # de articulação; a malha continua sendo a mesma malha MakeHuman do ZIP.
        for side in ("l", "r"):
            s = 1 if side == "l" else -1
            hip = self.H[f"thigh_{side}"]
            knee = self.H[f"calf_{side}"]
            ankle = self.H[f"foot_{side}"]
            foot_dir = self.H[f"ball_{side}"] - ankle
            knee_target, ankle_target = knee.copy(), ankle.copy()

            if kind == "romanian-deadlift":
                # IK de duas articulações: o pé fica ancorado, o joelho flexiona
                # 10° e a perna mantém seus comprimentos ósseos originais.
                _, current_joints = self.joint_transforms(root, world, local)
                hip_world = current_joints[f"thigh_{side}"]
                ankle_world = self.H[f"foot_{side}"].copy()
                hip_to_ankle = ankle_world - hip_world
                reach = float(np.linalg.norm(hip_to_ankle))
                direction = hip_to_ankle / reach
                forward = X - float(np.dot(X, direction)) * direction
                bend_direction = unit(forward)
                upper_length = self.thigh_length[side]
                lower_length = self.shank_length[side]
                along = (
                    upper_length ** 2 - lower_length ** 2 + reach ** 2
                ) / (2 * reach)
                height = math.sqrt(max(upper_length ** 2 - along ** 2, 0.0))
                knee_world = hip_world + direction * along + bend_direction * height
                knee_target = self.HC + G.T @ (knee_world - root)
                ankle_target = self.HC + G.T @ (ankle_world - root)
            elif kind == "leg-press":
                knee_target = hip + lerp(V(.25, 0, -.34), V(.02, 0, -.43), p)
                ankle_target = hip + lerp(V(.58, 0, -.66), V(.02, 0, -.86), p)
            elif kind == "leg-extension":
                knee_target = hip + V(.30, 0, -.36)
                ankle_target = knee_target + lerp(V(.34, 0, -.28), V(.43, 0, .04), p)
            elif kind == "leg-curl":
                knee_target = hip + V(.02, 0, -.43)
                ankle_target = knee_target + lerp(V(.02, 0, -.42), V(.28, 0, -.23), p)
            elif kind == "calf-raise":
                knee_target = hip + V(.26, 0, -.36)
                ankle_target = knee_target + V(.32, 0, -.28) + V(0, 0, .075 * p)
                foot_dir = lerp(V(1, 0, -.12), V(1, 0, -.55), p)
            elif kind == "treadmill-run":
                phase = cycle + (0.0 if side == "l" else math.pi)
                knee_target = hip + V(.13 * math.sin(phase), 0, -.40 + .09 * max(0, math.cos(phase)))
                ankle_target = knee_target + V(-.10 * math.sin(phase + .65), 0, -.42 + .06 * math.sin(phase))
            elif kind == "stationary-bike":
                phase = cycle + (0.0 if side == "l" else math.pi)
                knee_target = hip + V(.32 + .08 * math.cos(phase), 0, -.36 + .08 * math.sin(phase))
                ankle_target = knee_target + V(.10 + .21 * math.cos(phase + 1.4), 0, -.31 + .10 * math.sin(phase + 1.4))
            elif kind in {"lat-pulldown", "seated-row", "abdominal-machine"}:
                knee_target = hip + V(.28, 0, -.34)
                ankle_target = knee_target + V(.34, 0, -.28)
            elif kind == "incline-bench":
                # Pés firmes no chão: coxas seguem para a frente, joelhos
                # flexionados perto de 90 graus e canelas quase verticais.
                # A abertura lateral evita que os joelhos colapsem para dentro.
                knee_target = hip + V(.215, s * .08, -.372)
                ankle_target = knee_target + V(-.372, s * .03, -.215)
                # Corrige a orientação herdada do rig: dedos apontam para a
                # frente, quase paralelos ao chão, com discreta rotação externa.
                foot_dir = V(.50, s * .16, -.866)
            elif kind in {"bench", "fly", "leg-press", "leg-curl"}:
                knee_target = hip + V(.02, 0, -.43)
                ankle_target = knee_target + V(.02, 0, -.42)

            self._set_leg(side, root, G, world, local, knee_target, ankle_target, foot_dir)

        # Braços: vetores de movimento relativos ao mesmo corpo articulado.
        for side in ("l", "r"):
            s = 1 if side == "l" else -1
            if kind == "incline-bench":
                # Cotovelos descem para fora do tronco na fase excêntrica;
                # antebraços permanecem quase verticais e os halteres convergem
                # suavemente no topo, sem transformar o exercício em um supino com barra.
                upper = lerp(V(.82, s * .10, .55), V(.32, s * .72, -.48), p)
                forearm = lerp(V(.90, -s * .12, .40), V(.92, -s * .05, .36), p)
            elif kind == "bench":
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
                # A mão começa ligeiramente à frente das coxas; durante a descida
                # o braço alinha com a gravidade para manter a barra próxima às pernas.
                upper = V(.18 * (1 - p) - .04 * p, s * .10, -.98)
                forearm = V(.34 * (1 - p) - .08 * p, s * .05, -.94)
            elif kind == "abdominal-machine":
                upper = V(.42, s * .52, -.72)
                forearm = V(.34, -s * .30, -.82)
            elif kind == "calf-raise":
                upper = V(.05, s * .72, -.68)
                forearm = V(.10, -s * .12, -.98)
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
    def box(center, half, color=(.08, .09, .11), specular=.2, shine=24, rotation=None):
        c, h = np.asarray(center, float), np.asarray(half, float)
        transform = np.eye(3) if rotation is None else np.asarray(rotation, float)
        corners = [c + transform @ V(x * h[0], y * h[1], z * h[2]) for x, y, z in (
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
        parts = []

        def rod(a, b, r=.018, c=(.28, .31, .35)):
            if np.linalg.norm(np.asarray(b, float) - np.asarray(a, float)) > 1e-5:
                parts.append((self.cylinder(a, b, r, c), None))

        def pad(center, half, color=(.045, .052, .061), rotation=None):
            parts.append((self.box(center, half, color, rotation=rotation), None))

        def barbell(center):
            rod(center - Y * .72, center + Y * .72, .014, (.72, .75, .79))
            for side in (-1, 1):
                rod(center + Y * side * .53, center + Y * side * .72, .12, (.12, .14, .17))
                rod(center + Y * side * .56, center + Y * side * .59, .18, (.22, .24, .27))

        def dumbbell(center):
            rod(center - Y * .12, center + Y * .12, .012, (.72, .75, .79))
            rod(center - Y * .17, center - Y * .12, .055, (.10, .12, .15))
            rod(center + Y * .12, center + Y * .17, .055, (.10, .12, .15))

        def pulley_tower(top=2.04):
            for side in (-1, 1):
                rod(V(.50, side * .58, .06), V(.50, side * .58, top), .035, (.10, .12, .15))
                rod(V(.50, side * .58, .06), V(.72, side * .58, .06), .035, (.10, .12, .15))
            rod(V(.50, -.58, top), V(.50, .58, top), .035)
            pad(V(.50, -.52, .60), V(.10, .09, .39), (.08, .09, .11))
            rod(V(.50, 0, top - .06), V(.50, 0, top + .02), .055, (.20, .22, .25))

        def cable_attachment(center, span=.40):
            rod(center - Y * span / 2, center + Y * span / 2, .022, (.72, .75, .79))
            for side in (-1, 1):
                rod(center + Y * side * span * .34, center + Y * side * span * .43, .032, (.12, .14, .17))

        hand_l, hand_r = joints["hand_l"], joints["hand_r"]
        hand_mid = (hand_l + hand_r) / 2

        if kind in {"bench", "incline-bench", "fly"}:
            if kind == "incline-bench":
                pad(V(.24, 0, .20), V(.42, .22, .055))
                # O encosto sobe em direção à cabeça e encontra o assento sem degrau.
                pad(V(-.27, 0, .43), V(.45, .22, .055), rotation=rot(Y, -INCLINE_BENCH_ANGLE))
                rod(V(.25, -.18, .05), V(.25, -.18, .17), .035, (.13, .15, .18))
                rod(V(.25, .18, .05), V(.25, .18, .17), .035, (.13, .15, .18))
                rod(V(-.45, -.18, .12), V(-.12, -.18, .39), .035, (.13, .15, .18))
                rod(V(-.45, .18, .12), V(-.12, .18, .39), .035, (.13, .15, .18))
            else:
                pad(V(0, 0, .22), V(.78, .22, .055))
                for x in (-.50, .48):
                    rod(V(x, -.18, .05), V(x, -.18, .20), .035, (.13, .15, .18))
                    rod(V(x, .18, .05), V(x, .18, .20), .035, (.13, .15, .18))
            if kind == "bench":
                barbell(hand_mid + V(.04, 0, .02))
            else:
                # Supino inclinado e crucifixo usam um halter independente em cada mão.
                dumbbell(hand_l)
                dumbbell(hand_r)

        elif kind in BARBELLS:
            barbell(hand_mid)

        elif kind in DUMBBELLS:
            dumbbell(hand_l)
            dumbbell(hand_r)

        elif kind == "triceps-pushdown":
            pulley_tower()
            rod(V(.50, 0, 1.98), hand_mid, .007, (.62, .66, .70))
            cable_attachment(hand_mid, .44)

        elif kind == "lat-pulldown":
            pulley_tower(top=2.18)
            pad(V(-.02, 0, .53), V(.25, .34, .06))
            pad(V(-.26, 0, .83), V(.06, .30, .34))
            pad(V(.30, 0, .76), V(.12, .36, .055))
            rod(V(.50, 0, 2.12), hand_mid, .007, (.62, .66, .70))
            rod(hand_mid - Y * .62, hand_mid + Y * .62, .023, (.72, .75, .79))
            for side in (-1, 1):
                rod(hand_mid + Y * side * .47, hand_mid + Y * side * .58, .032, (.12, .14, .17))

        elif kind == "seated-row":
            for side in (-1, 1):
                rod(V(.72, side * .48, .06), V(.72, side * .48, .78), .035, (.10, .12, .15))
                rod(V(.72, side * .48, .06), V(.95, side * .48, .06), .035, (.10, .12, .15))
            rod(V(.72, -.48, .78), V(.72, .48, .78), .035)
            pad(V(-.08, 0, .48), V(.23, .30, .055))
            pad(V(-.28, 0, .69), V(.055, .30, .22))
            pad(V(.50, 0, .30), V(.055, .42, .24))
            low_pulley = V(.72, 0, .18)
            apex = hand_mid + V(.12, 0, .12)
            rod(low_pulley, apex, .007, (.62, .66, .70))
            rod(apex, hand_l, .018, (.72, .75, .79))
            rod(apex, hand_r, .018, (.72, .75, .79))

        elif kind == "leg-press":
            pad(V(-.10, 0, .22), V(.58, .32, .065))
            pad(V(-.45, 0, .43), V(.07, .30, .27), rotation=rot(Y, -.12))
            for side in (-1, 1):
                rod(V(-.15, side * .34, .10), V(.72, side * .34, .86), .045, (.10, .12, .15))
                rod(V(-.15, side * .34, .10), V(.15, side * .34, .10), .04, (.10, .12, .15))
            foot_mid = (joints["foot_l"] + joints["foot_r"]) / 2
            pad(foot_mid + V(.13, 0, 0), V(.055, .35, .25), (.07, .08, .10))

        elif kind == "leg-extension":
            pad(V(-.04, 0, .48), V(.27, .31, .06))
            pad(V(-.27, 0, .77), V(.065, .31, .30))
            rod(V(-.10, -.24, .10), V(-.10, -.24, .45), .04, (.10, .12, .15))
            rod(V(-.10, .24, .10), V(-.10, .24, .45), .04, (.10, .12, .15))
            ankle_mid = (joints["foot_l"] + joints["foot_r"]) / 2
            roller = ankle_mid + V(.02, 0, .09)
            rod(roller - Y * .33, roller + Y * .33, .072, (.12, .14, .17))
            rod(V(.06, -.31, .50), V(.06, .31, .50), .025, (.72, .75, .79))

        elif kind == "leg-curl":
            pad(V(0, 0, .20), V(.62, .31, .06))
            for side in (-1, 1):
                rod(V(.34, side * .24, .06), V(.34, side * .24, .20), .035, (.10, .12, .15))
                rod(V(-.40, side * .24, .06), V(-.40, side * .24, .20), .035, (.10, .12, .15))
            ankle_mid = (joints["foot_l"] + joints["foot_r"]) / 2
            roller = ankle_mid + V(-.04, 0, .09)
            rod(roller - Y * .33, roller + Y * .33, .075, (.12, .14, .17))

        elif kind == "abdominal-machine":
            pad(V(-.02, 0, .48), V(.25, .31, .06))
            pad(V(-.25, 0, .73), V(.065, .31, .27))
            for side in (-1, 1):
                rod(V(.18, side * .35, .08), V(.18, side * .35, 1.32), .04, (.10, .12, .15))
                rod(V(.18, side * .35, 1.32), V(.18, side * .08, 1.32), .04, (.10, .12, .15))
            shoulder_mid = (joints["upperarm_l"] + joints["upperarm_r"]) / 2
            pad(shoulder_mid + V(.05, 0, -.02), V(.10, .40, .10), (.12, .14, .17))
            rod(V(.18, 0, 1.30), hand_mid, .007, (.62, .66, .70))

        elif kind == "treadmill-run":
            pad(V(0, 0, .06), V(.68, .39, .045))
            for side in (-1, 1):
                rod(V(-.48, side * .38, .06), V(.48, side * .38, .06), .025)
            rod(V(.42, -.36, .08), V(.42, -.36, 1.25), .03, (.10, .12, .15))
            rod(V(.42, -.36, 1.25), V(.42, .36, 1.25), .03)
            pad(V(.43, -.36, 1.43), V(.12, .055, .16), (.06, .07, .08))

        elif kind == "stationary-bike":
            rod(V(-.40, 0, .08), V(.40, 0, .08), .04, (.10, .12, .15))
            rod(V(-.30, 0, .12), V(.0, 0, .72), .04)
            rod(V(.34, 0, .12), V(.12, 0, .72), .04)
            rod(V(-.03, -.31, .75), V(-.03, .31, .75), .035)
            rod(V(.12, -.24, .78), V(.12, .24, .78), .025)
            pad(V(-.28, 0, .78), V(.16, .20, .05))
            pad(V(.22, 0, 1.04), V(.055, .22, .055))
            crank = V(.12, 0, .38)
            for side in (-1, 1):
                foot = joints["foot_l" if side < 0 else "foot_r"]
                rod(crank, foot, .018, (.28, .31, .35))
                pad(foot + V(.02, side * .03, -.02), V(.09, .06, .025), (.07, .08, .10))

        elif kind == "calf-raise":
            pad(V(-.08, 0, .48), V(.25, .31, .06))
            pad(V(-.30, 0, .72), V(.06, .31, .25))
            knee_mid = (joints["calf_l"] + joints["calf_r"]) / 2
            pad(knee_mid + V(.02, 0, .10), V(.12, .39, .065), (.12, .14, .17))
            pad(V(.40, 0, .11), V(.20, .32, .055))
            rod(V(-.28, -.28, .08), V(-.28, -.28, .70), .04, (.10, .12, .15))
            rod(V(-.28, .28, .08), V(-.28, .28, .70), .04, (.10, .12, .15))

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
            if slug == "supino-inclinado" and p in (0, 1):
                upper = unit(joints[f"lowerarm_{side}"] - joints[f"upperarm_{side}"])
                forearm = unit(joints[f"hand_{side}"] - joints[f"lowerarm_{side}"])
                elbow_angle = math.degrees(math.acos(float(np.clip(np.dot(-upper, forearm), -1, 1))))
                lower, upper_bound = (158, 172) if p == 0 else (88, 103)
                assert lower <= elbow_angle <= upper_bound, (
                    f"{slug}: {side} elbow angle {elbow_angle:.1f}° outside "
                    f"{lower}°–{upper_bound}° at p={p}"
                )

                thigh = unit(joints[f"calf_{side}"] - joints[f"thigh_{side}"])
                shank = unit(joints[f"foot_{side}"] - joints[f"calf_{side}"])
                knee_angle = math.degrees(math.acos(float(np.clip(np.dot(-thigh, shank), -1, 1))))
                assert 82 <= knee_angle <= 102, (
                    f"{slug}: {side} knee angle {knee_angle:.1f}°; legs must remain flexed"
                )
                foot_axis = unit(joints[f"ball_{side}"] - joints[f"foot_{side}"])
                assert abs(float(foot_axis[2])) <= .20, (
                    f"{slug}: {side} foot points vertically; sole must stay near horizontal"
                )
                for bone in ("foot", "ball"):
                    assert -.10 <= float(joints[f"{bone}_{side}"][2]) <= .16, (
                        f"{slug}: {side} {bone} is not near floor level "
                        f"(z={joints[f'{bone}_{side}'][2]:.3f})"
                    )
        if slug == "stiff":
            expected_hinge = .82 * p
            actual_hinge = math.atan2(world["pelvis"][0, 2], world["pelvis"][2, 2])
            assert abs(actual_hinge - expected_hinge) < 1e-4, (
                f"stiff: hip hinge {math.degrees(actual_hinge):.1f}° does not match "
                f"the target {math.degrees(expected_hinge):.1f}°"
            )

            hand_l, hand_r = joints["hand_l"], joints["hand_r"]
            hand_mid = (hand_l + hand_r) / 2
            for side, hand in (("l", hand_l), ("r", hand_r)):
                # Tornozelos e antepés devem continuar na pose de apoio original.
                assert np.linalg.norm(joints[f"foot_{side}"] - self.H[f"foot_{side}"]) < 2e-3, (
                    f"stiff: {side} ankle drifted; feet must remain planted"
                )
                assert np.linalg.norm(joints[f"ball_{side}"] - self.H[f"ball_{side}"]) < 2e-3, (
                    f"stiff: {side} forefoot drifted; sole must remain grounded"
                )

                thigh = unit(joints[f"calf_{side}"] - joints[f"thigh_{side}"])
                shank = unit(joints[f"foot_{side}"] - joints[f"calf_{side}"])
                knee_angle = math.degrees(math.acos(float(np.clip(np.dot(-thigh, shank), -1, 1))))
                assert 168 <= knee_angle <= 172, (
                    f"stiff: {side} knee angle {knee_angle:.1f}°; target is a stable 170° soft knee"
                )

                # O eixo da barra atravessa o centro das duas pegadas, dentro da
                # extensão útil do cabo; as mãos não podem se desconectar da barra.
                grip_offset = float(np.linalg.norm(hand[[0, 2]] - hand_mid[[0, 2]]))
                assert grip_offset <= .02, (
                    f"stiff: {side} hand is outside the bar shaft axis ({grip_offset:.3f} m)"
                )
                assert abs(float(hand[1] - hand_mid[1])) <= .52, (
                    f"stiff: {side} hand is outside the bar's central grip section"
                )

            if p >= .4:
                knee_front = max(float(joints["calf_l"][0]), float(joints["calf_r"][0]))
                assert float(hand_mid[0]) > knee_front + .02, (
                    "stiff: the bar must travel in front of the legs, not through them"
                )

            # Verifica o eixo do tubo contra a malha corporal fora da zona de contato
            # das mãos/punhos. A barra tem raio de 14 mm e não pode atravessar o corpo.
            grip_bones = self.body.weight(
                "hand_", "index_", "middle_", "ring_", "pinky_", "thumb_"
            ) > .05
            near_grip = (
                (np.linalg.norm(vertices - hand_l, axis=1) < .10)
                | (np.linalg.norm(vertices - hand_r, axis=1) < .10)
            )
            shaft_zone = np.abs(vertices[:, 1] - hand_mid[1]) < .52
            body_without_grip = vertices[shaft_zone & ~grip_bones & ~near_grip]
            assert len(body_without_grip), "stiff: could not build the bar/body clearance sample"
            radial_distance = np.hypot(
                body_without_grip[:, 0] - hand_mid[0],
                body_without_grip[:, 2] - hand_mid[2],
            )
            clearance = float(radial_distance.min()) - .014
            assert clearance > .002, (
                f"stiff: bar shaft intersects the body (clearance {clearance:.3f} m)"
            )
        return joints

    def studio_for(self, kind):
        if kind == "romanian-deadlift":
            # Vista lateral oblíqua: deixa visíveis quadril, joelhos, pés e percurso
            # da barra no plano sagital, mantendo o mesmo estúdio e iluminação.
            return Studio(azimuth=-72, elevation=12, target=(0,0,.88), height=2.08, dist=6.0)
        if kind == "incline-bench":
            # Perspectiva frontal oblíqua um pouco elevada para mostrar cotovelos,
            # punhos e trajetória dos dois halteres sem esconder o tronco.
            return Studio(azimuth=-36, elevation=15, target=(0,0,.45), height=2.05, dist=6.0)
        if kind in HORIZONTAL_SUPINE or kind in INCLINED_SUPINE or kind in HORIZONTAL_PRONE:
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
        if set(EXERCISES) != set(MUSCLE_PROFILE):
            raise AssertionError("Every rendered exercise must have exactly one muscle profile.")
        frontend = (ROOT / "src/features/training/components/ExerciseDemo.tsx").read_text(encoding="utf-8")
        import re
        frontend_slugs = set(re.findall(r'^\s*"([^"]+)": require\(', frontend, re.MULTILINE))
        expected_slugs = set(EXERCISES) | {"agachamento"}
        if frontend_slugs != expected_slugs:
            raise AssertionError(
                f"Mobile/player and renderer catalogs differ: missing={sorted(expected_slugs - frontend_slugs)}, "
                f"unexpected={sorted(frontend_slugs - expected_slugs)}"
            )
        for slug,kind in EXERCISES.items():
            if slug == "stiff":
                # Amostra densa da interpolação para detectar colisões entre extremos.
                samples = ((float(p), 0.0) for p in np.linspace(0.0, 1.0, 9))
            else:
                samples = ((0,0),(.5,0),(1,0),(.0,math.pi/2))
            for p,cycle in samples:
                renderer.check_pose(slug,p,cycle)
            if not (ROOT / "assets" / "exercises" / f"{slug}.mp4").exists():
                raise AssertionError(f"Missing rendered video asset: {slug}.mp4")
        if not (ROOT / "assets" / "exercises" / "squat-barbell.mp4").exists():
            raise AssertionError("Missing squat reference video.")
        print(
            f"Validated {len(EXERCISES)} exercise movements, all player slugs and existing MP4 assets "
            "using the unchanged anatomical character rig."
        )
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
