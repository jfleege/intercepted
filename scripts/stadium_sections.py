"""Build the authored seating sections. Stations start at the right end and run counterclockwise."""

import math
import random
from mathutils import Vector


def boundary(t, offset, corner, axes, inner_corner):
    # Four superellipse quadrants sampled in chord-length order by the caller.
    corner = inner_corner + (corner - inner_corner) * min(1, offset / 110)
    x, y = math.cos(t), math.sin(t)
    return Vector(
        (
            (axes[0] + offset) * math.copysign(abs(x) ** corner, x),
            (axes[1] + offset) * math.copysign(abs(y) ** corner, y),
            0,
        )
    )


def build_sections(mesh, spec, profile, angles):
    rng = random.Random(profile["venue"])
    tread, rise = spec["treadAndRise"]
    corner = profile["corner"]
    axes = profile.get("innerAxes", (344, 220))
    inner_corner = profile.get("innerCorner", 0.32)
    up = Vector((0, 0, 1))
    for bay, (left, right) in enumerate(zip(angles, angles[1:])):
        mid = (left + right) / 2
        station = mid / (math.pi / 4)
        i = int(station)
        blend = station - i
        near = max(0, -math.sin(mid))
        offset, z = 0, 5
        for tier, stations in enumerate(spec["rows"]):
            rows = round((1 - blend) * stations[i % 8] + blend * stations[(i + 1) % 8])
            # Cut away camera-side decks so a raster stand never projects over the SVG turf.
            if tier and near > 0.32:
                rows = round(rows * max(0, 1 - (near - 0.32) * 3))
            if not rows:
                continue
            if (
                profile["venue"] == "Raymond James Stadium"
                and abs(math.sin(mid)) < 0.29
                and math.cos(mid) > 0
            ):
                continue  # Keep the north concourse clear for the ship and village.
            step = rise * (1 + tier * 0.19)
            if tier:
                z += 6 + tier * 2
                offset -= 3
            for row in range(rows):
                a = boundary(left, offset, corner, axes, inner_corner) + z * up
                b = boundary(right, offset, corner, axes, inner_corner) + z * up
                c = boundary(right, offset + tread, corner, axes, inner_corner) + z * up
                d = boundary(left, offset + tread, corner, axes, inner_corner) + z * up
                axis = (b - a).normalized()
                length = (b - a).length
                normal = ((c + d - a - b) / 2).normalized()
                if not row and tier:
                    mesh.panel([a, b, b - up * 7, a - up * 7], 2)
                    mesh.panel([a - up * 0.5, b - up * 0.5, b - up * 1.8, a - up * 1.8], 7)
                mesh.panel([a, b, c, d], 0)
                mesh.panel([a - up * step, b - up * step, b, a], 0)
                aisle = a + normal * 0.35
                mesh.panel(
                    [
                        aisle,
                        aisle + axis * 2,
                        aisle + axis * 2 + normal * (tread - 0.5),
                        aisle + normal * (tread - 0.5),
                    ],
                    1,
                )
                portal = tier < 2 and bay % (4 + tier) == 1 and 3 <= row <= 5
                if portal:
                    v = a + axis * 2.2
                    mesh.panel([v, v + axis * 6, v + axis * 6 + up * 3.4, v + up * 3.4], 2)
                start = 9 if portal else 2.8
                chairs = max(1, int((length - start - 0.8) / 2.5))
                pitch = (length - start - 0.8) / chairs
                for seat in range(chairs):
                    v = a + axis * (start + seat * pitch) + normal * 0.8 + up * 0.42
                    w = axis * (pitch - 0.28)
                    tone = rng.choices((4, 5, 6), (10, 4, 3))[0]
                    back = normal * 1.05
                    mesh.panel([v, v + w, v + w + back, v + back], tone)
                    if profile["feature"] != "bleachers":
                        top = up * 1.32 + normal * 0.29
                        mesh.panel(
                            [v + back, v + w + back, v + w + back + top, v + back + top], tone
                        )
                if row == rows - 1:
                    mesh.panel([d, c, c + up * 1.8, d + up * 1.8], 3)
                offset += tread
                z += step
            offset += 3
