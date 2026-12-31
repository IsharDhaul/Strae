"""The plane: off the wingtip above a cloud deck at night, banking, cabin windows lit.

Rough for now: the aircraft's outline, lamps and lit cabin over a moonlit undercast."""

import math

import bpy
from mathutils import Matrix, Vector, noise

from reveal import assets, common, materials, mesh, plane, train, weather

SPEED = 215.0  # metres a second over the cloud
PUSH = (96, 132)


def _clouds(scene):
    """An undercast far below: billows shaped by noise, lit softly from within as cloud is."""
    size, count = 9000.0, 230
    verts, faces = [], []
    for j in range(count):
        for i in range(count):
            x, y = (i / (count - 1) - 0.5) * size, (j / (count - 1) - 0.5) * size
            p = Vector((x / 950.0, y / 950.0, 0.3))
            billow = noise.fractal(p, 1.0, 2.1, 5, noise_basis="PERLIN_ORIGINAL")
            # Rounded, not creased: a crease in the cloud throws a hard-edged shadow no cloud has.
            heap = math.sqrt(noise.noise(p * 0.35 + Vector((7.1, 3.3, 0))) ** 2 + 0.02) * 2.2
            puff = math.sqrt(noise.noise(p * 3.1 + Vector((1.7, 9.2, 0))) ** 2 + 0.03)
            verts.append((x, y, 95.0 * billow + 150.0 * heap + 60.0 * puff))
    for j in range(count - 1):
        for i in range(count - 1):
            a = j * count + i
            faces.append((a, a + 1, a + count + 1, a + count))
    g = materials.Graph("Cloud")
    here = g.coords("Object", (0.012, 0.012, 0.012))
    fluff = g.noise(here, 1.0, 8.0, 0.62)
    g.principled(Base__Color=(0.82, 0.86, 0.9, 1.0), Roughness=1.0, Sheen__Weight=0.6, Normal=g.bump(fluff, 0.9, 6.0))
    deck = mesh.new_object("Cloud deck", verts, faces, material=g.material)
    return deck


def build(width=590, height=1000, samples=48, view=None, **_):
    scene = common.empty_scene()
    common.renderer(scene, width, height, samples)
    common.sky(scene, assets.sky("kloppenheim_02_puresky", "4k" if width > 500 else "2k"), strength=0.1, turn=60, tint=materials.FOG)
    deck = _clouds(scene)
    deck.location = (500.0, 800.0, -520.0)
    deck.keyframe_insert("location", frame=1)
    deck.location = (500.0 - SPEED * 5.0, 800.0, -520.0)
    deck.keyframe_insert("location", frame=151)
    for curve in train.fcurves(deck):
        curve.extrapolation = "LINEAR"
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"

    # The moon, ahead and to the far side, so the aircraft is edged in sea fog and the cloud has relief.
    moon = bpy.data.objects.new("Moon", bpy.data.lights.new("Moon", "SUN"))
    moon.data.energy, moon.data.color, moon.data.angle = 0.3, materials.COOL, math.radians(4.0)
    moon.rotation_euler = Vector((-0.55, -0.5, -0.36)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(moon)
    # Haze lies in the cloud's hollows, so its tops stand out of it, the horizon melts and the air round the aircraft stays clear.
    weather.mist(scene, (-4200.0, -4200.0, -700.0), (4200.0, 4200.0, -455.0), density=0.0004)
    common.lens(scene)

    craft = plane.build()
    plane.flash(1, 151)
    cam = common.camera(scene)
    cam.data.lens = 35
    cam.data.dof.aperture_fstop = 2.8

    def ease(a, b, frame):
        t = min(1.0, max(0.0, (frame - a) / (b - a)))
        return t * t * (3 - 2 * t)

    # Places are measured from the aircraft's nose, before it banks. The camera flies ahead and off the
    # wingtip, the aircraft gains on it, and the camera ends level with the windows, a metre over the wing.
    ahead, abeam, over = Vector((17.0, -13.5, 6.0)), Vector((4.0, -8.0, 3.0)), Vector((-8.0, -4.7, 0.8))
    for frame in range(1, 152):
        # It banks toward the camera, a little more all the time, and rides the air.
        roll = math.radians(12.0 + 13.0 * ease(1, 120, frame) + 0.5 * math.sin(frame * 0.09))
        craft.rotation_euler = (roll, math.radians(0.4 * math.sin(frame * 0.05)), math.radians(0.3 * math.sin(frame * 0.07 + 1.0)))
        craft.location = (0.0, 0.0, 0.25 * math.sin(frame * 0.045))
        craft.keyframe_insert("rotation_euler", frame=frame)
        craft.keyframe_insert("location", frame=frame)
        banked = Matrix.Rotation(roll, 4, "X")
        gain, push = ease(1, PUSH[0], frame), ease(PUSH[0], PUSH[1], frame)
        # The lit windows end high in the frame, where the pass keeps its one streak of light.
        # Once alongside, the aircraft pulls through: the windows stream by, faster and faster.
        t = max(0.0, (frame - PUSH[0] - 8) / 30.0)
        slide = Vector((-6.2 * t * t, 0.0, 0.0))
        place = ahead.lerp(abeam, gain).lerp(over, push) + slide
        far_aim, near_aim = Vector((-10.0, 0.0, 0.3)).lerp(Vector((-7.0, -1.0, 0.3)), gain), Vector((place.x - 1.2, -1.9, -0.55))
        here, aim = banked @ place, banked @ far_aim.lerp(near_aim, push)
        shake = Vector((noise.noise(Vector((frame * 0.05, 0.0, 3.0))), noise.noise(Vector((frame * 0.05, 5.0, 0.0))), noise.noise(Vector((0.0, frame * 0.05, 9.0))))) * 0.12
        cam.location = here + shake
        cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert("location", frame=frame)
        cam.keyframe_insert("rotation_euler", frame=frame)
        cam.data.dof.focus_distance = max(2.0, (aim - here).length)
        cam.data.dof.keyframe_insert("focus_distance", frame=frame)
    scene.frame_start, scene.frame_end = 1, 150
    return scene
