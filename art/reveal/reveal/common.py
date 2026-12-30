"""What every shot shares: an empty scene, the renderer's settings, the camera and the output."""

import math
from pathlib import Path

import bpy

FPS = 30


def empty_scene() -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Night")
    return scene


def renderer(scene: bpy.types.Scene, width: int, height: int, samples: int) -> None:
    """Cycles on the processor, with the motion blur and the lens a real camera has."""
    render = scene.render
    render.engine = "CYCLES"
    render.resolution_x = width
    render.resolution_y = height
    render.resolution_percentage = 100
    render.fps = FPS
    render.film_transparent = False
    render.use_motion_blur = True
    # Half the time between frames, as a film camera's shutter is open.
    render.motion_blur_shutter = 0.5
    render.use_persistent_data = True
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    # 16 bits a channel, so the dark has enough steps to become 10-bit video without bands.
    render.image_settings.color_depth = "16"
    render.image_settings.compression = 30

    cycles = scene.cycles
    cycles.device = "CPU"
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = 0.02
    cycles.use_denoising = True
    cycles.denoiser = "OPENIMAGEDENOISE"
    cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cycles.max_bounces = 8
    cycles.diffuse_bounces = 3
    cycles.glossy_bounces = 5
    cycles.transmission_bounces = 8
    cycles.volume_bounces = 0
    cycles.transparent_max_bounces = 12
    # Stray bright specks cost more than the little light this gives up.
    cycles.sample_clamp_indirect = 8.0
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False

    view = scene.view_settings
    # AgX lets bright lamps roll off gently, as film does.
    view.view_transform = "AgX"
    view.look = "AgX - Medium High Contrast"
    view.exposure = 0.0
    view.gamma = 1.0
    scene.display_settings.display_device = "sRGB"


def camera(scene: bpy.types.Scene, name: str = "Camera") -> bpy.types.Object:
    """A full-frame camera held upright, as a phone films."""
    data = bpy.data.cameras.new(name)
    data.sensor_fit = "VERTICAL"
    data.sensor_width = 24.0
    data.sensor_height = 36.0
    data.clip_start = 0.02
    data.clip_end = 5000.0
    data.dof.use_dof = True
    data.dof.aperture_blades = 9
    cam = bpy.data.objects.new(name, data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def sky(scene: bpy.types.Scene, path: Path, strength: float, turn: float = 0.0, tint=(1.0, 1.0, 1.0)) -> None:
    """Lights and reflects the scene with a captured night sky."""
    world = scene.world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    nodes.clear()
    coords = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(turn))
    image = nodes.new("ShaderNodeTexEnvironment")
    image.image = bpy.data.images.load(str(path), check_existing=True)
    colour = nodes.new("ShaderNodeMix")
    colour.data_type = "RGBA"
    colour.blend_type = "MULTIPLY"
    # The colour sockets of this node are 6 and 7, and its colour result is 2.
    colour.inputs[0].default_value = 1.0
    colour.inputs[7].default_value = (*tint, 1.0)
    background = nodes.new("ShaderNodeBackground")
    background.inputs["Strength"].default_value = strength
    output = nodes.new("ShaderNodeOutputWorld")
    links.new(coords.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], image.inputs["Vector"])
    links.new(image.outputs["Color"], colour.inputs[6])
    links.new(colour.outputs[2], background.inputs["Color"])
    links.new(background.outputs["Background"], output.inputs["Surface"])


def lens(scene: bpy.types.Scene, glow: float = 0.35) -> None:
    """What a real lens adds: a soft glow round bright lamps and a trace of colour fringing. Nothing more."""
    tree = bpy.data.node_groups.new("Lens", "CompositorNodeTree")
    scene.compositing_node_group = tree
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    layers = tree.nodes.new("CompositorNodeRLayers")
    bloom = tree.nodes.new("CompositorNodeGlare")
    bloom.inputs["Type"].default_value = "Bloom"
    bloom.inputs["Threshold"].default_value = 1.2
    bloom.inputs["Smoothness"].default_value = 0.6
    bloom.inputs["Strength"].default_value = glow
    bloom.inputs["Size"].default_value = 0.55
    bloom.inputs["Saturation"].default_value = 0.9
    fringe = tree.nodes.new("CompositorNodeLensdist")
    fringe.inputs["Distortion"].default_value = 0.004
    fringe.inputs["Dispersion"].default_value = 0.012
    out = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], bloom.inputs["Image"])
    tree.links.new(bloom.outputs["Image"], fringe.inputs["Image"])
    tree.links.new(fringe.outputs["Image"], out.inputs["Image"])


def render_frame(scene: bpy.types.Scene, frame: int, path: Path) -> None:
    """Renders one frame. The file appears only when it is whole, so a stopped render leaves no half pictures."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.stem + ".part.png")
    scene.frame_set(frame)
    # A different grain of noise on every frame, the same one each time that frame is rendered.
    scene.cycles.seed = frame
    scene.render.filepath = str(part)
    bpy.ops.render.render(write_still=True)
    part.rename(path)
