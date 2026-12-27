"""Boneco realista reutilizável (malha e rig MakeHuman, CC0) + estúdio de renderização.
Eixos: x frente, y esquerda, z cima (metros).
Recriar character.npz: python character.py <mpfb2/src/mpfb/data>"""
import gzip, json, sys
from pathlib import Path
import numpy as np
from scipy import sparse
from scipy.spatial.transform import Rotation
from muscles import GROUPS, muscle_map

NPZ = Path(__file__).with_name("character.npz")
V = lambda *a: np.array(a, float)
unit = lambda v: v / np.linalg.norm(v)
smooth = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
TARGETS = {"macrodetails/caucasian-male-young": 1.0,
           "macrodetails/universal-male-young-maxmuscle-averageweight": 1.0,
           "macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions": 1.0,
           "stomach/stomach-tone-incr": 1.0, "torso/torso-muscle-pectoral-incr": .8,
           "torso/torso-muscle-dorsi-incr": .35, "torso/torso-vshape-incr": .35,
           **{f"{d}/{s}-{m}-muscle-incr": k for s in "lr" for d, m, k in
              (("arms", "upperarm", 1), ("arms", "lowerarm", .8), ("arms", "upperarm-shoulder", .7),
               ("legs", "upperleg", .9), ("legs", "lowerleg", .9))}}


def build(data):
    data, verts, groups, g = Path(data), [], {}, None
    for line in open(data / "3dobjs/base.obj"):
        p = line.split()
        if p[0] == "v": verts.append([float(x) for x in p[1:4]])
        elif p[0] == "g": g = p[1]
        elif p[0] == "f": groups.setdefault(g, []).append([int(x.split("/")[0]) - 1 for x in p[1:]])
    verts = np.array(verts)
    for name, k in TARGETS.items():
        for line in gzip.open(data / f"targets/{name}.target.gz", "rt"):
            p = line.split()
            if len(p) == 4 and p[0].isdigit(): verts[int(p[0])] += k * V(*map(float, p[1:]))
    rig = json.load(open(data / "rigs/standard/rig.game_engine.json"))
    rig = rig.get("bones", rig)
    weights = json.load(open(data / "rigs/standard/weights.game_engine.json"))["weights"]
    order = []
    def add(n):
        if n in order or n == "Root": return
        add(rig[n]["parent"]); order.append(n)
    for n in rig: add(n)
    joint = lambda end: verts[np.unique(groups[end["cube_name"]])].mean(0)
    head = np.array([joint(rig[n]["head"]) for n in order])
    W = np.zeros((len(verts), len(order)))
    for i, n in enumerate(order):
        for vi, w in weights.get(n, []): W[vi, i] = w
    faces = np.array(groups["body"])
    used = np.unique(faces)
    remap = np.zeros(len(verts), int); remap[used] = np.arange(len(used))
    v = verts[used][:, [2, 0, 1]]; head = head[:, [2, 0, 1]]
    floor, scale = v[:, 2].min(), 1.78 / np.ptp(v[:, 2])
    fix = lambda a: (a - [0, 0, floor]) * scale
    W = W[used]; W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    np.savez_compressed(NPZ, v=fix(v).astype("f4"), f=remap[faces], w=W.astype("f2"), head=fix(head),
                        names=order, parents=[rig[n]["parent"] for n in order])


def catmull_clark(f, n):
    """Matriz de subdivisão (aplica a vértices e pesos) e novas faces."""
    nf = len(f)
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2), 1)
    edges, ei = np.unique(e, axis=0, return_inverse=True)
    ei = ei.reshape(nf, 4); ne = len(edges)
    M = lambda r, c, shape: sparse.csr_matrix((np.ones(len(r)), (r, c)), shape)
    FP = M(np.repeat(np.arange(nf), 4), f.ravel(), (nf, n)) / 4
    EV = M(np.repeat(np.arange(ne), 2), edges.ravel(), (ne, n))
    EF = M(ei.ravel(), np.repeat(np.arange(nf), 4), (ne, nf))
    inner = np.asarray(EF.sum(1)).ravel() == 2
    EP = sparse.diags(np.where(inner, .25, .5)) @ EV + sparse.diags(inner * .25) @ EF @ FP
    VF = M(f.ravel(), np.repeat(np.arange(nf), 4), (n, nf)); VE = EV.T.tocsr()
    nfv = np.maximum(np.asarray(VF.sum(1)).ravel(), 1); nev = np.maximum(np.asarray(VE.sum(1)).ravel(), 1)
    border = np.zeros(n, bool); border[edges[~inner].ravel()] = True
    k = np.maximum(nev, 3)
    VP = (sparse.diags(1 / nfv / k) @ VF @ FP + sparse.diags(1 / nev / k) @ VE @ EV + sparse.diags((k - 3) / k))
    VP = sparse.diags(~border * 1.0) @ VP + sparse.diags(border * 1.0)
    S = sparse.vstack([VP, EP, FP]).tocsr()
    fp = n + ne + np.arange(nf)
    quads = np.stack([np.stack([f[:, i], n + ei[:, i], fp, n + ei[:, i - 1]], 1) for i in range(4)], 1)
    return S, quads.reshape(-1, 4)


class Character:
    def __init__(self):
        z = np.load(NPZ)
        v, w, q = z["v"].astype(float), z["w"].astype(float), z["f"]
        for _ in range(2):  # resolução suficiente para os sulcos
            S, q = catmull_clark(q, len(v))
            v, w = S @ v, S @ w
        self.v, self.w = v, w.astype("f4")
        self.tri = q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
        self.names, self.parents = list(z["names"]), list(z["parents"])
        self.head = dict(zip(self.names, z["head"]))
        self._faceless()
        self._sculpt()

    def weight(self, *bones):
        return self.w[:, [i for i, n in enumerate(self.names) if n.startswith(bones)]].sum(1)

    def _faceless(self):
        """Cabeça lisa: funde rosto e orelhas num ovoide."""
        v, hw = self.v, self.weight("head")
        core = v[hw > .9]
        c = (core.max(0) + core.min(0)) / 2; r = (core.max(0) - core.min(0)) / 2 * [.96, .80, .99]
        d = v - c
        self.skull, self.skull_r = c, r
        egg = 1 - .2 * np.clip(-d[:, 2] / r[2], 0, 1) ** 2
        rr = np.outer(egg, r); rr[:, 2] = r[2]
        t = smooth((hw - .3) / .55)[:, None]
        v += t * (d / np.linalg.norm(d / rr, axis=1, keepdims=True) + c - v)
        # alisa a costura entre ovoide e pescoço
        e = np.r_[self.tri[:, [0, 1]], self.tri[:, [1, 2]], self.tri[:, [2, 0]]]
        A = sparse.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2)
        A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        m = smooth(self.weight("head", "neck") * 1.5)[:, None] * .6 * (1 - t)
        for _ in range(80): v += m * (A @ v - v)
        self.egg_n = (v - c) / r**2
        self.egg_n /= np.linalg.norm(self.egg_n, axis=1, keepdims=True) + 1e-12
        self.egg_t = smooth((t - .5) / .4)

    def _soften(self, x, times):
        for _ in range(times):
            x = .4 * x + .6 * (self.adj @ x)
        return x

    def _sculpt(self):
        """Volume em cada músculo e sulco contínuo onde um músculo encontra outro."""
        e = np.r_[self.tri[:, [0, 1]], self.tri[:, [1, 2]], self.tri[:, [2, 0]]]
        A = sparse.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(self.v),) * 2)
        self.adj = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        self.dist, self.group, muscle = muscle_map(self.v, self.head, self.weight)
        self.dist = np.where(self.egg_t[:, 0] > 0, -1.0, self.dist)
        label = np.where(self.dist > 0, muscle, 0)
        edge = np.zeros(len(self.v))
        edge[e[label[e[:, 0]] != label[e[:, 1]]].ravel()] = 1
        self.crease = np.clip(2.2 * self._soften(edge, 11), 0, 1)
        v, hz, y = self.v, self.head["thigh_l"][2], np.abs(self.v[:, 1])
        low = hz - .135  # boxer, como na referência
        self.shorts = smooth((.2 - y) / .006) * smooth((v[:, 2] - low) / .006) * smooth((hz + .07 - v[:, 2]) / .006)
        h = self._soften(.0065 * smooth(self.dist / .030), 8) - .0042 * self.crease  # relevo suave, sem placas
        covered = self.shorts * (self.group != GROUPS.index("glutes"))  # o tecido não marca músculo
        self.v += self.normals(self.v) * (h * (1 - .9 * covered))[:, None]
        self.crease *= 1 - covered

    def paint(self, target=("quads", "glutes")):
        """RGB linear por vértice. target: grupos de muscles.GROUPS, pintados por cima do short."""
        col = np.tile(V(.36, .37, .39), (len(self.v), 1))
        blend = lambda m, c: col.__iadd__(m[:, None] * (V(*c) - col))
        blend(self.shorts, (.006, .007, .009))
        on = np.isin(self.group, [GROUPS.index(t) for t in target]) & (self.dist > 0)
        blend(smooth((self._soften(on * 1.0, 3) - .2) / .5), (.60, .022, .012))
        return col * (1 - (.10 + .45 * on) * self.crease)[:, None]  # sem linhas desenhadas

    def normals(self, v):
        a, b, c = (v[self.tri[:, i]] for i in range(3))
        fn = np.cross(b - a, c - a)
        n = np.stack([np.bincount(self.tri.ravel(), np.repeat(fn[:, i], 3), len(v)) for i in range(3)], 1)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

    def pose(self, root, world, local=None):
        """root: nova posição do centro do quadril. world: {osso: rotação}; local: {osso: rotação relativa ao pai}.
        Osso não citado herda do pai. Skinning por dual quaternion. Retorna vértices, normais e juntas."""
        H, R, P, local = self.head, {}, {}, local or {}
        for n, p in zip(self.names, self.parents):
            if p == "Root":
                R[n] = world.get(n, np.eye(3))
                P[n] = root - R[n] @ ((H["thigh_l"] + H["thigh_r"]) / 2 - H[n])
            else:
                R[n] = world[n] if n in world else R[p] @ local.get(n, np.eye(3))
                P[n] = P[p] + R[p] @ (H[n] - H[p])
        q = Rotation.from_matrix([R[n] for n in self.names]).as_quat()[:, [3, 0, 1, 2]]
        q *= np.where(q @ q[0] < 0, -1, 1)[:, None]
        t = np.array([P[n] - R[n] @ H[n] for n in self.names])
        d = .5 * np.c_[-(t * q[:, 1:]).sum(1), t * q[:, :1] + np.cross(t, q[:, 1:])]
        dq = self.w @ np.c_[q, d].astype("f4")
        dq /= np.linalg.norm(dq[:, :4], axis=1, keepdims=True)
        w, r, dw, dv = dq[:, :1], dq[:, 1:4], dq[:, 4:5], dq[:, 5:]
        v = self.v + 2 * np.cross(r, np.cross(r, self.v) + w * self.v) + 2 * (w * dv - dw * r + np.cross(r, dv))
        nrm = self.normals(v)
        nrm += self.egg_t * (self.egg_n @ R["head"].T - nrm)
        return v, nrm, P


GEOM = """#version 330
in vec3 p, n, c; in vec2 m; uniform mat4 view, proj, light; out vec3 wp, wn, vp, vc; out vec2 vm; out vec4 lp;
void main(){ wp=p; wn=n; vc=c; vm=m; vec4 e=view*vec4(p,1); vp=e.xyz; lp=light*vec4(p,1); gl_Position=proj*e; }"""
LIT = """#version 330
in vec3 wp, wn, vp, vc; in vec2 vm; in vec4 lp; uniform vec3 eye, K; uniform sampler2DShadow sm; uniform mat4 view;
layout(location=0) out vec4 o; layout(location=1) out vec4 op; layout(location=2) out vec4 on;
float spec(vec3 n, vec3 v, vec3 l){ return pow(max(dot(n,normalize(v+l)),0.), vm.y)*(vm.y+8.)/25.*max(dot(n,l),0.); }
void main(){
  vec3 n=normalize(wn), v=normalize(eye-wp); if(dot(n,v)<0. && vm.x<0.) n=-n;
  vec3 s=lp.xyz/lp.w*.5+.5; float sh=0.;
  for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++) sh+=texture(sm, vec3(s.xy+vec2(i,j)*.0028, s.z-.0025));
  sh/=25.;
  if(vm.x<0.){ float pool=exp(-dot(wp.xy,wp.xy)*.9); float contact=1.-.45*exp(-dot(wp.xy,wp.xy)*9.);
    o=vec4(mix(vec3(0), vec3(.020,.023,.029)*(.45+.55*sh)*contact, pool),1); }
  else{
    vec3 F=normalize(vec3(1.,.55,0.)*vec3(K.x,K.y,0.)), L=normalize(K);
    vec3 B1=normalize(vec3(-.8,-.75,.45)), B2=normalize(vec3(-.55,.85,.35));
    float wrap=max((dot(n,L)+.25)/1.25,0.);
    vec3 col=vc*(vec3(.10,.11,.13)*(.6+.4*n.z) + 1.35*wrap*(.25+.75*sh)*vec3(1.,.96,.92) + .28*max(dot(n,F),0.)*vec3(.8,.86,1.));
    float fr=pow(1.-max(dot(n,v),0.),3.);
    col+=vm.x*(spec(n,v,L)*sh + .4*spec(n,v,F));
    col+=fr*(vec3(.45,.55,.8)*max(dot(n,B1)+.3,0.)+vec3(.55,.5,.5)*max(dot(n,B2)+.3,0.))*(.25+vc);
    o=vec4(col,1); }
  op=vec4(vp,1); on=vec4(normalize(mat3(view)*n),vm.x<0.?0.:1.); }"""
POST = """#version 330
in vec2 uv; out vec4 o; uniform sampler2D col, pos, nor; uniform float focal;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec3 c=texture(col,uv).rgb, p=texture(pos,uv).xyz; vec4 n=texture(nor,uv); float ao=0.;
  if(n.a>.5){ float r=.09*focal/max(-p.z,.1)*.5, a0=hash(uv)*6.283;
    for(int i=0;i<24;i++){ float a=a0+float(i)*2.3999, k=sqrt((float(i)+.5)/24.);
      vec3 d=texture(pos,uv+vec2(cos(a),sin(a))*r*k).xyz-p; float l=length(d);
      ao+=max(dot(n.xyz,d/max(l,1e-4))-.12,0.)*smoothstep(.16,.04,l); }
    c*=clamp(1.-ao/24.*2.4,.25,1.); }
  if(n.a<.5) c*=smoothstep(.0,.0015,dot(c,c)*1000.);
  c=c*(1.+c*.25)/(1.+c*.55);
  c=pow(c,vec3(1./2.2))*(1.-.22*dot(uv-.5,uv-.5));
  o=vec4(c+(hash(uv+.37)-.5)/255.*step(.002,c.g),1); }"""
QUAD = "#version 330\nin vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0,1); }"


class Studio:
    """Fundo infinito escuro, luz principal com sombra, contraluz, oclusão ambiente, supersampling 2x."""
    def __init__(self, size=1080, azimuth=-52, elevation=7, target=(0, 0, .91), height=1.98, dist=6.0):
        import moderngl
        from PIL import Image
        self.mgl, self.Image, self.size = moderngl, Image, size
        self.ctx = ctx = (moderngl.create_standalone_context(backend="egl") if sys.platform == "linux"
                          else moderngl.create_standalone_context())
        big = (size * 2,) * 2
        a, e, t = np.radians(azimuth), np.radians(elevation), V(*target)
        eye = t + dist * V(np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e))
        f = 2 * dist / height
        proj = np.array([[f, 0, 0, 0], [0, f, 0, 0], [0, 0, -1.01, -.201], [0, 0, -1, 0]])
        key = unit(V(np.cos(a + .6), np.sin(a + .6), 3.2))
        light = np.diag([1 / 1.5, 1 / 1.5, -1 / 4, 1]) @ self._look(t + key * 3, t)
        self.geo = ctx.program(GEOM, LIT); self.post = ctx.program(QUAD, POST)
        self.depth = ctx.program("#version 330\nin vec3 p; uniform mat4 light; void main(){gl_Position=light*vec4(p,1);}",
                                 "#version 330\nvoid main(){}")
        for prog, name, m in [(self.geo, "view", self._look(eye, t)), (self.geo, "proj", proj),
                              (self.geo, "light", light), (self.depth, "light", light)]:
            prog[name].write(m.T.astype("f4").tobytes())
        self.geo["eye"], self.geo["K"] = tuple(eye), tuple(key)
        self.post["focal"] = f
        self.shadow = ctx.depth_texture((2048, 2048))
        self.sfbo = ctx.framebuffer(depth_attachment=self.shadow)
        self.shadow.compare_func = "<="; self.shadow.repeat_x = self.shadow.repeat_y = False
        self.tex = [ctx.texture(big, 4, dtype="f4") for _ in range(3)]
        self.gfbo = ctx.framebuffer(self.tex, ctx.depth_renderbuffer(big))
        self.out = ctx.simple_framebuffer(big, 3)
        self.quad = ctx.vertex_array(self.post, ctx.buffer(V(-1, -1, 3, -1, -1, 3).astype("f4").tobytes()), "p")
        s = 40.0
        self.floor = np.array([[x, y, 0, 0, 0, 1, 0, 0, 0, -1, 1] for x, y in
                               [(-s, -s), (s, -s), (s, s), (-s, -s), (s, s), (-s, s)]], "f4")

    @staticmethod
    def _look(eye, target):
        w = unit(eye - target); r = unit(np.cross(V(0, 0, 1), w)); u = np.cross(w, r)
        M = np.eye(4); M[:3, :3] = [r, u, w]; M[:3, 3] = -M[:3, :3] @ eye
        return M

    def render(self, meshes):
        """meshes: (vértices (N, 11), triângulos ou None) = posição, normal, cor linear, (especular, brilho)."""
        ctx, mgl = self.ctx, self.mgl
        offset = np.cumsum([0] + [len(m) for m, _ in meshes])
        data = np.vstack([m for m, _ in meshes]).astype("f4")
        index = np.concatenate([(np.arange(len(m)) if t is None else t.ravel()) + o for (m, t), o in zip(meshes, offset)])
        ctx.enable(mgl.DEPTH_TEST)
        bufs = [ctx.buffer(data.tobytes()), ctx.buffer(self.floor.tobytes())]
        ibo = ctx.buffer(index.astype("i4").tobytes())
        vd = ctx.vertex_array(self.depth, [(bufs[0], "3f 32x", "p")], ibo)
        vg = [ctx.vertex_array(self.geo, [(bufs[0], "3f 3f 3f 2f", "p", "n", "c", "m")], ibo),
              ctx.vertex_array(self.geo, bufs[1], "p", "n", "c", "m")]
        self.sfbo.use(); ctx.clear(depth=1); vd.render()
        self.gfbo.use(); self.gfbo.clear(0, 0, 0, 0, depth=1); self.shadow.use(0)
        for v in vg: v.render()
        ctx.disable(mgl.DEPTH_TEST); self.out.use()
        for i, (name, t) in enumerate(zip(("col", "pos", "nor"), self.tex)):
            t.use(i + 1); self.post[name] = i + 1
        self.quad.render()
        for o in [vd, *vg, ibo, *bufs]: o.release()
        img = self.Image.frombytes("RGB", self.out.size, self.out.read())
        return img.transpose(self.Image.FLIP_TOP_BOTTOM).resize((self.size,) * 2, self.Image.LANCZOS)


if __name__ == "__main__":
    build(sys.argv[1])
    print(NPZ, NPZ.stat().st_size)
