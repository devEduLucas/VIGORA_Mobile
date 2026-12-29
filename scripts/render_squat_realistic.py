"""Gera assets/exercises/squat-barbell.mp4 com o boneco realista (character.py).
pip install numpy scipy moderngl pillow ; ffmpeg no PATH.
Uso: python render_squat_realistic.py [--preview saida.png]"""
import subprocess, sys, tempfile
from hashlib import md5
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.spatial.transform import Rotation
from character import V, unit, Character, Studio

FPS = 60
# (segundos, profundidade inicial, final) — início, descida, pausa, subida, início
PHASES = [(.5, 0, 0), (3, 0, 1), (.2, 1, 1), (2, 1, 0), (.5, 0, 0)]
TOE_OUT, STANCE, GRIP, BAR_R = np.radians(18), .19, .39, .0145
Y, X = V(0, 1, 0), V(1, 0, 0)
rot = lambda axis, a: Rotation.from_rotvec(unit(axis) * a).as_matrix()
frame = lambda d, ref: (lambda z, x: np.c_[x, np.cross(z, x), z])(unit(d), unit(ref - unit(d) * ref.dot(unit(d))))
aim = lambda d0, r0, d, r: frame(d, r) @ frame(d0, r0).T  # gira (d0, r0) até (d, r)

body = Character()
H = body.head
HC = (H["thigh_l"] + H["thigh_r"]) / 2
THIGH, SHANK = (np.linalg.norm(H[b] - H[a]) for a, b in (("thigh_l", "calf_l"), ("calf_l", "foot_l")))
# apoio da barra: superfície posterior do trapézio, logo abaixo do pescoço
bz = H["neck_01"][2] - .025
traps = body.v[(np.abs(np.abs(body.v[:, 1]) - .07) < .02) & (np.abs(body.v[:, 2] - bz) < .012)]
BAR = V(traps[:, 0].min() - BAR_R * .8, 0, bz) - HC
MID = H["foot_l"][0] + .055 * np.cos(TOE_OUT)


def squat(d):
    """d: 0 = em pé, 1 = coxa na paralela."""
    ts, tt = np.radians(3 + 29 * d), np.radians(-3 + 96 * d)
    legs = {}
    for s, side in ((1, "l"), (-1, "r")):
        ankle = V(H["foot_l"][0], STANCE * s, H["foot_l"][2])
        foot = V(np.cos(TOE_OUT), np.sin(TOE_OUT) * s, 0)
        knee = ankle + foot * SHANK * np.sin(ts) + V(0, 0, SHANK * np.cos(ts))  # joelho no plano do pé
        hy = H["thigh_" + side][1] - HC[1]
        flat = np.sqrt(THIGH**2 - (knee[1] - hy) ** 2)
        legs[side] = s, ankle, foot, knee, V(knee[0] - flat * np.sin(tt), hy, knee[2] + flat * np.cos(tt))
    root = (legs["l"][4] + legs["r"][4]) / 2
    # tronco inclinado o necessário para a barra ficar sobre o meio do pé
    phi = np.arcsin((MID - root[0]) / np.hypot(BAR[0], BAR[2])) - np.arctan2(BAR[0], BAR[2])
    Rt = rot(Y, phi)
    bar = root + Rt @ BAR
    world, local = {n: Rt for n in ("pelvis",)}, {}
    world["neck_01"] = rot(Y, phi * .5)
    for side, (s, ankle, foot, knee, hip) in legs.items():
        h, k, a = H["thigh_" + side], H["calf_" + side], H["foot_" + side]
        hinge = rot(V(0, 0, 1), s * TOE_OUT) @ Y  # eixo do joelho: evita torcer a coxa
        world["thigh_" + side] = aim(k - h, Y, knee - hip, hinge)
        world["calf_" + side] = aim(a - k, Y, ankle - knee, hinge)
        d0 = H["ball_" + side] - a
        world["foot_" + side] = rot(V(0, 0, 1), s * TOE_OUT - np.arctan2(d0[1], d0[0]))
        u0, f0, w0 = H["upperarm_" + side], H["lowerarm_" + side], H["hand_" + side]
        c0 = H["clavicle_" + side]
        sh = root + Rt @ (c0 - HC + rot(X, s * np.radians(10)) @ (u0 - c0))
        wrist = bar + Rt @ V(-.033, 0, -.062); wrist[1] = s * GRIP
        l1, l2 = np.linalg.norm(f0 - u0), np.linalg.norm(w0 - f0)
        v = wrist - sh; dist = np.linalg.norm(v); v /= dist
        along = (l1**2 - l2**2 + dist**2) / (2 * dist)
        pole = Rt @ V(-.55, s * .15, -1); pole = unit(pole - v * pole.dot(v))
        elbow = sh + v * along + pole * np.sqrt(l1**2 - along**2)
        n0, n = np.cross(f0 - u0, X), np.cross(elbow - sh, wrist - elbow)
        full = aim(f0 - u0, n0, elbow - sh, n)
        a0, a1 = unit(Rt @ (f0 - u0)), unit(elbow - sh)
        swing = rot(np.cross(a0, a1), np.arccos(np.clip(a0 @ a1, -1, 1))) @ Rt
        twist = Rotation.from_matrix(full @ swing.T).as_rotvec()
        world["upperarm_" + side] = Rotation.from_rotvec(.45 * twist).as_matrix() @ swing
        world["clavicle_" + side] = Rt @ rot(X, s * np.radians(10))
        world["lowerarm_" + side] = aim(w0 - f0, n0, wrist - elbow, n)
        hd0 = H["middle_01_" + side] - w0
        across0 = H["index_01_" + side] - H["pinky_01_" + side]
        world["hand_" + side] = aim(hd0, across0, Rt @ V(.4, 0, 1), -Y * s)
        axis = np.cross(hd0, s * np.cross(hd0, across0))  # fecha os dedos em direção à palma
        thumb = np.cross(H["thumb_03_" + side] - H["thumb_01_" + side], s * np.cross(hd0, across0))
        for finger in ("index", "middle", "ring", "pinky", "thumb"):
            for i, deg in enumerate((60, 75, 55) if finger != "thumb" else (40, 30, 30), 1):
                local[f"{finger}_0{i}_{side}"] = rot(thumb if finger == "thumb" else axis, np.radians(deg))
    return root, world, local, bar, legs


def lathe(center, profile, color, mat, n=72):
    """Sólido de revolução em torno de Y. profile: [(y, raio)]."""
    out = []
    for (y0, r0), (y1, r1) in zip(profile, profile[1:]):
        ny, nr = unit(V(r0 - r1, y1 - y0))
        for i in range(n):
            t = 2 * np.pi * np.array([i, i + 1]) / n
            ring = lambda y, r, a: [*(center + V(r * np.cos(a), y, r * np.sin(a))), nr * np.cos(a), ny, nr * np.sin(a), *color, *mat]
            out += [ring(y0, r0, t[0]), ring(y1, r1, t[0]), ring(y1, r1, t[1]), ring(y0, r0, t[0]), ring(y1, r1, t[1]), ring(y0, r0, t[1])]
    return np.array(out, "f4")


def barbell(c):
    steel, rubber = ((.30, .32, .35), (1.3, 70)), ((.011, .012, .014), (.22, 28))
    parts = [lathe(c, [(-.68, 0), (-.68, BAR_R), (.68, BAR_R), (.68, 0)], *steel)]
    for s in (1, -1):
        m = lambda prof: [(s * y, r) for y, r in prof][::s]
        parts.append(lathe(c, m([(.66, 0), (.66, .036), (.69, .036), (.69, .025), (.93, .025), (.93, 0)]), *steel))
        parts.append(lathe(c, m([(.70, .03), (.70, .185), (.712, .2), (.758, .2), (.77, .185), (.77, .15), (.757, .14),
                                 (.757, .07), (.775, .06), (.775, .03)]), *rubber))
    return parts


SKIN_MAT = np.tile((.16, 22.0), (len(body.v), 1))
PAINT = body.paint(("quads", "glutes"))
studio = Studio(azimuth=-36)


def draw(d):
    root, world, local, bar, _ = squat(d)
    v, n, _ = body.pose(root, world, local)
    return studio.render([(np.c_[v, n, PAINT, SKIN_MAT], body.tri), *((part, None) for part in barbell(bar))])


def timeline():
    for sec, a, b in PHASES:
        for i in range(round(sec * FPS)):
            t = i / round(sec * FPS)
            yield a + (b - a) * t**3 * (t * (6 * t - 15) + 10)  # jerk mínimo


def check():
    for d in np.linspace(0, 1, 11):
        root, world, local, bar, legs = squat(d)
        _, _, P = body.pose(root, world, local)
        for side, (s, ankle, foot, knee, hip) in legs.items():
            assert np.allclose(P["calf_" + side], knee, atol=2e-3), "joelho fora da linha do pé"
            assert np.allclose(P["foot_" + side], ankle, atol=2e-3), "pé saiu do chão"
            assert abs(np.linalg.norm(P["hand_" + side] - (bar + world["pelvis"] @ V(-.033, 0, -.062)) * [1, 0, 1]
                                      - V(0, s * GRIP, 0))) < 5e-3, "mão fora da barra"
        assert abs(bar[0] - MID) < 1e-6, "barra fora do meio do pé"
    frames = list(timeline())
    assert len(frames) == 372 and frames[0] == frames[-1] == 0, "duração/loop"


if __name__ == "__main__":
    check()
    if "--preview" in sys.argv:
        sheet = Image.new("RGB", (2160, 1080))
        for i, d in enumerate((0, 1)):
            sheet.paste(draw(d), (i * 1080, 0))
        sheet.save(sys.argv[-1]); sys.exit()
    here = Path(__file__).resolve().parent
    tag = md5(b"".join((here / f).read_bytes() for f in ("character.py", "muscles.py", "character.npz", Path(__file__).name))).hexdigest()[:8]
    cache = Path(tempfile.gettempdir()) / f"squat_real_{tag}"; cache.mkdir(exist_ok=True)  # permite retomar
    names = []
    for d in timeline():
        png = cache / f"{d:.5f}.png"
        if not png.exists():
            draw(d).save(png.with_suffix(".tmp"), "PNG", compress_level=1)
            png.with_suffix(".tmp").rename(png)
        names.append(png)
    out = here.parent / "assets/exercises/squat-barbell.mp4"; out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow",
         "-crf", "17", "-profile:v", "high", "-level", "4.2", "-colorspace", "bt709", "-color_primaries", "bt709",
         "-color_trc", "bt709", "-movflags", "+faststart", str(out)],
        input=b"".join(p.read_bytes() for p in names), check=True)
