"""The train: low beside the track at night after rain. The nose comes past close, then lit windows stream by."""

import math

import bpy
from mathutils import Vector

from reveal import assets, common, materials, mesh, track, train, weather

SPEED = 24.0  # metres a second: about 86 km/h, a train easing through


def _lamp(name, kind, at, energy, colour, size=0.2, aim=None, spot=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = colour
    if kind == "SPOT":
        data.spot_size = math.radians(spot or 120)
        data.spot_blend = 0.6
        data.shadow_soft_size = size
    elif kind == "AREA":
        data.size = size
    else:
        data.shadow_soft_size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = at
    if aim is not None:
        obj.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return obj


def build(width=590, height=1000, samples=48, view=None, cars=6, mist=True, rain=True, **_):
    scene = common.empty_scene()
    common.renderer(scene, width, height, samples)
    common.sky(scene, assets.sky("kloppenheim_04", "4k" if width > 500 else "2k"), strength=0.11, turn=205, tint=materials.FOG)
    track.build()
    engine = train.build(cars=cars)

    # Yard lamps on tall masts beyond the far track give the cool edge; one bone-white lamp far up the line gives depth.
    head = materials.light("Lamp head", materials.COOL, 260.0)
    pole = materials.metal("Lamp pole", (0.5, 0.52, 0.55), 0.5, brushed=False, dust=0.3)
    for x in (-58.0, 14.0, 86.0):
        lamp = _lamp("Yard lamp", "SPOT", (x, 13.5, 10.9), 15000, materials.COOL, 0.25, aim=(x - 6, 1.0, 0.0), spot=115)
        # The cone a lamp throws in mist is faint to the eye, and the lamp head itself is what shows.
        lamp.data.volume_factor = 0.2
        mesh.pipe("Lamp pole", [(x, 14.0, -0.8), (x, 14.0, 11.2), (x - 0.2, 13.4, 11.25)], 0.07, material=pole)
        mesh.box("Lamp head", (0.5, 0.22, 0.03), (x - 0.2, 13.4, 11.16), 0.0, material=head)
    # On the near side, two lamps behind the camera rake the train's flank, so its paint and glass have something to answer.
    for x in (26.0, -46.0):
        # In the film they are dimmed, so the flank going by is dark between its lit windows.
        lamp = _lamp("Path lamp", "SPOT", (x, -10.5, 7.8), 9000 if view else 2800, materials.COOL, 0.3, aim=(x - 10, -1.0, 1.5), spot=110)
        lamp.data.volume_factor = 0.15
        mesh.pipe("Lamp pole", [(x, -11.0, -0.8), (x, -11.0, 8.0), (x - 0.15, -10.5, 8.05)], 0.06, material=pole)
        mesh.box("Lamp head", (0.45, 0.2, 0.03), (x - 0.15, -10.5, 7.96), 0.0, material=head)
    far = _lamp("Far lamp", "POINT", (-190.0, -9.0, 7.5), 9000, (1.0, 0.92, 0.8), 0.3)
    far.data.volume_factor = 0.3

    weather.mist(scene, (-320.0, -40.0, -1.0), (140.0, 50.0, 30.0), density=(0.003 if view is None else 0.0024) if mist else 0.0)
    if rain:
        weather.rain(scene, (-30.0, -8.0, -0.8), (16.0, 6.0, 7.5), drops=60000)
    # The one hint of colour: a sea-fog edge from high on the far side, so the roof line and the nose catch it
    # and the flank that passes the camera stays dark.
    edge = _lamp("Edge light", "AREA", (0.0, 0.0, 0.0), 0.0, materials.COOL, 1.0)
    edge.data.type = "SUN"
    edge.data.energy, edge.data.angle = 0.5, math.radians(3.0)
    edge.rotation_euler = Vector((-40.0, -40.0, -55.0)).to_track_quat("-Z", "Y").to_euler()
    common.lens(scene)

    cam = common.camera(scene)
    cam.data.lens = 32
    cam.data.dof.aperture_fstop = 2.0
    if view == "front":
        train.animate(engine, 0.0, 1, 2, start_x=-6.0)
        cam.location = (3.2, -4.3, 0.2)
        cam.rotation_euler = (Vector((-9.0, 0.0, 1.75)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
        cam.data.dof.focus_distance = 9.5
    elif view == "side":
        train.animate(engine, 0.0, 1, 2, start_x=11.0)
        cam.location = (2.0, -5.6, 0.7)
        cam.rotation_euler = (Vector((-4.0, 0.0, 2.1)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
        cam.data.dof.focus_distance = 7.5
    elif view == "close":
        # Beside the cab and a little behind the lamps, so the beam leaves the frame and does not flood the lens.
        train.animate(engine, 0.0, 1, 2, start_x=-2.2)
        cam.location = (-3.75, -3.05, 1.12)
        cam.rotation_euler = (Vector((-2.75, -0.45, 1.42)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 50
        cam.data.dof.focus_distance = 2.5
        cam.data.dof.aperture_fstop = 2.8
    else:
        _film(scene, cam, engine)
    scene.frame_start, scene.frame_end = 1, 180
    return scene


NOSE_AT = 96  # the frame on which the nose draws level with the camera
PUSH = (146, 178)  # the frames over which the camera pushes in to the windows: the pass


def _film(scene, cam, engine):
    """One shot. The train comes out of the mist, its nose passes close, the windows stream by,
    and the camera pushes in until the lit band fills the frame as one streak."""
    here = Vector((1.5, -4.05, -0.34))
    train.animate(engine, SPEED, 1, 181, start_x=here.x - SPEED * (NOSE_AT - 1) / common.FPS)

    def ease(a, b, frame):
        t = min(1.0, max(0.0, (frame - a) / (b - a)))
        return t * t * (3 - 2 * t)

    for frame in range(1, 181, 3):
        follow = ease(NOSE_AT - 16, 150, frame)
        push = ease(PUSH[0], PUSH[1], frame)
        cam.location = here + Vector((0.5 * follow, 1.55 * push, 2.05 * push))
        yaw = 71.0 - 41.0 * follow - 18.0 * push
        pitch = 93.0 + 21.0 * follow - 14.0 * push
        cam.rotation_euler = (math.radians(pitch), 0.0, math.radians(yaw))
        cam.keyframe_insert("location", frame=frame)
        cam.keyframe_insert("rotation_euler", frame=frame)
        # Focus stays on the nose as it comes, then on the side going by.
        nose = here.x - SPEED * (NOSE_AT - frame) / common.FPS
        cam.data.dof.focus_distance = max(2.6 - 1.2 * push, math.hypot(nose - cam.location.x, cam.location.y + 1.0)) if frame < NOSE_AT else 3.2 - 1.7 * push
        cam.data.dof.keyframe_insert("focus_distance", frame=frame)
    # A camera held by a person on a low rig is never quite still.
    for curve in train.fcurves(cam):
        if curve.data_path == "rotation_euler":
            noise = curve.modifiers.new("NOISE")
            noise.strength = 0.006
            noise.scale = 34.0 + curve.array_index * 9
            noise.phase = 3.7 * curve.array_index
            noise.depth = 2
