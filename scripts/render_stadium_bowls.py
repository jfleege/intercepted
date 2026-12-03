"""Render Intercepted's transparent stadium bowls with Blender.

Run from the repository root with:
  blender -b -t 3 -P scripts/render_stadium_bowls.py -- OUTPUT_DIR [VENUE_SLUG ...]
Encode the PNGs as WebP at quality 84, retaining transparency, for frontend/public/stadiums.
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
PROFILES = json.loads((ROOT / "frontend/src/stadiumRenderProfiles.json").read_text())
TAU = math.tau


def srgb(color):
    encoded = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4 for v in encoded)


def material(name, color, glow=0, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .57
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = glow
    return mat


class Mesh:
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []

    def block(self, center, direction, width, depth, height, material_index):
        center = Vector(center)
        along = Vector(direction) * width / 2
        across = Vector((-direction[1], direction[0], 0)) * depth / 2
        lower = [center - along - across, center + along - across,
                 center + along + across, center - along + across]
        upper = [v + Vector((0, 0, height)) for v in lower]
        start = len(self.points)
        self.points.extend(lower + upper)
        self.faces.extend(tuple(start + i for i in face) for face in (
            (3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)))
        self.colors.extend([material_index] * 6)

    def panel(self, points, material_index):
        start = len(self.points)
        self.points.extend(points)
        self.faces.append(tuple(range(start, start + len(points))))
        self.colors.append(material_index)

    def finish(self, name, palette):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for mat in palette:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set("material_index", self.colors)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)


def bowl_point(theta, a, b, z, corner):
    x, y = math.cos(theta), math.sin(theta)
    return Vector((a * math.copysign(abs(x) ** corner, x),
                   b * math.copysign(abs(y) ** corner, y), z))


def strip(mesh, span, inner, outer, corner, index):
    left, right = span
    mesh.panel([bowl_point(t, *row, corner) for t, row in
                ((left, inner), (right, inner), (right, outer), (left, outer))], index)


def tangent(theta, row, corner):
    return (bowl_point(theta + .001, *row, corner) -
            bowl_point(theta - .001, *row, corner)).normalized()


def build_seating(profile, mesh, corner):
    randomizer = random.Random(profile["venue"])
    # Reference sides follow the playbook: far sideline, right end, near sideline, left end.
    for side, tiers in enumerate(profile["tiers"]):
        center = math.pi / 2 - side * math.pi / 2
        for tier in range(tiers):
            a, b = 335 + tier * 44, 213 + tier * 37
            height = 5 + tier * 23
            if side == 2:
                height -= max(0, tier - 1) * 8
            rows = 15 if tier == 0 else 11
            sections = 10 if side % 2 == 0 else 8
            left = center - math.pi / 4
            if tier and profile["end"] in ("open-deck", "hawks-nest", "pirate-cove") and side == 3:
                sections -= 2
                left += .17
            section_arc = (math.pi / 2 - (.34 if sections == 6 else 0)) / sections
            for row in range(rows):
                depth = 2.85 * row
                p = (a + depth, b + depth, height + row * (1.25 + .12 * tier))
                q = (p[0] + 2.85, p[1] + 2.85, p[2])
                for section in range(sections):
                    start = left + section * section_arc
                    end = start + section_arc
                    subdivisions = 4
                    for i in range(subdivisions):
                        span = (start + section_arc * i / subdivisions,
                                start + section_arc * (i + 1) / subdivisions)
                        strip(mesh, span, p, q, corner, 0)
                        strip(mesh, span, (p[0], p[1], p[2] - 1.25), p, corner, 0)
                        if row == rows - 1:
                            strip(mesh, span, q, (q[0], q[1], q[2] + 1.5), corner, 1)
                        if tier and row == 0:
                            strip(mesh, span, (p[0], p[1], p[2] - 4), p, corner, 2)
                    if row % 2 == 0:
                        step = bowl_point(start + .007, *p, corner)
                        mesh.block(step, tangent(start, p, corner), 3, 3.2, .27, 1)
                    span_length = (bowl_point(end, *p, corner) - bowl_point(start, *p, corner)).length
                    seats = max(6, round(span_length / 2.65))
                    for seat in range(2, seats - 1):
                        angle = start + section_arc * seat / seats
                        obj = bowl_point(angle, p[0] + 1.25, p[1] + 1.25, p[2] + .27, corner)
                        tone = randomizer.choices((4, 5, 6), weights=(6, 2, 1))[0]
                        if profile["feature"] == "bleachers":
                            mesh.block(obj, tangent(angle, p, corner), 2.44, 1.23, .29, tone)
                        else:
                            mesh.block(obj, tangent(angle, p, corner), 1.68, 1.05, 1.19, tone)
                    if row in (0, rows - 1) and (section + tier) % 3 == 0:
                        theta = (start + end) / 2
                        portal = bowl_point(theta, p[0] - 1.6, p[1] - 1.6, p[2] - 1.3, corner)
                        mesh.block(portal, tangent(theta, p, corner), 5.4, 1.4, 3.1, 2)
            if tier and side != 2:
                for i in range(32):
                    t = left + (i + .5) * section_arc * sections / 32
                    p = (a - 1, b - 1, height - 3.2)
                    strip(mesh, (t - .017, t + .017), p, (p[0], p[1], p[2] + 1.0), corner, 7)


def build_architecture(profile, mesh, corner):
    # Positions are intentionally composed for a field-centered cutaway, leaving the routes clear.
    roof, end = profile["feature"], profile["end"]
    x_axis, y_axis = (1, 0, 0), (0, 1, 0)
    if roof in ("canopy", "wing-roof", "sliding-roof", "infinity", "halo", "central-board",
                "dome", "asymmetric-glass"):
        long_roof = roof in ("wing-roof", "sliding-roof")
        left, right = (.27, math.pi - .27) if long_roof else (-.36, math.pi + .36)
        for i in range(80):
            span = (left + (right-left)*i/80, left+(right-left)*(i+1)/80)
            inset = 18 if roof == "wing-roof" else 29
            z = 80 + 8 * math.sin(span[0]) if roof == "asymmetric-glass" else 82
            strip(mesh, span, (494-inset, 349-inset, z + 1), (506, 366, z + 13), corner, 3)
            strip(mesh, span, (496-inset, 351-inset, z - 1), (494-inset, 349-inset, z + 1), corner, 1)
            if i % 5 == 0:
                t = (span[0] + span[1]) / 2
                p = bowl_point(t, 482-inset, 337-inset, z - .9, corner)
                mesh.block(p, tangent(t, (482-inset, 337-inset, z), corner), 8, 2, .7, 8)

    if roof in ("halo", "infinity"):
        # Render the far-facing portion of the venue's overhead video ring.
        dimensions = (320, 237, 69) if roof == "halo" else (253, 184, 62)
        for i in range(50):
            span = (.18 + (math.pi-.36)*i/50, .18 + (math.pi-.36)*(i+1)/50)
            a, b, z = dimensions
            strip(mesh, span, (a,b,z), (a,b,z+8.5), .62, 2)
            strip(mesh, span, (a-.8,b-.8,z+.7), (a-.8,b-.8,z+5.9), .62, 7 if i % 5 == 0 else 9)

    if roof == "central-board":
        mesh.block((0, 200, 91), x_axis, 292, 38, 21, 2)
        mesh.block((0, 179.8, 94), x_axis, 276, 1, 15, 9)
        for x in range(-124,125,31):
            mesh.block((x, 179, 96), x_axis, 15, 1, 1.6, 7)

    if roof in ("warehouse", "brick-glass", "suite-tower", "colonnade", "undulating", "renovation"):
        z = 62 if roof == "colonnade" else 55 if roof == "renovation" else 71
        length = 440 if roof in ("warehouse","suite-tower") else 520
        facade = 10 if roof in ("warehouse", "brick-glass") else 0
        if roof != "renovation":
            mesh.block((0, 333, z), x_axis, length, 12, 4, facade)
        for i in range(18):
            x = -length / 2 + length * (i+.5)/18
            if roof == "colonnade":
                mesh.block((x, 330, z), x_axis, 4.8, 6, 20, 1)
            elif roof in ("renovation", "undulating"):
                raised = (1 + math.cos(x / 72)) * 4 if roof == "undulating" else 6
                mesh.block((x, 334, z + raised), x_axis, length/18-.45, 5, 2.5, 3)
                mesh.block((x, 334, z - 13), x_axis, 2, 3, 22, 1)
            else:
                mesh.block((x, 334, z-3), x_axis, 5, 14, 24, facade)
                for y in (z+2, z+9, z+16):
                    mesh.block((x+8, 330, y), x_axis, length/24, 1, 4.5, 9)
        if roof in ("colonnade", "warehouse", "suite-tower"):
            mesh.block((0, 332, z+20),x_axis,length+8,14,2.7,1)

    sides = (1,) if end == "south-video" else (-1,) if end == "west-video" else (-1,1)
    for sign in sides:
        if end not in ("glass","open-deck"):
            x = sign * (390 if end == "corner-video" else 411)
            y = 150 if end == "corner-video" else 100
            angle = Vector((-.33*sign, 1, 0)).normalized()
            width = 104 if end == "corner-video" else 123
            for y_offset in (-.29, .29):
                base = Vector((x,y,22)) + angle * width * y_offset
                mesh.block(base,angle,3.4,13,36,3)
            mesh.block((x,y,55),angle,width+5,10,25,2)
            mesh.block((x-sign*5.6,y,58),angle,width,1,18,9)
            mesh.block((x-sign*6.2,y,60),angle,width*.86,.8,1.7,7)
        if end == "glass":
            x = sign * 421
            mesh.block((x,128,51),y_axis,165,6,36,9)
            for y in range(51,206,14):
                mesh.block((x-sign*2,y,51),y_axis,1.2,8,36,3)

    if end in ("lighthouse", "torch"):
        x = -418
        for level in range(8):
            width = (20 if end == "lighthouse" else 30) - level * 1.25
            mesh.block((x,134,29+level*7),x_axis,width,width,7,1 if end == "lighthouse" else 3)
        mesh.block((x,134,86),x_axis,16,16,5,8 if end == "torch" else 9)
    if end in ("hawks-nest", "open-deck"):
        for row in range(9):
            mesh.block((-349-row*3.9,62,13+row*2.45),y_axis,112,3.6,1.9,5 if end == "hawks-nest" else 0)


def configure_camera(scene):
    angle = math.radians(25)
    data = bpy.data.cameras.new("Playbook projection")
    camera = bpy.data.objects.new("Playbook projection", data)
    scene.collection.objects.link(camera)
    camera.location = (0, -900 * math.cos(angle), 900 * math.sin(angle))
    camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
    data.sensor_fit = "HORIZONTAL"
    data.sensor_width = 36
    data.lens = 1330 * 36 / 1500
    data.shift_y = (259 - 265) / 1500
    data.clip_end = 3000
    scene.camera = camera
    # Same overscan and scale as the Superdome SVG image.
    scene.render.resolution_x, scene.render.resolution_y = 1200, 424
    scene.render.resolution_percentage = 100
    bpy.context.view_layer.update()
    for x, y in ((-292,-175), (-292,175), (292,175), (292,-175)):
        projected = world_to_camera_view(scene, camera, Vector((x,y,0)))
        scale = 1330 / (900 + y * math.cos(angle))
        assert abs(projected.x * 1500 - 180 - (570 + x * scale)) < .01
        assert abs((1 - projected.y) * 530 - (259 - y * math.sin(angle) * scale)) < .01


def render(profile, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    seats, accent = srgb(profile["seats"]), srgb(profile["accent"])
    palette = [
        material("Concrete", (.031,.042,.052)),
        material("Aisles and fascia", (.134,.146,.149)),
        material("Recessed structure", (.009,.017,.024)),
        material("Roof and steelwork", (.12,.157,.183), metallic=.38),
        material("Seats", seats),
        material("Seats in shadow", tuple(v * .65 for v in seats)),
        material("Seats in light", tuple(v * 1.36 for v in seats)),
        material("Team ribbon", accent, glow=.65),
        material("Fixtures", (.65,.78,1), glow=3.2),
        material("Glazing and LED panels", (.045,.087,.12), glow=.25),
        material("Brick facade", (.153,.081,.061)),
    ]
    mesh = Mesh()
    build_seating(profile, mesh, profile["corner"])
    build_architecture(profile, mesh, profile["corner"])
    mesh.finish(profile["venue"], palette)
    configure_camera(scene)
    world = bpy.data.worlds.new("Broadcast lighting")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.14,.23,.33,1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .25
    scene.world = world
    source = bpy.data.lights.new("Key light", "SUN")
    sun = bpy.data.objects.new("Key light", source)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (.46,-.46,-.30)
    source.energy = 1.75
    source.angle = .24
    fill = bpy.data.lights.new("Bowl fill", "AREA")
    fill_obj = bpy.data.objects.new("Bowl fill",fill)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (0,-15,260)
    fill.energy = 2000000
    fill.shape,fill.size = "DISK",320
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.adaptive_threshold = .09
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.35
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("venues", nargs="*")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    args.output.mkdir(parents=True,exist_ok=True)
    for slug in args.venues or PROFILES:
        render(PROFILES[slug], args.output.resolve() / f"{slug}.png")


if __name__ == "__main__":
    main()
