"""Venue-specific structures visible in the 25-degree architectural cutaway.

Model coordinates are illustrative. Leave the central field and near roof out of the section.
"""

import math
from mathutils import Vector
from blender_buccaneer_cove import build_buccaneer_cove

X = (1, 0, 0)
Y = (0, 1, 0)


def beam(m, a, b, width=2, material=3):
    a, b = Vector(a), Vector(b)
    direction = (b - a).normalized()
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 0.001:
        side = Vector((1, 0, 0))
    side.normalize()
    cross = direction.cross(side)
    ring = [
        (side * u + cross * v) * width / 2
        for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    for i in range(4):
        j = (i + 1) % 4
        m.panel([a + ring[i], a + ring[j], b + ring[j], b + ring[i]], material)


def roof(m, xs, front, back, white=20):
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        p, q, r, s = front(a), front(b), back(b), back(a)
        m.panel([p, q, r, s], white)
        beam(m, p, q, 2.8)
        beam(m, p, s, 2.5)
        foot = (s[0], s[1], s[2] - 14)
        beam(m, foot, p, 2)
        beam(m, foot, r, 1.4)
        if i % 3 == 0:
            beam(m, foot, (s[0], s[1] + 9, 22), 3)
            m.block((p[0], p[1] - 1, p[2] - 2), X, 4, 1, 0.9, 8)


def roof_slice(points, far_edge):
    """Slice roof skin and its trim at the far side of the hero section."""
    result = []
    for a, b in zip(points, points[1:] + points[:1]):
        inside_a, inside_b = a[1] >= far_edge, b[1] >= far_edge
        if inside_a:
            result.append(a)
        if inside_a != inside_b:
            t = (far_edge - a[1]) / (b[1] - a[1])
            result.append(tuple(x + (y - x) * t for x, y in zip(a, b)))
    return result


def arcroof(m, length, y, depth, z, curve, material=20):
    xs = [length * (i / 12 - 1) for i in range(25)]

    def front(x):
        arch = 1 - (x / length) ** 2
        return (x, y - depth * arch, z + curve * arch)

    roof(
        m,
        xs,
        front,
        lambda x: (x, y + 14, z + 10 + curve * (1 - (x / length) ** 2)),
        material,
    )


def gallery(m, x, y, z, length, floors, brick=False):
    for j in range(floors):
        h = z + j * 8
        m.block((x, y, h), X, length, 13, 1.7, 10 if brick else 1)
        m.block((x, y + 1, h + 1.7), X, length - 2, 6, 5.9, 9)
        for i in range(round(length / 14)):
            m.block(
                (x - length / 2 + i * 14 + 5, y - 3, h + 1),
                X,
                2.6 if brick else 1,
                4,
                7,
                10 if brick else 3,
            )
    m.block((x, y, z + floors * 8), X, length + 3, 16, 2.1, 3)


def glazed_end(m, sign, length, z, height, peaked=False, edge=412):
    x = sign * edge
    for i in range(18):
        y = length * (i / 18 - 0.5) + 30
        h = height + (1 - abs(i - 9) / 9) * 18 if peaked else height
        m.block((x, y, z), Y, length / 18 - 0.7, 3, h, 9)
        beam(m, (x - sign * 2, y, z), (x - sign * 2, y, z + h), 1.8)
        if i % 3 == 0:
            beam(
                m, (x - sign * 3, y, z), (x - sign * 3, y + length / 18 * 2, z + h), 1.4
            )
        m.block((x, y, z + h), Y, length / 18 + 1, 4, 2, 3)


def elliptical(m, a, b, z, thick, depth, material=3, start=0, end=math.tau):
    for i in range(80):
        p, q = [start + (end - start) * v / 80 for v in (i, i + 1)]

        def pt(t, inner, h):
            return ((a - inner) * math.cos(t), (b - inner) * math.sin(t), z + h)

        m.panel([pt(p, 0, 0), pt(q, 0, 0), pt(q, 0, thick), pt(p, 0, thick)], material)
        m.panel(
            [
                pt(p, 0, thick),
                pt(q, 0, thick),
                pt(q, depth, thick),
                pt(p, depth, thick),
            ],
            material,
        )
        m.panel(
            [
                pt(p, depth, 0),
                pt(q, depth, 0),
                pt(q, depth, thick),
                pt(p, depth, thick),
            ],
            material,
        )


def metlife(m):
    # Open aluminum louvers and back-of-bowl column line.
    for z in range(97, 116, 4):
        elliptical(m, 500, 381, z, 1.7, 5, 3, -0.15, math.pi + 0.15)
    for i in range(43):
        t = math.pi * i / 42
        beam(
            m,
            (498 * math.cos(t), 380 * math.sin(t), 69),
            (498 * math.cos(t), 380 * math.sin(t), 117),
            2.7,
        )
    gallery(m, 0, 358, 65, 473, 2)


def allegiant(m):
    # Keep the north glazing and torch between the two north boards. Retain a
    # thin ETFE roof section and cut the cable net back with the ceiling skin.
    glazed_end(m, -1, 140, 35, 92, edge=428)
    arcroof(m, 435, 371, 34, 99, 9, 21)
    for x in range(-375, 376, 30):
        beam(m, (x, 374, 112), (x * 0.94, 337, 106), 0.95, 1)
    for i in range(16):
        t = math.tau * i / 16
        beam(
            m,
            (-382 + 5 * math.cos(t), 29 + 5 * math.sin(t), 21),
            (-382 + 11 * math.cos(t + 0.35), 29 + 11 * math.sin(t + 0.35), 95),
            2.8,
            16,
        )
    for i in range(7):
        t = math.tau * i / 7
        beam(
            m,
            (-382 + 7 * math.cos(t), 29 + 7 * math.sin(t), 94),
            (-381 + i % 3, 30, 103 + i % 4),
            2.7,
            22,
        )


def paycor(m):
    arcroof(m, 300, 365, 66, 74, 34)
    for x in (-229, -92, 92, 229):
        beam(m, (x, 369, 73), (x, 369, 128), 3.5)
        for dx in (-33, 33):
            beam(m, (x, 369, 126), (x + dx, 319, 103), 1.2)


def raymond_james(m):
    build_buccaneer_cove(m)
    for j in range(7):
        x, y = 386 + (j % 2) * 5, 80 + j * 11
        h = 15 + (j % 3) * 3
        m.block((x, y, 7), Y, 10, 10, h, 14 if j % 2 else 10)
        for d in (-1, 1):
            m.panel(
                [
                    (x + d * 7, y - 6, 7 + h),
                    (x + d * 7, y + 6, 7 + h),
                    (x, y + 6, 12 + h),
                    (x, y - 6, 12 + h),
                ],
                15,
            )
        m.block((x - 5.3, y, 10), Y, 4, 1, 7, 2)
        m.block((x - 6, y, 15), Y, 10, 3, 0.8, 15)
        for d in (-4, 4):
            m.block((x - 6, y + d, 7), Y, 0.8, 0.9, 9, 14)
            m.block((x - 5.4, y + d, 17), Y, 2, 1.2, 3, 9)
    # Piles, boardwalk and low palms on the village terrace.
    m.block((375, 112, 7), Y, 83, 9, 1.3, 15)
    for y in (80, 101, 137):
        beam(m, (378, y, 8), (376, y + 2, 31), 1.6, 14)
        for i in range(7):
            t = math.tau * i / 7
            m.panel(
                [
                    (376, y + 2, 31),
                    (
                        376 + 4 * math.cos(t) - math.sin(t),
                        y + 2 + 4 * math.sin(t) + math.cos(t),
                        33,
                    ),
                    (376 + 9 * math.cos(t), y + 2 + 9 * math.sin(t), 28),
                ],
                23,
            )


def sofi(m):
    arcroof(m, 458, 365, 43, 91, 30, 21)
    # Suspended hollow oval, raised into the roof section to uncover the routes.
    top = 148
    for i in range(96):
        t, q = math.tau * i / 96, math.tau * (i + 1) / 96

        def rim(angle, inset, drop):
            return (
                (144 - inset) * math.cos(angle),
                (96 - inset) * math.sin(angle),
                top - drop * (16 + 16 * math.cos(angle) ** 2),
            )

        for inset in (0, 4.5):
            m.panel(
                [
                    rim(t, inset, 0),
                    rim(q, inset, 0),
                    rim(q, inset, 1),
                    rim(t, inset, 1),
                ],
                9,
            )
            beam(m, rim(t, inset, 1), rim(q, inset, 1), 1.2, 3)
        m.panel([rim(t, 0, 0), rim(q, 0, 0), rim(q, 4.5, 0), rim(t, 4.5, 0)], 3)
        if i % 8 == 0:
            beam(m, rim(t, 2, 0), (159 * math.cos(t), 108 * math.sin(t), 176), 1.2)


def state_farm(m):
    for x in (-275, 275):
        beam(m, (x, 311, 105), (x, 380, 95), 5)
    arcroof(m, 383, 359, 30, 83, 29, 20)


def mercedes_benz(m):
    for i in range(8):
        t = math.tau * i / 8
        if math.sin(t) < -0.1:
            continue
        pts = [
            (455 * math.cos(t + d), 338 * math.sin(t + d), 111 + h)
            for d, h in ((0, 0), (0.78, 0), (0.91, 10))
        ]
        pts.append((298 * math.cos(t + 0.6), 237 * math.sin(t + 0.6), 120))
        cut = roof_slice(pts, 246)
        if len(cut) >= 3:
            m.panel(cut, 20)
            for a, b in zip(cut, cut[1:] + cut[:1]):
                beam(m, a, b, 2)
    # LED cabinets face the field from the inner rim of the roof opening.
    # Scale the source's continuous strip (1,075 × 58 ft) to the cutaway ellipse.
    a, b = 164, 84
    circumference = math.pi * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b)))
    height = circumference * 58 / 1075
    elliptical(m, a + 4, b + 4, 111, height, 4, 3)
    elliptical(m, a, b, 112, height - 2, 1, 9)
    for i in range(13):
        theta = math.pi * i / 12
        beam(
            m,
            (a * math.cos(theta), b * math.sin(theta), 111 + height),
            (298 * math.cos(theta), 237 * math.sin(theta), 120),
            2.4,
        )
    glazed_end(m, -1, 209, 37, 49, True)


def mt_bank(m):
    for side in (-1, 1):
        gallery(m, side * 296, 282, 48, 77, 3)


def highmark(m):
    elliptical(m, 505, 365, 108, 4, 63, 20, 0, math.pi)
    for i in range(35):
        t = math.pi * i / 34
        beam(
            m,
            (500 * math.cos(t), 360 * math.sin(t), 81),
            (443 * math.cos(t), 303 * math.sin(t), 110),
            2.3,
        )


def bank_of_america(m):
    for x in (-289, 289):
        gallery(m, x, 277, 27, 47, 2)
        for d in (-21, 21):
            m.block((x + d, 277, 21), X, 7, 15, 31, 0)


def soldier_field(m):
    m.block((0, 329, 54), X, 486, 20, 4, 0)
    for x in range(-231, 232, 14):
        m.block((x, 329, 58), X, 4.8, 5, 21, 20)
        m.block((x, 329, 78), X, 7, 7, 2, 20)
    m.block((0, 329, 80), X, 480, 12, 5, 20)


def huntington_bank(m):
    for row in range(10):
        m.block((385 + row * 3, 0, 31 + row * 1.6), Y, 142, 3, 1.5, 4)
    gallery(m, 0, 349, 61, 432, 2)


def att(m):
    for y in (289, 355):
        pts = [(x, y, 94 + 43 * (1 - (x / 433) ** 2)) for x in range(-432, 433, 24)]
        for a, b in zip(pts, pts[1:]):
            beam(m, a, b, 6.8, 20)
    glazed_end(m, 1, 236, 32, 62)
    m.block((0, 0, 128), X, 82, 48, 36, 2)
    for x in (-59, 59):
        beam(m, (x, 0, 162), (x, 35, 200), 1.7)


def empower(m):
    pts = [(x, 352, 77 + 18 * math.cos(x / 82)) for x in range(-348, 349, 12)]
    for a, b in zip(pts, pts[1:]):
        beam(m, a, b, 3.5, 1)
        beam(m, (a[0], a[1] + 4, 57), a, 1.5)


def ford_field(m):
    gallery(m, 15, 307, 36, 490, 5, True)
    roof(m, range(-240, 241, 24), lambda x: (x, 300, 82), lambda x: (x, 366, 96), 3)


def lambeau(m):
    glazed_end(m, 1, 185, 54, 23)
    for x in (-177, 177):
        gallery(m, x, 317, 55, 126, 2)


def nrg(m):
    for y, z in ((287, 107), (346, 117)):
        for x in range(-348, 348, 29):
            beam(m, (x, y, z), (x + 29, y, z), 3.4, 20)
            beam(m, (x, y, z - 12), (x + 29, y, z - 12), 2.6)
            beam(m, (x, y, z), (x + 14.5, y, z - 12), 2)
            beam(m, (x + 14.5, y, z - 12), (x + 29, y, z), 2)
    glazed_end(m, -1, 214, 44, 47)


def lucas_oil(m):
    glazed_end(m, -1, 250, 28, 48, True)
    gallery(m, 0, 351, 66, 445, 2, True)
    for x in (-335, 335):
        beam(m, (x, 310, 78), (x, 365, 112), 5, 10)


def everbank_2026(m):
    for x in range(-299, 300, 23):
        beam(m, (x, 306, 35), (x, 343, 69), 3.6, 1)
        beam(m, (x, 342, 25), (x, 343, 69), 2.8)
    m.block((0, 308, 39), X, 605, 3, 7, 0)


def arrowhead(m):
    # Exposed scalloped rim on the two sideline crescents.
    for x in range(-300, 300, 15):

        def rim(u):
            return (u, 343 + 19 * math.cos(u / 193), 49 + 40 * math.cos(u / 193))

        beam(m, rim(x), rim(x + 15), 4.3, 1)
        beam(m, (x, 343, 25), rim(x), 2.1)


def hard_rock(m):
    roof(m, range(-408, 409, 34), lambda x: (x, 313, 98), lambda x: (x, 365, 102), 20)
    for x in (-383, 383):
        beam(m, (x, 329, 28), (x, 329, 146), 5, 20)
        for dx in (-65, 65):
            beam(m, (x, 329, 144), (x + dx, 314, 98), 1.6)


def us_bank(m):
    glazed_end(m, -1, 238, 22, 57, True)
    roof(
        m,
        range(-350, 351, 25),
        lambda x: (x, 317, 108 + x * 0.035),
        lambda x: (x, 351, 125 + x * 0.035),
        21,
    )


def gillette(m):
    for i in range(12):
        radius = 10 - i * 0.32
        m.block((-378, 67, 14 + i * 5.3), X, radius * 2, radius * 2, 5.4, 20)
    m.block((-378, 67, 78), X, 21, 20, 4, 3)
    m.block((-378, 67, 82), X, 14, 14, 8, 9)
    m.block((-378, 67, 90), X, 18, 18, 2, 20)


def lincoln_financial(m):
    for x in (-164, 164):
        roof(
            m,
            range(x - 138, x + 139, 23),
            lambda u: (u, 300, 91 + (u - x) * 0.036),
            lambda u: (u, 362, 100),
            3,
        )
    gallery(m, -296, 262, 17, 75, 2, True)


def acrisure(m):
    for x in (382, 402):
        for y in range(-48, 97, 24):
            beam(m, (x, y, 9), (x, y + 24, 45), 2.8, 3)
            beam(m, (x, y, 45), (x, y + 24, 9), 2.8, 3)


def lumen(m):
    arcroof(m, 355, 372, 91, 72, 38, 20)
    for row in range(13):
        m.block((356 + row * 3.1, 0, 11 + row * 2.9), Y, 111, 3.1, 2.3, 5)


def levis(m):
    gallery(m, 0, 301, 32, 497, 6)
    m.block((0, 301, 82), X, 491, 17, 1.8, 23)


def nissan(m):
    for x in (-257, 257):
        for j in range(5):
            m.block((x, 309 + j * 3, 34 + j * 5), X, 39, 10, 2.1, 1)
        beam(m, (x - 19, 310, 34), (x + 19, 325, 55), 2.6)


def northwest(m):
    gallery(m, 0, 331, 53, 501, 2)
    for x in (-348, 348):
        m.block((x, 177, 43), Y, 65, 7, 3.3, 1)


def highmark_1973(m):
    for side in (-1, 1):
        gallery(m, 367, side * 102, 15, 54, 2)
        m.block((354, side * 22, 5), Y, 5, 27, 10, 0)
    m.block((354, 0, 15), Y, 48, 27, 2, 0)
    m.block((365, 0, 4), Y, 42, 2, 11, 2)
    for x in (-239, -95, 95, 239):
        beam(m, (x, 325, 33), (x, 325, 78), 1.9)
        m.block((x, 325, 78), X, 17, 2, 3, 8)


def everbank_pre_renovation(m):
    for side in (-1, 1):
        y = side * 59
        m.block((377, y, 14), Y, 82, 30, 4, 1)
        m.block((374, y, 18), Y, 40, 19, 1, 20)
        m.block((374, y, 19), Y, 37, 16, 0.3, 9)
        for j in range(4):
            position = y - 30 + j * 20
            for edge in (-7, 7):
                m.block((385, position + edge, 18), X, 1, 1, 10, 20)
            m.block((386, position, 28), Y, 17, 13, 1.2, 20)
            m.block((386, position, 29.2), Y, 5, 13, 0.3, 4)


BUILDERS = {
    "highmark-1973": highmark_1973,
    "everbank-pre-renovation": everbank_pre_renovation,
    "metlife": metlife,
    "allegiant": allegiant,
    "paycor": paycor,
    "raymond-james": raymond_james,
    "sofi": sofi,
    "state-farm": state_farm,
    "mercedes-benz": mercedes_benz,
    "mt-bank": mt_bank,
    "highmark": highmark,
    "bank-of-america": bank_of_america,
    "soldier-field": soldier_field,
    "huntington-bank": huntington_bank,
    "att": att,
    "empower": empower,
    "ford-field": ford_field,
    "lambeau": lambeau,
    "nrg": nrg,
    "lucas-oil": lucas_oil,
    "everbank-2026": everbank_2026,
    "arrowhead": arrowhead,
    "hard-rock": hard_rock,
    "us-bank": us_bank,
    "gillette": gillette,
    "lincoln-financial": lincoln_financial,
    "acrisure": acrisure,
    "lumen": lumen,
    "levis": levis,
    "nissan": nissan,
    "northwest": northwest,
}


def model(mesh, slug):
    BUILDERS[slug](mesh)
