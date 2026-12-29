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

HORIZONTAL_SUPINE = {"bench"}
INCLINED_SUPINE = {"incline-bench"}
HORIZONTAL_PRONE = {"leg-curl"}
SEATED = {"lat-pulldown", "seated-row", "leg-extension", "stationary-bike", "abdominal-machine", "calf-raise", "fly"}
DUMBBELLS = {"incline-bench", "shoulder-press", "lateral-raise", "hammer-curl", "romanian-deadlift"}
INCLINE_BENCH_ANGLE = math.radians(30)
BARBELLS = {"bench", "bent-row", "biceps-curl"}

# Geometria específica da mesa flexora deitada.
LEG_CURL_MAX_FLEXION = math.radians(96)
LEG_CURL_ROLLER_RADIUS = .075
LEG_CURL_CONTACT_OFFSET = .12
LEG_CURL_PIVOT_LATERAL_OFFSET = .22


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

    def _set_leg(self, side, root, G, world, local, knee_local, ankle_local, foot_direction=None, knee_flexion=None):
        _, joints = self.joint_transforms(root, world, local)
        hip = joints[f"thigh_{side}"]
        knee_target = self.map_point(root, G, knee_local)
        knee_direction = unit(knee_target - hip)
        knee_target = hip + knee_direction * self.thigh_length[side]
        rest_thigh = self.H[f"calf_{side}"] - self.H[f"thigh_{side}"]
        world[f"thigh_{side}"] = aim(rest_thigh, Y, knee_target - hip, G @ Y)

        _, joints = self.joint_transforms(root, world, local)
        knee = joints[f"calf_{side}"]
        if knee_flexion is None:
            ankle_target = self.map_point(root, G, ankle_local)
            ankle_direction = unit(ankle_target - knee)
        else:
            thigh_direction = unit(knee - hip)
            hinge_axis = unit(G @ Y)
            ankle_direction = rot(hinge_axis, float(knee_flexion)) @ thigh_direction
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

    def _set_arm_to_target(self, side, root, G, world, local, wrist_target, pole=-Z):
        """Resolve um braço em dois segmentos sem alterar os comprimentos do rig."""
        _, joints = self.joint_transforms(root, world, local)
        shoulder = joints[f"upperarm_{side}"]
        upper_length = self.upper_length[side]
        forearm_length = self.forearm_length[side]
        delta = np.asarray(wrist_target, float) - shoulder
        distance = float(np.linalg.norm(delta))
        minimum = abs(upper_length - forearm_length) + 1e-5
        maximum = upper_length + forearm_length - 1e-5
        distance = float(np.clip(distance, minimum, maximum))
        direction = unit(delta)
        wrist_target = shoulder + direction * distance

        bend = pole - float(np.dot(pole, direction)) * direction
        if np.linalg.norm(bend) < 1e-7:
            bend = Y - float(np.dot(Y, direction)) * direction
        bend = unit(bend)
        along = (upper_length**2 - forearm_length**2 + distance**2) / (2.0 * distance)
        height = math.sqrt(max(upper_length**2 - along**2, 0.0))
        elbow = shoulder + direction * along + bend * height
        self._set_arm(
            side, root, G, world, local,
            unit(elbow - shoulder), unit(wrist_target - elbow), grip=True,
        )

    def leg_curl_roller_centers(self, joints):
        centers = {}
        for side in ("l", "r"):
            knee, ankle = joints[f"calf_{side}"], joints[f"foot_{side}"]
            shank = unit(ankle - knee)
            posterior = unit(np.cross(Y, shank))
            centers[side] = ankle + posterior * LEG_CURL_CONTACT_OFFSET
        return centers

    def leg_curl_grip_centers(self, joints, G):
        return {side: joints[f"hand_{side}"] + G @ V(.08, 0, .14) for side in ("l", "r")}

    def stiff_dumbbell_grip_center(self, joints, side):
        """Centro do cabo dentro da palma, entre o punho e a base do dedo médio."""
        wrist = np.asarray(joints[f"hand_{side}"], float)
        knuckles = np.asarray(joints[f"middle_01_{side}"], float)
        return wrist + (knuckles - wrist) * .5

    @staticmethod
    def leg_press_contact_geometry(joints, G):
        push_dir = unit(V(.8660254, 0.0, .5))
        toe_axis = unit(np.cross(push_dir, Y))
        plate_rotation = np.column_stack((toe_axis, Y, -push_dir))
        ankle_mid = (joints["foot_l"] + joints["foot_r"]) / 2.0
        ball_mid = (joints["ball_l"] + joints["ball_r"]) / 2.0
        sole_mid = (ankle_mid + ball_mid) / 2.0
        plate_center = sole_mid + push_dir * .05
        return push_dir, toe_axis, sole_mid, plate_center, plate_rotation

    @staticmethod
    def leg_press_handle_geometry(joints, G, side):
        hand = np.asarray(joints[f"hand_{side}"], float)
        handle_axis = unit(G @ X)
        return hand - handle_axis * .075, hand + handle_axis * .075

    def movement_progress(self, frame_index: int, kind: str):
        seconds = frame_index / FPS
        if kind == "romanian-deadlift":
            # Repetição deliberada: descida excêntrica, breve controle no alongamento
            # e retorno concêntrico sem aceleração abrupta nos extremos.
            if seconds < .45: return 0.0, 0.0
            if seconds < 3.00: return float(smooth((seconds - .45) / 2.55)), 0.0
            if seconds < 3.25: return 1.0, 0.0
            if seconds < 5.75: return float(1.0 - smooth((seconds - 3.25) / 2.50)), 0.0
            return 0.0, 0.0
        if kind == "lat-pulldown":
            if seconds < .25: return 0.0, 0.0
            if seconds < 1.55: return float(smooth((seconds - .25) / 1.30)), 0.0
            if seconds < 2.05: return 1.0, 0.0
            if seconds < 3.35: return float(1.0 - smooth((seconds - 2.05) / 1.30)), 0.0
            return 0.0, 0.0
        if kind == "leg-curl":
            if seconds < .35: return 0.0, 0.0
            if seconds < 2.50: return float(smooth((seconds - .35) / 2.15)), 0.0
            if seconds < 2.75: return 1.0, 0.0
            if seconds < 5.65: return float(1.0 - smooth((seconds - 2.75) / 2.90)), 0.0
            return 0.0, 0.0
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
        if kind == "leg-press":
            angle = -math.radians(45.0)
        elif kind in HORIZONTAL_SUPINE:
            angle = -math.pi / 2
        elif kind in INCLINED_SUPINE:
            angle = -math.pi / 2 + INCLINE_BENCH_ANGLE
        elif kind in HORIZONTAL_PRONE:
            angle = math.pi / 2
        else:
            angle = .10 if kind == "stationary-bike" else 0.0
        G = rot(Y, angle)
        if kind == "leg-press":
            root_z = -.19
        elif kind in SEATED:
            root_z = -.415 if kind in {"fly", "lat-pulldown"} else -.19
        elif kind in HORIZONTAL_SUPINE or kind in HORIZONTAL_PRONE:
            root_z = -.60
        elif kind in INCLINED_SUPINE:
            root_z = -.48
        else:
            root_z = 0.0
        # O quadril recua e desce discretamente durante a dobradiça. Os alvos
        # dos tornozelos são compensados em mundo para conservar o apoio dos pés.
        hip_rearward = .085 * p if kind == "romanian-deadlift" else 0.0
        hip_drop = .020 * p if kind == "romanian-deadlift" else 0.0
        root = self.HC + V(-hip_rearward, 0, root_z - hip_drop)
        world = {"pelvis": G.copy()}
        local = {}

        torso_bend = 0.0
        if kind == "bent-row":
            torso_bend = .48 * p
        elif kind == "romanian-deadlift":
            # Inclinação progressiva próxima de 47 graus no ponto inferior.
            torso_bend = .82 * p
        elif kind == "abdominal-machine":
            torso_bend = .50 * p
        elif kind == "stationary-bike":
            torso_bend = .18
        elif kind == "fly":
            torso_bend = -.06
        elif kind == "lat-pulldown":
            torso_bend = -.08 - .06 * p
        if kind == "romanian-deadlift":
            # A dobradiça acontece na articulação do quadril: pelve, coluna e
            # cabeça acompanham a mesma rotação, preservando a coluna neutra.
            # As pernas serão resolvidas por IK para manter os pés plantados.
            world["pelvis"] = G @ rot(Y, torso_bend)
        elif abs(torso_bend) > 1e-8:
            world["spine_01"] = G @ rot(Y, torso_bend)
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
            knee_flexion = None

            if kind == "romanian-deadlift":
                # IK de dois segmentos no plano sagital: pé/tornozelo ficam fixos
                # e o joelho é resolvido pela interseção dos comprimentos ósseos.
                _, joints_before_leg = self.joint_transforms(root, world, local)
                hip_world = joints_before_leg[f"thigh_{side}"]
                ankle_world = self.map_point(
                    root, G, ankle + V(hip_rearward, 0, hip_drop)
                )
                hip_to_ankle = ankle_world - hip_world
                reach = float(np.linalg.norm(hip_to_ankle))
                upper_len = self.thigh_length[side]
                lower_len = self.shank_length[side]
                max_reach = upper_len + lower_len
                min_reach = abs(upper_len - lower_len)
                assert min_reach < reach <= max_reach + 1e-5, (
                    f"{kind}: {side} hip/ankle distance {reach:.4f} is outside "
                    f"the two-bone reach [{min_reach:.4f}, {max_reach:.4f}]"
                )
                direction = unit(hip_to_ankle)
                along = (upper_len**2 - lower_len**2 + reach**2) / (2.0 * reach)
                height_sq = max(upper_len**2 - along**2, 0.0)
                # Projeção do eixo anterior no plano ortogonal à perna:
                # permanece válido mesmo com pequena assimetria lateral do rig.
                bend_direction = X - direction * float(np.dot(X, direction))
                if np.linalg.norm(bend_direction) < 1e-8:
                    bend_direction = Z - direction * float(np.dot(Z, direction))
                bend_direction = unit(bend_direction)
                if bend_direction[0] < 0:
                    bend_direction = -bend_direction
                knee_world = hip_world + direction * along + bend_direction * math.sqrt(height_sq)
                knee_target = self.HC + G.T @ (knee_world - root)
                ankle_target = self.HC + G.T @ (ankle_world - root)
            elif kind == "leg-press":
                # IK de dois segmentos no trilho inclinado; p representa o empurrão concêntrico.
                drive_world = unit(V(.8660254, 0.0, .5))
                knee_bend_world = unit(np.cross(drive_world, Y))
                leg_axis = G.T @ drive_world
                knee_bend_axis = G.T @ knee_bend_world
                knee_angle = math.radians(95.0 + 75.0 * float(p))
                upper_length = self.thigh_length[side]
                lower_length = self.shank_length[side]
                reach = math.sqrt(
                    upper_length * upper_length + lower_length * lower_length
                    - 2.0 * upper_length * lower_length * math.cos(knee_angle)
                )
                along = (
                    upper_length * upper_length - lower_length * lower_length
                    + reach * reach
                ) / (2.0 * reach)
                offset = math.sqrt(max(upper_length * upper_length - along * along, 0.0))
                knee_target = hip + leg_axis * along + knee_bend_axis * offset
                ankle_target = hip + leg_axis * reach
                foot_dir = G.T @ knee_bend_world
            elif kind == "leg-extension":
                # A coxa fica apoiada quase horizontalmente; o joelho permanece
                # alinhado ao eixo da máquina enquanto a tíbia gira ao redor dele.
                thigh_direction = V(math.cos(math.radians(5)), 0, -math.sin(math.radians(5)))
                knee_target = hip + self.thigh_length[side] * thigh_direction
                shin_start = unit(V(.07, 0, -.43))
                shin_end = unit(V(.42, 0, -.09))
                ankle_target = knee_target + self.shank_length[side] * unit(lerp(shin_start, shin_end, p))
            elif kind == "leg-curl":
                knee_target = hip + V(.02, s * .012, -.43)
                knee_flexion = LEG_CURL_MAX_FLEXION * p
                ankle_target = knee.copy()
                foot_dir = V(.50, s * .08, -.86)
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
            elif kind == "lat-pulldown":
                knee_target = hip + V(.40, s * .05, -.07)
                ankle_target = knee_target + V(.05, s * .02, -.40)
                foot_dir = V(1, s * .12, -.12)
            elif kind in {"seated-row", "abdominal-machine"}:
                knee_target = hip + V(.28, 0, -.34)
                ankle_target = knee_target + V(.34, 0, -.28)
            elif kind == "fly":
                # Coxas quase horizontais e canelas verticais, com os pés junto ao piso.
                knee_target = hip + V(.40, 0, -.07)
                ankle_target = knee_target + V(.05, 0, -.40)
                foot_dir = V(1, 0, -.12)
            elif kind == "incline-bench":
                # Pés firmes no chão: coxas seguem para a frente, joelhos
                # flexionados perto de 90 graus e canelas quase verticais.
                # A abertura lateral evita que os joelhos colapsem para dentro.
                knee_target = hip + V(.215, s * .08, -.372)
                ankle_target = knee_target + V(-.372, s * .03, -.215)
                # Corrige a orientação herdada do rig: dedos apontam para a
                # frente, quase paralelos ao chão, com discreta rotação externa.
                foot_dir = V(.50, s * .16, -.866)
            elif kind == "bench":
                knee_target = hip + V(.02, 0, -.43)
                ankle_target = knee_target + V(.02, 0, -.42)

            self._set_leg(side, root, G, world, local, knee_target, ankle_target, foot_dir, knee_flexion)

        # Braços: vetores de movimento relativos ao mesmo corpo articulado.
        for side in ("l", "r"):
            s = 1 if side == "l" else -1
            if kind == "leg-curl":
                upper = V(.04, s * .46, .89)
                forearm = V(-.04, -s * .20, .98)
            elif kind == "leg-press":
                # Pegada nos puxadores laterais: braço acompanha a lateral do
                # tronco, cotovelo flexionado e antebraço volta em direção ao quadril.
                upper = V(-.05, s * .42, -.91)
                forearm = V(.84, -s * .22, -.50)
            elif kind == "incline-bench":
                # Cotovelos descem para fora do tronco na fase excêntrica;
                # antebraços permanecem quase verticais e os halteres convergem
                # suavemente no topo, sem transformar o exercício em um supino com barra.
                upper = lerp(V(.82, s * .10, .55), V(.32, s * .72, -.48), p)
                forearm = lerp(V(.90, -s * .12, .40), V(.92, -s * .05, .36), p)
            elif kind == "bench":
                upper = V(-.05, s * .88, -.48)
                forearm = lerp(V(.58, -s * .28, .42), V(.72, -s * .24, .18), p)
            elif kind == "fly":
                # Adução horizontal simétrica; fechamento à frente do tórax.
                # O raio quase máximo preserva apenas uma flexão discreta dos cotovelos.
                shoulder = self.joint_transforms(root, world, local)[1][f"upperarm_{side}"]
                theta = lerp(math.radians(84), math.radians(10), p)
                radius = .996 * (self.upper_length[side] + self.forearm_length[side])
                wrist_target = shoulder + G @ V(radius * math.cos(theta), s * radius * math.sin(theta), 0)
                self._set_arm_to_target(side, root, G, world, local, wrist_target)
                continue
            elif kind == "shoulder-press":
                upper = V(.05, s * .50, .86)
                forearm = lerp(V(.10, -s * .50, .78), V(.05, -s * .14, .98), p)
            elif kind == "lateral-raise":
                # Abdução no plano escapular, com cotovelos suavemente flexionados.
                # O ângulo entre úmero e antebraço permanece estável em todo o arco,
                # evitando braços travados ou flexão que aparece/desaparece durante
                # a interpolação. No topo, o úmero chega à linha do ombro e o punho
                # permanece discretamente abaixo do cotovelo.
                elevation = math.radians(14.0 + 75.0 * p)
                forearm_elevation = elevation - math.radians(12.0)
                upper = V(.26, s * math.sin(elevation), -math.cos(elevation))
                forearm = V(.26, s * math.sin(forearm_elevation), -math.cos(forearm_elevation))
            elif kind in {"biceps-curl", "hammer-curl"}:
                upper = V(.02, s * .12, -.99)
                forearm = lerp(V(.54, s * .10, -.83), V(.34, -s * .12, .91), p)
            elif kind == "triceps-pushdown":
                upper = V(.02, s * .12, -.99)
                forearm = lerp(V(.45, s * .10, .88), V(.05, s * .08, -.99), p)
            elif kind == "lat-pulldown":
                shoulder = self.joint_transforms(root, world, local)[1][f"upperarm_{side}"]
                length = self.upper_length[side] + self.forearm_length[side]
                x, y, z = lerp(V(.20, .47, .85), V(.30, .47, .28), p)
                x += .05 * math.sin(math.pi * p)  # contorna a cabeça
                self._set_arm_to_target(
                    side, root, G, world, local,
                    shoulder + G @ (length * V(x, s * y, z)),
                    pole=V(-.25, s * .75, -.60),
                )
                continue
            elif kind in {"seated-row", "bent-row"}:
                upper = V(.05, s * .82, -.56)
                forearm = lerp(V(.92, -s * .10, -.28), V(-.92, -s * .12, -.28), p)
            elif kind == "romanian-deadlift":
                # Braços alongados com destravamento mínimo e constante do cotovelo.
                upper = V(.015, s * .10, -.994)
                forearm = V(.105, s * .09, -.989)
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

    @staticmethod
    def leg_extension_roller_center(joints, side):
        """Centro do rolete no lado anterior da tíbia, próximo ao tornozelo."""
        knee = np.asarray(joints[f"calf_{side}"], float)
        ankle = np.asarray(joints[f"foot_{side}"], float)
        shank = unit(ankle - knee)
        normal = unit(V(-shank[2], 0, shank[0]))
        # O rolete acompanha a tíbia: pequena distância proximal e afastamento
        # normal constante para manter o contato sem atravessar a perna.
        return ankle - shank * .105 + normal * .105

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

        if kind in {"bench", "incline-bench"}:
            if kind == "incline-bench":
                # O assento termina antes dos joelhos: apoia glúteos e quadril,
                # sem avançar por baixo das pernas nem esconder o contato dos pés com o piso.
                pad(V(.06, 0, .20), V(.30, .22, .055))
                # O encosto sobe na direção da cabeça: seu eixo acompanha o tronco
                # apoiado (30°), com a extremidade inferior encontrando o assento.
                pad(V(-.27, 0, .43), V(.45, .22, .055), rotation=rot(Y, INCLINE_BENCH_ANGLE))
                # Pés dianteiros do assento e dois montantes sob o encosto inclinado.
                rod(V(-.18, -.18, .05), V(-.18, -.18, .17), .035, (.13, .15, .18))
                rod(V(-.18, .18, .05), V(-.18, .18, .17), .035, (.13, .15, .18))
                rod(V(.30, -.18, .05), V(.30, -.18, .17), .035, (.13, .15, .18))
                rod(V(.30, .18, .05), V(.30, .18, .17), .035, (.13, .15, .18))
                rod(V(-.24, -.18, .06), V(.36, -.18, .06), .035, (.13, .15, .18))
                rod(V(-.24, .18, .06), V(.36, .18, .06), .035, (.13, .15, .18))
                rod(V(-.45, -.18, .06), V(-.45, -.18, .49), .035, (.13, .15, .18))
                rod(V(-.45, .18, .06), V(-.45, .18, .49), .035, (.13, .15, .18))
                rod(V(-.12, -.18, .06), V(-.12, -.18, .30), .035, (.13, .15, .18))
                rod(V(-.12, .18, .06), V(-.12, .18, .30), .035, (.13, .15, .18))
                # Travessas no piso mantêm a estrutura estável e fora da trajetória dos pés.
                rod(V(-.48, -.18, .06), V(.30, -.18, .06), .035, (.13, .15, .18))
                rod(V(-.48, .18, .06), V(.30, .18, .06), .035, (.13, .15, .18))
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

        elif kind == "fly":
            # Máquina peitoral sentada; assento e encosto acompanham a altura do usuário.
            pad(V(-.10, 0, .395), V(.29, .25, .055))
            pad(V(-.18, 0, .835), V(.05, .25, .39))
            for side in (-1, 1):
                rod(V(-.18, side * .18, .10), V(-.18, side * .18, .335), .035, (.13, .15, .18))
                rod(V(-.18, side * .18, .10), V(.20, side * .18, .10), .032, (.13, .15, .18))
                rod(V(-.45, side * .68, .08), V(-.45, side * .68, 1.68), .05, (.10, .12, .15))
                rod(V(-.45, side * .68, .08), V(.12, side * .68, .08), .04, (.13, .15, .18))
            rod(V(-.45, -.68, 1.68), V(-.45, .68, 1.68), .045, (.12, .14, .17))
            for side_name, side in (("l", 1), ("r", -1)):
                shoulder = joints[f"upperarm_{side_name}"]
                hand = joints[f"hand_{side_name}"]
                pivot = shoulder + V(-.12, 0, 0)
                lever_end = hand + V(-.12, 0, 0)
                rod(V(-.45, side * .68, 1.42), pivot + V(0, side * .22, 0), .04, (.15, .17, .20))
                rod(pivot - Z * .09, pivot + Z * .09, .055, (.17, .19, .22))
                rod(pivot, lever_end, .027, (.24, .27, .30))
                rod(lever_end, hand, .018, (.55, .58, .62))
                rod(hand - Z * .12, hand + Z * .12, .031, (.09, .11, .14))
                rod(hand + Z * .09, hand + Z * .125, .036, (.22, .24, .27))

        elif kind in BARBELLS:
            barbell(hand_mid)

        elif kind == "romanian-deadlift":
            # Um halter por mão; os cabos atravessam o centro das palmas.
            dumbbell(self.stiff_dumbbell_grip_center(joints, "l"))
            dumbbell(self.stiff_dumbbell_grip_center(joints, "r"))

        elif kind in DUMBBELLS:
            dumbbell(hand_l)
            dumbbell(hand_r)

        elif kind == "triceps-pushdown":
            pulley_tower()
            rod(V(.50, 0, 1.98), hand_mid, .007, (.62, .66, .70))
            cable_attachment(hand_mid, .44)

        elif kind == "lat-pulldown":
            white, black, steel = (.72, .74, .76), (.025, .028, .033), (.42, .45, .49)
            grip_l = self.stiff_dumbbell_grip_center(joints, "l")
            grip_r = self.stiff_dumbbell_grip_center(joints, "r")
            mid = (grip_l + grip_r) / 2
            half = float(grip_l[1] - grip_r[1]) / 2

            # Barra longa: centro reto e pontas anguladas passando pelas palmas
            points = [mid + V(0, y, z) for y, z in (
                (-half - .13, -.050), (-half + .15, .058),
                (half - .15, .058), (half + .13, -.050))]
            points[0:1] = [points[0], grip_r]
            points[-1:] = [grip_l, points[-1]]
            for a, b in zip(points, points[1:]):
                rod(a, b, .016, black)
            swivel = mid + V(0, 0, .058)

            # Torre, lança superior e polias
            top, mast = 1.68, .70
            for y in (-.21, .21):
                rod(V(mast, y, .05), V(mast, y, top), .035, white)
            rod(V(mast, -.21, top), V(mast, .21, top), .035, white)
            front = .20
            for y in (-.035, .035):
                rod(V(front - .06, y, top), V(mast + .06, y, top), .030, white)
            for x in (front, mast):
                rod(V(x, -.028, top), V(x, .028, top), .065, steel)

            # Correias: polia -> barra e polia -> pilha de pesos
            length = self.upper_length["l"] + self.forearm_length["l"]
            travel = p * (.85 - .28) * length
            stack = .52 + travel
            eye = swivel + V(0, 0, .09)
            rod(V(front, 0, top - .05), eye, .009, black)
            rod(eye, swivel, .022, steel)
            rod(V(front, 0, top + .06), V(mast, 0, top + .06), .009, black)
            rod(V(mast, 0, top), V(mast, 0, stack + .14), .009, black)

            # Guias, pilha móvel e placas em repouso
            for y in (-.10, .10):
                rod(V(mast, y, .08), V(mast, y, top), .012, steel)
            pad(V(mast, 0, stack), V(.07, .15, .12), black)
            pad(V(mast, 0, .22), V(.07, .15, .13), black)

            # Base, assento e tampa traseira
            rod(V(-.28, 0, .06), V(mast, 0, .06), .040, white)
            rod(V(mast, -.30, .06), V(mast, .30, .06), .040, white)
            rod(V(-.31, 0, .06), V(-.27, 0, .06), .052, black)
            rod(V(-.05, 0, .06), V(-.05, 0, .34), .038, white)
            pad(V(-.06, 0, .395), V(.20, .21, .055), black)

            # Rolo sobre as coxas, preso à torre por braços brancos curvos
            knee = (joints["calf_l"] + joints["calf_r"]) / 2
            roll = V(float(knee[0]) - .11, 0, float(knee[2]) + .115)
            rod(roll - Y * .25, roll + Y * .25, .050, black)
            for side in (-1, 1):
                end = roll + Y * side * .27
                bend = V(float(knee[0]) + .12, side * .31, roll[2])
                rod(end - Y * side * .03, end, .026, white)
                rod(end, bend, .026, white)
                rod(bend, V(mast, side * .21, roll[2]), .026, white)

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
            hip_mid = (joints["thigh_l"] + joints["thigh_r"]) / 2.0
            push_dir, toe_axis, sole_mid, plate_center, plate_rotation = self.leg_press_contact_geometry(joints, G)
            seat_center = hip_mid + V(-.02, 0.0, -.17)
            back_center = hip_mid + G @ V(-.16, 0.0, .24)
            pad(seat_center, V(.24, .34, .055), (.045, .052, .061))
            pad(back_center, V(.065, .34, .34), (.045, .052, .061), rotation=G)
            rail_start = hip_mid + push_dir * .43
            rail_end = hip_mid + push_dir * 1.16
            for side in (-1, 1):
                sign = float(side)
                lateral = Y * (sign * .52)
                rod(rail_start + lateral, rail_end + lateral, .032, (.10, .12, .15))
                floor_start = V(rail_start[0] - .04, sign * .52, .07)
                floor_end = V(rail_end[0] + .04, sign * .52, .07)
                rod(floor_start, rail_start + lateral, .035, (.12, .14, .17))
                rod(floor_end, rail_end + lateral, .035, (.12, .14, .17))
                rod(floor_start, floor_end, .035, (.10, .12, .15))
            rod(rail_start - Y * .52, rail_start + Y * .52, .035, (.13, .15, .18))
            rod(rail_end - Y * .52, rail_end + Y * .52, .035, (.13, .15, .18))
            pad(plate_center, V(.34, .43, .05), (.07, .08, .10), rotation=plate_rotation)
            for side in (-1, 1):
                sign = float(side)
                rod(
                    plate_center - push_dir * .12 + Y * sign * .37,
                    plate_center - push_dir * .12 + Y * sign * .52,
                    .035, (.14, .16, .19),
                )
            for side in ("l", "r"):
                handle_start, handle_end = self.leg_press_handle_geometry(joints, G, side)
                rod(handle_start, handle_end, .025, (.72, .75, .79))
                sign = 1.0 if side == "l" else -1.0
                # Os suportes ficam junto ao assento/quadril, não atrás da cabeça.
                mount = hip_mid + G @ V(-.13, sign * .45, -.17)
                rod(mount, joints[f"hand_{side}"], .026, (.10, .12, .15))

        elif kind == "leg-extension":
            # Assento e encosto preservam o apoio sentado, com a máquina à frente.
            pad(V(-.04, 0, .48), V(.30, .31, .06))
            pad(V(-.27, 0, .77), V(.065, .31, .30))
            for side in (-1, 1):
                rod(V(-.10, side * .27, .08), V(-.10, side * .27, .45), .04, (.10, .12, .15))
                rod(V(.13, side * .27, .08), V(.13, side * .27, .45), .04, (.10, .12, .15))
                rod(V(-.42, side * .31, .09), V(.20, side * .31, .09), .035, (.10, .12, .15))

            knee_mid = (joints["calf_l"] + joints["calf_r"]) / 2
            roller_l = self.leg_extension_roller_center(joints, "l")
            roller_r = self.leg_extension_roller_center(joints, "r")
            roller_mid = (roller_l + roller_r) / 2

            # O eixo de rotação coincide com os joelhos; os braços laterais
            # giram junto do rolete, sem alterar a posição das coxas.
            rod(knee_mid - Y * .36, knee_mid + Y * .36, .035, (.15, .17, .20))
            for side, roller in (("l", roller_l), ("r", roller_r)):
                sign = 1 if side == "l" else -1
                knee = joints[f"calf_{side}"]
                pivot_outer = V(knee[0], sign * .36, knee[2])
                roller_outer = V(roller[0], sign * .36, roller[2])
                rod(pivot_outer, roller_outer, .028, (.24, .27, .31))
                rod(pivot_outer - Y * .035, pivot_outer + Y * .035, .052, (.10, .12, .15))

                # Pegadores laterais ancorados no centro das mãos fechadas.
                hand = joints[f"hand_{side}"]
                rod(hand - X * .075, hand + X * .075, .022, (.16, .18, .21))
                mount = V(hand[0], sign * .38, .10)
                rod(mount, hand, .026, (.10, .12, .15))

            # Um único rolete transversal mantém o mesmo ponto de contato nas
            # duas pernas durante toda a extensão e o retorno controlado.
            rod(roller_mid - Y * .35, roller_mid + Y * .35, .072, (.12, .14, .17))

        elif kind == "leg-curl":
            knee_mid = (joints["calf_l"] + joints["calf_r"]) / 2
            shoulder_mid = (joints["upperarm_l"] + joints["upperarm_r"]) / 2
            hip_mid = (joints["thigh_l"] + joints["thigh_r"]) / 2
            grip_centers = self.leg_curl_grip_centers(joints, G)
            roller_centers = self.leg_curl_roller_centers(joints)
            roller = (roller_centers["l"] + roller_centers["r"]) / 2
            bed_min = min(float(knee_mid[0]) - .08, float(hip_mid[0]) - .14)
            bed_max = float(shoulder_mid[0]) + .18
            if bed_max - bed_min < .90: bed_max = bed_min + .90
            bed_center = (bed_min + bed_max) / 2
            pad(V(bed_center, 0, .20), V((bed_max - bed_min) / 2, .31, .06), (.055, .062, .072))
            rail_y = .39
            for side_sign in (-1, 1):
                y = side_sign * rail_y
                rod(V(bed_min - .18, y, .075), V(bed_max + .16, y, .075), .035, (.10, .12, .15))
                for x in (bed_min - .12, bed_max + .10):
                    rod(V(x, y, .075), V(x, y, .145), .032, (.12, .14, .17))
            rod(V(bed_min - .18, -rail_y, .075), V(bed_min - .18, rail_y, .075), .032)
            rod(V(bed_max + .16, -rail_y, .075), V(bed_max + .16, rail_y, .075), .032)
            for side in ("l", "r"):
                sign = 1 if side == "l" else -1
                grip = grip_centers[side]
                rod(grip - Y * .075, grip + Y * .075, .027, (.20, .22, .25))
                rod(grip - Y * .092, grip - Y * .078, .034, (.36, .38, .40))
                rod(grip + Y * .078, grip + Y * .092, .034, (.36, .38, .40))
                support_anchor = V(grip[0] + .04, sign * rail_y, .10)
                rod(support_anchor, grip + Y * sign * .075, .026, (.10, .12, .15))
            outer_y = max(abs(float(joints["calf_l"][1])), abs(float(joints["calf_r"][1]))) + LEG_CURL_PIVOT_LATERAL_OFFSET
            rod(roller - Y * outer_y, roller + Y * outer_y, .018, (.62, .66, .70))
            rod(roller - Y * .36, roller + Y * .36, LEG_CURL_ROLLER_RADIUS, (.12, .14, .17))
            for side in ("l", "r"):
                sign = 1 if side == "l" else -1
                knee = joints[f"calf_{side}"]
                pivot = knee + Y * sign * LEG_CURL_PIVOT_LATERAL_OFFSET
                lever_end = roller + Y * sign * outer_y
                rod(pivot - Y * .030, pivot + Y * .030, .052, (.22, .24, .27))
                rod(pivot, lever_end, .027, (.13, .15, .18))
            stack_x, stack_y = bed_min - .28, -rail_y - .18
            stack_bottom, stack_top = .08, 1.18
            for y in (stack_y - .11, stack_y + .11):
                rod(V(stack_x, y, stack_bottom), V(stack_x, y, stack_top), .026, (.14, .16, .19))
            rod(V(stack_x, stack_y - .14, stack_top), V(stack_x, stack_y + .14, stack_top), .032, (.20, .22, .25))
            pad(V(stack_x, stack_y, .43), V(.105, .13, .30), (.075, .085, .10))
            pulley = V(stack_x, stack_y, stack_top)
            cable_end = roller + V(-.05, -outer_y, .02)
            rod(pulley, cable_end, .006, (.58, .62, .66))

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
        root,world,local,G=self.pose(slug,p,cycle)
        vertices,normals,joints=self.body.pose(root,world,local)
        assert np.isfinite(vertices).all(), f"{slug}: vertices invalid"
        assert np.isfinite(normals).all(), f"{slug}: normals invalid"
        assert len(vertices)==len(self.body.v)
        for side in ("l","r"):
            assert abs(np.linalg.norm(joints[f"calf_{side}"]-joints[f"thigh_{side}"])-self.thigh_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"foot_{side}"]-joints[f"calf_{side}"])-self.shank_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"lowerarm_{side}"]-joints[f"upperarm_{side}"])-self.upper_length[side]) < 2e-4
            assert abs(np.linalg.norm(joints[f"hand_{side}"]-joints[f"lowerarm_{side}"])-self.forearm_length[side]) < 2e-4
            if slug == "stiff":
                hip = joints[f"thigh_{side}"]
                knee = joints[f"calf_{side}"]
                ankle = joints[f"foot_{side}"]
                toe = joints[f"ball_{side}"]
                thigh_axis = unit(knee - hip)
                shin_axis = unit(ankle - knee)
                knee_angle = math.degrees(math.acos(float(np.clip(
                    np.dot(-thigh_axis, shin_axis), -1.0, 1.0
                ))))
                assert 150.0 <= knee_angle <= 180.0, (
                    f"{slug}: {side} knee flexion {180.0-knee_angle:.1f}° is outside the controlled hinge range"
                )
                assert -.05 <= float(ankle[2]) <= .12 and -.05 <= float(toe[2]) <= .12, (
                    f"{slug}: {side} foot is not grounded (ankle={ankle[2]:.3f}, toe={toe[2]:.3f})"
                )
                elbow_upper = unit(joints[f"lowerarm_{side}"] - joints[f"upperarm_{side}"])
                elbow_forearm = unit(joints[f"hand_{side}"] - joints[f"lowerarm_{side}"])
                elbow_angle = math.degrees(math.acos(float(np.clip(
                    np.dot(-elbow_upper, elbow_forearm), -1.0, 1.0
                ))))
                assert 165.0 <= elbow_angle <= 180.0, (
                    f"{slug}: {side} elbow angle {elbow_angle:.1f}°; keep arms long with a soft lock"
                )
                grip = self.stiff_dumbbell_grip_center(joints, side)
                expected_grip = joints[f"hand_{side}"] + (
                    joints[f"middle_01_{side}"] - joints[f"hand_{side}"]
                ) * .5
                assert np.allclose(grip, expected_grip, atol=1e-8), (
                    f"{slug}: {side} dumbbell handle lost its palm anchor"
                )

            if slug == "elevacao-lateral":
                upper = unit(joints[f"lowerarm_{side}"] - joints[f"upperarm_{side}"])
                forearm = unit(joints[f"hand_{side}"] - joints[f"lowerarm_{side}"])
                elbow_angle = math.degrees(math.acos(float(np.clip(np.dot(-upper, forearm), -1, 1))))
                assert 164 <= elbow_angle <= 172, (
                    f"{slug}: {side} elbow angle {elbow_angle:.1f}°; maintain a soft, stable bend"
                )
                hand = joints[f"hand_{side}"]
                thigh = joints[f"thigh_{side}"]
                assert abs(float(hand[1])) > abs(float(thigh[1])) + .10, (
                    f"{slug}: {side} hand is too close to the thigh/body at p={p:.3f}"
                )
                if p >= .99:
                    shoulder = joints[f"upperarm_{side}"]
                    elbow = joints[f"lowerarm_{side}"]
                    wrist = joints[f"hand_{side}"]
                    assert abs(float(elbow[2] - shoulder[2])) <= .025, (
                        f"{slug}: {side} elbow did not reach shoulder height"
                    )
                    assert -.09 <= float(wrist[2] - elbow[2]) <= -.02, (
                        f"{slug}: {side} wrist should finish slightly below the elbow"
                    )
            if slug == "crucifixo":
                shoulder = joints[f"upperarm_{side}"]
                elbow = joints[f"lowerarm_{side}"]
                hand = joints[f"hand_{side}"]
                wrist_radius = float(np.linalg.norm(hand - shoulder))
                expected_radius = .996 * (self.upper_length[side] + self.forearm_length[side])
                assert abs(wrist_radius - expected_radius) < 2e-3, (
                    f"{slug}: {side} hand left its machine-arm arc at p={p:.3f}"
                )
                upper = unit(elbow - shoulder)
                forearm = unit(hand - elbow)
                elbow_angle = math.degrees(math.acos(float(np.clip(np.dot(-upper, forearm), -1, 1))))
                assert 165 <= elbow_angle <= 175, (
                    f"{slug}: {side} elbow angle {elbow_angle:.1f}° outside 165°–175°"
                )
                thigh = unit(joints[f"calf_{side}"] - joints[f"thigh_{side}"])
                shank = unit(joints[f"foot_{side}"] - joints[f"calf_{side}"])
                knee_angle = math.degrees(math.acos(float(np.clip(np.dot(-thigh, shank), -1, 1))))
                assert 90 <= knee_angle <= 115, (
                    f"{slug}: {side} seated knee angle {knee_angle:.1f}° outside 90°–115°"
                )
                ankle_height = float(joints[f"foot_{side}"][2])
                toe_height = float(joints[f"ball_{side}"][2])
                foot_axis = unit(joints[f"ball_{side}"] - joints[f"foot_{side}"])
                assert abs(float(foot_axis[2])) <= .20, (
                    f"{slug}: {side} foot is not close to horizontal"
                )
                assert 0.0 <= ankle_height <= .18, (
                    f"{slug}: {side} ankle is not near floor ({ankle_height:.3f} m)"
                )
                assert -.015 <= toe_height <= .025, (
                    f"{slug}: {side} toe is not near floor ({toe_height:.3f} m)"
                )
            if slug == "supino-inclinado":
                upper = unit(joints[f"lowerarm_{side}"] - joints[f"upperarm_{side}"])
                forearm = unit(joints[f"hand_{side}"] - joints[f"lowerarm_{side}"])
                elbow_angle = math.degrees(math.acos(float(np.clip(np.dot(-upper, forearm), -1, 1))))
                if p <= 1e-6:
                    assert 158 <= elbow_angle <= 174, (
                        f"{slug}: {side} top elbow angle {elbow_angle:.1f}°; keep a soft lockout"
                    )
                elif p >= 1.0 - 1e-6:
                    assert 88 <= elbow_angle <= 105, (
                        f"{slug}: {side} bottom elbow angle {elbow_angle:.1f}°; lower beside the upper chest"
                    )

                hip = joints[f"thigh_{side}"]
                knee = joints[f"calf_{side}"]
                ankle = joints[f"foot_{side}"]
                toe = joints[f"ball_{side}"]
                thigh_axis = unit(knee - hip)
                shin_axis = unit(ankle - knee)
                knee_angle = math.degrees(math.acos(float(np.clip(np.dot(-thigh_axis, shin_axis), -1, 1))))
                assert 86 <= knee_angle <= 96, (
                    f"{slug}: {side} knee angle {knee_angle:.1f}°; feet must stay planted with knees flexed"
                )
                assert abs(float(thigh_axis[2])) <= .10, (
                    f"{slug}: {side} thigh is not close to horizontal"
                )
                assert abs(float(shin_axis[0])) <= .12 and float(shin_axis[2]) <= -.97, (
                    f"{slug}: {side} lower leg must descend almost vertically to the floor"
                )
                foot_axis = unit(toe - ankle)
                assert float(foot_axis[0]) >= .93 and abs(float(foot_axis[2])) <= .12, (
                    f"{slug}: {side} foot must point forward with its sole close to horizontal"
                )
                assert -.045 <= float(ankle[2]) <= .09, (
                    f"{slug}: {side} ankle is not grounded (z={ankle[2]:.3f})"
                )
                assert -.045 <= float(toe[2]) <= .09, (
                    f"{slug}: {side} forefoot is not grounded (z={toe[2]:.3f})"
                )
                assert float(knee[0] - hip[0]) >= .34, (
                    f"{slug}: {side} knee is not positioned forward of the hip"
                )
                assert abs(float(knee[1] - hip[1])) <= .16, (
                    f"{slug}: {side} knee has collapsed inward/outward"
                )
        if slug == "leg-press":
            push_dir, toe_axis, sole_mid, plate_center, _ = self.leg_press_contact_geometry(joints, G)
            plate_face = plate_center - push_dir * .05
            assert np.linalg.norm(plate_face - sole_mid) < 1e-6
            expected_angle = 95.0 + 75.0 * float(p)
            for side in ("l", "r"):
                hip, knee = joints[f"thigh_{side}"], joints[f"calf_{side}"]
                ankle, toe = joints[f"foot_{side}"], joints[f"ball_{side}"]
                knee_angle = math.degrees(math.acos(float(np.clip(
                    np.dot(unit(hip - knee), unit(ankle - knee)), -1.0, 1.0
                ))))
                assert abs(knee_angle - expected_angle) < .2
                foot_axis = unit(toe - ankle)
                assert float(np.dot(foot_axis, toe_axis)) > .995
                assert abs(float(np.dot(foot_axis, push_dir))) < .015
                side_sole = (ankle + toe) / 2.0
                contact_gap = abs(float(np.dot(side_sole - plate_face, push_dir)))
                assert contact_gap < .012, (
                    f"leg-press: {side} foot contact gap {contact_gap:.3f} m"
                )
                handle_start, handle_end = self.leg_press_handle_geometry(joints, G, side)
                handle_mid = (handle_start + handle_end) / 2.0
                assert np.linalg.norm(handle_mid - joints[f"hand_{side}"]) < 1e-8

                shoulder = joints[f"upperarm_{side}"]
                elbow = joints[f"lowerarm_{side}"]
                wrist = joints[f"hand_{side}"]
                upper_axis = unit(elbow - shoulder)
                forearm_axis = unit(wrist - elbow)
                elbow_angle = math.degrees(math.acos(float(np.clip(
                    np.dot(-upper_axis, forearm_axis), -1.0, 1.0
                ))))
                assert 100.0 <= elbow_angle <= 120.0, (
                    f"leg-press: {side} elbow angle {elbow_angle:.1f}°; hands must grip beside the hips"
                )
                hip_mid = (joints["thigh_l"] + joints["thigh_r"]) / 2.0
                hand_offset = wrist - hip_mid
                lateral_offset = abs(float(np.dot(hand_offset, unit(G @ Y))))
                vertical_offset = abs(float(np.dot(hand_offset, unit(G @ Z))))
                assert .12 <= lateral_offset <= .48, (
                    f"leg-press: {side} hand is not beside the hip ({lateral_offset:.3f} m)"
                )
                assert vertical_offset <= .28, (
                    f"leg-press: {side} hand is too far above/below the hip ({vertical_offset:.3f} m)"
                )
            assert abs(float(joints["ball_l"][1] - joints["ball_r"][1])) > .15

        if slug == "puxada-alta":
            left, right = joints["hand_l"], joints["hand_r"]
            assert abs(float(left[2] - right[2])) < .02 and abs(float(left[0] - right[0])) < .02, "barra torta"
            assert abs(float(left[1] + right[1])) < .02, "pegada assimétrica"

        if slug == "crucifixo":
            hand_gap = float(np.linalg.norm(joints["hand_l"] - joints["hand_r"]))
            assert hand_gap >= .16, f"{slug}: the two machine handles overlap ({hand_gap:.3f} m)"

        if slug == "cadeira-extensora":
            for side in ("l", "r"):
                hip = joints[f"thigh_{side}"]
                knee = joints[f"calf_{side}"]
                ankle = joints[f"foot_{side}"]
                thigh_direction = unit(knee - hip)
                shank_direction = unit(ankle - knee)
                knee_flexion = math.degrees(math.acos(float(np.clip(
                    np.dot(thigh_direction, shank_direction), -1.0, 1.0
                ))))
                thigh_slope = abs(math.degrees(math.atan2(
                    thigh_direction[2], thigh_direction[0]
                )))
                assert thigh_slope <= 8.0, (
                    f"{slug}: {side} thigh is not near-horizontal ({thigh_slope:.1f}°)"
                )
                assert knee[2] > .58, f"{slug}: {side} knee dropped below the seat support"
                assert ankle[2] > .08, f"{slug}: {side} ankle is too close to the floor"
                if p == 0:
                    assert 70.0 <= knee_flexion <= 82.0, (
                        f"{slug}: {side} starting knee flexion {knee_flexion:.1f}°"
                    )
                elif p == 1:
                    assert 5.0 <= knee_flexion <= 12.0, (
                        f"{slug}: {side} terminal knee flexion {knee_flexion:.1f}°"
                    )
                roller = self.leg_extension_roller_center(joints, side)
                contact_offset = roller - (ankle - shank_direction * .105)
                assert abs(np.linalg.norm(contact_offset) - .105) < 1e-6
                assert abs(float(np.dot(contact_offset, shank_direction))) < 1e-6

        if slug == "mesa-flexora":
            base_root, base_world, base_local, _ = self.pose(slug, 0.0, cycle)
            _, _, base_joints = self.body.pose(base_root, base_world, base_local)
            roller_centers = self.leg_curl_roller_centers(joints)
            roller_mid = (roller_centers["l"] + roller_centers["r"]) / 2
            for side in ("l", "r"):
                sign = 1 if side == "l" else -1
                knee, ankle = joints[f"calf_{side}"], joints[f"foot_{side}"]
                base_knee, base_ankle = base_joints[f"calf_{side}"], base_joints[f"foot_{side}"]
                assert np.linalg.norm(knee - base_knee) < 2e-5
                assert np.linalg.norm(joints[f"hand_{side}"] - base_joints[f"hand_{side}"]) < 2e-5
                shank = unit(ankle - knee)
                posterior = unit(np.cross(Y, shank))
                assert abs(np.linalg.norm(roller_centers[side] - ankle) - LEG_CURL_CONTACT_OFFSET) < 1e-6
                assert abs(float(np.dot(posterior, shank))) < 1e-6
                thigh_axis = unit(knee - joints[f"thigh_{side}"])
                knee_angle = math.degrees(math.acos(float(np.clip(np.dot(-thigh_axis, shank), -1, 1))))
                expected_angle = 180.0 - math.degrees(LEG_CURL_MAX_FLEXION * p)
                assert abs(knee_angle - expected_angle) < 1.5, f"{slug}: {side} knee angle {knee_angle:.1f}°"
                assert float(ankle[2]) > .10 and float(base_ankle[2]) > .10
                pivot = knee + Y * sign * LEG_CURL_PIVOT_LATERAL_OFFSET
                outer_y = abs(float(knee[1])) + LEG_CURL_PIVOT_LATERAL_OFFSET
                lever_end = roller_mid + Y * sign * outer_y
                lever_length = float(np.linalg.norm(lever_end - pivot))
                expected_lever = math.hypot(self.shank_length[side], LEG_CURL_CONTACT_OFFSET)
                assert abs(lever_length - expected_lever) < .02
                elbow_upper = unit(joints[f"lowerarm_{side}"] - joints[f"upperarm_{side}"])
                elbow_forearm = unit(joints[f"hand_{side}"] - joints[f"lowerarm_{side}"])
                elbow_angle = math.degrees(math.acos(float(np.clip(np.dot(-elbow_upper, elbow_forearm), -1, 1))))
                assert 135 <= elbow_angle <= 158
            if p >= .99:
                for side in ("l", "r"):
                    assert joints[f"foot_{side}"][2] - base_joints[f"foot_{side}"][2] > .30
        return joints

    def check_sequence(self, slug):
        if slug == "stiff":
            progress_values = tuple(float(value) for value in np.linspace(0.0, 1.0, 21))
        elif slug == "leg-press":
            progress_values = tuple(float(value) for value in np.linspace(0.0, 1.0, 13))
        elif slug in {"elevacao-lateral", "crucifixo"}:
            progress_values = tuple(float(value) for value in np.linspace(0.0, 1.0, 17))
        else:
            progress_values = (0.0, 0.25, 0.5, 0.75, 1.0)
        poses = {p: self.check_pose(slug, p, 0.0) for p in progress_values}
        if slug in {"elevacao-lateral", "crucifixo"}:
            neutral = poses[progress_values[0]]
            for side in ("l", "r"):
                for p in progress_values:
                    assert np.allclose(
                        poses[p][f"foot_{side}"],
                        neutral[f"foot_{side}"],
                        atol=1e-5,
                    ), f"{slug}: {side} foot moved during an upper-body-only exercise"
            if slug == "crucifixo":
                hand_gaps = [
                    float(np.linalg.norm(poses[p]["hand_l"] - poses[p]["hand_r"]))
                    for p in progress_values
                ]
                assert all(b < a for a, b in zip(hand_gaps, hand_gaps[1:])), (
                    f"{slug}: handle separation must decrease continuously during adduction"
                )
        elif slug == "stiff":
            neutral = poses[progress_values[0]]
            for side in ("l", "r"):
                for p in progress_values:
                    assert np.allclose(
                        poses[p][f"foot_{side}"], neutral[f"foot_{side}"], atol=2e-4
                    ), f"{slug}: {side} ankle moved during the hip hinge"
                    assert np.allclose(
                        poses[p][f"ball_{side}"], neutral[f"ball_{side}"], atol=2e-4
                    ), f"{slug}: {side} toe lost floor contact"
            for p in progress_values:
                _, world, _, _ = self.pose(slug, p, 0.0)
                spine_rotation = world.get("spine_01", world["pelvis"])
                measured = math.atan2(spine_rotation[0, 2], spine_rotation[2, 2])
                assert abs(measured - .82 * p) < 1e-6, (
                    f"{slug}: trunk hinge interpolation is discontinuous at p={p:.3f}"
                )
            assert "romanian-deadlift" in DUMBBELLS and "romanian-deadlift" not in BARBELLS, (
                f"{slug}: equipment must remain one dumbbell per hand"
            )
        elif slug == "leg-press":
            for side in ("l", "r"):
                angles = []
                for p in progress_values:
                    hip, knee = poses[p][f"thigh_{side}"], poses[p][f"calf_{side}"]
                    ankle = poses[p][f"foot_{side}"]
                    angles.append(math.degrees(math.acos(float(np.clip(
                        np.dot(unit(hip - knee), unit(ankle - knee)), -1.0, 1.0
                    )))))
                assert all(b > a for a, b in zip(angles, angles[1:])), (
                    f"leg-press: {side} knee must extend continuously during concentric push"
                )
            first = self.pose(slug, 0.0, 0.0)
            last = self.pose(slug, 1.0, 0.0)
            _, _, first_joints = self.body.pose(first[0], first[1], first[2])
            _, _, last_joints = self.body.pose(last[0], last[1], last[2])
            push = self.leg_press_contact_geometry(first_joints, first[3])[0]
            first_plate = self.leg_press_contact_geometry(first_joints, first[3])[3]
            last_plate = self.leg_press_contact_geometry(last_joints, last[3])[3]
            assert float(np.dot(last_plate - first_plate, push)) > .12
            for side in ("l", "r"):
                start_hand = poses[progress_values[0]][f"hand_{side}"]
                for p in progress_values:
                    assert np.allclose(poses[p][f"hand_{side}"], start_hand, atol=1e-5), (
                        f"leg-press: {side} hand must remain fixed on the handle"
                    )
        elif slug == "cadeira-extensora":
            for side in ("l", "r"):
                knee_positions = [poses[p][f"calf_{side}"] for p in progress_values]
                ankle_positions = [poses[p][f"foot_{side}"] for p in progress_values]
                assert max(
                    np.linalg.norm(position - knee_positions[0]) for position in knee_positions
                ) < 1e-5, f"{slug}: {side} knee pivot drifted during the repetition"
                assert np.linalg.norm(ankle_positions[-1] - ankle_positions[0]) > .20, (
                    f"{slug}: {side} ankle travel is too small"
                )
                lever_lengths = [
                    np.linalg.norm(self.leg_extension_roller_center(poses[p], side) - poses[p][f"calf_{side}"])
                    for p in progress_values
                ]
                assert max(lever_lengths) - min(lever_lengths) < 1e-5, (
                    f"{slug}: {side} machine lever length changed during interpolation"
                )
        return poses

    def studio_for(self, kind):
        if kind == "leg-press":
            return Studio(azimuth=110, elevation=8, target=(0, 0, .92), height=2.18, dist=6.0)
        if kind == "romanian-deadlift":
            # Perfil lateral ligeiramente oblíquo: prioriza quadril, coluna,
            # joelhos, pés e trajetória dos dois halteres no plano sagital.
            return Studio(azimuth=-72, elevation=9, target=(0,0,.90), height=2.04, dist=6.0)
        if kind == "fly":
            return Studio(azimuth=0, elevation=9, target=(0,0,.595), height=2.05, dist=6.0)
        if kind == "leg-curl":
            return Studio(azimuth=-38, elevation=13, target=(0,0,.48), height=2.08, dist=6.0)
        if kind == "incline-bench":
            # Ângulo lateral-frontal baixo o bastante para mostrar o banco,
            # joelhos e solas apoiadas, sem esconder a trajetória dos halteres.
            return Studio(azimuth=-28, elevation=11, target=(0,0,.45), height=2.18, dist=6.0)
        if kind in HORIZONTAL_SUPINE or kind in INCLINED_SUPINE or kind in HORIZONTAL_PRONE:
            return Studio(azimuth=-36, elevation=7, target=(0,0,.10), height=2.0, dist=6.0)
        if kind == "leg-extension":
            # Perfil aberto, com margem adicional para os pés no ponto de extensão.
            return Studio(azimuth=-68, elevation=8, target=(0,0,.72), height=2.15, dist=6.3)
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
        for i in range(216 if slug == "puxada-alta" else TOTAL_FRAMES):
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
    if len(sys.argv)==3 and sys.argv[1]=="--check-one":
        slug = sys.argv[2]
        if slug not in EXERCISES:
            raise SystemExit("Unknown exercise slug: " + slug)
        renderer.check_sequence(slug)
        print(f"Validated {slug}: articulated lengths, joint path and equipment contact anchors.")
        return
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
            for p,cycle in ((0,0),(.5,0),(1,0),(.0,math.pi/2)):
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
    if slug in {"crucifixo", "stiff"}:
        samples = np.linspace(0, 1, 21)
    elif slug == "mesa-flexora":
        samples = np.linspace(0, 1, 17)
    else:
        samples = (0, .5, 1)
    for p in samples:
        renderer.check_pose(slug, float(p), 0)
    renderer.generate(slug)


if __name__=="__main__":
    main()
