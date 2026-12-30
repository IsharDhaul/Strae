"""The train: low beside the track at night. The nose comes past close, then lit windows stream by.

This first version is only blocks. It proves the render route before the real train is modelled.
"""

import math

import bpy

from reveal import assets, common


def _box(name, size, at, material=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=at)
    box = bpy.context.active_object
    box.name = name
    box.scale = size
    if material:
        box.data.materials.append(material)
    return box


def _scanned(name, asset, scale):
    pictures = assets.material(asset, "2k")
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    coords = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale, scale, scale)
    links.new(coords.outputs["Object"], mapping.inputs["Vector"])
    for kind, socket, data in (("colour", "Base Color", False), ("rough", "Roughness", True)):
        if kind in pictures:
            picture = nodes.new("ShaderNodeTexImage")
            picture.image = bpy.data.images.load(str(pictures[kind]), check_existing=True)
            if data:
                picture.image.colorspace_settings.name = "Non-Color"
            links.new(mapping.outputs["Vector"], picture.inputs["Vector"])
            links.new(picture.outputs["Color"], shader.inputs[socket])
    return material


def build(width=590, height=1000, samples=48, **_):
    scene = common.empty_scene()
    common.renderer(scene, width, height, samples)
    common.sky(scene, assets.sky("kloppenheim_04", "2k"), strength=0.6)

    ballast = _scanned("Ballast", "gravel_stones", 0.5)
    _box("Ground", (400, 60, 0.2), (0, 0, -0.31), ballast)

    steel = bpy.data.materials.new("Rail")
    steel.use_nodes = True
    steel.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0
    steel.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.25
    for side in (-1, 1):
        _box("Rail", (400, 0.072, 0.172), (0, side * 0.7535, -0.086), steel)

    paint = bpy.data.materials.new("Paint")
    paint.use_nodes = True
    shader = paint.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.62, 0.59, 0.52, 1)
    shader.inputs["Roughness"].default_value = 0.35
    shader.inputs["Coat Weight"].default_value = 1.0

    lit = bpy.data.materials.new("Window")
    lit.use_nodes = True
    shader = lit.node_tree.nodes["Principled BSDF"]
    shader.inputs["Emission Color"].default_value = (1.0, 0.78, 0.5, 1)
    shader.inputs["Emission Strength"].default_value = 6.0

    train = bpy.data.objects.new("Train", None)
    scene.collection.objects.link(train)
    body = _box("Body", (75, 2.9, 3.6), (-37.5, 0, 2.1), paint)
    body.parent = train
    for i in range(36):
        pane = _box("Pane", (1.5, 0.02, 0.8), (-4 - i * 2.0, -1.46, 2.5), lit)
        pane.parent = train

    # 160 km/h, left to right.
    speed = 160 / 3.6
    for frame, x in ((1, -30.0), (121, -30.0 + speed * 120 / common.FPS)):
        train.location = (x, 0, 0)
        train.keyframe_insert("location", frame=frame)
    for curve in train.animation_data.action.layers[0].strips[0].channelbag(train.animation_data.action.slots[0]).fcurves:
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"

    cam = common.camera(scene)
    cam.location = (0.0, -4.2, 0.35)
    cam.rotation_euler = (math.radians(84), 0, math.radians(-28))
    cam.data.lens = 35
    cam.data.dof.focus_distance = 5.0
    cam.data.dof.aperture_fstop = 2.0

    scene.frame_start, scene.frame_end = 1, 120
    return scene
