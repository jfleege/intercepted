"""Render the player sprite sheet with Blender. R/G/B encode jersey, helmet, and pants.

blender -b -P scripts/render_playbook_players.py -- /tmp/playbook-players.png
The rows are six running poses, a ready stance, a stationary carry, a throw, and six running carries.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

CELL = 80
ROWS = 15
PITCH = 2.75
ANGLE = math.radians(25)


def material(name, rgb, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = .65
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Specular IOR Level"].default_value = .15
    return mat


def player(at, pose, colors):
    jersey, helmet, pants, trim, skin, shoes = colors

    def oval(center, scale, mesh, direction=None):
        part = bpy.data.objects.new("Player mesh", mesh)
        bpy.context.scene.collection.objects.link(part)
        part.location = at(center)
        part.scale = scale
        part.rotation_euler = (at(direction) - at((0,0,0))).to_track_quat("Z", "Y").to_euler() if direction else (0,0,at.angle)

    def limb(start, end, width, depth, mat):
        a, b = Vector(start), Vector(end)
        oval((a + b) / 2, (width, depth, (b - a).length / 2 + .035), mat, b-a)

    ready, carry, throwing = pose == 6, pose == 7, pose == 8
    carrying_run = pose >= 9
    stride_pose = pose - 9 if carrying_run else pose
    running = pose < 6 or carrying_run
    bob = .04 * math.cos(stride_pose * math.tau / 3) if running else -.04
    hip = (0, 0, .96 + bob)
    chest = (.13 if running else .07, 0, 1.48 + bob)
    limb(hip, chest, .17, .24, jersey)
    oval(chest, (.17,.32,.15), jersey)
    oval((0,0,.94+bob), (.16,.202,.18), pants)
    oval((chest[0]+.058,0,1.75+bob), (.169,.15,.198), helmet)
    oval((chest[0]+.208,0,1.686+bob), (.068,.115,.088), shoes)
    for side in (-1, 1):
        phase = (stride_pose / 6 + (0 if side > 0 else .5)) * math.tau
        stride = math.sin(phase) if running else .26 * side
        rise = max(0, math.cos(phase)) if running else 0
        knee = (.17+.42*stride,side*.135,.49+.19*rise)
        toe = (.73*stride-.03,side*.163,.092+.41*rise)
        limb((0,side*.128,hip[2]), knee,.132,.113,pants)
        oval(knee,(.102,.097,.12),pants)
        limb(knee,toe,.073,.079,trim)
        oval((toe[0]+.058,toe[1],toe[2]-.02), (.153,.082,.066), shoes)
        shoulder = (chest[0],side*.235,chest[2])
        oval(shoulder,(.143,.134,.132),jersey)
        elbow = (.02-.35*stride,side*.33,1.12+bob)
        hand = (elbow[0]+.28,side*.28,1.32+bob)
        if carry or ready:
            elbow = (.11,side*.31,1.16)
            hand = (.29,side*.10,1.31) if carry else (.26,side*.32,1.08)
        if carrying_run and side == -1:
            elbow = (.12,-.31,1.14 + bob)
            hand = (.32,-.12,1.27 + bob)
        if throwing and side == -1:
            elbow = (-.11,-.33,1.60)
            hand = (.27,-.31,1.94)
        limb(shoulder, elbow, .082,.080,jersey)
        limb(elbow, hand, .062,.067,skin)
        oval(hand,(.074,.062,.068),trim)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    materials = [material(name, color) for name, color in (
        ("Jersey", (.80,.006,.006)), ("Helmet", (.006,.82,.006)), ("Pants", (.006,.006,.80)),
        ("Tape and gloves", (.44,.44,.44)), ("Skin", (.13,.10,.082)), ("Cleats and facemask", (.024,.024,.024)))]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10)
    template = bpy.context.object
    for face in template.data.polygons:
        face.use_smooth = True
    parts = [template.data.copy() for _ in materials]
    for mesh, mat in zip(parts, materials):
        mesh.materials.append(mat)
    bpy.data.objects.remove(template, do_unlink=True)
    camera_data = bpy.data.cameras.new("Playbook camera")
    camera = bpy.data.objects.new("Playbook camera",camera_data)
    scene.collection.objects.link(camera)
    camera.location = (0,-40*math.cos(ANGLE),40*math.sin(ANGLE))
    camera.rotation_euler = (-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = PITCH * ROWS
    scene.render.resolution_x = CELL * 8
    scene.render.resolution_y = CELL * ROWS
    for row in range(ROWS):
        for column in range(8):
            angle = math.tau * column / 8
            rotation = Matrix.Rotation(angle, 3, "Z")
            lift = ((ROWS - 1) / 2 - row)*PITCH - .82
            offset = Vector(((column - 3.5)*PITCH,lift*math.sin(ANGLE),lift*math.cos(ANGLE)))

            def at(coordinates):
                return offset + rotation @ Vector(coordinates)

            at.angle = angle
            player(at,row,parts)

    for name, angle, energy in (("Key", (.35,-.41,-.30),2.35), ("Fill", (.82,.69,.30),.72)):
        data = bpy.data.lights.new(name,"SUN")
        data.energy = energy
        light = bpy.data.objects.new(name,data)
        light.rotation_euler = angle
        scene.collection.objects.link(light)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -.4
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(Path(sys.argv[-1]).resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
