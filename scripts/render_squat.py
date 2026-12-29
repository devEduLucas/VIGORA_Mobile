"""Gera assets/exercises/squat-barbell.mp4. Eixos: x frente, y esquerda, z cima (metros).
Requer: pip install numpy scikit-image moderngl pillow ; ffmpeg no PATH."""
import subprocess, sys, tempfile
from functools import lru_cache
from hashlib import md5
from pathlib import Path
import moderngl, numpy as np
from PIL import Image, ImageDraw, ImageFont
from skimage.measure import marching_cubes

FPS, SIZE, VOX = 60, 1080, 0.0065
# (nome, segundos, profundidade inicial, final, título, orientação)
PHASES = [
    ("Início", 0.5, 0, 0, "POSIÇÃO INICIAL", "Barra no trapézio · abdômen firme · inspire"),
    ("Descida", 3.0, 0, 1, "DESCIDA · 3 s", "Quadril para trás e para baixo · joelhos na direção dos pés"),
    ("Pausa", 0.2, 1, 1, "PAUSA · 0,2 s", "Coxas na paralela · coluna neutra · pés inteiros no chão"),
    ("Subida", 2.0, 1, 0, "SUBIDA · 2 s", "Empurre o chão · peito e quadril sobem juntos · expire"),
    ("Início", 0.5, 0, 0, "POSIÇÃO INICIAL", "Barra no trapézio · abdômen firme · inspire"),
]
THIGH, SHANK, TOE_OUT, MIDFOOT = 0.43, 0.42, np.radians(18), 0.057
BG, GRAY, RED, DARK, SKIN = "#080B12", (.79, .82, .87), (1.0, .18, .16), (.055, .065, .085), (.91, .93, .96)
SHORTS = (.035, .045, .060)
SECONDARY = (.91, .39, .45)
Y = np.array([0., 1, 0])
V = lambda *a: np.array(a, float)
unit = lambda v: v / np.linalg.norm(v)


def pose(d):
    """d: 0 = em pé, 1 = fundo (coxa na paralela)."""
    ts, tt = np.radians(3 + 29 * d), np.radians(-3 + 96 * d)
    j = {}
    for s in (1, -1):
        ankle = V(0, .17 * s, .085)
        foot = V(np.cos(TOE_OUT), np.sin(TOE_OUT) * s, 0)
        knee = ankle + foot * SHANK * np.sin(ts) + V(0, 0, SHANK * np.cos(ts))  # joelho no plano do pé
        dy = knee[1] - .10 * s
        flat = np.sqrt(THIGH**2 - dy**2)
        hip = V(knee[0] - flat * np.sin(tt), .10 * s, knee[2] + flat * np.cos(tt))
        j[s] = ankle, foot, knee, hip
    root = (j[1][3] + j[-1][3]) / 2
    # inclinação do tronco resolvida para a barra ficar sempre sobre o meio do pé
    a, b = .52, .085
    phi = np.arcsin((MIDFOOT - root[0]) / np.hypot(a, b)) + np.arctan(b / a)
    u, f = V(np.sin(phi), 0, np.cos(phi)), V(np.cos(phi), 0, -np.sin(phi))
    T = lambda up, fw=0, y=0: root + u * up + f * fw + Y * y
    return j, T, np.array([f, Y, u]), phi


def body(d):
    j, T, R, phi = pose(d)
    P = []  # ('c', p1, p2, r1, r2, cor) ou ('e', centro, raios, rot, cor)
    cap = lambda a, b, r1, r2, c=GRAY: P.append(("c", a, b, r1, r2, c))
    ell = lambda c0, r, c=GRAY, rot=R: P.append(("e", c0, V(*r), rot, c))
    ell(T(.02), (.095, .14, .09))                                 # pelve
    # Short preto ajustado, cobrindo a região glútea sem esconder as coxas.
    ell(T(-.04, -.012), (.14, .17, .125), SHORTS, R)
    for s in (1, -1):
        cap(T(-.035, -.015, .075 * s), T(-.145, -.015, .075 * s), .092, .076, SHORTS)
    cap(T(.05), T(.24, .008), .108, .105)                          # lombar/abdômen
    ell(T(.34, .005), (.105, .165, .15))                           # caixa torácica
    # Segmentação suave do reto abdominal, sem transformar o tronco em uma placa lisa.
    for row in range(3):
        for s in (1, -1):
            ell(T(.305 - row * .047, .116, .031 * s), (.027, .026, .031), GRAY, R)
    for s in (1, -1):
        ell(T(.39, .048, .075 * s), (.040, .085, .055))            # peitoral
        cap(T(.30, -.04, .10 * s), T(.42, -.035, .13 * s), .05, .055)  # dorsal
        cap(T(.53, -.02, .02 * s), T(.455, -.025, .17 * s), .048, .045)  # trapézio
        ankle, foot, knee, hip = j[s]
        ell(T(-.005, -.052, .07 * s), (.072, .078, .092), SECONDARY) # glúteo secundário
        ax = unit(knee - hip); n = unit(np.cross(ax, Y))
        cap(hip, knee, .093, .056)
        cap(hip + ax * .07 + n * .038, knee - ax * .07 + n * .024, .067, .040, RED)         # quadríceps
        cap(hip + ax * .20 + n * .02 + Y * .035 * s, knee - ax * .09 + Y * .03 * s, .058, .033, RED)  # vasto lateral
        cap(hip + ax * .08 - n * .03, knee - ax * .06 - n * .022, .060, .034)               # posterior
        ell(knee + n * .012, (.047, .048, .047), SKIN, np.eye(3))
        cap(knee, ankle, .053, .033)
        sx = unit(ankle - knee); back = -unit(np.cross(sx, Y))
        cap(knee + sx * .08 + back * .025, knee + sx * .22 + back * .022, .056, .035)       # panturrilha
        cap(ankle + foot * -.045 + V(0, 0, -.045), ankle + foot * .17 + V(0, 0, -.058), .042, .030, DARK)
        cap(ankle + V(0, 0, .01), ankle + V(0, 0, -.04), .038, .042, DARK)
        sh, hand = T(.44, -.01, .20 * s), T(.52, -.085, .40 * s)
        v = hand - sh; dist = np.linalg.norm(v); v /= dist
        along = (.29**2 - .27**2 + dist**2) / (2 * dist)
        pole = -.9 * R[2] - .45 * R[0]; pole = unit(pole - v * pole.dot(v))
        elbow = sh + v * along + pole * np.sqrt(.29**2 - along**2)
        ell(sh, (.06, .065, .067))                                  # deltoide
        cap(sh, elbow, .055, .039); cap(elbow, hand, .043, .026)
        ell(hand, (.036, .040, .036), SKIN)
    hu = V(np.sin(phi / 2), 0, np.cos(phi / 2)); hf = V(hu[2], 0, -hu[0]); HR = np.array([hf, Y, hu])
    neck = T(.50, .005); head = neck + hu * .175
    cap(neck, head - hu * .04, .050, .045, SKIN)
    ell(head, (.092, .078, .112), SKIN, HR)  # cabeça lisa, sem traços faciais
    return P, T(.52, -.085)


def sdf(prim, p):
    if prim[0] == "c":
        _, a, b, r1, r2, _ = prim
        ab = b - a
        h = np.clip((p - a) @ ab / ab.dot(ab), 0, 1)
        return np.linalg.norm(p - a - h[..., None] * ab, axis=-1) - (r1 + (r2 - r1) * h)
    _, c, r, rot, _ = prim
    q = (p - c) @ rot.T
    k0 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / (np.linalg.norm(q / r**2, axis=-1) + 1e-9)


def bounds(prim, m=.05):
    if prim[0] == "c":
        r = max(prim[3], prim[4]) + m
        return np.minimum(prim[1], prim[2]) - r, np.maximum(prim[1], prim[2]) + r
    r = prim[2].max() + m
    return prim[1] - r, prim[1] + r


def mesh(prims):
    lo = V(-.55, -.55, -.03)
    axes = [np.arange(l, h, VOX, dtype=np.float32) for l, h in zip(lo, V(.55, .55, 1.95))]
    field = np.ones([len(a) for a in axes], np.float32)
    k = .018
    for pr in prims:
        sl = tuple(slice(*np.searchsorted(a, (l, h))) for a, l, h in zip(axes, *bounds(pr)))
        g = np.stack(np.meshgrid(*[a[s] for a, s in zip(axes, sl)], indexing="ij"), -1)
        new, old = sdf(pr, g).astype(np.float32), field[sl]
        h = np.clip(.5 + .5 * (old - new) / k, 0, 1)
        field[sl] = old * (1 - h) + new * h - k * h * (1 - h)
    v, faces, normals, _ = marching_cubes(field, 0, spacing=(VOX,) * 3)
    v = v + lo
    col, weight = np.zeros((len(v), 3)), np.full(len(v), 1e-12)
    for pr in prims:
        l, h = bounds(pr, .02)
        i = np.where(((v > l) & (v < h)).all(1))[0]
        w = np.exp(-np.clip(sdf(pr, v[i]), -.01, .05) / .004)
        col[i] += w[:, None] * pr[-1]; weight[i] += w
    return np.hstack([v, normals, col / weight[:, None]])[faces.ravel()].astype("f4")


def cylinder(a, b, r, color, n=48):
    ax = unit(b - a); e1 = unit(np.cross(ax, V(0, 0, 1))); e2 = np.cross(ax, e1)
    out = []
    for i in range(n):
        d0, d1 = (e1 * np.cos(t) + e2 * np.sin(t) for t in (2 * np.pi * i / n, 2 * np.pi * (i + 1) / n))
        for p, nn in [(a + d0 * r, d0), (b + d0 * r, d0), (b + d1 * r, d1), (a + d0 * r, d0), (b + d1 * r, d1), (a + d1 * r, d1),
                      (a, -ax), (a + d0 * r, -ax), (a + d1 * r, -ax), (b, ax), (b + d0 * r, ax), (b + d1 * r, ax)]:
            out.append([*p, *nn, *color])
    return np.array(out, "f4")


ctx = moderngl.create_standalone_context(backend="egl") if sys.platform == "linux" else moderngl.create_standalone_context()
prog = ctx.program(
    vertex_shader="""#version 330
    in vec3 p, n, c; uniform vec3 R, U, W; uniform vec2 ctr, sc; out vec3 vn, vc;
    void main(){ gl_Position = vec4((dot(p,R)-ctr.x)*sc.x, (dot(p,U)-ctr.y)*sc.y, -dot(p,W)*.4, 1);
      vn = vec3(dot(n,R), dot(n,U), dot(n,W)); vc = c; }""",
    fragment_shader="""#version 330
    in vec3 vn, vc; uniform float alpha; out vec4 o;
    void main(){ vec3 n = normalize(vn); if(n.z<0.) n = -n;
      float l = .48 + .14*n.y + .42*max(dot(n,normalize(vec3(-.4,.5,.75))),0.) + .22*max(dot(n,normalize(vec3(.6,.2,.7))),0.);
      float rim = pow(1.-n.z, 2.4);
      float specular = pow(max(dot(n,normalize(vec3(-.25,.65,.72))),0.),18.);
      o = vec4(vc*l + vec3(.14,.15,.19)*rim + vec3(.10,.11,.14)*specular, alpha); }""")
# (x na tela, y, largura, altura, px por metro, direção da câmera, altura central)
AZ = np.radians(8)
VIEWS = [(0, 160, 660, 830, 430, V(np.sin(AZ), -np.cos(AZ), 0), .91),
         (660, 160, 420, 830, 305, V(1, 0, 0), .91)]


@lru_cache
def buffers(w, h):  # reutilizados: recriar a cada quadro esgota a memória
    return (
        ctx.framebuffer(
            ctx.renderbuffer((w, h), 4, samples=4),
            ctx.depth_renderbuffer((w, h), samples=4),
        ),
        ctx.simple_framebuffer((w, h), 4),
    )


def render(view, body_mesh, bar):
    _, _, w, h, ppm, toward, cz = view
    right = unit(np.cross(V(0, 0, 1), toward))
    msaa, out = buffers(w, h)
    msaa.use(); ctx.clear(*(int(BG[i:i + 2], 16) / 255 for i in (1, 3, 5)), 1)
    ctx.enable(moderngl.DEPTH_TEST | moderngl.BLEND)
    prog["R"], prog["U"], prog["W"] = tuple(right), (0, 0, 1), tuple(toward)
    prog["ctr"], prog["sc"] = (float(V(MIDFOOT, 0, 0) @ right), cz), (2 * ppm / w, 2 * ppm / h)

    def draw(data, alpha=1.0):
        prog["alpha"] = alpha
        buf = ctx.buffer(data.tobytes()); vao = ctx.vertex_array(prog, buf, "p", "n", "c")
        vao.render(); vao.release(); buf.release()

    steel = (.75, .78, .80)
    half = .70
    draw(body_mesh)
    draw(cylinder(bar - Y * half, bar + Y * half, .016, steel))
    side = abs(toward[1]) > .5
    if side:
        msaa.depth_mask = False
    for s in (-1, 1) if not side else (1, -1):
        draw(cylinder(bar + Y * s * .59, bar + Y * s * .65, .20, (.40, .45, .43)), .22 if side else 1)
    msaa.depth_mask = True
    if side:  # ponta da barra por cima das anilhas, para mostrar o apoio no trapézio
        draw(cylinder(bar - Y * .72, bar - Y * .65, .022, steel))
    ctx.copy_framebuffer(out, msaa)
    img = Image.frombytes("RGB", (w, h), out.read(components=3)).transpose(Image.FLIP_TOP_BOTTOM)
    return img


def font(size, bold=False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(name, size)


def compose(idx, d):
    prims, bar = body(d)
    body_mesh = mesh(prims)
    frame = Image.new("RGB", (SIZE, SIZE), BG)
    for view in VIEWS:
        frame.paste(render(view, body_mesh, bar), view[:2])
    g = ImageDraw.Draw(frame, "RGBA")
    floor = 160 + 830 / 2 + VIEWS[0][6] * VIEWS[0][4]
    g.line([(30, floor + 2), (630, floor + 2)], fill="#33423A", width=4)
    f2 = 160 + 830 / 2 + VIEWS[1][6] * VIEWS[1][4]
    g.line([(690, f2 + 2), (1050, f2 + 2)], fill="#33423A", width=4)
    for y in range(250, int(floor), 26):  # trajetória da barra = meio do pé
        g.line([(330, y), (330, y + 12)], fill=(255, 255, 255, 80), width=2)
    g.line([(660, 185), (660, 960)], fill="#1C2621", width=2)
    # Keep only discreet orientation labels; phase names and coaching copy live in the app UI.
    g.text((28, 185), "LATERAL", font=font(22, True), fill="#8FA096")
    g.text((688, 185), "FRONTAL", font=font(22, True), fill="#8FA096")
    return frame


def timeline():
    for idx, (_, sec, a, b, *_rest) in enumerate(PHASES):
        n = round(sec * FPS)
        for i in range(n):
            t = i / n
            yield idx, a + (b - a) * t**3 * (t * (6 * t - 15) + 10)  # jerk mínimo


def check():
    for d in np.linspace(0, 1, 21):
        j, T, _, phi = pose(d)
        for ankle, foot, knee, hip in j.values():
            assert abs(np.linalg.norm(knee - ankle) - SHANK) < 1e-9 and abs(np.linalg.norm(hip - knee) - THIGH) < 1e-9
            assert abs(np.cross(foot, knee - ankle)[2]) < 1e-9, "joelho fora da linha do pé"
        assert abs(T(.52, -.085)[0] - MIDFOOT) < 1e-9, "barra fora do meio do pé"
        assert 0 < np.degrees(phi) < 45, "tronco fora da faixa"
    frames = list(timeline())
    expected_frames = round(sum(phase[1] for phase in PHASES) * FPS)
    assert len(frames) == expected_frames == 372, "duration and 60 FPS frame count"
    assert round(PHASES[2][1] * FPS) == 12, "bottom pause must remain 0.2 seconds"
    assert frames[0][1] == frames[-1][1] == 0 and PHASES[0][4:] == PHASES[-1][4:], "loop"


if __name__ == "__main__":
    check()
    if len(sys.argv) == 3 and sys.argv[1] == "--preview":  # PNG com 4 poses
        sheet = Image.new("RGB", (SIZE * 2, SIZE * 2))
        for n, (i, d) in enumerate([(0, 0), (1, .5), (2, 1), (3, .75)]):
            sheet.paste(compose(i, d), (n % 2 * SIZE, n // 2 * SIZE))
        sheet.save(sys.argv[2]); sys.exit()
    root = Path(__file__).resolve().parent.parent
    tag = md5(Path(__file__).read_bytes()).hexdigest()[:8]  # mudou o script, muda o cache
    cache = Path(tempfile.gettempdir()) / f"squat_frames_{tag}"; cache.mkdir(exist_ok=True)  # permite retomar
    names = []
    for idx, d in timeline():
        png = cache / f"{idx % 4}_{d:.5f}.png"
        if not png.exists():
            compose(idx, d).save(png.with_suffix(".tmp"), "PNG", compress_level=1)
            png.with_suffix(".tmp").rename(png)
        names.append(png)
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow",
         "-crf", "17", "-tune", "animation", "-profile:v", "high", "-level", "4.2", "-colorspace", "bt709",
         "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart",
         str(root / "assets/exercises/squat-barbell.mp4")], stdin=subprocess.PIPE)
    for png in names:
        ff.stdin.write(png.read_bytes())
    ff.stdin.close()
    sys.exit(ff.wait())
