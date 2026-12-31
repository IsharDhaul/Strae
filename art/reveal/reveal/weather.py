"""Thin mist and fine rain. Both are worked out from the frame number alone, with no simulation
to run first, so any machine can render any frame and get the same picture."""

import random

import bpy

from reveal import materials, mesh


def mist(scene, low, high, density=0.006, lean=0.55, colour=(0.78, 0.9, 0.98)):
    """Air that scatters a little light, so lamps throw visible beams and the distance fades."""
    size = tuple(h - l for l, h in zip(low, high))
    middle = tuple((l + h) / 2 for l, h in zip(low, high))
    box = mesh.box("Mist", size, middle)
    g = materials.Graph("Mist")
    g.nodes.remove(g.shader)
    volume = g.node("ShaderNodeVolumePrincipled", Color=(*colour, 1.0), Density=density, Anisotropy=lean)
    g.links.new(volume.outputs["Volume"], g.output.inputs["Volume"])
    box.data.materials.append(g.material)
    box.visible_shadow = False
    return box


def rain(scene, low, high, drops=40000, fall=7.0, wind=(1.2, 0.4), seed=5, fps=30):
    """Drops falling at a steady speed through a box of air. The camera's shutter draws each one out
    into a streak. The drops loop: when one layer has fallen its own height, the next has taken its place."""
    rng = random.Random(seed)
    height = high[2] - low[2]
    # A drop this small scatters lamp light forward. Rough glass does the same, and can be lit directly.
    water = materials.glass("Rain", (1.0, 1.0, 1.0), rough=0.45, grime=0.0, ior=1.33)
    drop = mesh.lathe("Drop", [(0.0, -0.0011), (0.0008, -0.0008), (0.0011, 0.0), (0.0008, 0.0008), (0.0, 0.0011)], (0, 0, 0), "Z", 6, material=water)
    points = [(rng.uniform(low[0], high[0]), rng.uniform(low[1], high[1]), rng.uniform(0, height)) for _ in range(drops)]
    data = bpy.data.meshes.new("Rain field")
    data.from_pydata(points, [], [])
    frames = height / fall * fps
    layers = []
    for layer in range(2):
        field = bpy.data.objects.new("Rain field", data)
        mesh.link(field)
        field.instance_type = "VERTS"
        field.show_instancer_for_render = False
        one = drop if layer == 0 else drop.copy()
        if layer:
            mesh.link(one)
        one.parent = field
        start = low[2] + layer * height
        field.location = (0, 0, start)
        field.keyframe_insert("location", frame=1)
        field.location = (wind[0] * height / fall, wind[1] * height / fall, start - height)
        field.keyframe_insert("location", frame=1 + frames)
        action = field.animation_data.action
        for curve in action.layers[0].strips[0].channelbag(field.animation_data.action_slot).fcurves:
            for point in curve.keyframe_points:
                point.interpolation = "LINEAR"
            curve.modifiers.new("CYCLES")
        layers.append(field)
    return layers
