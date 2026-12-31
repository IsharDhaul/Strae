"""A river ferry of no real make, about 27 m long and 7 m wide. This is the rough version:
the right size and outline, a lit cabin and its lamps, built to prove the shot before it is finished."""

import math

import bpy

from reveal import materials, mesh

LENGTH = 27.0
BEAM = 6.8
DECK = 1.45  # the main deck above the water


def _half_width(t):
    """The hull's outline seen from above: a fine bow, full sides, a slightly drawn-in stern. t runs from stern (0) to bow (1)."""
    if t > 0.62:
        u = (t - 0.62) / 0.38
        return (BEAM / 2) * (1 - u ** 2.1) ** 0.62
    return (BEAM / 2) * (0.93 + 0.07 * math.sin(math.pi * min(1.0, t / 0.62) * 0.5))


def build(parent=None):
    """The ferry with its bow at the origin, heading toward +x. Height zero is the water."""
    root = bpy.data.objects.new("Ferry", None)
    mesh.link(root, parent)
    m = materials
    hull_paint = m.train_paint("Hull paint", body=m.GRAPHITE, band=m.GRAPHITE, stripe=m.TIDE, band_low=9, band_high=9.1, stripe_at=1.18, dirt=0.6)
    white = m.train_paint("Cabin paint", body=m.BONE, band=m.BONE, stripe=m.BONE, band_low=9, band_high=9.1, stripe_at=9, dirt=0.5)
    glass = m.glass("Cabin glass", (0.7, 0.78, 0.76))
    deck = m.plain("Deck", (0.05, 0.055, 0.06), 0.6, grain=0.3)
    steel = m.metal("Rail steel", (0.6, 0.6, 0.62), 0.3)
    warm = m.light("Cabin light", (1.0, 0.78, 0.55), 10.0)
    rubber = m.plain("Fender", (0.012, 0.012, 0.013), 0.7, dust=0.3)

    # The hull: sections from stern to bow, flared above the water and tucked in below.
    rings = []
    steps = 48
    for i in range(steps + 1):
        t = i / steps
        x = -LENGTH + LENGTH * t
        w = max(0.02, _half_width(t))
        rise = 0.35 * max(0.0, (t - 0.7) / 0.3) ** 2  # the sheer: the deck lifts toward the bow
        section = [(0.0, -1.1), (w * 0.55, -1.05), (w * 0.86, -0.6), (w * 0.95, 0.0), (w * 0.99, 0.7), (w, DECK + rise), (w - 0.08, DECK + rise + 0.02), (0.0, DECK + rise + 0.06)]
        right = [(p.x, p.y) for p in mesh.spline(section, 4)]
        ring = right + [(-y, z) for y, z in reversed(right[1:-1])]
        rings.append([(x, y, z) for y, z in ring])
    hull = mesh.loft("Hull", rings, closed=True, caps=True, material=hull_paint, parent=root)
    mesh.weld(hull)
    mesh.shade_smooth(hull, 50)

    # A rubbing strake along the side and a row of fenders.
    for s in (-1, 1):
        strake = [(-LENGTH + LENGTH * t, s * (_half_width(t) + 0.03), DECK - 0.28 + 0.35 * max(0.0, (t - 0.7) / 0.3) ** 2) for t in [i / 40 for i in range(1, 40)]]
        mesh.pipe("Strake", strake, 0.06, material=rubber, parent=root)

    # The cabin: a long house with a row of windows, lit from inside.
    cabin_back, cabin_front, cabin_w, cabin_h = -22.5, -7.0, BEAM - 1.5, 2.45
    shell = mesh.box("Cabin", (cabin_front - cabin_back, cabin_w, cabin_h), ((cabin_front + cabin_back) / 2, 0, DECK + cabin_h / 2), 0.0, material=white, parent=None)
    cutters = []
    x = cabin_back + 1.1
    while x < cabin_front - 0.9:
        cutters.append(mesh.prism("Cut", mesh.rounded_rect(1.2, 0.95, 0.1), (x, 0, DECK + 1.45), (1, 0, 0), (0, 0, 1), 4.0))
        x += 1.55
    mesh.cut(shell, mesh.merged(cutters, "Cabin cutters"))
    mesh.remove(bpy.data.objects["Cabin cutters"])
    mesh.solidify(shell, 0.07)
    mesh.round_edges(shell, 0.012, 2, 50)
    shell.parent = root
    for s in (-1, 1):
        mesh.box("Cabin glazing", (cabin_front - cabin_back - 1.0, 0.012, 1.1), ((cabin_front + cabin_back) / 2, s * (cabin_w / 2 - 0.035), DECK + 1.45), 0.0, material=glass, parent=root)
        mesh.box("Cabin light", (cabin_front - cabin_back - 2.0, 0.08, 0.02), ((cabin_front + cabin_back) / 2, s * 1.2, DECK + cabin_h - 0.1), 0.0, material=warm, parent=root)
    mesh.box("Cabin floor", (cabin_front - cabin_back, cabin_w, 0.05), ((cabin_front + cabin_back) / 2, 0, DECK + 0.08), 0.0, material=deck, parent=root)
    lamp = bpy.data.lights.new("Cabin lamp", "AREA")
    lamp.shape = "RECTANGLE"
    lamp.size, lamp.size_y, lamp.energy, lamp.color = cabin_front - cabin_back - 2.0, 2.5, 900, (1.0, 0.78, 0.55)
    holder = bpy.data.objects.new("Cabin lamp", lamp)
    mesh.link(holder, root)
    holder.location = ((cabin_front + cabin_back) / 2, 0, DECK + cabin_h - 0.15)
    holder.visible_camera = False

    # The wheelhouse on top, forward, with its own windows all round, and the upper deck behind it.
    house = mesh.box("Wheelhouse", (3.2, 3.6, 2.1), (-8.2, 0, DECK + cabin_h + 1.05), 0.0, material=white)
    cut = mesh.merged([mesh.prism("Cut", mesh.rounded_rect(2.6, 0.8, 0.08), (-8.2, 0, DECK + cabin_h + 1.3), (1, 0, 0), (0, 0, 1), 3.0),
                       mesh.prism("Cut", mesh.rounded_rect(3.0, 0.8, 0.08), (-8.2, 0, DECK + cabin_h + 1.3), (0, 1, 0), (0, 0, 1), 3.0)], "House cutters")
    mesh.cut(house, cut)
    mesh.remove(cut)
    mesh.solidify(house, 0.06)
    mesh.round_edges(house, 0.012, 2, 50)
    house.parent = root
    mesh.box("House glazing", (3.1, 3.5, 0.9), (-8.2, 0, DECK + cabin_h + 1.3), 0.0, material=glass, parent=root)
    mesh.box("Upper deck", (cabin_front - cabin_back, cabin_w + 0.3, 0.08), ((cabin_front + cabin_back) / 2, 0, DECK + cabin_h + 0.04), 0.02, material=white, parent=root)

    # Rails round the open decks.
    for s in (-1, 1):
        for z in (0.55, 1.05):
            fore = [(-LENGTH + LENGTH * t, s * (_half_width(t) - 0.12), DECK + z + 0.35 * max(0.0, (t - 0.7) / 0.3) ** 2) for t in [0.02 + 0.96 * i / 60 for i in range(61)]]
            mesh.pipe("Rail", fore, 0.02 if z > 1 else 0.012, material=steel, parent=root)
            mesh.pipe("Upper rail", [(cabin_back, s * (cabin_w / 2 + 0.1), DECK + cabin_h + z), (cabin_front - 3.4, s * (cabin_w / 2 + 0.1), DECK + cabin_h + z)], 0.02 if z > 1 else 0.012, material=steel, parent=root)
        for i in range(31):
            t = 0.02 + 0.96 * i / 30
            x, y, zz = -LENGTH + LENGTH * t, s * (_half_width(t) - 0.12), DECK + 0.35 * max(0.0, (t - 0.7) / 0.3) ** 2
            mesh.pipe("Stanchion", [(x, y, zz), (x, y, zz + 1.05)], 0.016, material=steel, parent=root)
    mesh.pipe("Mast", [(-9.0, 0, DECK + cabin_h + 2.1), (-9.0, 0, DECK + cabin_h + 4.6)], 0.05, material=steel, parent=root)

    # Navigation lamps: white at the masthead, green to starboard, red to port. The side lamps are kept
    # small and dim: they are what a real boat shows, and the night stays black and sea fog round them.
    for at, colour in (((-9.0, 0, DECK + cabin_h + 4.65), (1.0, 0.95, 0.85)), ((-8.2, -1.95, DECK + cabin_h + 1.95), (0.1, 1.0, 0.4)), ((-8.2, 1.95, DECK + cabin_h + 1.95), (1.0, 0.05, 0.03))):
        mesh.lathe("Lamp", [(0.0, -0.05), (0.05, -0.05), (0.05, 0.05), (0.0, 0.05)], at, "Z", 16, material=m.light("Navigation lamp", colour, 45.0 if at[1] == 0 else 12.0), parent=root)
        point = bpy.data.lights.new("Navigation light", "POINT")
        point.energy, point.color, point.shadow_soft_size = 10 if at[1] == 0 else 1.5, colour, 0.05
        holder = bpy.data.objects.new("Navigation light", point)
        mesh.link(holder, root)
        holder.location = at
    return root
