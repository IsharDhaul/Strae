"""The boat: at water level off the bow. The hull parts black water and the wake catches the light.

Rough for now: the ferry's outline, lamps and lit cabin over open-water waves, with no wake yet."""

import math

import bpy
from mathutils import Vector

from reveal import assets, boat, common, materials, mesh, train, weather

SPEED = 5.0  # metres a second, about ten knots
BOW_AT = 84  # the frame on which the bow draws level with the camera
PUSH = (122, 148)


def _water(scene):
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    sea = bpy.context.active_object
    sea.name = "Water"
    ocean = sea.modifiers.new("Waves", "OCEAN")
    ocean.geometry_mode = "GENERATE"
    ocean.repeat_x = ocean.repeat_y = 5
    ocean.resolution = 13
    ocean.spatial_size = 48
    ocean.wave_scale = 0.32
    ocean.wave_scale_min = 0.01
    ocean.choppiness = 0.9
    ocean.wind_velocity = 6.5
    ocean.wave_alignment = 0.3
    ocean.wave_direction = math.radians(35)
    ocean.random_seed = 4
    for frame, time in ((1, 0.0), (241, 8.0)):
        ocean.time = time
        ocean.keyframe_insert("time", frame=frame)
    for curve in train.fcurves(sea):
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
    sea.location = (-120.0, -120.0, 0.0)
    g = materials.Graph("Water")
    ripple = g.noise(g.coords("Object", (1.0, 1.0, 1.0)), 9.0, 4.0, 0.6)
    g.principled(Base__Color=(0.004, 0.008, 0.012, 1.0), Roughness=0.03, IOR=1.33, Transmission__Weight=0.0, Coat__Weight=0.0,
                 Normal=g.bump(ripple, 0.25, 0.01))
    sea.data.materials.append(g.material)
    for polygon in sea.data.polygons:
        polygon.use_smooth = True
    return sea


def build(width=590, height=1000, samples=48, view=None, mist=True, **_):
    scene = common.empty_scene()
    common.renderer(scene, width, height, samples)
    common.sky(scene, assets.sky("shark_rock_pier", "4k" if width > 500 else "2k"), strength=0.26, turn=150, tint=(0.36, 0.6, 1.0))
    _water(scene)
    ferry = boat.build()
    weather.mist(scene, (-200.0, -80.0, -0.5), (120.0, 80.0, 25.0), density=0.0025 if mist else 0.0)
    common.lens(scene)

    here = Vector((1.0, -5.6, 0.32))
    start = here.x - SPEED * (BOW_AT - 1) / common.FPS
    for frame, x in ((1, start), (181, start + SPEED * 6.0)):
        ferry.location = (x, 0, 0.0)
        ferry.keyframe_insert("location", frame=frame)
    for curve in train.fcurves(ferry):
        curve.extrapolation = "LINEAR"
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
        if curve.data_path == "location" and curve.array_index == 2:
            bob = curve.modifiers.new("NOISE")
            bob.strength, bob.scale, bob.depth = 0.12, 48.0, 1

    cam = common.camera(scene)
    cam.data.lens = 32
    cam.data.dof.aperture_fstop = 2.0

    def ease(a, b, frame):
        t = min(1.0, max(0.0, (frame - a) / (b - a)))
        return t * t * (3 - 2 * t)

    for frame in range(1, 151, 3):
        follow = ease(BOW_AT - 20, 126, frame)
        push = ease(PUSH[0], PUSH[1], frame)
        cam.location = here + Vector((0.6 * follow, 1.55 * push, 0.3 * push + 0.03 * math.sin(frame * 0.11)))
        cam.rotation_euler = (math.radians(94.0 + 10.0 * follow + 20.0 * push), math.radians(1.2 * math.sin(frame * 0.07)), math.radians(66.0 - 40.0 * follow - 20.0 * push))
        cam.keyframe_insert("location", frame=frame)
        cam.keyframe_insert("rotation_euler", frame=frame)
        bow = here.x - SPEED * (BOW_AT - frame) / common.FPS
        cam.data.dof.focus_distance = max(3.0, math.hypot(bow - cam.location.x, 3.0)) if frame < BOW_AT else 3.4 - 1.6 * push
        cam.data.dof.keyframe_insert("focus_distance", frame=frame)
    scene.frame_start, scene.frame_end = 1, 150
    return scene
