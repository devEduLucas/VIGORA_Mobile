"""Renderiza as demonstrações do catálogo VIGORA com o mesmo personagem 3D do agachamento.
Uso: python scripts/render_exercise_catalog.py <exercise-slug>
Saída: assets/exercises/<exercise-slug>.mp4
"""
from __future__ import annotations

import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Reutiliza a malha, materiais, iluminação, câmeras, buffers e cilindros do renderizador aprovado.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import render_squat as base  # noqa: E402

FPS = 60
SIZE = 1080
DURATION = 6.2
TOTAL_FRAMES = round(FPS * DURATION)
V = base.V
Y = base.Y
unit = base.unit
GRAY = base.GRAY
DARK = base.DARK
SKIN = base.SKIN
RED = base.RED
SECONDARY = (0.91, 0.39, 0.45)
SHORTS = base.SHORTS
STEEL = (0.72, 0.76, 0.82)
BLACK_STEEL = (0.19, 0.24, 0.22)
BG = base.BG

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

HORIZONTAL_SUPINE = {"bench", "incline-bench", "fly", "leg-press"}
HORIZONTAL_PRONE = {"leg-curl"}
SEATED = {"lat-pulldown", "seated-row", "leg-extension", "abdominal-machine", "stationary-bike"}
DUMBBELL_MOVEMENTS = {"fly", "shoulder-press", "lateral-raise", "biceps-curl", "hammer-curl"}
BARBELL_MOVEMENTS = {"bench", "incline-bench", "bent-row", "romanian-deadlift", "shoulder-press"}

# Main and secondary muscle emphasis is reflected on the same anatomical character.
MUSCLE_PROFILE = {
    "bench": {"pec": 2, "delt": 1, "triceps": 1},
    "incline-bench": {"pec": 2, "delt": 1, "triceps": 1},
    "fly": {"pec": 2, "delt": 1},
    "shoulder-press": {"delt": 2, "triceps": 1},
    "lateral-raise": {"delt": 2},
    "triceps-pushdown": {"triceps": 2},
    "lat-pulldown": {"lats": 2, "biceps": 1},
    "seated-row": {"lats": 2, "biceps": 1},
    "bent-row": {"lats": 2, "biceps": 1, "hams": 1},
    "biceps-curl": {"biceps": 2},
    "hammer-curl": {"biceps": 2, "forearms": 1},
    "leg-press": {"quads": 2, "glutes": 1},
    "leg-extension": {"quads": 2},
    "leg-curl": {"hams": 2},
    "romanian-deadlift": {"hams": 2, "glutes": 1, "back": 1},
    "calf-raise": {"calves": 2},
    "abdominal-machine": {"abs": 2},
    "treadmill-run": {"quads": 1, "glutes": 1, "calves": 1},
    "stationary-bike": {"quads": 2, "glutes": 1},
}

def rot_y(angle: float) -> np.ndarray:
    c, s = math.cos(angle), math.sin(angle)
    return np.array([[c, 0.0, s], [0.0, 1.0, 0.0], [-s, 0.0, c]], dtype=float)


def ease(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (6 * t - 15) + 10)


def movement_progress(frame: int, kind: str) -> tuple[float, float]:
    """Retorna amplitude e fase contínua; mantém a cadência do agachamento."""
    seconds = frame / FPS
    if kind in {"treadmill-run", "stationary-bike"}:
        cycle = (seconds / DURATION) * (2 * math.pi * 2)
        return 0.5 + 0.5 * math.sin(cycle), cycle
    if seconds < 0.5:
        return 0.0, 0.0
    if seconds < 3.5:
        return ease((seconds - 0.5) / 3.0), 0.0
    if seconds < 3.7:
        return 1.0, 0.0
    if seconds < 5.7:
        return 1.0 - ease((seconds - 3.7) / 2.0), 0.0
    return 0.0, 0.0


def transform_for(kind: str) -> tuple[np.ndarray, np.ndarray]:
    if kind in HORIZONTAL_SUPINE:
        return rot_y(-math.pi / 2), V(0.86, 0.0, 0.37)
    if kind in HORIZONTAL_PRONE:
        return rot_y(math.pi / 2), V(0.00, 0.0, 0.64)
    return np.eye(3), V(0.0, 0.0, 0.0)


def scene(kind: str, p: float, cycle: float = 0.0):
    """Cria a mesma figura 3D articulada em uma pose específica do exercício."""
    global_rotation, offset = transform_for(kind)
    profile = MUSCLE_PROFILE[kind]
    primitives = []
    equipment = []

    def world(point):
        return global_rotation @ np.asarray(point, dtype=float) + offset

    def world_basis(rows):
        return np.asarray(rows, dtype=float) @ global_rotation.T

    def cap(a, b, r1, r2, color=GRAY):
        primitives.append(("c", world(a), world(b), r1, r2, color))

    def ell(center, radii, color=GRAY, basis=None):
        if basis is None:
            basis = np.eye(3)
        primitives.append(("e", world(center), V(*radii), world_basis(basis), color))

    def line(a, b, radius=0.018, color=STEEL):
        equipment.append((world(a), world(b), radius, color))

    def world_line(a, b, radius=0.018, color=STEEL):
        equipment.append((np.asarray(a, float), np.asarray(b, float), radius, color))

    # Anatomical trunk. The silhouette, proportions and materials are kept consistent
    # with the approved squat character.
    hip_height = 0.72 if kind in SEATED else 0.95
    torso_angle = 0.0
    if kind in {"bent-row", "romanian-deadlift"}:
        torso_angle = (0.55 if kind == "bent-row" else 0.48) * p
    if kind == "abdominal-machine":
        torso_angle = 0.42 * p
    if kind == "treadmill-run":
        torso_angle = 0.05 + 0.025 * math.sin(cycle)
    if kind == "stationary-bike":
        torso_angle = 0.24

    u = V(math.sin(torso_angle), 0.0, math.cos(torso_angle))
    f = V(math.cos(torso_angle), 0.0, -math.sin(torso_angle))
    root = V(0.0, 0.0, hip_height)

    def T(up: float, forward: float = 0.0, lateral: float = 0.0):
        return root + u * up + f * forward + V(0.0, lateral, 0.0)

    trunk_basis = np.array([f, Y, u])
    # Pelvis, abdominal wall, rib cage, spinal line and neck.
    ell(T(0.02), (0.095, 0.14, 0.09), GRAY, trunk_basis)
    # Short preto consistente em todas as demonstrações, inclusive nas poses sentadas.
    ell(T(-0.04, -0.012), (0.14, 0.17, 0.125), SHORTS, trunk_basis)
    for side in (-1, 1):
        cap(T(-0.035, -0.015, side * 0.075), T(-0.145, -0.015, side * 0.075), 0.092, 0.076, SHORTS)
    cap(T(0.04), T(0.25, 0.008), 0.108, 0.105)
    ell(T(0.34, 0.005), (0.105, 0.165, 0.15), GRAY, trunk_basis)
    cap(T(0.18, 0.105), T(0.34, 0.105), 0.047, 0.052, GRAY)
    abs_color = RED if profile.get("abs") == 2 else SECONDARY if profile.get("abs") == 1 else GRAY
    for row in range(3):
        for side in (-1, 1):
            ell(T(0.305 - row * 0.047, 0.116, side * 0.031), (0.027, 0.026, 0.031), abs_color, trunk_basis)
    for side in (-1, 1):
        pec_color = RED if profile.get("pec") == 2 else SECONDARY if profile.get("pec") == 1 else GRAY
        ell(T(0.39, 0.048, side * 0.075), (0.040, 0.085, 0.055), pec_color, trunk_basis)
        lat_color = RED if profile.get("lats") == 2 else SECONDARY if profile.get("lats") == 1 else GRAY
        cap(T(0.30, -0.04, side * 0.10), T(0.42, -0.035, side * 0.13), 0.05, 0.055, lat_color)
        if profile.get("back"):
            cap(T(0.28, -0.07, side * 0.08), T(0.43, -0.05, side * 0.12), 0.045, 0.05, SECONDARY)
    neck = T(0.50, 0.005)
    head_up = T(0.69, 0.005)
    cap(neck, head_up - u * 0.04, 0.05, 0.045, SKIN)
    head_basis = np.array([f, Y, u])
    ell(head_up, (0.092, 0.078, 0.112), SKIN, head_basis)  # cabeça lisa, sem traços faciais

    # Lower body kinematics.
    leg_joints = {}
    for side in (-1, 1):
        hip = V(0.0, side * 0.10, hip_height - 0.03)
        if kind in SEATED:
            if kind == "stationary-bike":
                angle = cycle + (0.0 if side == 1 else math.pi)
                knee = V(0.26 + 0.08 * math.cos(angle), side * 0.14, 0.43 + 0.12 * math.sin(angle))
                ankle = V(0.43 + 0.16 * math.cos(angle + 1.6), side * 0.15, 0.28 + 0.13 * math.sin(angle + 1.6))
            elif kind == "leg-extension":
                knee = V(0.28, side * 0.14, 0.42)
                ankle = V(0.18 + 0.38 * p, side * 0.15, 0.12 + 0.10 * p)
            else:
                knee = V(0.28, side * 0.14, 0.42)
                ankle = V(0.42, side * 0.15, 0.10)
        elif kind == "leg-press":
            knee = V(0.34 - 0.10 * p, side * 0.14, 0.60 - 0.13 * p)
            ankle = V(0.54 - 0.45 * p, side * 0.15, 0.16 - 0.05 * p)
        elif kind == "leg-curl":
            knee = V(0.02, side * 0.14, 0.53)
            ankle = V(0.18 + 0.20 * p, side * 0.15, 0.32 + 0.22 * p)
        elif kind == "treadmill-run":
            phase = cycle + (0.0 if side == 1 else math.pi)
            knee = V(0.08 + 0.22 * math.sin(phase), side * 0.14, 0.54 - 0.12 * max(0.0, math.cos(phase)))
            ankle = V(-0.20 * math.sin(phase + 0.7), side * 0.15, 0.18 + 0.17 * max(0.0, math.cos(phase)))
        elif kind == "calf-raise":
            knee = V(0.02, side * 0.14, 0.53)
            ankle = V(0.0, side * 0.15, 0.10 + 0.075 * p)
        else:
            knee = V(0.045, side * 0.14, 0.52)
            ankle = V(0.0, side * 0.15, 0.10)
        foot = ankle + V(0.19, 0.0, -0.04)
        if kind == "leg-press":
            foot = ankle + V(0.20, 0.0, -0.02)
        if kind == "treadmill-run":
            foot = ankle + V(0.20, 0.0, -0.025)
        leg_joints[side] = (hip, knee, ankle, foot)
        # Gluteal mass and the same segmented legs.
        glute = RED if profile.get("glutes") == 2 else SECONDARY if profile.get("glutes") == 1 else GRAY
        ell(hip + V(-0.015, side * 0.025, 0.015), (0.072, 0.078, 0.092), glute, trunk_basis)
        thigh_axis = unit(knee - hip)
        normal = unit(np.cross(thigh_axis, Y))
        cap(hip, knee, 0.093, 0.056)
        quad = RED if profile.get("quads") == 2 else SECONDARY if profile.get("quads") == 1 else GRAY
        ham = RED if profile.get("hams") == 2 else SECONDARY if profile.get("hams") == 1 else GRAY
        cap(hip + thigh_axis * 0.07 + normal * 0.038,
            knee - thigh_axis * 0.07 + normal * 0.024, 0.067, 0.040, quad)
        cap(hip + thigh_axis * 0.20 + normal * 0.02 + V(0, 0.035 * side, 0),
            knee - thigh_axis * 0.09 + V(0, 0.03 * side, 0), 0.058, 0.033, ham)
        cap(hip + thigh_axis * 0.08 - normal * 0.03,
            knee - thigh_axis * 0.06 - normal * 0.022, 0.060, 0.034)
        ell(knee + normal * 0.012, (0.047, 0.048, 0.047), SKIN)
        cap(knee, ankle, 0.053, 0.033)
        calf = RED if profile.get("calves") == 2 else SECONDARY if profile.get("calves") == 1 else GRAY
        shin_axis = unit(ankle - knee)
        back = -unit(np.cross(shin_axis, Y))
        cap(knee + shin_axis * 0.08 + back * 0.025,
            knee + shin_axis * 0.22 + back * 0.022, 0.056, 0.035, calf)
        cap(ankle + V(-0.045, 0, -0.045), foot, 0.042, 0.030, DARK)
        cap(ankle + V(0, 0, 0.01), ankle + V(0, 0, -0.04), 0.038, 0.042, DARK)

    # Upper-limb kinematics.
    hand_points = []
    for side in (-1, 1):
        shoulder = T(0.44, -0.01, side * 0.20)
        elbow = T(0.29, 0.02, side * 0.29)
        wrist = T(0.12, 0.10, side * 0.30)

        if kind in {"bench", "incline-bench"}:
            elbow = T(0.34, 0.06 + 0.14 * p, side * 0.34)
            wrist = T(0.32 + 0.28 * p, 0.14 + 0.22 * p, side * 0.46)
        elif kind == "fly":
            elbow = T(0.36, 0.12, side * (0.30 + 0.17 * (1 - p)))
            wrist = T(0.46, 0.14, side * (0.16 + 0.54 * (1 - p)))
        elif kind == "shoulder-press":
            elbow = T(0.39 + 0.12 * p, 0.02, side * 0.34)
            wrist = T(0.58 + 0.38 * p, 0.05, side * 0.36)
        elif kind == "lateral-raise":
            elbow = T(0.45 + 0.05 * p, 0.02, side * (0.30 + 0.27 * p))
            wrist = T(0.43 + 0.10 * p, 0.03, side * (0.32 + 0.52 * p))
        elif kind == "triceps-pushdown":
            elbow = T(0.30, 0.10, side * 0.22)
            wrist = T(0.10 - 0.30 * p, 0.30, side * 0.25)
        elif kind == "lat-pulldown":
            shoulder = T(0.48, -0.01, side * 0.20)
            elbow = T(0.48 - 0.22 * p, 0.03, side * 0.42)
            wrist = T(0.72 - 0.55 * p, 0.03, side * 0.48)
        elif kind == "seated-row":
            elbow = T(0.32, 0.32 - 0.20 * p, side * 0.29)
            wrist = T(0.24, 0.55 - 0.42 * p, side * 0.30)
        elif kind == "bent-row":
            elbow = T(0.32, 0.23 - 0.18 * p, side * 0.30)
            wrist = T(0.18, 0.40 - 0.28 * p, side * 0.34)
        elif kind in {"biceps-curl", "hammer-curl"}:
            elbow = T(0.28, 0.10, side * 0.25)
            wrist = T(0.10 + 0.10 * p, 0.18, side * (0.29 - 0.02 * p))
            wrist = wrist + V(0.0, 0.0, 0.34 * p)
        elif kind == "romanian-deadlift":
            elbow = T(0.34, 0.16 + 0.18 * p, side * 0.30)
            wrist = T(0.15, 0.28 + 0.28 * p, side * 0.33)
        elif kind == "abdominal-machine":
            elbow = T(0.40 - 0.16 * p, 0.10, side * 0.28)
            wrist = T(0.34 - 0.20 * p, 0.16, side * 0.30)
        elif kind == "treadmill-run":
            phase = cycle + (0.0 if side == 1 else math.pi)
            elbow = T(0.31, 0.10 + 0.08 * math.sin(phase), side * 0.28)
            wrist = T(0.22, 0.15 + 0.16 * math.sin(phase), side * 0.30)
        elif kind == "stationary-bike":
            elbow = T(0.38, 0.24, side * 0.30)
            wrist = T(0.32, 0.48, side * 0.31)
        hand_points.append(world(wrist))
        biceps = RED if profile.get("biceps") == 2 else SECONDARY if profile.get("biceps") == 1 else GRAY
        triceps = RED if profile.get("triceps") == 2 else SECONDARY if profile.get("triceps") == 1 else GRAY
        forearms = RED if profile.get("forearms") == 2 else SECONDARY if profile.get("forearms") == 1 else GRAY
        delt = RED if profile.get("delt") == 2 else SECONDARY if profile.get("delt") == 1 else GRAY
        ell(shoulder, (0.06, 0.065, 0.067), delt, trunk_basis)
        upper_axis = unit(elbow - shoulder)
        front_axis = V(1.0, 0.0, 0.0) - upper_axis * upper_axis[0]
        if np.linalg.norm(front_axis) < 1e-6:
            front_axis = V(0.0, 1.0, 0.0) - upper_axis * upper_axis[1]
        front_axis = unit(front_axis)
        cap(shoulder, elbow, 0.055, 0.039, GRAY)
        cap(shoulder + upper_axis * 0.10 + front_axis * 0.030, elbow - upper_axis * 0.035 + front_axis * 0.025, 0.034, 0.028, biceps)
        cap(shoulder + upper_axis * 0.11 - front_axis * 0.028, elbow - upper_axis * 0.035 - front_axis * 0.024, 0.036, 0.028, triceps)
        cap(elbow, wrist, 0.043, 0.026, forearms)
        ell(elbow, (0.033, 0.033, 0.033), SKIN)
        ell(wrist, (0.036, 0.040, 0.036), SKIN)

    # Equipment is rendered with the same metallic shader as the squat bar.
    if kind in {"bench", "incline-bench", "fly"}:
        # Backrest, seat and support frame follow the same supine/incline transform.
        bench_angle = math.radians(16) if kind == "incline-bench" else 0.0
        bench_rot = rot_y(bench_angle)
        def bench_point(point):
            return world(bench_rot @ point)
        equipment.append((bench_point(V(-0.02, 0, 0.22)), bench_point(V(1.55, 0, 0.22)), 0.075, BLACK_STEEL))
        equipment.append((bench_point(V(0.12, 0, 0.10)), bench_point(V(0.12, 0, 0.22)), 0.035, STEEL))
        equipment.append((bench_point(V(1.25, 0, 0.10)), bench_point(V(1.25, 0, 0.22)), 0.035, STEEL))
        if kind != "fly":
            bar_point = world(T(0.32 + 0.28 * p, 0.14 + 0.22 * p, 0))
            equipment.append((bar_point - Y * 0.70, bar_point + Y * 0.70, 0.018, STEEL))
            for side in (-1, 1):
                equipment.append((bar_point + Y * side * 0.56, bar_point + Y * side * 0.62, 0.12, BLACK_STEEL))
                equipment.append((bar_point + Y * side * 0.62, bar_point + Y * side * 0.67, 0.085, STEEL))
    elif kind in DUMBBELL_MOVEMENTS:
        for hand in hand_points:
            equipment.append((hand - Y * 0.085, hand + Y * 0.085, 0.012, STEEL))
            for side in (-1, 1):
                center = hand + Y * side * 0.075
                equipment.append((center - V(0, 0.015, 0), center + V(0, 0.015, 0), 0.055, BLACK_STEEL))
    elif kind in {"triceps-pushdown", "lat-pulldown", "seated-row"}:
        # Cable tower, pulley, guide rails and the exercise handle.
        world_line(V(0.48, -0.62, 0.10), V(0.48, -0.62, 2.04), 0.035, BLACK_STEEL)
        world_line(V(0.48, 0.62, 0.10), V(0.48, 0.62, 2.04), 0.035, BLACK_STEEL)
        world_line(V(0.48, -0.62, 2.04), V(0.48, 0.62, 2.04), 0.035, STEEL)
        if kind == "lat-pulldown":
            handle = world(T(0.72 - 0.55 * p, 0.03, 0))
            world_line(handle - Y * 0.48, handle + Y * 0.48, 0.018, STEEL)
            world_line(V(0.48, 0, 2.0), handle, 0.008, STEEL)
            world_line(V(0.15, -0.36, 0.55), V(0.15, 0.36, 0.55), 0.075, BLACK_STEEL)
            world_line(V(0.10, 0, 0.12), V(0.35, 0, 0.12), 0.045, STEEL)
        elif kind == "seated-row":
            handle = hand_points[0] * 0.5 + hand_points[1] * 0.5
            world_line(V(0.48, 0, 0.22), handle, 0.008, STEEL)
            world_line(handle - Y * 0.16, handle + Y * 0.16, 0.025, STEEL)
            world_line(V(0.05, -0.36, 0.55), V(0.05, 0.36, 0.55), 0.075, BLACK_STEEL)
        else:
            handle = hand_points[0] * 0.5 + hand_points[1] * 0.5
            world_line(V(0.48, 0, 1.96), handle, 0.008, STEEL)
            world_line(handle - Y * 0.20, handle + Y * 0.20, 0.025, STEEL)
    elif kind in {"bent-row", "romanian-deadlift"}:
        bar_point = hand_points[0] * 0.5 + hand_points[1] * 0.5
        world_line(bar_point - Y * 0.70, bar_point + Y * 0.70, 0.018, STEEL)
        for side in (-1, 1):
            center = bar_point + Y * side * 0.58
            equipment.append((center - Y * 0.045, center + Y * 0.045, 0.12, BLACK_STEEL))
    elif kind == "leg-press":
        # Inclined sled rails and a broad footplate in front of both feet.
        world_line(V(0.72, -0.48, 0.17), V(-0.22, -0.48, 1.12), 0.035, BLACK_STEEL)
        world_line(V(0.72, 0.48, 0.17), V(-0.22, 0.48, 1.12), 0.035, BLACK_STEEL)
        world_line(V(0.77, -0.48, 0.20), V(0.77, 0.48, 0.20), 0.045, STEEL)
        world_line(V(0.96, -0.46, 0.47), V(0.96, 0.46, 0.47), 0.055, BLACK_STEEL)
    elif kind in {"leg-extension", "leg-curl", "abdominal-machine"}:
        world_line(V(-0.16, -0.38, 0.56), V(-0.16, 0.38, 0.56), 0.075, BLACK_STEEL)
        world_line(V(0.05, -0.34, 0.18), V(0.05, 0.34, 0.18), 0.055, BLACK_STEEL)
        world_line(V(-0.18, 0, 0.18), V(-0.18, 0, 0.58), 0.035, STEEL)
        if kind == "abdominal-machine":
            world_line(V(-0.02, -0.34, 1.30), V(-0.02, 0.34, 1.30), 0.045, STEEL)
    elif kind == "treadmill-run":
        world_line(V(-0.52, -0.36, 0.04), V(0.64, -0.36, 0.04), 0.045, BLACK_STEEL)
        world_line(V(-0.52, 0.36, 0.04), V(0.64, 0.36, 0.04), 0.045, BLACK_STEEL)
        world_line(V(-0.52, -0.36, 0.04), V(-0.52, 0.36, 0.04), 0.045, STEEL)
        world_line(V(0.64, -0.36, 0.04), V(0.64, 0.36, 0.04), 0.045, STEEL)
        world_line(V(0.42, -0.36, 0.04), V(0.42, -0.36, 1.25), 0.035, BLACK_STEEL)
        world_line(V(0.42, 0.36, 1.25), V(0.42, -0.36, 1.25), 0.035, STEEL)
    elif kind == "calf-raise":
        # Standing calf-raise platform with a compact upright support.
        world_line(V(-0.32, -0.32, 0.06), V(0.48, -0.32, 0.06), 0.045, BLACK_STEEL)
        world_line(V(-0.32, 0.32, 0.06), V(0.48, 0.32, 0.06), 0.045, BLACK_STEEL)
        world_line(V(-0.32, -0.32, 0.06), V(-0.32, 0.32, 0.06), 0.04, STEEL)
        world_line(V(0.48, -0.32, 0.06), V(0.48, 0.32, 0.06), 0.04, STEEL)
        world_line(V(-0.26, -0.32, 0.06), V(-0.26, -0.32, 1.58), 0.035, BLACK_STEEL)
        world_line(V(-0.26, 0.32, 1.58), V(-0.26, -0.32, 1.58), 0.035, STEEL)
    elif kind == "stationary-bike":
        # Compact stationary-bike frame, crank and flywheel.
        world_line(V(-0.36, 0, 0.18), V(0.34, 0, 0.18), 0.035, BLACK_STEEL)
        world_line(V(-0.30, 0, 0.20), V(-0.02, 0, 0.78), 0.035, STEEL)
        world_line(V(0.34, 0, 0.20), V(0.14, 0, 0.75), 0.035, STEEL)
        world_line(V(-0.02, 0, 0.78), V(0.14, 0, 0.75), 0.025, BLACK_STEEL)
        world_line(V(-0.08, -0.32, 0.78), V(-0.08, 0.32, 0.78), 0.07, BLACK_STEEL)
        world_line(V(0.14, -0.25, 0.82), V(0.14, 0.25, 0.82), 0.025, STEEL)
        for side in (-1, 1):
            crank_angle = cycle + (0 if side == 1 else math.pi)
            pedal = V(-0.02 + 0.18 * math.cos(crank_angle), side * 0.18, 0.30 + 0.18 * math.sin(crank_angle))
            world_line(V(-0.02, 0, 0.30), pedal, 0.022, STEEL)
            world_line(pedal - V(0.04, 0, 0), pedal + V(0.04, 0, 0), 0.025, BLACK_STEEL)

    return primitives, equipment


def mesh_for_scene(primitives):
    # Use the precise bounds of each pose. The squat base renderer assumes a standing
    # character (narrow X, tall Z); supine and prone exercises need a horizontal volume.
    limits = [base.bounds(primitive, 0.08) for primitive in primitives]
    lo = np.min(np.stack([item[0] for item in limits]), axis=0)
    hi = np.max(np.stack([item[1] for item in limits]), axis=0)
    voxel = base.VOX
    axes = [np.arange(a, b + voxel, voxel, dtype=np.float32) for a, b in zip(lo, hi)]
    field = np.ones([len(axis) for axis in axes], np.float32)
    smooth = 0.018
    for primitive in primitives:
        p_lo, p_hi = base.bounds(primitive, 0.05)
        slices = tuple(
            slice(max(0, np.searchsorted(axis, a)), min(len(axis), np.searchsorted(axis, b)))
            for axis, a, b in zip(axes, p_lo, p_hi)
        )
        if any(part.stop <= part.start for part in slices):
            continue
        grid = np.stack(np.meshgrid(*[axis[part] for axis, part in zip(axes, slices)], indexing="ij"), -1)
        new_field = base.sdf(primitive, grid).astype(np.float32)
        old_field = field[slices]
        blend = np.clip(0.5 + 0.5 * (old_field - new_field) / smooth, 0, 1)
        field[slices] = old_field * (1 - blend) + new_field * blend - smooth * blend * (1 - blend)

    vertices, faces, normals, _ = base.marching_cubes(field, 0, spacing=(voxel,) * 3)
    vertices += lo
    colors = np.zeros((len(vertices), 3), dtype=float)
    weights = np.full(len(vertices), 1e-12)
    for primitive in primitives:
        p_lo, p_hi = base.bounds(primitive, 0.02)
        indices = np.where(((vertices > p_lo) & (vertices < p_hi)).all(1))[0]
        if not len(indices):
            continue
        influence = np.exp(-np.clip(base.sdf(primitive, vertices[indices]), -0.01, 0.05) / 0.004)
        colors[indices] += influence[:, None] * primitive[-1]
        weights[indices] += influence
    return np.hstack([vertices, normals, colors / weights[:, None]])[faces.ravel()].astype("f4")


def views_for(kind):
    center_z = 0.40 if kind in HORIZONTAL_SUPINE else 0.54 if kind in HORIZONTAL_PRONE else 0.91
    return [
        (0, 160, 660, 830, 430, base.VIEWS[0][5], center_z),
        (660, 160, 420, 830, 305, base.VIEWS[1][5], center_z),
    ]


def draw_line(view, a, b, radius, color, segments=32):
    # Stable frame for horizontal, diagonal and vertical machine members.
    axis = unit(b - a)
    reference = V(0.0, 0.0, 1.0) if abs(axis[2]) < 0.90 else V(1.0, 0.0, 0.0)
    tangent = unit(np.cross(axis, reference))
    bitangent = np.cross(axis, tangent)
    vertices = []
    for index in range(segments):
        angle0 = 2 * math.pi * index / segments
        angle1 = 2 * math.pi * (index + 1) / segments
        radial0 = tangent * math.cos(angle0) + bitangent * math.sin(angle0)
        radial1 = tangent * math.cos(angle1) + bitangent * math.sin(angle1)
        for point, normal in (
            (a + radial0 * radius, radial0),
            (b + radial0 * radius, radial0),
            (b + radial1 * radius, radial1),
            (a + radial0 * radius, radial0),
            (b + radial1 * radius, radial1),
            (a + radial1 * radius, radial1),
            (a, -axis),
            (a + radial0 * radius, -axis),
            (a + radial1 * radius, -axis),
            (b, axis),
            (b + radial0 * radius, axis),
            (b + radial1 * radius, axis),
        ):
            vertices.append([*point, *normal, *color])
    return np.asarray(vertices, dtype="f4")


def render_view(view, body_mesh, equipment):
    _, _, width, height, ppm, toward, center_z = view
    right = unit(np.cross(V(0.0, 0.0, 1.0), toward))
    msaa, output = base.buffers(width, height)
    msaa.use()
    msaa.clear(*(int(BG[i:i + 2], 16) / 255 for i in (1, 3, 5)), 1)
    base.ctx.enable(base.moderngl.DEPTH_TEST | base.moderngl.BLEND)
    base.prog["R"], base.prog["U"], base.prog["W"] = tuple(right), (0.0, 0.0, 1.0), tuple(toward)
    base.prog["ctr"] = (float(V(base.MIDFOOT, 0.0, 0.0) @ right), center_z)
    base.prog["sc"] = (2 * ppm / width, 2 * ppm / height)

    def draw(data):
        buffer = base.ctx.buffer(data.tobytes())
        vao = base.ctx.vertex_array(base.prog, buffer, "p", "n", "c")
        vao.render()
        vao.release()
        buffer.release()

    draw(body_mesh)
    for a, b, radius, color in equipment:
        if np.linalg.norm(b - a) > 1e-5:
            draw(draw_line(view, a, b, radius, color))
    base.ctx.copy_framebuffer(output, msaa)
    return Image.frombytes("RGB", (width, height), output.read(components=3)).transpose(Image.FLIP_TOP_BOTTOM)


def font(size: int, bold: bool = False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(name, size)


def compose(kind: str, progress: float, cycle: float):
    primitives, equipment = scene(kind, progress, cycle)
    body_mesh = mesh_for_scene(primitives)
    frame = Image.new("RGB", (SIZE, SIZE), BG)
    views = views_for(kind)
    for view in views:
        frame.paste(render_view(view, body_mesh, equipment), view[:2])
    draw = ImageDraw.Draw(frame, "RGBA")
    floor = 160 + 830 / 2 + views[0][6] * views[0][4]
    draw.line([(30, floor + 2), (630, floor + 2)], fill="#33423A", width=4)
    floor_front = 160 + 830 / 2 + views[1][6] * views[1][4]
    draw.line([(690, floor_front + 2), (1050, floor_front + 2)], fill="#33423A", width=4)
    draw.line([(660, 185), (660, 960)], fill="#1C2621", width=2)
    draw.text((28, 185), "LATERAL", font=font(22, True), fill="#8FA096")
    draw.text((688, 185), "FRONTAL", font=font(22, True), fill="#8FA096")
    return frame


def check_scene(kind: str):
    for p in (0.0, 0.25, 0.5, 0.75, 1.0):
        primitives, equipment = scene(kind, p, p * math.tau)
        assert len(primitives) >= 35, f"{kind}: character geometry is incomplete"
        assert all(np.isfinite(item[1]).all() for item in primitives), f"{kind}: invalid mesh coordinates"
        assert equipment, f"{kind}: exercise equipment is missing"
        assert all(np.isfinite(a).all() and np.isfinite(b).all() for a, b, _, _ in equipment)


def generate(kind: str):
    slug = next(slug for slug, mapped in EXERCISES.items() if mapped == kind)
    root = Path(__file__).resolve().parent.parent
    output = root / "assets" / "exercises" / f"{slug}.mp4"
    cache = Path(tempfile.gettempdir()) / f"vigora_exercise_{slug}"
    cache.mkdir(exist_ok=True)
    frames = []
    for index in range(TOTAL_FRAMES):
        progress, cycle = movement_progress(index, kind)
        filename = cache / f"{index:04d}.png"
        if not filename.exists():
            compose(kind, progress, cycle).save(filename, "PNG", compress_level=1)
        frames.append(filename)

    command = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-tune", "animation",
        "-profile:v", "high", "-level", "4.2", "-colorspace", "bt709",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart",
        str(output),
    ]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    assert process.stdin is not None
    try:
        for filename in frames:
            process.stdin.write(filename.read_bytes())
    finally:
        process.stdin.close()
    result = process.wait()
    if result:
        raise SystemExit(result)
    print(f"Rendered {output} ({SIZE}x{SIZE}, {FPS} FPS, {DURATION:.1f}s)")


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--check":
        for kind in EXERCISES.values():
            check_scene(kind)
        print(f"Validated {len(EXERCISES)} exercise movement profiles.")
        return
    if len(sys.argv) != 2 or sys.argv[1] not in EXERCISES:
        print("Usage: python scripts/render_exercise_catalog.py <slug> | --check")
        print("Supported: " + ", ".join(EXERCISES))
        raise SystemExit(2)
    kind = EXERCISES[sys.argv[1]]
    check_scene(kind)
    generate(kind)


if __name__ == "__main__":
    main()
