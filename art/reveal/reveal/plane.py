"""A single-aisle twin-engine airliner of no real make, to the sizes such aircraft share: 37.57 m long,
35.8 m in span, a fuselage 3.95 m wide, wings swept 25 degrees, engines 2.05 m across the fan and
5.75 m out from the centre line (Airbus's published figures for its A320neo). Rough for now.

The nose tip is at the origin and the aircraft heads toward +x. Height zero is the fuselage's centre line."""

import math
import random

import bmesh
import bpy
from mathutils import Vector

from reveal import materials, mesh

LENGTH = 37.57
R = 1.975
HALF_SPAN = 17.9
WINDOW_Z = 0.42


def centre(s):
    """How far the fuselage's centre sits above the line, at a distance s back from the nose."""
    if s < 5.2:
        return -0.45 * (1 - s / 5.2) ** 2
    if s > 23.5:
        return 1.25 * ((s - 23.5) / (LENGTH - 23.5)) ** 1.5
    return 0.0


def radius(s):
    if s < 5.2:
        return max(0.02, R * (1 - (1 - s / 5.2) ** 2.2) ** 0.62)
    if s > 23.5:
        return max(0.14, R * (1 - 0.93 * ((s - 23.5) / (LENGTH - 23.5)) ** 1.6))
    return R


def _tube(name, start, end, inset, material, parent, step=0.5, points=64):
    rings = []
    count = max(2, int((end - start) / step))
    for i in range(count + 1):
        s = start + (end - start) * i / count
        r, zc = max(0.02, radius(s) - inset), centre(s)
        rings.append([(-s, r * math.cos(2 * math.pi * k / points), zc + r * math.sin(2 * math.pi * k / points)) for k in range(points)])
    return mesh.loft(name, rings, closed=True, caps=True, material=material, parent=parent)


def _face_out(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def _foil(count=13, thick=0.12):
    """A wing section as (along the chord, up), from the trailing edge over the top to the leading edge and back underneath."""
    xs = [0.5 * (1 - math.cos(math.pi * i / (count - 1))) for i in range(count)]
    half = lambda x: 5 * thick * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    top = [(x, half(x) + 0.02 * math.sin(math.pi * x)) for x in reversed(xs)]
    under = [(x, -half(x) * 0.8) for x in xs[1:-1]]
    return top + under


def _surface(name, sections, material, parent):
    """A wing, fin or tailplane lofted through sections of (leading edge point, chord, thickness, which way is up)."""
    rings = []
    for edge, chord, thick, up in sections:
        edge, up = Vector(edge), Vector(up)
        rings.append([tuple(edge + Vector((-x * chord, 0, 0)) + up * (z * chord)) for x, z in _foil(thick=thick)])
    surface = mesh.loft(name, rings, closed=True, caps=True, material=material, parent=parent)
    mesh.shade_smooth(surface, 50)
    return surface


def build(parent=None):
    root = bpy.data.objects.new("Airliner", None)
    mesh.link(root, parent)
    m = materials
    # Bone above, graphite along the belly, and one thin tide line where they meet, under the windows.
    paint = m.train_paint("Airliner paint", body=m.BONE, band=m.GRAPHITE, band_low=-4.0, band_high=0.02, stripe_at=0.04, dirt=0.3)
    wing_paint = m.plain("Wing paint", (0.46, 0.47, 0.48), 0.38, coat=0.4, dust=0.25, dust_colour=(0.06, 0.06, 0.06))
    dark = m.plain("Engine paint", m.GRAPHITE, 0.4, coat=0.5)
    metal = m.metal("Bare aluminium", (0.75, 0.76, 0.78), 0.22, dust=0.15)
    glass = m.glass("Cabin glass", (0.8, 0.86, 0.85), grime=0.2)
    cabin = m.light("Cabin lining", (1.0, 0.66, 0.36), 2.4)
    shade = m.plain("Window shade", (0.5, 0.48, 0.44), 0.6)

    skin = _tube("Fuselage", 0.02, LENGTH, 0.0, paint, None)
    mesh.weld(skin)
    cutters = []
    rng = random.Random(4)
    s = 6.6
    places = []
    while s < 30.2:
        places.append(s)
        cutters.append(mesh.prism("Cut", mesh.rounded_rect(0.23, 0.33, 0.1, 5), (-s, 0, centre(s) + WINDOW_Z), (1, 0, 0), (0, 0, 1), 2.6))
        s += 0.533
    cockpit = [(a + 0.5 * b, b) for a, b in mesh.rounded_rect(1.5, 0.5, 0.12, 5)]
    cutters.append(mesh.prism("Cut", cockpit, (-2.9, 0, 0.72), (1, 0, 0), (0, 0, 1), 2.6))
    mesh.cut(skin, mesh.merged(cutters, "Plane cutters"))
    mesh.remove(bpy.data.objects["Plane cutters"])
    mesh.solidify(skin, 0.05)
    mesh.round_edges(skin, 0.004, 2, 50)
    skin.parent = root
    # The glazing faces outward and has thickness. Facing inward it would mirror the sky at any slanting view
    # and the lit cabin would only show from square on.
    panes = _tube("Panes", 1.2, 31.0, 0.04, glass, root)
    _face_out(panes)
    mesh.solidify(panes, 0.012)
    _tube("Cabin", 5.6, 30.8, 0.22, cabin, root)
    _tube("Flight deck", 0.6, 5.4, 0.2, m.plain("Flight deck", (0.01, 0.01, 0.012), 0.6), root)
    for at in places:
        for side in (-1, 1):
            if rng.random() < 0.3:
                # Some shades are down, as on any night flight.
                mesh.box("Shade", (0.27, 0.02, 0.38), (-at, side * (radius(at) - 0.1), centre(at) + WINDOW_Z), 0.0, material=shade, parent=root)

    for side in (-1, 1):
        sections = []
        for u in [i / 9 for i in range(10)]:
            y = 1.6 + (HALF_SPAN - 0.7 - 1.6) * u
            chord = 7.0 - 8.75 * u if u < 0.32 else 4.2 - (u - 0.32) / 0.68 * 2.6
            sections.append(((-(11.8 + math.tan(math.radians(27)) * (y - 1.6)), side * y, -1.15 + math.tan(math.radians(5)) * (y - 1.6)), chord, 0.15 - 0.05 * u, (0, 0, 1)))
        tip = sections[-1][0]
        for k, (out, rise, chord) in enumerate(((0.3, 0.25, 1.35), (0.55, 0.9, 1.05), (0.68, 1.7, 0.8), (0.72, 2.4, 0.55))):
            # The winglet's own thickness lies across it, so its section leans as it climbs.
            sections.append(((tip[0] - 0.55 * rise, tip[1] + side * out, tip[2] + rise), chord, 0.09, (0, 0, 1) if k == 0 else (-side * 0.85, 0, 0.5)))
        _surface("Wing", sections, wing_paint, root)
        # The engine: a nacelle with a polished lip, a dark fan and a spinner, hung ahead of the wing on its pylon.
        ex, ey, ez = -14.2, side * 5.75, -2.2
        mesh.lathe("Nacelle", [(0.5, 0.0), (0.82, 0.5), (1.2, 1.9), (1.28, 3.2), (1.22, 4.1), (1.12, 4.38), (1.03, 4.3), (1.02, 3.5), (0.5, 3.5), (0.5, 0.0)], (ex, ey, ez), "X", 48, material=dark, parent=root)
        mesh.lathe("Lip", [(1.22, 4.1), (1.14, 4.4), (1.02, 4.3), (1.0, 4.12), (1.22, 4.1)], (ex, ey, ez), "X", 48, material=metal, parent=root)
        mesh.lathe("Fan", [(0.0, 3.52), (1.02, 3.52), (1.02, 3.48), (0.0, 3.48)], (ex, ey, ez), "X", 48, material=m.plain("Fan", (0.02, 0.02, 0.022), 0.35), parent=root)
        mesh.lathe("Spinner", [(0.0, 3.95), (0.12, 3.86), (0.26, 3.66), (0.32, 3.52), (0.0, 3.52)], (ex, ey, ez), "X", 32, material=metal, parent=root)
        mesh.lathe("Exhaust", [(0.0, -0.9), (0.2, -0.6), (0.42, 0.1), (0.5, 0.6), (0.0, 0.6)], (ex, ey, ez), "X", 32, material=metal, parent=root)
        mesh.box("Pylon", (3.4, 0.24, 1.0), (ex + 1.5, ey, ez + 1.45), 0.08, 3, material=wing_paint, parent=root)
        for u in (0.3, 0.52, 0.74):
            y = 1.6 + (HALF_SPAN - 2.3) * u
            x = -(11.8 + math.tan(math.radians(27)) * (y - 1.6)) - (4.4 - 2.6 * u) * 0.8
            mesh.lathe("Flap fairing", [(0.0, -1.3), (0.14, -1.0), (0.24, -0.2), (0.2, 0.7), (0.0, 1.3)], (x, side * y, -1.45 + math.tan(math.radians(5)) * (y - 1.6)), "X", 20, material=wing_paint, parent=root)
        # The tailplane on this side.
        tail = []
        for u in (0.0, 0.5, 1.0):
            y = 0.5 + 5.7 * u
            tail.append(((-(32.4 + 0.58 * (y - 0.5)), side * y, centre(33.6) + 0.35 + 0.1 * (y - 0.5)), 3.6 - 2.2 * u, 0.1, (0, 0, 1)))
        _surface("Tailplane", tail, wing_paint, root)
    fin = []
    for u in (0.0, 0.35, 0.7, 1.0):
        z = centre(31.5) + 1.2 + 5.9 * u
        fin.append(((-(29.8 + 0.84 * 5.9 * u), 0, z), 5.8 - 3.9 * u, 0.1, (0, 1, 0)))
    _surface("Fin", fin, paint, root)

    lamps = {}

    def lamp(name, at, colour, strength, energy, size=0.07):
        material = m.light(name, colour, strength)
        mesh.lathe(name, [(0.0, -size), (size * 0.7, -size * 0.7), (size, 0.0), (size * 0.7, size * 0.7), (0.0, size)], at, "Z", 12, material=material, parent=root)
        data = bpy.data.lights.new(name, "POINT")
        data.energy, data.color, data.shadow_soft_size = energy, colour, 0.05
        holder = bpy.data.objects.new(name, data)
        mesh.link(holder, root)
        holder.location = at
        lamps[name] = (material, data, strength, energy)

    tip_x = -(11.8 + math.tan(math.radians(27)) * (HALF_SPAN - 2.3)) - 0.4
    tip_z = -1.15 + math.tan(math.radians(5)) * (HALF_SPAN - 2.3) + 0.1
    # Green to starboard, red to port, white astern; white strobes at the tips and a red beacon above and below.
    lamp("Starboard lamp", (tip_x, -HALF_SPAN + 0.75, tip_z), (0.1, 1.0, 0.45), 60.0, 25)
    lamp("Port lamp", (tip_x, HALF_SPAN - 0.75, tip_z), (1.0, 0.05, 0.03), 60.0, 25)
    lamp("Tail lamp", (-LENGTH - 0.05, 0, centre(LENGTH)), (1.0, 0.95, 0.85), 40.0, 15)
    lamp("Strobe starboard", (tip_x - 0.25, -HALF_SPAN + 0.75, tip_z), (1.0, 1.0, 1.0), 0.0, 0.0)
    lamp("Strobe port", (tip_x - 0.25, HALF_SPAN - 0.75, tip_z), (1.0, 1.0, 1.0), 0.0, 0.0)
    lamp("Beacon top", (-15.0, 0, R + 0.06), (1.0, 0.04, 0.02), 0.0, 0.0, 0.09)
    lamp("Beacon belly", (-16.5, 0, -R - 0.06), (1.0, 0.04, 0.02), 0.0, 0.0, 0.09)
    root["flashing"] = list(lamps)
    build.lamps = lamps

    # Lamps that light the aircraft itself: one each side on the wing's leading edge and engine, two on the fin.
    for side in (-1, 1):
        for name, at, aim, energy, spot in (("Wing lamp", (-9.4, side * 2.02, 0.1), (-15.5, side * 7.5, -1.6), 220, 75),
                                            ("Fin lamp", (-33.6, side * 3.2, centre(33.6) + 0.5), (-33.8, 0, centre(33.6) + 5.0), 220, 60)):
            data = bpy.data.lights.new(name, "SPOT")
            data.energy, data.color, data.spot_size, data.spot_blend, data.shadow_soft_size = energy, (1.0, 0.9, 0.78), math.radians(spot), 0.9, 0.06
            holder = bpy.data.objects.new(name, data)
            mesh.link(holder, root)
            holder.location = at
            holder.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return root


def flash(first, last):
    """Strobes flash twice a little over once a second and the beacons once, as the frame count says."""
    for name, (material, data, _, _) in build.lamps.items():
        if "Strobe" not in name and "Beacon" not in name:
            continue
        strobe = "Strobe" in name
        socket = material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
        for frame in range(first, last + 1):
            beat = (frame + (0 if strobe else 11)) % (37 if strobe else 31)
            on = beat in (0, 3) if strobe else beat in (0, 1)
            socket.default_value = (9000.0 if strobe else 2500.0) if on else 0.0
            data.energy = (2600.0 if strobe else 700.0) if on else 0.0
            socket.keyframe_insert("default_value", frame=frame)
            data.keyframe_insert("energy", frame=frame)
