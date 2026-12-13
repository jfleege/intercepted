"""Architecture for the eight explicitly scheduled 2026 international grounds."""

import math
from stadium_architecture import arcroof, beam, elliptical, gallery, roof, X


def mcg(m):
    elliptical(m, 503, 393, 95, 3, 41, 20, 0, math.pi)
    for i in range(6):
        t = math.tau * (i + 0.25) / 6
        x, y = 475 * math.cos(t), 356 * math.sin(t)
        if y < -70:
            continue  # Near superstructure removed for the cutaway.
        beam(m, (x, y, 8), (x, y, 152), 4.5, 20)
        for j in range(6):
            m.block((x + (j - 2.5) * 4, y, 150), X, 3.2, 3, 6, 8)


def maracana(m):
    elliptical(m, 505, 382, 102, 2, 30, 20, 0, math.pi)
    for i in range(46):
        t = i * math.pi / 45
        beam(
            m,
            (500 * math.cos(t), 377 * math.sin(t), 112),
            (475 * math.cos(t), 352 * math.sin(t), 102),
            1.2,
        )


def tottenham(m):
    arcroof(m, 375, 351, 29, 96, 9, 3)
    for y in (-65, 65):
        for dy in (-29, 29):
            beam(m, (421, y, 17), (420, y + dy, 74), 5, 20)
            beam(m, (420, y + dy, 74), (403, y + dy * 1.5, 93), 3.2, 20)


def wembley(m):
    arcroof(m, 376, 358, 30, 86, 11, 20)
    for i in range(48):

        def point(j, dy=0):
            t = math.pi * j / 48
            return (
                421 * math.cos(t),
                348 - 71 * math.sin(t) + dy,
                50 + 100 * math.sin(t) + dy * 0.35,
            )

        for dy in (-3, 3):
            beam(m, point(i, dy), point(i + 1, dy), 2.6, 20)
        beam(m, point(i, -3), point(i + 1, 3), 1.6, 20)
        if i % 3 == 0:
            a = point(i)
            beam(m, a, (a[0] * 0.93, 337, 88), 0.95, 1)


def france(m):
    elliptical(m, 505, 381, 96, 4, 29, 20, 0, math.pi)
    for i in range(10):
        t = math.pi * i / 9
        x, y = 496 * math.cos(t), 377 * math.sin(t)
        beam(m, (x * 1.03, y * 1.03, 26), (x, y, 128), 3.6, 1)
        beam(m, (x, y, 126), (x * 0.94, y * 0.92, 99), 1.4)


def bernabeu(m):
    roof(m, range(-375, 376, 25), lambda x: (x, 298, 112), lambda x: (x, 367, 123), 3)
    for x in (-370, 370):
        beam(m, (x, -35, 114), (x, 366, 114), 4.5, 20)
    for y in (-42, 42):
        m.block((0, y, 129), X, 312, 3, 12, 9)
    for x in (-155, 155):
        m.block((x, 0, 129), (0, 1, 0), 86, 3, 12, 9)


def allianz(m):
    for i in range(34):
        t = math.pi * (i + 0.5) / 34

        def point(dx, dy, h):
            return (
                (497 + dy) * math.cos(t + dx),
                (358 + dy) * math.sin(t + dx),
                96 + h,
            )

        for depth in (0, -22):
            corners = [
                point(-0.048, depth, 0),
                point(0, depth - 12, 1),
                point(0.048, depth, 0),
                point(0, depth + 12, -1),
            ]
            for j in range(4):
                m.panel([corners[j], corners[(j + 1) % 4], point(0, depth, 5)], 21)


def banorte(m):
    gallery(m, 0, 318, 48, 498, 3)
    arcroof(m, 410, 373, 67, 106, 3, 20)
    for x in range(-366, 367, 24):
        beam(m, (x, 373, 98), (x, 316, 103), 2.8, 1)


BUILDERS = {
    "mcg": mcg,
    "maracana": maracana,
    "tottenham": tottenham,
    "wembley": wembley,
    "france": france,
    "bernabeu": bernabeu,
    "allianz": allianz,
    "banorte": banorte,
}


def build(mesh, slug):
    BUILDERS[slug](mesh)
