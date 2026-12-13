"""Render Intercepted's transparent stadium bowls with Blender.

Run from the repository root with:
  blender -b -t 3 -P scripts/render_stadium_bowls.py -- OUTPUT_DIR [VENUE_SLUG ...]
Use build_stadium_art.py to save individual .blend files and budgeted alpha WebPs.
"""
import argparse
from bisect import bisect_right
import json
import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stadium_superdome
from stadium_sections import build_sections
from stadium_international import build as international_model
from stadium_architecture import model, beam
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
PROFILES = json.loads((ROOT / "frontend/src/stadiumRenderProfiles.json").read_text())
NEUTRAL = json.loads((ROOT / 'frontend/src/neutralStadiumProfiles.json').read_text())
PROFILES.update(NEUTRAL)
PROFILES.update(json.loads((ROOT / "frontend/src/historicalStadiumProfiles.json").read_text()))
PROFILES["caesars-superdome"] = {"venue":"Caesars Superdome","feature":"dome","corner":.59,
                                "seats":"#716451","accent":"#b19765"}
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


def build_event_level(profile, mesh, corner):
    a, b = profile.get("innerAxes", LOWER_AXES)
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


def mount_boards(mesh, slug):
    mounts = json.loads((ROOT / "frontend/src/stadiumBoardMounts.json").read_text())
    up = Vector((0,0,1))
    for board in mounts.get(slug, []):
        if board.get("role") == "curve":
            continue  # Text uses the optical center of the modeled curved LED band.
        angle = math.radians(board["angle"])
        axis = Vector((math.cos(angle),math.sin(angle),0))
        normal = Vector((-axis.y,axis.x,0))
        center = Vector((board["x"],board["y"],board["z"]))
        if slug == "allegiant" and board.get("role") != "ribbon":
            # Cabinet depth and steel go behind the field-facing glass at both ends.
            if normal.dot(Vector((center.x, center.y, 0))) < 0:
                normal.negate()
        width, height = board["w"], board["h"]
        base = center - up * height / 2
        mesh.block(base + normal * 2.45 - up, axis, width+2.4,4.6,height+2,2)
        face = [center + axis * (s*width/2) + up * (v*height/2)
                for s,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
        mesh.panel(face, 9)
        if slug == "allegiant" and board.get("role") != "ribbon":
            # Seat the cabinet on an end-deck support, not legs protruding onto the apron.
            brace = base + normal * 7
            beam(mesh, brace - axis * width * .45, brace + axis * width * .45, 3.2)
            for side in (-.33, .33):
                top = brace + axis * width * side
                beam(mesh, top, top + normal * 17 - up * 19, 3.4)
        elif board.get("role") != "ribbon" and slug != "att":
            for sign in (-1,1):
                foot = base + axis*(sign*width*.33) + normal*4
                beam(mesh,foot,(foot.x,foot.y,7),2.6)
                beam(mesh,foot,(foot.x+normal.x*8,foot.y+normal.y*8,foot.z-11),1.4)


def fit_section(mesh):
    # Compress the elevation of the far stands into the hero crop; the field stays at z=0.
    for i, point in enumerate(mesh.points):
        x,y,z = point
        scale = 1 - .46 * max(0, min(1,(y-90)/185))
        mesh.points[i] = (x, y, z*scale)


def render(slug, path, proof, save_scene):
    profile = PROFILES[slug]
    spec = json.loads(Path(__file__).with_name('stadium-scenes.json').read_text())[slug]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    seats, accent = srgb(profile["seats"]), srgb(profile["accent"])
    # Mix venue colors into a restrained charcoal base, matching the Superdome palette.
    seats = tuple(base + v * .92 for base, v in zip((.028,.032,.037), seats))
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
        material("Machined aluminum", (.23,.27,.30), metallic=.48),
        material("Canopy skin", (.40,.42,.41), metallic=.18),
        material("ETFE pillows", (.23,.32,.38), glow=.20),
        material("Torch light", (.98,.31,.052), glow=2.2),
        material("Roof planting", (.095,.18,.077)),
    ]
    mesh = Mesh()
    corner = profile.get("innerCorner", .32)
    build_event_level(profile, mesh, corner)
    mesh.finish("Event level and service apron", palette)
    mesh = Mesh()
    angles = arc_spacing(0, TAU, (*profile.get("innerAxes", LOWER_AXES),0), corner, 96)
    build_sections(mesh, spec, profile, angles)
    fit_section(mesh)
    mesh.finish("Seating sections and concourses", palette)
    mesh = Mesh()
    if spec.get("benchmark"):
        stadium_superdome.architecture(mesh)
    else:
        (international_model if slug in NEUTRAL else model)(mesh, slug)
    fit_section(mesh)
    mesh.finish(spec["architecture"], palette)
    mesh = Mesh()
    if spec.get("benchmark"):
        stadium_superdome.field(mesh, palette, ROOT, material)
        mesh.finish("Benchmark field reconstruction", palette)
        mesh = Mesh()
    mount_boards(mesh, slug)
    if mesh.faces:
        mesh.finish("Screen cabinets and mounts", palette)
    scene.name = profile["venue"]
    scene["architecture"] = spec["architecture"]
    scene["source"] = spec["reference"]
    if "displayReference" in spec:
        scene["display_source"] = spec["displayReference"]
    scene["scale_note"] = "Illustrative cutaway. Section counts, rise and positions are compositional estimates."

    configure_camera(scene)
    world = bpy.data.worlds.new("Broadcast lighting")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.14,.23,.33,1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .25
    scene.world = world
    source = bpy.data.lights.new("Key light", "SUN")
    sun = bpy.data.objects.new("Key light", source)
    scene.collection.objects.link(sun)
    enclosed = profile["feature"] in {"dome","infinity","halo","brick-glass","asymmetric-glass","sliding-roof","central-board","warehouse"}
    sun.rotation_euler = (.55, -.36, -.42) if enclosed else (.68,.46,-.34)
    source.color = (.87,.94,1) if enclosed else (1,.92,.81)
    source.energy = 2.2
    source.angle = .15
    fill = bpy.data.lights.new("Bowl fill", "AREA")
    fill_obj = bpy.data.objects.new("Bowl fill",fill)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (-65,65,275)
    fill.energy = 2300000
    fill.shape,fill.size = "DISK",320
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.adaptive_threshold = .075
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.08
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(path)
    if save_scene:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(path.with_suffix(".blend")), compress=True)
    if proof:
        scene.render.resolution_percentage = 50
        scene.cycles.samples = 4
    bpy.ops.render.render(write_still=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("venues", nargs="*")
    parser.add_argument("--proof",action="store_true")
    parser.add_argument("--save-scene",action="store_true")
    args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    args.output.mkdir(parents=True,exist_ok=True)
    for slug in args.venues or PROFILES:
        render(slug, args.output.resolve() / f"{slug}.png", args.proof, args.save_scene)


if __name__ == "__main__":
    main()
