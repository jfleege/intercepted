"""Reconstruct the benchmark's field and roof section for inspection in Blender."""

import math
from pathlib import Path
import bpy
from stadium_architecture import beam, elliptical, gallery, X, Y


def architecture(mesh):
    for axis in (-1, 1):
        gallery(mesh, axis * 174, 341, 56, 292, 3)
    elliptical(mesh, 492, 363, 100, 4, 24, 3, 0, math.pi)
    for i in range(61):
        t = math.pi * i / 60
        x, y = 475 * math.cos(t), 346 * math.sin(t)
        mesh.block((x, y, 100), (math.sin(t), -math.cos(t), 0), 2, 1.6, 1, 8)
    for x, y in ((-318, 229), (318, 229), (318, -228)):
        for z in (24, 41, 57):
            mesh.block((x, y, z), X, 34, 14, 2, 1)
            beam(mesh, (x - 14, y - 5, z + 1), (x + 14, y - 5, z + 16), 2, 16)


def field(mesh, palette, root, make_material):
    grass = len(palette)
    palette.extend(
        [
            make_material("Turf", (0.042, 0.133, 0.058)),
            make_material("Turf alternate", (0.055, 0.158, 0.071)),
            make_material("Field paint", (0.63, 0.65, 0.56)),
            make_material("Saints gold", (0.31, 0.231, 0.128)),
        ]
    )
    mesh.block((0, 0, -0.56), X, 586, 352, 0.6, grass + 2)
    for i in range(10):
        mesh.block((-218.7 + 48.6 * i, 0, 0.04), X, 48.6, 350, 0.02, grass + i % 2)
    for sign in (-1, 1):
        mesh.block((sign * 267.3, 0, 0.04), X, 48.6, 350, 0.02, grass + 3)
        mesh.block((sign * 292, 0, 0.1), Y, 351, 0.9, 0.01, grass + 2)
        mesh.block((0, sign * 175, 0.1), X, 584, 0.9, 0.01, grass + 2)
        beam(mesh, (sign * 298, 0, 0.12), (sign * 298, 0, 23), 0.8, 16)
        beam(mesh, (sign * 298, -20, 23), (sign * 298, 20, 23), 0.75, 16)
        for y in (-20, 20):
            beam(mesh, (sign * 298, y, 23), (sign * 298, y, 45), 0.65, 16)
    for yard in range(101):
        x = (yard - 50) * 4.86
        if yard % 5 == 0:
            mesh.block((x, 0, 0.11), Y, 350, 0.48, 0.02, grass + 2)
        else:
            for y in (-20.23, 20.23):
                mesh.block((x, y, 0.11), Y, 4.38, 0.35, 0.02, grass + 2)

    def lettering(body, x, y, size, rotation):
        curve = bpy.data.curves.new(body, "FONT")
        curve.body = body
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.size = size
        obj = bpy.data.objects.new(body, curve)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = (x, y, 0.22)
        obj.rotation_euler.z = rotation
        curve.materials.append(palette[grass + 2])

    for sign in (-1, 1):
        lettering("SAINTS", sign * 267, 0, 34, sign * math.pi / 2)
        for yard in range(10, 100, 10):
            lettering(
                str(min(yard, 100 - yard)),
                (yard - 50) * 4.86,
                sign * 110,
                7,
                math.pi if sign == 1 else 0,
            )
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0.25))
    obj = bpy.context.object
    obj.name = "Midfield fleur-de-lis"
    obj.scale = (38, 38, 1)
    material = make_material("Packed midfield mark", (1, 1, 1))
    shader = material.node_tree.nodes.get("Principled BSDF")
    tex = material.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(Path(root) / "frontend/public/logos/NO.png"))
    tex.image.pack()
    for name in ("Color", "Alpha"):
        material.node_tree.links.new(
            tex.outputs[name], shader.inputs["Base Color" if name == "Color" else "Alpha"]
        )
    obj.data.materials.append(material)
