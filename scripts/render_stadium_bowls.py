"""Render Intercepted's transparent stadium bowls with Blender.

Run from the repository root with:
  blender -b -t 3 -P scripts/render_stadium_bowls.py -- OUTPUT_DIR [VENUE_SLUG ...]
Encode the PNGs as WebP at quality 84, retaining transparency, for frontend/public/stadiums.
"""
import argparse
from bisect import bisect_right
import json
import math
import random
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_buccaneer_cove import build_buccaneer_cove
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
PROFILES = json.loads((ROOT / "frontend/src/stadiumRenderProfiles.json").read_text())
TAU = math.tau
LOWER_AXES = (344, 220)
FIELD_WALL_HALF_EXTENTS = (297, 181)


def inside_bowl(x, y, a, b, corner):
    return (abs(x) / a) ** (2 / corner) + (abs(y) / b) ** (2 / corner) < 1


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


def build_event_level(profile, mesh, corner):
    a, b = LOWER_AXES
    half_x, half_y = FIELD_WALL_HALF_EXTENTS
    padding = 8
    assert inside_bowl(half_x + padding, half_y + padding, a, b, corner), profile["venue"]

    # The apron is continuous beneath the SVG turf. The same curve starts the seats,
    # so the painted field always sits inside the pitch wall, benches and lower bowl.
    for i in range(160):
        left, right = (TAU * j / 160 for j in (i, i + 1))
        floor = (bowl_point(t, a + 1, b + 1, -1.4, corner) for t in (left, right))
        mesh.panel([Vector((0, 0, -1.4)), *floor], 11)
        strip(mesh, (left, right), (a,b,-1.4), (a,b,4.8), corner, 2)
        strip(mesh, (left, right), (a-2,b-2,4.8), (a+1,b+1,5), corner, 3)
    for side in (-1, 1):
        y = side * 187
        for x in (-96, 96):
            mesh.block((x,y,-.85),(1,0,0),98,2.7,1.8,3)
            mesh.block((x,y+side*2.2,-.65),(1,0,0),97,.7,3,2)
            for xy in (-35,-15,15,35):
                mesh.block((x+xy,y-side*.5,-1.05),(1,0,0),.65,2.6,1.45,1)
        for x in (-155, -39, 35, 161):
            mesh.block((x,y+side*4.15,-1.05),(1,0,0),4.3,2.6,2.5,12)
            mesh.block((x,y+side*4.15,1.45),(1,0,0),4.4,2.65,.22,3)
        # Camera tripods at the edge of the apron and a low service cart off one end.
        for x in (-195, 200):
            for offset in (-1.1, 1.1):
                mesh.block((x+offset,y,-1.1),(1,0,0),.35,.45,3.1,3)
            mesh.block((x,y,1.95),(1,0,0),2.8,1.5,1.45,2)
        for x in (-90,80,185):
            mesh.block((x+side*5,y-side*2,-1.05),(1,0,0),1.15,.9,5.1,12)
            mesh.block((x+side*5,y-side*2,4),(1,0,0),.75,.75,.78,13)
    mesh.block((316,32,-.9),(0,1,0),13,6.7,3.2,3)
    mesh.block((316,28,2.3),(0,1,0),4,6.3,1,12)
    for y in (28,36):
        for x in (313,319):
            mesh.block((x,y,-1.2),(0,1,0),1.9,1.6,1.5,2)


def arc_spacing(start, end, row, corner, count):
    """Distribute rows by physical distance instead of compressing seats around corner angles."""
    divisions = 48
    angles = [start + (end - start) * index / divisions for index in range(divisions + 1)]
    points = [bowl_point(theta, *row, corner) for theta in angles]
    lengths = [0.0]
    for before, after in zip(points, points[1:]):
        lengths.append(lengths[-1] + (after - before).length)
    result = [start]
    for index in range(1, count):
        target = lengths[-1] * index / count
        j = bisect_right(lengths, target) - 1
        fraction = (target - lengths[j]) / (lengths[j + 1] - lengths[j])
        result.append(angles[j] + fraction * (angles[j + 1] - angles[j]))
    return [*result, end]


def build_seating(profile, mesh, corner):
    randomizer = random.Random(profile["venue"])
    # Reference sides follow the playbook: far sideline, right end, near sideline, left end.
    for side, tiers in enumerate(profile["tiers"]):
        center = math.pi / 2 - side * math.pi / 2
        for tier in range(min(2, tiers) if side == 2 else tiers):
            a, b = (axis + tier * 40 for axis in LOWER_AXES)
            height = 5 + tier * 24
            rows = 16 if tier == 0 else 13
            sections = 12 if side % 2 == 0 else 8
            left = center - math.pi / 4
            if tier and profile["end"] in ("open-deck", "hawks-nest", "pirate-cove") and side == 3:
                sections -= 2
                left += .17
            width = math.pi / 2 - (.34 if sections == 6 else 0)
            section_angles = arc_spacing(left, left + width, (a,b,height), corner, sections)
            for row in range(rows):
                depth = 2.85 * row
                p = (a + depth, b + depth, height + row * (1.25 + .12 * tier))
                q = (p[0] + 2.85, p[1] + 2.85, p[2])
                for section, (start, end) in enumerate(zip(section_angles, section_angles[1:])):
                    if profile["end"] == "pirate-cove" and side == 1:
                        midpoint_y = bowl_point((start + end) / 2, a, b, 0, corner).y
                        if -122 < midpoint_y < 105:
                            continue
                    section_arc = end - start
                    subdivisions = 4
                    for i in range(subdivisions):
                        span = (start + section_arc * i / subdivisions,
                                start + section_arc * (i + 1) / subdivisions)
                        strip(mesh, span, p, q, corner, 0)
                        strip(mesh, span, (p[0], p[1], p[2] - 1.25), p, corner, 0)
                        if row == rows - 1:
                            strip(mesh, span, q, (q[0], q[1], q[2] + 2.1), corner, 2)
                            strip(mesh, span, (q[0]-.25, q[1]-.25, q[2]+2.1),
                                  (q[0]+1.4, q[1]+1.4, q[2]+2.3), corner, 3)
                            strip(mesh, span, (q[0]+.4, q[1]+.4, q[2]-1.5),
                                  (q[0]+.4, q[1]+.4, q[2]-.8), corner, 1)
                        if tier and row == 0:
                            previous_rows = 16 if tier == 1 else 13
                            previous_height = 5 + (tier - 1) * 24
                            previous_edge = (a-40+previous_rows*2.85, b-40+previous_rows*2.85,
                                             previous_height+(previous_rows-1)*(1.25+.12*(tier-1)))
                            recess = (a - 1.8, b - 1.8, p[2] - 2.25)
                            strip(mesh, span, previous_edge, recess, corner, 2)
                            strip(mesh, span, recess, p, corner, 3)
                    step = bowl_point(start + .004, p[0]+1.4, p[1]+1.4, p[2], corner)
                    mesh.block(step, tangent(start, p, corner), 3.5, 2.7, .16, 1)
                    if row % 4 == 0:
                        landing = bowl_point(start + .004, p[0]+1.6, p[1]+1.6, p[2], corner)
                        mesh.block(landing, tangent(start, p, corner), .30, .30, 2.68, 3)
                    span_length = (bowl_point(end, *p, corner) - bowl_point(start, *p, corner)).length
                    seats = max(6, round(span_length / 2.38))
                    for angle in arc_spacing(start, end, p, corner, seats)[2:-1]:
                        obj = bowl_point(angle, p[0] + 1.25, p[1] + 1.25, p[2] + .27, corner)
                        tone = randomizer.choices((4, 5, 6), weights=(12, 4, 1))[0]
                        if profile["feature"] == "bleachers":
                            mesh.block(obj, tangent(angle, p, corner), 2.44, 1.23, .29, tone)
                        else:
                            axis = tangent(angle, p, corner)
                            rim = Vector((axis.y, -axis.x, 0))
                            mesh.block(obj, axis, 1.84, 1.43, .28, tone)
                            mesh.block(obj + rim * .52 + Vector((0,0,.23)), axis, 1.84,.42,1.20,tone)
                        if randomizer.random() < .012:
                            mesh.block(obj + Vector((0,0,.91)), tangent(angle, p, corner),
                                       .8,.75,.50,13)
                    if row in (0, rows - 1) and (section + tier) % 3 == 0:
                        theta = (start + end) / 2
                        portal = bowl_point(theta, p[0] - 1.6, p[1] - 1.6, p[2] - 1.3, corner)
                        mesh.block(portal, tangent(theta, p, corner), 5.4, 1.4, 3.1, 2)
            if tier and side != 2:
                for i in range(32):
                    t = left + (i + .5) * width / 32
                    p = (a - 1, b - 1, height - 3.2)
                    strip(mesh, (t - .017, t + .017), p, (p[0], p[1], p[2] + 1.0), corner, 7)


def build_architecture(profile, mesh, corner):
    # Positions are intentionally composed for a field-centered cutaway, leaving the routes clear.
    roof, end = profile["feature"], profile["end"]
    x_axis, y_axis = (1, 0, 0), (0, 1, 0)
    # Roofs and overhead displays are outside the cutaway. Keep end and concourse landmarks.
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

    if end == "pirate-cove":
        build_buccaneer_cove(mesh)
    sides = (1,) if end == "south-video" else (-1,) if end == "west-video" else (-1,1)
    for sign in sides:
        if end not in ("glass","open-deck") and not (end == "pirate-cove" and sign == 1):
            x = sign * (382 if end == "corner-video" else 399)
            y = 150 if end == "corner-video" else 100
            angle = Vector((-.33*sign, 1, 0)).normalized()
            width = 104 if end == "corner-video" else 123
            for y_offset in (-.29, .29):
                base = Vector((x,y,9)) + angle * width * y_offset
                mesh.block(base,angle,4.7,18,49,3)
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
    scene.render.resolution_x, scene.render.resolution_y = 1800, 636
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
    # Mix venue colors into a restrained charcoal base, matching the Superdome palette.
    seats = tuple(base + v * .31 for base, v in zip((.038,.051,.063), seats))
    palette = [
        material("Concrete", (.031,.042,.052)),
        material("Aisles and fascia", (.092,.104,.114)),
        material("Recessed structure", (.009,.017,.024)),
        material("Roof and steelwork", (.12,.157,.183), metallic=.38),
        material("Seats", seats),
        material("Seats in shadow", tuple(v * .65 for v in seats)),
        material("Seats in light", tuple(v * 1.36 for v in seats)),
        material("Team ribbon", tuple(.12 + v * .32 for v in accent), glow=.36),
        material("Fixtures", (.65,.78,1), glow=3.2),
        material("Glazing and LED panels", (.045,.087,.12), glow=.25),
        material("Brick facade", (.153,.081,.061)),
        material("Service apron", (.038,.048,.055)),
        material("Equipment and staff", tuple(.041 + v * .58 for v in accent)),
        material("Staff and equipment highlights", (.32,.27,.19)),
        material("Ship hull · stained oak", (.13,.056,.025)),
        material("Ship deck · worn planks", (.25,.136,.062)),
        material("Ship trim · bronze", (.48,.24,.072), metallic=.30),
        material("Ship · furled canvas and figurehead", (.57,.45,.32)),
        material("Ship pennants", (.48,.025,.025)),
    ]
    mesh = Mesh()
    corner = min(.38, .32 + (profile["corner"] - .43) * .22)
    build_event_level(profile, mesh, corner)
    build_seating(profile, mesh, corner)
    build_architecture(profile, mesh, corner)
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
    source.energy = 1.68
    source.angle = .24
    fill = bpy.data.lights.new("Bowl fill", "AREA")
    fill_obj = bpy.data.objects.new("Bowl fill",fill)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (0,-15,260)
    fill.energy = 2300000
    fill.shape,fill.size = "DISK",320
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.adaptive_threshold = .075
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
