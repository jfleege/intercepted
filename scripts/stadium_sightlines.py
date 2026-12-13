"""Export only LED faces the fixed Blender hero camera can actually see.

A projected point can be numerically correct while the LED behind it is blocked by
seats, a roof or the back of its own cabinet. Check the intended face against the
finished scene, not just against an isolated cabinet mesh.
"""

import json
import math
from pathlib import Path
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


def visible_mounts(scene, mounts, landmark):
    camera = scene.camera
    source = camera.matrix_world.translation
    deps = bpy.context.evaluated_depsgraph_get()
    fields = []
    for index, mount in enumerate(mounts):
        center = Vector(tuple(mount[k] for k in ("x", "y", "z")))
        a = math.radians(mount["angle"])
        along = Vector((math.cos(a), math.sin(a), 0))
        up = Vector((0, 0, 1))
        curve = mount.get("role") == "curve"
        # Prefer the complete center. On a partly clipped cabinet, retain only
        # a smaller region that the camera sees, rather than floating text on seats.
        plans = [(0, 0, 0.68, 0.68), (0, 0, 0.50, 0.62), (0, 0, 0.36, 0.56)]
        if not curve and mount.get("role") != "ribbon":
            plans.extend(
                (x, y, 0.36, 0.52)
                for y in (0, -0.16, 0.16)
                for x in (-0.21, 0.21, -0.10, 0.10, 0)
            )
        for offset_u, offset_v, width, height in plans:
            contained = True
            for fu in (-0.5, -0.25, 0, 0.25, 0.5):
                for fv in (-0.5, 0, 0.5):
                    u, v = offset_u + fu * width, offset_v + fv * height
                    p = center + along * u * mount["w"] - up * v * mount["h"]
                    uv = world_to_camera_view(scene, camera, p)
                    sx, sy = uv.x * 1500 - 180, (1 - uv.y) * 530
                    if not 4 <= sx <= 1138 or not 24 <= sy <= 415:
                        contained = False
                        break
                    vector = p - source
                    tolerance = 5.0 if curve else 0.15
                    hit, where, _, polygon, obj, _ = scene.ray_cast(
                        deps,
                        source,
                        vector.normalized(),
                        distance=vector.length + tolerance,
                    )
                    if (
                        not hit
                        or (where - p).length > tolerance
                        or polygon < 0
                        or obj.name
                        != (landmark.name if curve else "Screen cabinets and mounts")
                        or (
                            curve
                            and obj.data.materials[
                                obj.data.polygons[polygon].material_index
                            ].name
                            != "Glazing and LED panels"
                        )
                    ):
                        contained = False
                        break
                if not contained:
                    break
            if contained:
                fields.append([index, offset_u, offset_v, width, height])
                break
    return fields


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    root = Path(__file__).resolve().parents[1]
    mounts = json.loads((root / "frontend/src/stadiumBoardMounts.json").read_text())
    specs = json.loads((root / "scripts/stadium-scenes.json").read_text())
    scenes = Path(args[0])
    overlays = [Path(x) for x in args[2:]] + [scenes]
    results = {}
    for slug, boards in mounts.items():
        blend = next(
            folder / f"{slug}.blend"
            for folder in overlays
            if (folder / f"{slug}.blend").is_file()
        )
        bpy.ops.wm.open_mainfile(filepath=str(blend.resolve()))
        scene = bpy.context.scene
        landmark = next(
            obj
            for obj in scene.objects
            if obj.type == "MESH" and specs[slug]["architecture"].startswith(obj.name)
        )
        results[slug] = visible_mounts(scene, boards, landmark)
        print(f"VISIBLE {slug}: {results[slug]} / {len(boards)}", flush=True)
    Path(args[1]).write_text(
        "{\n"
        + ",\n".join(
            f"  {json.dumps(slug)}: {json.dumps(fields, separators=(',', ':'))}"
            for slug, fields in results.items()
        )
        + "\n}\n"
    )
