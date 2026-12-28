"""Demonstração isolada da puxada alta (pegada frontal aberta).

Reutiliza integralmente Character/character.npz/muscles.py e o renderizador do
catálogo. Sobrescreve somente a pose, a máquina e a câmera de lat-pulldown.
"""
from __future__ import annotations

import math
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import render_exercise_catalog as catalog  # noqa: E402

_ORIGINAL_POSE = catalog.ExerciseRenderer.pose
_ORIGINAL_PROPS = catalog.ExerciseRenderer.props
_ORIGINAL_STUDIO_FOR = catalog.ExerciseRenderer.studio_for
_ORIGINAL_CHECK_POSE = catalog.ExerciseRenderer.check_pose
_ORIGINAL_GENERATE = catalog.ExerciseRenderer.generate


def _pulldown_pose(self, slug: str, p: float, cycle: float):
    root, world, local, G = _ORIGINAL_POSE(self, slug, p, cycle)
    if slug != "puxada-alta":
        return root, world, local, G

    # Reposiciona levemente o conjunto personagem/assento para a planta dos pés
    # alcançar o piso, sem alongar os ossos nem criar apoio flutuante.
    root = root + catalog.V(0.0, 0.0, -0.12)

    # Reposiciona as pernas para uma posição sentada natural: coxas quase
    # horizontais, joelhos flexionados e canelas quase verticais. Os alvos são
    # relativos às juntas originais; _set_leg preserva os comprimentos ósseos.
    for side in ("l", "r"):
        sign = 1.0 if side == "l" else -1.0
        hip = self.H[f"thigh_{side}"]
        knee_target = hip + catalog.V(0.37, sign * 0.035, -0.09)
        ankle_target = knee_target + catalog.V(-0.03, sign * 0.02, -0.45)
        foot_direction = catalog.V(1.0, sign * 0.04, -0.20)
        self._set_leg(
            side, root, G, world, local,
            knee_target, ankle_target, foot_direction,
        )

    # Tronco estável com leve inclinação posterior; cabeça permanece neutra.
    world["spine_01"] = G @ catalog.rot(catalog.Y, math.radians(-5.0))
    world["neck_01"] = G @ catalog.rot(catalog.Y, math.radians(1.5))

    for side in ("l", "r"):
        sign = 1.0 if side == "l" else -1.0
        joints = self.joint_transforms(root, world, local)[1]
        shoulder = joints[f"upperarm_{side}"]

        # A pegada permanece fixa em largura e à frente do tronco. Somente a
        # altura da barra muda: acima da cabeça no início, até o tórax superior.
        wrist_target = shoulder + catalog.V(
            0.20,
            sign * 0.30,
            0.34 - 0.50 * float(p),
        )

        upper_length = self.upper_length[side]
        forearm_length = self.forearm_length[side]
        delta = wrist_target - shoulder
        distance = float(catalog.np.linalg.norm(delta))
        min_reach = abs(upper_length - forearm_length) + 1e-4
        max_reach = upper_length + forearm_length - 1e-4
        clamped_distance = float(catalog.np.clip(distance, min_reach, max_reach))
        if distance < 1e-8:
            raise AssertionError("Puxada alta: alvo de punho inválido.")
        wrist_target = shoulder + delta * (clamped_distance / distance)
        direction = catalog.unit(wrist_target - shoulder)

        # IK analítica de dois segmentos, com o cotovelo orientado para fora e
        # para baixo. Os comprimentos vêm do rig original e não são alterados.
        along = (
            upper_length**2 - forearm_length**2 + clamped_distance**2
        ) / (2.0 * clamped_distance)
        bend_height = math.sqrt(max(0.0, upper_length**2 - along**2))
        elbow_hint = catalog.V(-0.10, sign * 0.95, -0.30 - 0.25 * float(p))
        perpendicular = elbow_hint - direction * float(elbow_hint @ direction)
        if float(catalog.np.linalg.norm(perpendicular)) < 1e-7:
            perpendicular = catalog.V(0.0, sign, 0.0) - direction * sign * direction[1]
        perpendicular = catalog.unit(perpendicular)
        elbow_target = shoulder + direction * along + perpendicular * bend_height

        upper_direction = catalog.unit(elbow_target - shoulder)
        forearm_direction = catalog.unit(wrist_target - elbow_target)
        self._set_arm(
            side,
            root,
            G,
            world,
            local,
            G.T @ upper_direction,
            G.T @ forearm_direction,
            grip=True,
        )

    return root, world, local, G


def _pulldown_props(self, kind, joints, G, p, cycle):
    if kind != "lat-pulldown":
        return _ORIGINAL_PROPS(self, kind, joints, G, p, cycle)

    parts = []

    def rod(a, b, radius=0.018, color=(0.28, 0.31, 0.35)):
        if float(catalog.np.linalg.norm(catalog.np.asarray(b) - catalog.np.asarray(a))) > 1e-5:
            parts.append((self.cylinder(a, b, radius, color), None))

    def pad(center, half, color=(0.045, 0.052, 0.061), rotation=None):
        parts.append((self.box(center, half, color, rotation=rotation), None))

    frame_color = (0.10, 0.12, 0.15)
    metal = (0.72, 0.75, 0.79)
    dark = (0.12, 0.14, 0.17)

    # Torre, travessa superior, bases e conjunto de polia.
    for sign in (-1.0, 1.0):
        rod(catalog.V(0.50, sign * 0.58, 0.06), catalog.V(0.50, sign * 0.58, 2.18), 0.035, frame_color)
        rod(catalog.V(0.50, sign * 0.58, 0.06), catalog.V(0.78, sign * 0.58, 0.06), 0.035, frame_color)
    rod(catalog.V(0.50, -0.58, 2.18), catalog.V(0.50, 0.58, 2.18), 0.040, frame_color)
    rod(catalog.V(0.50, -0.58, 0.06), catalog.V(0.50, 0.58, 0.06), 0.040, frame_color)
    # Plataforma larga de apoio plantar; fica sobre a travessa inferior e sob
    # os dois pés, evitando contato pontual com apenas um tubo da estrutura.
    pad(catalog.V(0.50, 0.0, 0.045), catalog.V(0.25, 0.40, 0.035), (0.14, 0.16, 0.19))
    rod(catalog.V(0.50, -0.08, 2.12), catalog.V(0.50, 0.08, 2.12), 0.065, metal)
    rod(catalog.V(0.50, -0.08, 2.12), catalog.V(0.50, -0.08, 2.12 + 1e-4), 0.065, dark)

    # Coluna seletora/pilhas de peso, sem interferir na trajetória da barra.
    pad(catalog.V(0.50, -0.47, 0.63), catalog.V(0.105, 0.105, 0.36), (0.08, 0.09, 0.11))
    rod(catalog.V(0.50, -0.47, 0.25), catalog.V(0.50, -0.47, 1.02), 0.012, metal)

    # Assento baixo com estrutura lateral. Não há encosto alto atrás do tronco:
    # a vista posterior precisa manter dorsais, trapézio e escápulas totalmente visíveis.
    pad(catalog.V(-0.02, 0.0, 0.41), catalog.V(0.25, 0.34, 0.055))
    for sign in (-1.0, 1.0):
        rod(catalog.V(-0.03, sign * 0.23, 0.06), catalog.V(-0.03, sign * 0.23, 0.35), 0.035, frame_color)

    # Apoio acolchoado calculado sobre as coxas: acompanha a geometria real do
    # rig e mantém a contenção das pernas sem atravessar os joelhos.
    knee_mid = (joints["calf_l"] + joints["calf_r"]) / 2.0
    knee_pad_center = knee_mid + catalog.V(0.05, 0.0, 0.025)
    pad(knee_pad_center, catalog.V(0.14, 0.36, 0.045), (0.07, 0.08, 0.10))
    for sign in (-1.0, 1.0):
        rod(
            catalog.V(0.50, sign * 0.27, knee_pad_center[2] - 0.035),
            catalog.V(knee_pad_center[0] + 0.13, sign * 0.27, knee_pad_center[2] - 0.035),
            0.025,
            frame_color,
        )

    # Barra e mangas passam pelo centro das palmas, não pela articulação do
    # punho. O deslocamento segue a mesma direção usada para orientar os dedos
    # fechados no grip do rig, preservando contato mão/barra em todos os quadros.
    hand_l, hand_r = joints["hand_l"], joints["hand_r"]
    grip_direction = catalog.unit(G @ catalog.V(0.35, 0.0, 0.94))
    palm_l = hand_l + grip_direction * 0.065
    palm_r = hand_r + grip_direction * 0.065
    palm_mid = (palm_l + palm_r) / 2.0
    bar_axis = catalog.unit(palm_l - palm_r)
    rod(catalog.V(0.50, 0.0, 2.12), palm_mid, 0.006, (0.62, 0.66, 0.70))
    rod(palm_r - bar_axis * 0.16, palm_l + bar_axis * 0.16, 0.023, metal)
    for palm in (palm_l, palm_r):
        rod(palm - bar_axis * 0.075, palm + bar_axis * 0.075, 0.032, dark)
    for sign in (-1.0, 1.0):
        rod(palm_mid + bar_axis * sign * 0.58, palm_mid + bar_axis * sign * 0.62, 0.038, dark)

    return parts


def _pulldown_studio_for(self, kind):
    if kind == "lat-pulldown":
        # Vista posterior oblíqua: dorsais, barra, cabo, apoios e pés ficam legíveis.
        return catalog.Studio(
            azimuth=145,
            elevation=9,
            target=(0.10, 0.0, 0.90),
            height=2.95,
            dist=6.0,
        )
    return _ORIGINAL_STUDIO_FOR(self, kind)


def _pulldown_check_pose(self, slug: str, p: float, cycle: float):
    joints = _ORIGINAL_CHECK_POSE(self, slug, p, cycle)
    if slug != "puxada-alta":
        return joints

    hand_l, hand_r = joints["hand_l"], joints["hand_r"]
    shoulder_l, shoulder_r = joints["upperarm_l"], joints["upperarm_r"]
    elbow_l, elbow_r = joints["lowerarm_l"], joints["lowerarm_r"]

    span = float(catalog.np.linalg.norm(hand_l - hand_r))
    shoulder_span = abs(float(shoulder_l[1] - shoulder_r[1]))
    assert 0.78 <= span <= 1.25, f"Pegada aberta fora da largura esperada: {span:.3f} m"
    assert span > shoulder_span * 1.35, "A pegada deixou de ser mais larga que os ombros."
    assert abs(float(hand_l[0] - hand_r[0])) < 0.025, "A barra deixou de ficar nivelada em X."
    assert abs(float(hand_l[2] - hand_r[2])) < 0.025, "A barra deixou de ficar nivelada em Z."

    for side, shoulder, elbow, wrist in (
        ("l", shoulder_l, elbow_l, hand_l),
        ("r", shoulder_r, elbow_r, hand_r),
    ):
        upper = catalog.unit(shoulder - elbow)
        forearm = catalog.unit(wrist - elbow)
        elbow_angle = math.degrees(
            math.acos(float(catalog.np.clip(upper @ forearm, -1.0, 1.0)))
        )
        if p <= 1e-6:
            assert 125.0 <= elbow_angle <= 178.0, (
                f"Extensão inicial do cotovelo {side} inválida: {elbow_angle:.1f}°"
            )
        if p >= 1.0 - 1e-6:
            assert 70.0 <= elbow_angle <= 130.0, (
                f"Flexão final do cotovelo {side} inválida: {elbow_angle:.1f}°"
            )
            assert elbow[2] < shoulder[2] - 0.025, f"Cotovelo {side} não desceu com a barra."
            assert abs(float(elbow[1])) > abs(float(shoulder[1])), (
                f"Cotovelo {side} não permaneceu aberto para fora."
            )

    # Confirma flexão próxima de 90° e simetria dos dois joelhos.
    knee_angles = []
    for side in ("l", "r"):
        hip = joints[f"thigh_{side}"]
        knee = joints[f"calf_{side}"]
        ankle = joints[f"foot_{side}"]
        thigh_dir = catalog.unit(knee - hip)
        shank_dir = catalog.unit(ankle - knee)
        knee_flexion = math.degrees(
            math.acos(float(catalog.np.clip(thigh_dir @ shank_dir, -1.0, 1.0)))
        )
        assert 65.0 <= knee_flexion <= 105.0, (
            f"Flexão do joelho {side} fora da posição sentada: {knee_flexion:.1f}°"
        )
        knee_angles.append(knee_flexion)
    assert abs(knee_angles[0] - knee_angles[1]) <= 8.0, "Os joelhos perderam a simetria."

    # Verifica a malha dos pés contra o plano de chão (z=0), nos quadros testados.
    root, world, local, _ = self.pose(slug, p, cycle)
    vertices = self.body.pose(root, world, local)[0]
    for side in ("l", "r"):
        indices = [
            i for i, name in enumerate(self.body.names)
            if name.startswith((f"foot_{side}", f"ball_{side}", f"toe_{side}"))
        ]
        if indices:
            foot_weight = self.body.w[:, indices].sum(axis=1)
            foot_vertices = vertices[foot_weight > 0.30]
            if len(foot_vertices):
                clearance = float(foot_vertices[:, 2].min())
                assert clearance >= -0.025, f"Pé {side} atravessou o chão ({clearance:.3f} m)."
                assert clearance <= 0.12, f"Pé {side} ficou suspenso ({clearance:.3f} m)."

    return joints


def _pulldown_generate(self, slug: str):
    if slug == "puxada-alta":
        # O cache do gerador comum não inclui este módulo isolado. Limpa apenas
        # os frames temporários da puxada para impedir reaproveitamento antigo.
        for cache in Path(tempfile.gettempdir()).glob("vigora_character_puxada-alta_*"):
            shutil.rmtree(cache, ignore_errors=True)
    return _ORIGINAL_GENERATE(self, slug)


def install_overrides():
    catalog.ExerciseRenderer.pose = _pulldown_pose
    catalog.ExerciseRenderer.props = _pulldown_props
    catalog.ExerciseRenderer.studio_for = _pulldown_studio_for
    catalog.ExerciseRenderer.check_pose = _pulldown_check_pose
    catalog.ExerciseRenderer.generate = _pulldown_generate


def main():
    install_overrides()
    renderer = catalog.ExerciseRenderer()
    for progress in (0.0, 0.25, 0.5, 0.75, 1.0):
        renderer.check_pose("puxada-alta", progress, 0.0)

    if len(sys.argv) > 1 and sys.argv[1] == "--check":
        print("Puxada alta: rig, comprimentos ósseos, pegada, cotovelos e contato dos pés validados.")
        return

    renderer.generate("puxada-alta")


if __name__ == "__main__":
    main()
