"""Surfaces. Scanned materials from Poly Haven where a scan exists, and layered paint, glass and metal
where it doesn't, each with the dirt and water a night outdoors leaves on it."""

import bpy

from reveal import assets

# The app's own colours (DESIGN.md section 2), as linear light.
BONE = (0.83, 0.79, 0.69)
GRAPHITE = (0.028, 0.03, 0.034)
TIDE = (0.27, 0.46, 0.58)
WARM = (1.0, 0.72, 0.42)
# The Black scheme as light: every cool lamp is sea fog (tide), and every sky is drawn toward it.
COOL = (0.48, 0.79, 1.0)
FOG = (0.5, 0.74, 0.9)


class Graph:
    """Shorter ways to wire a material's nodes."""

    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.nodes, self.links = self.tree.nodes, self.tree.links
        self.shader = self.nodes["Principled BSDF"]
        self.output = self.nodes["Material Output"]

    def node(self, kind, **inputs):
        node = self.nodes.new(kind)
        for key, value in inputs.items():
            if key.startswith("_"):
                setattr(node, key[1:], value)
            else:
                self.set(node.inputs[key.replace("__", " ")], value)
        return node

    def set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        elif isinstance(value, bpy.types.Node):
            self.links.new(value.outputs[0], socket)
        else:
            if isinstance(value, (tuple, list)) and len(value) == 3 and socket.type == "RGBA":
                value = (*value, 1.0)
            socket.default_value = value

    def principled(self, **inputs):
        for key, value in inputs.items():
            self.set(self.shader.inputs[key.replace("__", " ")], value)

    def coords(self, kind="Object", scale=(1, 1, 1), obj=None):
        coords = self.node("ShaderNodeTexCoord")
        if obj is not None:
            coords.object = obj
        mapping = self.node("ShaderNodeMapping", Vector=coords.outputs[kind], Scale=scale)
        return mapping.outputs["Vector"]

    def noise(self, vector, scale, detail=6.0, rough=0.55, kind="fBM"):
        return self.node("ShaderNodeTexNoise", Vector=vector, Scale=scale, Detail=detail, Roughness=rough).outputs["Fac"]

    def ramp(self, value, low, high, a=0.0, b=1.0):
        return self.node("ShaderNodeMapRange", Value=value, From__Min=low, From__Max=high, To__Min=a, To__Max=b).outputs["Result"]

    def math(self, op, a, b=0.5):
        return self.node("ShaderNodeMath", _operation=op, **{"Value": a}).outputs["Value"] if b is None else self._math2(op, a, b)

    def _math2(self, op, a, b):
        node = self.node("ShaderNodeMath", _operation=op)
        self.set(node.inputs[0], a)
        self.set(node.inputs[1], b)
        return node.outputs["Value"]

    def mix(self, factor, a, b, blend="MIX"):
        """Mixes two colours. The node keeps its colour sockets at 6 and 7, and its colour result at 2."""
        node = self.node("ShaderNodeMix", _data_type="RGBA", _blend_type=blend)
        self.set(node.inputs[0], factor)
        for socket, value in ((node.inputs[6], a), (node.inputs[7], b)):
            self.set(socket, value if isinstance(value, (bpy.types.NodeSocket, bpy.types.Node)) else (*value, 1.0)[:4])
        return node.outputs[2]

    def mix_vectors(self, factor, a, b):
        node = self.node("ShaderNodeMix", _data_type="VECTOR")
        self.set(node.inputs[0], factor)
        self.set(node.inputs[4], a)
        self.set(node.inputs[5], b)
        return node.outputs[1]

    def picture(self, path, vector, data=False, box=True):
        node = self.node("ShaderNodeTexImage", Vector=vector)
        node.image = bpy.data.images.load(str(path), check_existing=True)
        if data:
            node.image.colorspace_settings.name = "Non-Color"
        if box:
            node.projection = "BOX"
            node.projection_blend = 0.25
        return node.outputs["Color"]

    def bump(self, height, strength=0.3, distance=0.002, normal=None):
        node = self.node("ShaderNodeBump", Height=height, Strength=strength, Distance=distance)
        if normal is not None:
            self.set(node.inputs["Normal"], normal)
        return node.outputs["Normal"]

    def separate(self, vector):
        return self.node("ShaderNodeSeparateXYZ", Vector=vector).outputs


def scanned(name, asset, scale=1.0, size="4k", wet=0.0, tint=(1, 1, 1), bump=1.0, puddles=0.0, coords="Object", uv_box=True, vary=0.0):
    """A scanned material, optionally rained on: wet stone is darker and shinier, and water pools in it."""
    g = Graph(name)
    pictures = assets.material(asset, size)
    vector = g.coords(coords, (scale, scale, scale))
    colour = g.picture(pictures["colour"], vector, box=uv_box)
    colour = g.mix(1.0, colour, tint, "MULTIPLY")
    if vary > 0:
        # Each stone its own shade, lighter or darker, as stone from a quarry is.
        chance = g.node("ShaderNodeObjectInfo").outputs["Random"]
        colour = g.mix(1.0, colour, g.mix(chance, (1.0 - vary, 1.0 - vary * 0.9, 1.0 - vary * 0.8), (1.0 + vary * 0.6, 1.0 + vary * 0.6, 1.0 + vary * 0.6)), "MULTIPLY")
    rough = g.picture(pictures["rough"], vector, data=True, box=uv_box) if "rough" in pictures else 0.7
    normal = None
    if "normal" in pictures:
        normal_map = g.node("ShaderNodeNormalMap", Color=g.picture(pictures["normal"], vector, data=True, box=uv_box), Strength=bump)
        normal = normal_map.outputs["Normal"]
    if wet > 0:
        world = g.coords("Object", (1, 1, 1))
        patches = g.ramp(g.noise(world, 0.6, 4.0, 0.6), 0.35, 0.7, wet * 0.55, wet)
        colour = g.mix(patches, colour, g.mix(1.0, colour, (0.42, 0.43, 0.46), "MULTIPLY"))
        rough = g.math("MULTIPLY", rough, g.ramp(patches, 0.0, 1.0, 1.0, 0.32))
        g.principled(Coat__Weight=g.math("MULTIPLY", patches, 0.5), Coat__Roughness=0.08)
    if puddles > 0:
        world = g.coords("Object", (1, 1, 1))
        low = g.noise(world, 0.9, 3.0, 0.5)
        if "height" in pictures:
            low = g.math("ADD", low, g.math("MULTIPLY", g.picture(pictures["height"], vector, data=True, box=uv_box), 0.25))
        pool = g.ramp(low, 0.62 - 0.2 * puddles, 0.66 - 0.2 * puddles, 1.0, 0.0)
        colour = g.mix(pool, colour, g.mix(1.0, colour, (0.25, 0.26, 0.28), "MULTIPLY"))
        rough = g.math("MULTIPLY", rough, g.ramp(pool, 0.0, 1.0, 1.0, 0.03))
        if normal is not None:
            normal = g.mix_vectors(pool, normal, g.node("ShaderNodeNewGeometry").outputs["Normal"])
    g.principled(Base__Color=colour, Roughness=rough)
    if normal is not None:
        g.principled(Normal=normal)
    g.pictures = pictures
    return g.material


def train_paint(name, body=BONE, band=GRAPHITE, stripe=TIDE, band_low=1.93, band_high=3.02, stripe_at=1.78, dirt=1.0, face_from=None, front_from=None):
    """Coach paint under a clear coat: a faint ripple, a dark window band, one thin tide line,
    and the road film that builds up low on the body and runs down from every joint."""
    g = Graph(name)
    here = g.coords("Object")
    xyz = g.separate(here)
    z = xyz["Z"]
    in_band = g.math("MULTIPLY", g.ramp(z, band_low - 0.004, band_low + 0.004), g.ramp(z, band_high - 0.004, band_high + 0.004, 1.0, 0.0))
    in_stripe = g.math("MULTIPLY", g.ramp(z, stripe_at - 0.003, stripe_at + 0.003), g.ramp(z, stripe_at + 0.047, stripe_at + 0.053, 1.0, 0.0))
    if face_from is not None:
        # On a driving car the dark band sweeps up over the roof ahead of a slanted line, round the windscreen.
        along = g.math("SUBTRACT", xyz["X"], g.math("MULTIPLY", g.math("MAXIMUM", g.math("SUBTRACT", z, band_high), 0.0), 0.9))
        face = g.math("MULTIPLY", g.ramp(along, face_from - 0.004, face_from + 0.004), g.ramp(z, band_low - 0.004, band_low + 0.004))
        in_band = g.math("MAXIMUM", in_band, face)
    colour = g.mix(in_band, body, band)
    colour = g.mix(in_stripe, colour, stripe)

    # Road film: thick near the rails, thinning upward, heavier in runs under the joints.
    runs = g.noise(g.coords("Object", (7.0, 7.0, 0.35)), 1.0, 5.0, 0.6)
    cloud = g.noise(here, 1.3, 5.0, 0.6)
    low = g.ramp(z, 0.3, 2.3, 1.0, 0.0)
    film = g.math("MULTIPLY", g.math("POWER", low, 1.6), g.ramp(g.math("ADD", runs, g.math("MULTIPLY", cloud, 0.7)), 0.55, 1.3, 0.25, 1.0))
    film = g.math("MULTIPLY", film, 0.85 * dirt)
    thin = g.math("MULTIPLY", g.ramp(runs, 0.5, 0.8), 0.22 * dirt)
    film = g.math("MAXIMUM", film, thin)
    if front_from is not None:
        # The front of a train meets the weather and the insects first: a fine spatter, thickest at the very front.
        ahead = g.ramp(xyz["X"], front_from, front_from + 2.4)
        specks = g.ramp(g.noise(here, 240.0, 2.0, 0.9), 0.66, 0.72)
        smears = g.ramp(g.noise(g.coords("Object", (1.2, 9.0, 9.0)), 1.0, 5.0, 0.65), 0.5, 0.85, 0.0, 0.3)
        film = g.math("MAXIMUM", film, g.math("MULTIPLY", ahead, g.math("ADD", g.math("MULTIPLY", specks, 0.55), smears)))
    colour = g.mix(film, colour, (0.055, 0.047, 0.04))

    fine = g.noise(here, 900.0, 2.0, 0.5)
    peel = g.noise(here, 260.0, 2.0, 0.5)
    wave = g.noise(here, 2.2, 2.0, 0.5)
    rough = g.math("ADD", g.ramp(film, 0.0, 1.0, 0.22, 0.62), g.math("MULTIPLY", fine, 0.08))
    normal = g.bump(wave, 0.035, 0.02, g.bump(peel, 0.05, 0.0006))
    g.principled(Base__Color=colour, Roughness=rough, Metallic=0.0, Normal=normal, Coat__Weight=g.ramp(film, 0.0, 0.8, 1.0, 0.15),
                 Coat__Roughness=g.ramp(g.noise(here, 14.0, 3.0), 0.3, 0.8, 0.03, 0.12), Coat__Normal=g.bump(wave, 0.03, 0.02))
    return g.material


def plain(name, colour, rough=0.5, metallic=0.0, coat=0.0, grain=0.0, dust=0.0, dust_colour=(0.09, 0.06, 0.04)):
    """A painted or moulded part, with a fine grain so it never reads as one flat colour."""
    g = Graph(name)
    here = g.coords("Object")
    fine = g.noise(here, 420.0, 3.0, 0.6)
    patch = g.noise(here, 5.0, 5.0, 0.6)
    base = g.mix(g.math("MULTIPLY", patch, 0.25), colour, tuple(c * 0.6 for c in colour))
    roughness = g.ramp(g.math("ADD", g.math("MULTIPLY", fine, 0.3), g.math("MULTIPLY", patch, 0.7)), 0.2, 0.8, rough * 0.75, min(1.0, rough * 1.25))
    if dust > 0:
        layer = g.ramp(g.noise(here, 2.2, 6.0, 0.65), 0.35, 0.75, 0.0, dust)
        base = g.mix(layer, base, dust_colour)
        roughness = g.math("MAXIMUM", roughness, g.math("MULTIPLY", layer, 0.8))
    g.principled(Base__Color=base, Roughness=roughness, Metallic=metallic, Coat__Weight=coat)
    if grain > 0:
        g.principled(Normal=g.bump(fine, grain, 0.0005))
    return g.material


def glass(name, tint=(0.82, 0.9, 0.88), rough=0.0, ior=1.52, grime=0.25):
    """Window glass with thickness: it refracts, and it carries a little film and a few smears."""
    g = Graph(name)
    here = g.coords("Object")
    smear = g.ramp(g.noise(g.coords("Object", (3.0, 3.0, 0.4)), 1.0, 5.0, 0.65), 0.45, 0.9, 0.0, grime)
    g.principled(Base__Color=(*tint, 1.0), Roughness=g.math("ADD", g.math("MULTIPLY", smear, 0.5), rough), Transmission__Weight=1.0, IOR=ior,
                 Coat__Weight=0.0)
    return g.material


def light(name, colour, strength):
    g = Graph(name)
    g.principled(Base__Color=(0, 0, 0, 1), Emission__Color=(*colour, 1.0), Emission__Strength=strength, Roughness=0.4)
    return g.material


def rail_steel(name):
    """Rail: the running band is polished bright by wheels, everything else is rust and brake dust."""
    g = Graph(name)
    pictures = assets.material("rusty_metal_04", "2k")
    vector = g.coords("Object", (2.0, 2.0, 2.0))
    rust = g.mix(1.0, g.picture(pictures["colour"], vector), (0.5, 0.38, 0.3), "MULTIPLY")
    xyz = g.separate(g.coords("Object"))
    wobble = g.math("MULTIPLY", g.noise(g.coords("Object", (0.4, 30.0, 30.0)), 1.0, 2.0), 0.008)
    top = g.ramp(g.math("ADD", xyz["Z"], wobble), -0.0105, -0.0035)
    across = g.ramp(g.math("ABSOLUTE", g.math("ADD", xyz["Y"], 0.006), None), 0.019, 0.027, 1.0, 0.0)
    shine = g.math("MULTIPLY", top, across)
    scuff = g.noise(g.coords("Object", (1.5, 900.0, 900.0)), 1.0, 2.0)
    g.principled(Base__Color=g.mix(shine, rust, (0.62, 0.63, 0.66)), Metallic=shine,
                 Roughness=g.mix(shine, g.picture(pictures["rough"], vector, data=True), g.ramp(scuff, 0.3, 0.7, 0.12, 0.3)),
                 Normal=g.node("ShaderNodeNormalMap", Color=g.picture(pictures["normal"], vector, data=True), Strength=g.ramp(shine, 0, 1, 1.0, 0.05)))
    return g.material


def metal(name, colour=(0.6, 0.6, 0.62), rough=0.3, brushed=True, dust=0.0):
    """Bare metal, brushed along its length and dulled where dirt sits."""
    g = Graph(name)
    here = g.coords("Object")
    lines = g.noise(g.coords("Object", (2.0, 600.0, 600.0)), 1.0, 2.0) if brushed else g.noise(here, 300.0, 2.0)
    patch = g.noise(here, 6.0, 5.0, 0.6)
    roughness = g.ramp(g.math("ADD", g.math("MULTIPLY", lines, 0.5), g.math("MULTIPLY", patch, 0.5)), 0.25, 0.75, rough * 0.6, min(1.0, rough * 1.6))
    base = colour
    metallic = 1.0
    if dust > 0:
        layer = g.ramp(g.noise(here, 3.0, 6.0, 0.7), 0.3, 0.7, 0.0, dust)
        base = g.mix(layer, colour, (0.07, 0.05, 0.035))
        roughness = g.math("MAXIMUM", roughness, g.math("MULTIPLY", layer, 0.85))
        metallic = g.ramp(layer, 0.0, 1.0, 1.0, 0.2)
    g.principled(Base__Color=base, Roughness=roughness, Metallic=metallic, Normal=g.bump(lines, 0.08, 0.0003))
    return g.material


def wheel_steel(name):
    """A wheel: the tread and flange are polished by the rail, the rest carries brake dust."""
    g = Graph(name)
    here = g.coords("Object")
    xyz = g.separate(here)
    radius = g.math("SQRT", g.math("ADD", g.math("POWER", xyz["X"], 2.0), g.math("POWER", xyz["Z"], 2.0)), None)
    tread = g.ramp(radius, 0.4535, 0.4565)
    patch = g.noise(here, 9.0, 5.0, 0.6)
    dust = g.mix(g.ramp(patch, 0.3, 0.7), (0.06, 0.045, 0.035), (0.12, 0.07, 0.04))
    lines = g.noise(g.coords("Object", (400.0, 3.0, 400.0)), 1.0, 2.0)
    g.principled(Base__Color=g.mix(tread, dust, (0.66, 0.66, 0.68)), Metallic=g.ramp(tread, 0, 1, 0.3, 1.0),
                 Roughness=g.mix(tread, g.ramp(patch, 0.2, 0.8, 0.55, 0.9), g.ramp(lines, 0.3, 0.7, 0.1, 0.24)))
    return g.material
