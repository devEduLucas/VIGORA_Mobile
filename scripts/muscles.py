"""Mapa muscular do boneco (pose de repouso): contorno de cada músculo, usado para
esculpir os cortes e pintar o músculo-alvo. Para ajustar um músculo, mova os pontos."""
import numpy as np

# Tronco: (distância do centro |y|, altura z), em metros. Espelhado nos dois lados.
FRONT = [
    ("neck", [(.004, 1.475), (.022, 1.47), (.066, 1.575), (.044, 1.59)]),
    ("pecs", [(.005, 1.457), (.06, 1.466), (.17, 1.455), (.135, 1.405), (.06, 1.402), (.005, 1.41)]),     # superior
    ("pecs", [(.005, 1.404), (.06, 1.396), (.135, 1.398), (.18, 1.40), (.155, 1.325), (.10, 1.294), (.04, 1.294), (.005, 1.31)]),
    ("abs", [(.004, 1.286), (.066, 1.289), (.069, 1.229), (.004, 1.232)]),
    ("abs", [(.004, 1.228), (.069, 1.225), (.067, 1.165), (.004, 1.168)]),
    ("abs", [(.004, 1.164), (.066, 1.161), (.061, 1.099), (.004, 1.102)]),
    ("abs", [(.004, 1.098), (.061, 1.095), (.036, .985), (.004, .975)]),
    ("serratus", [(.116, 1.294), (.17, 1.325), (.17, 1.296), (.122, 1.267)]),
    ("serratus", [(.11, 1.261), (.166, 1.291), (.165, 1.262), (.115, 1.236)]),
    ("serratus", [(.104, 1.231), (.16, 1.258), (.158, 1.23), (.108, 1.207)]),
    ("obliques", [(.073, 1.285), (.105, 1.262), (.10, 1.20), (.16, 1.222), (.16, 1.05), (.12, 1.02), (.045, .985), (.07, 1.10), (.074, 1.23)]),
]
BACK = [
    ("traps", [(.004, 1.57), (.05, 1.535), (.175, 1.465), (.07, 1.42), (.03, 1.33), (.004, 1.245)]),
    ("upperback", [(.072, 1.413), (.17, 1.452), (.19, 1.40), (.10, 1.342)]),
    ("upperback", [(.102, 1.334), (.19, 1.392), (.182, 1.345), (.11, 1.31)]),
    ("lats", [(.034, 1.322), (.10, 1.336), (.11, 1.30), (.18, 1.34), (.145, 1.20), (.052, 1.095), (.048, 1.17)]),
    ("lowerback", [(.004, 1.238), (.03, 1.318), (.046, 1.17), (.048, 1.01), (.004, 1.0)]),
    ("obliques", [(.056, 1.085), (.14, 1.19), (.15, 1.065), (.065, 1.052)]),
    ("glutes", [(.035, 1.045), (.13, 1.062), (.19, .995), (.12, .975), (.06, .997)]),          # médio
    ("glutes", [(.005, .993), (.06, .99), (.12, .968), (.18, .985), (.175, .87), (.09, .852), (.005, .875)]),  # máximo
]
# Membros: (ângulo em graus: 0 = frente, + = lado de fora; fração do osso). Raio em metros.
THIGH = [
    ("quads", [(-5, .04), (26, .04), (31, .35), (18, .68), (3, .86), (-8, .68), (-19, .35)]),   # reto femoral
    ("quads", [(26, .04), (78, .09), (114, .35), (104, .76), (58, .95), (3, .93), (3, .86), (18, .68), (31, .35)]),  # vasto lateral
    ("quads", [(-19, .35), (-8, .68), (3, .86), (3, .93), (-10, .98), (-50, .98), (-82, .87), (-66, .72), (-42, .56)]),  # vasto medial
    ("sartorius", [(34, -.02), (-9, .09), (-25, .37), (-47, .59), (-74, .73), (-92, .76), (-62, .53), (-37, .32), (-12, .05), (14, -.03)]),
    ("adductors", [(-24, .10), (-37, .32), (-64, .55), (-100, .74), (-126, .45), (-132, .08), (-70, .03)]),
    ("tfl", [(40, -.02), (80, -.02), (86, .2), (55, .23), (36, .09)]),
    ("hams", [(106, .18), (180, .2), (180, .8), (140, .97), (112, .8), (116, .4)]),
    ("hams", [(-180, .2), (-130, .2), (-110, .6), (-128, .9), (-180, .8)]),
]
SHANK = [
    ("shins", [(5, .08), (45, .06), (58, .25), (35, .6), (8, .82), (2, .4)]),
    ("shins", [(64, .1), (95, .15), (90, .7), (64, .76), (44, .58), (63, .27)]),
    ("calves", [(100, .02), (180, .02), (180, .5), (140, .56), (100, .35)]),
    ("calves", [(-180, .02), (-95, .03), (-78, .3), (-125, .62), (-180, .52)]),
    ("calves", [(-180, .56), (-125, .65), (-74, .36), (-62, .68), (-130, .86), (-180, .8)]),  # sóleo
]
UPPERARM = [
    ("delts", [(-55, -.28), (33, -.3), (45, .08), (56, .43), (18, .26), (-40, .1)]),
    ("delts", [(36, -.32), (128, -.3), (110, .14), (80, .5), (59, .45), (48, .08)]),
    ("delts", [(132, -.28), (180, -.22), (180, .1), (114, .18)]),
    ("biceps", [(-70, .2), (-32, .16), (25, .29), (45, .56), (20, .95), (-20, .95), (-60, .7)]),
    ("triceps", [(85, .52), (114, .22), (180, .14), (180, .82), (120, .86), (70, .66)]),
    ("triceps", [(-180, .12), (-120, .17), (-98, .6), (-140, .86), (-180, .82)]),
]
FOREARM = [
    ("forearms", [(-150, 0), (-22, .06), (-27, .45), (-70, .76), (-130, .5)]),
    ("forearms", [(-16, -.1), (60, -.1), (44, .4), (10, .72), (-22, .45)]),
    ("forearms", [(64, .02), (160, .02), (150, .5), (80, .76), (48, .4)]),
]
LIMBS = [  # (lista, osso, fim, pesos, raio, faixa do osso)
    (THIGH, "thigh", "calf", ("thigh", "pelvis"), .085, (-.06, 1.02)),
    (SHANK, "calf", "foot", ("calf",), .055, (0, .95)),
    (UPPERARM, "upperarm", "lowerarm", ("upperarm", "clavicle"), .055, (-.34, 1.0)),
    (FOREARM, "lowerarm", "hand", ("lowerarm",), .042, (-.1, .85)),
]
GROUPS = sorted({g for table in (FRONT, BACK, THIGH, SHANK, UPPERARM, FOREARM) for g, _ in table})


def signed_distance(p, poly):
    """Distância ao contorno; positiva dentro."""
    d, inside = np.full(len(p), np.inf), np.zeros(len(p), bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        ab, ap = b - a, p - a
        d = np.minimum(d, np.linalg.norm(ap - np.clip(ap @ ab / ab.dot(ab), 0, 1)[:, None] * ab, axis=1))
        if ab[1]:
            inside ^= ((a[1] > p[:, 1]) != (b[1] > p[:, 1])) & (p[:, 0] < a[0] + ab[0] * ap[:, 1] / ab[1])
    return np.where(inside, d, -d)


def muscle_map(v, joints, weight):
    """Para cada vértice: distância ao contorno, índice do grupo e id do músculo (cada lado)."""
    dist, group, muscle = np.full(len(v), -1.0), np.zeros(len(v), int), np.zeros(len(v), int)
    stamped = [0]

    def stamp(idx, pts, table, scale):
        for name, poly in table:
            d = signed_distance(pts, np.array(poly, float) * scale)
            win = d > dist[idx]
            stamped[0] += 1
            dist[idx[win]], group[idx[win]], muscle[idx[win]] = d[win], GROUPS.index(name), stamped[0]

    trunk = (weight("pelvis", "spine", "clavicle", "neck", "thigh", "upperarm") > .5) & (np.abs(v[:, 1]) < .2)
    trunk &= (v[:, 2] > .83) & (v[:, 2] < 1.62)
    for table, side in ((FRONT, v[:, 0] >= .012), (BACK, v[:, 0] < .012)):
        i = np.where(trunk & side)[0]
        stamp(i, np.c_[np.abs(v[i, 1]), v[i, 2]], table, 1)
    for s, sd in ((1, "l"), (-1, "r")):
        for table, bone, end, bones, radius, (t0, t1) in LIMBS:
            a, b = joints[f"{bone}_{sd}"], joints[f"{end}_{sd}"]
            axis = b - a; length = np.linalg.norm(axis); axis = axis / length
            front = np.array([1.0, 0, 0]) - axis[0] * axis; front /= np.linalg.norm(front)
            lat = np.cross(axis, front); lat *= np.sign(lat[1] * s)
            t = (v - a) @ axis / length
            rad = v - a - np.outer(t * length, axis)
            near = weight(*[f"{n}_{sd}" if n != "pelvis" else n for n in bones]) > .45
            i = np.where(near & (v[:, 1] * s > 0) & (t > t0) & (t < t1) & (np.linalg.norm(rad, axis=1) < .17))[0]
            pts = np.c_[np.arctan2(rad[i] @ lat, rad[i] @ front) * radius, t[i] * length]
            stamp(i, pts, table, np.array([np.pi / 180 * radius, length]))
    return dist, group, muscle
