"""Buccaneer Cove for the field-facing Raymond James cutaway."""
import math

from mathutils import Vector


def build_buccaneer_cove(mesh):
    # 103 ft along the north-end concourse, using the field's 4.87 units/yard.
    # Pull the stadium-facing bow into sight from the cutaway's low sideline camera.
    origin = Vector((371, -10, 12))
    slope = math.sqrt(1 - .56 ** 2)
    along = Vector((.56, slope, 0))
    across = Vector((-slope, .56, 0))

    def at(x, y, z):
        return origin + x * along + y * across + Vector((0, 0, z))

    def block(x, y, z, length, width, height, index):
        mesh.block(at(x, y, z), along, length, width, height, index)

    def panel(points, index):
        mesh.panel([at(*p) for p in points], index)

    def rod(start, end, thickness, index):
        before, after = (at(*p) for p in (start, end))
        along_rod = (after - before).normalized()
        across_rod = along_rod.cross(Vector((0, 0, 1)))
        if across_rod.length < .01:
            across_rod = along_rod.cross(along)
        across_rod.normalize()
        up = along_rod.cross(across_rod)
        ring = [thickness * (math.cos(i * math.tau / 6) * across_rod +
                             math.sin(i * math.tau / 6) * up) for i in range(6)]
        for i in range(6):
            j = (i + 1) % 6
            mesh.panel([before + ring[i], before + ring[j], after + ring[j], after + ring[i]], index)

    block(0, 0, -15, 189, 60, 13.7, 2)
    block(0, 0, -1.3, 189, 60, 1.3, 14)
    block(0, -24, 0, 183, 14, 1.5, 15)
    for x in range(-87, 91, 9):
        block(x, -24, 1.5, .25, 14, .09, 14)
        block(x, -30, 1.5, .55, .55, 5, 3)
    block(0, -30, 6, 180, .68, .6, 3)

    # Cross-sections of the hull, from the narrow bow to the high, square stern.
    hull = [(-84, .7, 15), (-71, 7, 13), (-47, 13, 11), (-19, 16, 10),
            (21, 15.5, 11), (52, 13, 14), (68, 11, 18), (83, 9, 20)]
    for (x0, w0, z0), (x1, w1, z1) in zip(hull, hull[1:]):
        panel([(x0,-w0,z0),(x1,-w1,z1),(x1,w1,z1),(x0,w0,z0)], 15)
        for sign in (-1, 1):
            for low, high, index in ((0,.36,14),(.36,.41,16),(.41,.71,14),
                                     (.71,.77,16),(.77,.96,14),(.96,1,16)):
                panel([(x, sign * w * (.55 + .45*t), z * t + 2)
                       for x,w,z,t in ((x0,w0,z0,low),(x1,w1,z1,low),
                                       (x1,w1,z1,high),(x0,w0,z0,high))], index)
    panel([(83,-5,2),(83,5,2),(83,9,22),(83,-9,22)], 14)
    block(61, 0, 16, 36, 16, 8, 14)
    block(61, 0, 24, 38, 18, 1, 16)
    for x in (48, 55, 62, 69, 76):
        block(x, -8.2, 19, 3.7, .9, 3.2, 16)
        block(x, -8.8, 19.4, 2.9, .4, 2.4, 2)
    for x in (-49,-38,-27,-16,-5,6,17,28):
        block(x, -14.1, 8.1, 5.2, 2.4, 3.7, 2)
        rod((x,-12,10.4),(x,-19,10.8),.93,3)

    for x, top, boom in ((-44,66,18),(-1,76,24),(43,60,16)):
        rod((x,0,10),(x,0,top),1.05,15)
        for height, width in ((top - 18, boom), (top-8,boom * .70)):
            rod((x,-width,height),(x,width,height),.72,15)
            rod((x,-width*.84,height-.7),(x,width*.84,height-.7),1.18,17)
        for y in (-14, 14):
            rod((x-10,y,13),(x,0,top-5),.23,2)
            rod((x+15,y,13),(x,0,top-5),.23,2)
            for i in range(4, 14):
                t = i / 16
                rod((x-10*(1-t),y*(1-t),13+(top-18)*t),
                    (x+15*(1-t),y*(1-t),13+(top-18)*t),.12,15)
        panel([(x,0,top),(x+12,-2,top-1),(x+10,-1,top-7),(x,0,top-5)], 18)
    rod((-84,0,17),(-105,0,27),1,15)
    rod((-105,0,27),(-44,0,66),.27,2)
    rod((-44,0,66),(-1,0,76),.25,2)
    rod((-1,0,76),(43,0,60),.25,2)
    rod((43,0,60),(82,0,25),.25,2)

    # Bone-colored skull and crossed cutlasses on the side facing the field.
    panel([(-74,-9,16),(-73,-9,20),(-69,-9,23),(-64,-9,23),(-60,-9,20),
           (-59,-9,16),(-62,-9,14),(-63,-9,11),(-70,-9,11),(-71,-9,14)], 17)
    for x in (-71,-65):
        block(x, -9.3, 17, 2.2, .45, 2.4, 2)
    for a, b in (((-78,-9,10),(-56,-9,16)),((-78,-9,16),(-57,-9,10))):
        rod(a,b,.56,17)
