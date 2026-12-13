"""blender -b --python-exit-code 1 -P scripts/audit_stadium_scenes.py -- OUTPUT_DIRECTORY"""

from array import array
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stadium_sightlines import visible_mounts

ROOT = Path(__file__).resolve().parents[1]
specs = json.loads((ROOT / "scripts/stadium-scenes.json").read_text())
mounts = json.loads((ROOT / "frontend/src/stadiumBoardMounts.json").read_text())
sightlines = json.loads((ROOT / "frontend/src/stadiumBoardSightlines.json").read_text())
output = Path(sys.argv[sys.argv.index("--") + 1])
seen_seating, seen_architecture = set(), set()
errors = []


def fingerprint(mesh):
    coords = array("f", [0]) * (3 * len(mesh.vertices))
    mesh.vertices.foreach_get("co", coords)
    return hashlib.sha256(coords.tobytes()).hexdigest()


for slug, spec in specs.items():
    bpy.ops.wm.open_mainfile(filepath=str((output / f"{slug}.blend").resolve()))
    scene = bpy.context.scene
    seating = scene.objects["Seating sections and concourses"].data
    landmark = next(
        o
        for o in scene.objects
        if o.type == "MESH" and spec["architecture"].startswith(o.name)
    )
    if visible_mounts(scene, mounts.get(slug, []), landmark) != sightlines.get(slug):
        errors.append(
            f"{slug}: scoreboard sightline manifest is stale; regenerate it from the final .blend files"
        )
    landmark = landmark.data
    for mesh, seen in ((seating, seen_seating), (landmark, seen_architecture)):
        digest = fingerprint(mesh)
        if digest in seen or not mesh.polygons:
            errors.append(f"{slug}: empty or duplicated {mesh.name}")
        seen.add(digest)
    cabinets = scene.objects.get("Screen cabinets and mounts")
    flat_faces = [face for face in mounts.get(slug, []) if face.get("role") != "curve"]
    for face in (
        board for board in mounts.get(slug, []) if board.get("role") == "curve"
    ):
        leds = [
            poly.vertices[:]
            for poly in landmark.polygons
            if landmark.materials[poly.material_index].name == "Glazing and LED panels"
        ]
        surface = BVHTree.FromPolygons([v.co for v in landmark.vertices], leds)
        center = Vector(tuple(face[k] for k in ("x", "y", "z")))
        if surface.find_nearest(center)[3] > 0.02:
            errors.append(
                f"{slug}: animated text anchor misses the modeled LED surface"
            )
    if flat_faces:
        tree = KDTree(len(cabinets.data.vertices))
        for vertex in cabinets.data.vertices:
            tree.insert(vertex.co, vertex.index)
        tree.balance()
    for face in flat_faces:
        center = Vector(tuple(face[k] for k in ("x", "y", "z")))
        angle = math.radians(face["angle"])
        across = Vector((math.cos(angle), math.sin(angle), 0)) * face["w"] / 2
        up = Vector((0, 0, face["h"] / 2))
        if any(
            tree.find(center + dx * across + dz * up)[2] > 0.01
            for dx in (-1, 1)
            for dz in (-1, 1)
        ):
            errors.append(f"{slug}: screen corners differ from frontend mount")
    print(
        f"AUDIT {slug}: {len(seating.polygons)} seating faces, {len(landmark.polygons)} landmark faces"
    )
if errors:
    raise ValueError("\n".join(errors))
print(
    f"Verified {len(specs)} distinct seating meshes and {len(specs)} distinct landmark meshes."
)
