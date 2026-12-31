"""An intercity electric train of no real make, built to the sizes such trains share: cars 26.1 m long,
2.83 m wide and 4.05 m high over the rail, floor at 1.25 m, bogies 19 m apart with a 2.5 m wheelbase
and 920 mm wheels (figures from published Siemens Viaggio and Stadler FLIRT data sheets).

Each car is built about its own centre with the rail's top at height zero and its front toward +x.
Openings are cut through the skin and the skin is given a wall's thickness, so windows and doors
have real depth, real glass and real seals."""

import math
import random

import bmesh
import bpy
from mathutils import Vector

from reveal import materials, mesh

LENGTH = 26.1
HALF = LENGTH / 2
W2 = 1.4125
ROOF = 4.05
SOLE = 0.98
FLOOR = 1.25
NOSE = 5.6
GAP = 0.72
WALL = 0.06

# Half the body's outline as (y, z), from the middle of the underside up to the middle of the roof.
_SIDE = [(0.0, 0.98), (1.2, 0.98), (1.345, 0.995), (1.395, 1.06), (1.408, 1.3), (1.4125, 1.75), (1.407, 2.4), (1.39, 3.0),
         (1.35, 3.33), (1.26, 3.6), (1.08, 3.81), (0.78, 3.955), (0.4, 4.03), (0.0, 4.05)]
# How the nose narrows, how its roof falls and how its underside rises, from the body (0) to the tip (1).
_PLAN = [(0, 1.4125), (0.25, 1.41), (0.45, 1.37), (0.62, 1.27), (0.78, 1.07), (0.9, 0.8), (0.97, 0.52), (1.0, 0.34)]
_TOP = [(0, 4.05), (0.18, 4.03), (0.32, 3.93), (0.44, 3.68), (0.55, 3.3), (0.7, 2.75), (0.82, 2.3), (0.92, 1.95), (1.0, 1.66)]
_BOTTOM = [(0, 0.98), (0.5, 0.98), (0.68, 0.97), (0.8, 0.84), (0.91, 0.7), (1.0, 0.7)]

WINDOW = (1.55, 0.92, 0.11)
SILL = 2.0
DOOR = (1.0, 2.1, 0.07)
DOOR_Z = 2.07
LAMP = (0.6, 0.2, 0.085)


def _ring(per=6):
    right = [(p.x, p.y) for p in mesh.spline(_SIDE, per)]
    return right + [(-y, z) for y, z in reversed(right[1:-1])]


def _curve(points, t):
    """A smooth curve through (t, value) points, read at t."""
    samples = _curve.cache.get(id(points))
    if samples is None:
        samples = _curve.cache[id(points)] = [(p.x, p.y) for p in mesh.spline(points, 12)]
    for (t0, v0), (t1, v1) in zip(samples, samples[1:]):
        if t0 <= t <= t1:
            return v0 + (v1 - v0) * (t - t0) / max(t1 - t0, 1e-9)
    return samples[-1][1] if t > samples[-1][0] else samples[0][1]


_curve.cache = {}


def side_y(z):
    """How far out the side wall is at a height."""
    points = [(p.x, p.y) for p in mesh.spline(_SIDE, 6)]
    for (y0, z0), (y1, z1) in zip(points, points[1:]):
        if z0 <= z <= z1 and y0 > 1.0:
            return y0 + (y1 - y0) * (z - z0) / max(z1 - z0, 1e-9)
    return W2


def _smooth(a, b, t):
    t = min(1.0, max(0.0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _nose_ring(ring, t):
    """The body's outline squeezed toward the tip and rounded as it goes, the way a moulded nose is."""
    width, top, bottom = _curve(_PLAN, t), _curve(_TOP, t), _curve(_BOTTOM, t)
    rounding = 0.85 * _smooth(0.3, 1.0, t)
    out = []
    for y, z in ring:
        p, q = y / W2, 2 * (z - SOLE) / (ROOF - SOLE) - 1
        r = math.hypot(p, q) or 1.0
        p, q = p + (p / r - p) * rounding, q + (q / r - q) * rounding
        out.append((p * width, bottom + (q + 1) / 2 * (top - bottom)))
    return out


def _skin(name, kind, paint):
    """The body's outer skin as one surface. `kind` is "end" for a car with a driving cab."""
    ring = _ring()
    back = -HALF
    front = HALF - NOSE if kind == "end" else HALF
    count = int(round((front - back) / 0.9))
    rings = [[(back + (front - back) * i / count, y, z) for y, z in ring] for i in range(count + 1)]
    if kind == "end":
        steps = 46
        for i in range(1, steps + 1):
            t = i / steps
            rings.append([(front + NOSE * t, y, z) for y, z in _nose_ring(ring, t)])
        # Close the tip with a rounded cap.
        tip = _nose_ring(ring, 1.0)
        cy = 0.0
        cz = sum(z for _, z in tip) / len(tip)
        for push, scale in ((0.045, 0.86), (0.075, 0.62), (0.09, 0.3)):
            rings.append([(HALF + push, cy + (y - cy) * scale, cz + (z - cz) * scale) for y, z in tip])
    skin = mesh.loft(name, rings, closed=True, material=paint)
    if kind == "end":
        bm = bmesh.new()
        bm.from_mesh(skin.data)
        bm.verts.ensure_lookup_table()
        last = len(bm.verts) - len(ring)
        bm.faces.new([bm.verts[last + i] for i in range(len(ring))])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(skin.data)
        bm.free()
    return skin


def _through(outline, x, z, depth=2.2):
    """A cutter straight through both sides of the car."""
    return mesh.prism("Cutter", outline, (x, 0, z), (1, 0, 0), (0, 0, 1), depth)


def window_places(kind):
    if kind == "end":
        return [-7.2 + i * 1.95 for i in range(6)]
    return [-7.8 + i * 1.95 for i in range(9)]


def door_places(kind):
    return [-10.0, 5.2] if kind == "end" else [-10.0, 10.0]


WINDSCREEN_AT = Vector((HALF - NOSE + 0.685 * NOSE, 0, 2.8))
WINDSCREEN_DOWN = Vector((1.51, 0, -1.0)).normalized()
CAB_WINDOW = (HALF - NOSE + 1.75, 2.52)


def _windscreen_outline(shrink=0.0):
    w, h = 1.72 - 2 * shrink, 1.52 - 2 * shrink
    return [(a * (1 - 0.1 * b / (h / 2)), b) for a, b in mesh.rounded_rect(w, h, 0.16, 8)]


_FOUND = {}


def _lamp_frames(whole=None):
    """Where the lamp clusters sit on the nose, and which way each one faces. Found by looking for the
    skin itself along a line, so every cluster lies exactly in the surface it is cut from."""
    if whole is None:
        return _FOUND["lamps"]
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromPolygons([v.co for v in whole.data.vertices], [p.vertices for p in whole.data.polygons])
    frames = []
    for side in (-1, 1):
        guess = Vector((0.83, 0.5 * side, 0.2)).normalized()
        aim = Vector((HALF - 0.55, 0.6 * side, 1.5))
        hits = []
        for du, dv in ((0, 0), (0.12, 0), (-0.12, 0), (0, 0.05), (0, -0.05)):
            sideways = Vector((0, 0, 1)).cross(guess).normalized()
            start = aim + sideways * du + Vector((0, 0, 1)) * dv + guess * 2.0
            hit, normal, _, _ = tree.ray_cast(start, -guess)
            if hit is not None:
                hits.append((hit, normal))
        at = hits[0][0]
        normal = sum((n for _, n in hits), Vector()).normalized()
        if normal.dot(guess) < 0:
            normal = -normal
        across = Vector((0, 0, 1)).cross(normal).normalized()
        frames.append((at, normal, across, side))
    _FOUND["lamps"] = frames
    return frames


def body(kind, mats):
    """One car's shell with its openings, glass, seals and doors."""
    root = bpy.data.objects.new(f"Car {kind}", None)
    mesh.link(root)
    paint = mats["paint_end"] if kind == "end" else mats["paint"]
    skin = _skin("Skin", kind, paint)
    skin.parent = root
    whole = mesh.copy_of(skin, "Whole skin")
    if kind == "end":
        _lamp_frames(whole)

    cutters = [_through(mesh.rounded_rect(*WINDOW), x, SILL + WINDOW[1] / 2) for x in window_places(kind)]
    cutters += [_through(mesh.rounded_rect(*DOOR), x, DOOR_Z) for x in door_places(kind)]
    if kind == "end":
        cab = [(a + 0.16 * b, b) for a, b in mesh.rounded_rect(1.25, 0.62, 0.13)]
        cutters.append(_through(cab, *CAB_WINDOW))
    mesh.cut(skin, mesh.merged(cutters, "Side cutters"))
    mesh.remove(bpy.data.objects["Side cutters"])

    if kind == "end":
        side = Vector((0, 1, 0))
        screen = mesh.prism("Screen cutter", _windscreen_outline(), WINDSCREEN_AT, side, WINDSCREEN_DOWN, 0.55)
        mesh.cut(skin, screen)
        mesh.remove(screen)
        lamps = []
        for at, normal, across, _ in _lamp_frames():
            lamps.append(mesh.prism("Lamp cutter", mesh.rounded_rect(*LAMP), at, across, normal.cross(across), 0.25))
        top = Vector((HALF - NOSE + 0.47 * NOSE, 0, _curve(_TOP, 0.47)))
        lamps.append(mesh.prism("Lamp cutter", mesh.rounded_rect(0.26, 0.085, 0.04), top, (0, 1, 0), Vector((1, 0, -0.52)).normalized(), 0.2))
        lamps.append(mesh.prism("Coupler cutter", mesh.rounded_rect(0.66, 0.5, 0.1), (HALF, 0, 1.06), (0, 1, 0), (0, 0, 1), 0.7))
        # The nose is one moulding bolted to the body: a fine joint runs right round where they meet.
        lamps.append(mesh.prism("Joint cutter", [(-3, 0), (3, 0), (3, 6), (-3, 6)], (HALF - NOSE + 0.03, 0, 0), (0, 1, 0), (0, 0, 1), 0.002))
        mesh.cut(skin, mesh.merged(lamps, "Nose cutters"))
        mesh.remove(bpy.data.objects["Nose cutters"])
        # A second joint runs round the front below the lamps, where the lower valance is a separate piece.
        # It crosses the coupler's opening, so it is cut on its own.
        joint = mesh.prism("Joint cutter", [(HALF - 3.1, -2), (HALF + 0.4, -2), (HALF + 0.4, 2), (HALF - 3.1, 2)], (0, 0, 1.36), (1, 0, 0), (0, 1, 0), 0.002)
        mesh.cut(skin, joint)
        mesh.remove(joint)

    # The second slot marked the cutters' faces. It now holds the lining, and the inside of the wall takes it.
    skin.data.materials[1] = mats["lining"]
    mesh.solidify(skin, WALL).modifiers["Thickness"].material_offset = 1
    mesh.round_edges(skin, 0.005, 2, 50)

    glass, tinted, rubber, trim = mats["glass"], mats["tinted"], mats["rubber"], mats["trim"]
    w, h, r = WINDOW
    tilt = math.atan2(side_y(SILL + h) - side_y(SILL), h)
    pane = mesh.prism("Pane", mesh.rounded_rect(w + 0.05, h + 0.05, r + 0.02), (0, 0, 0), (1, 0, 0), (0, 0, 1), 0.004, material=tinted)
    inner = mesh.prism("Inner pane", mesh.rounded_rect(w + 0.05, h + 0.05, r + 0.02), (0, 0, 0), (1, 0, 0), (0, 0, 1), 0.003, material=glass)
    seal_points = [(a, 0.0, b) for a, b in mesh.rounded_rect(w, h, r, 8)]
    seal = mesh.pipe("Seal", seal_points, 0.0075, closed=True, resolution=3, material=rubber)
    first = True
    for x in window_places(kind):
        for s in (-1, 1):
            y = s * (side_y(SILL + h / 2) - 0.011)
            for part, inset in ((pane, 0.0), (inner, 0.026), (seal, -0.009)):
                one = part if first else part.copy()
                if not first:
                    mesh.link(one)
                one.parent = root
                one.location = (x, y - s * inset, SILL + h / 2)
                one.rotation_euler = (-s * tilt, 0, 0)
            first = False

    # Doors: a leaf cut from the same skin so it follows the body's curve, with a gap and a seal all round.
    dw, dh, dr = DOOR
    leaf_cutters = [_through(mesh.rounded_rect(dw - 0.016, dh - 0.016, dr), x, DOOR_Z) for x in door_places(kind)]
    leaves = mesh.copy_of(whole, "Door leaves")
    leaves.parent = root
    mesh.cut(leaves, mesh.merged(leaf_cutters, "Leaf cutters"), "INTERSECT")
    mesh.remove(bpy.data.objects["Leaf cutters"])
    lights = [_through(mesh.rounded_rect(0.56, 1.02, 0.09), x, 2.42) for x in door_places(kind)]
    mesh.cut(leaves, mesh.merged(lights, "Light cutters"))
    mesh.remove(bpy.data.objects["Light cutters"])
    for bead in mesh.boundary_bead(leaves, "Door seal", 0.0065, rubber):
        bead.parent = root
    mesh.solidify(leaves, 0.045)
    mesh.round_edges(leaves, 0.004, 2, 50)
    door_pane = mesh.prism("Door pane", mesh.rounded_rect(0.6, 1.06, 0.1), (0, 0, 0), (1, 0, 0), (0, 0, 1), 0.004, material=tinted)
    button = mesh.lathe("Button", [(0, 0), (0.034, 0), (0.034, 0.012), (0.027, 0.016), (0, 0.016)], (0, 0, 0), "Y", 24, material=mats["steel"])
    ring_light = mesh.lathe("Button ring", [(0.02, 0.0165), (0.026, 0.0165), (0.026, 0.0175), (0.02, 0.0175), (0.02, 0.0165)], (0, 0, 0), "Y", 24, material=mats["button"])
    step = mesh.box("Step", (dw - 0.06, 0.1, 0.03), (0, 0, 0), 0.006, material=mats["tread"])
    first = True
    for x in door_places(kind):
        for s in (-1, 1):
            wall = side_y(2.42)
            placed = ((door_pane, (x, s * (wall - 0.02), 2.42), 0), (button, (x + 0.62, s * (side_y(2.1) - 0.006), 2.1), 1),
                      (ring_light, (x + 0.62, s * (side_y(2.1) - 0.006), 2.1), 1), (step, (x, s * (side_y(1.03) - 0.02), 1.0), 0))
            for part, at, flip in placed:
                one = part if first else part.copy()
                if not first:
                    mesh.link(one)
                one.parent = root
                one.location = at
                one.rotation_euler = (-s * tilt * (0 if flip else 1), 0, math.pi if (flip and s < 0) else 0)
            first = False

    if kind == "end":
        screen_glass = mesh.copy_of(whole, "Windscreen")
        screen_glass.parent = root
        cutter = mesh.prism("Glass cutter", _windscreen_outline(0.008), WINDSCREEN_AT, (0, 1, 0), WINDSCREEN_DOWN, 0.55)
        mesh.cut(screen_glass, cutter, "INTERSECT")
        mesh.remove(cutter)
        screen_glass.data.materials.clear()
        screen_glass.data.materials.append(mats["screen"])
        for bead in mesh.boundary_bead(screen_glass, "Screen seal", 0.011, rubber):
            bead.parent = root
        mesh.solidify(screen_glass, 0.012)
        mesh.shade_smooth(screen_glass, 60)

        cab = [(a + 0.16 * b, b) for a, b in mesh.rounded_rect(1.25 + 0.05, 0.62 + 0.05, 0.15)]
        for s in (-1, 1):
            y = s * (_curve(_PLAN, 1.75 / NOSE) - 0.02)
            mesh.prism("Cab pane", cab, (CAB_WINDOW[0], y, CAB_WINDOW[1]), (1, 0, 0), (0, 0, 1), 0.004, material=tinted, parent=root)
            mesh.pipe("Cab seal", [(CAB_WINDOW[0] + a + 0.16 * b, s * (_curve(_PLAN, 1.75 / NOSE) - 0.004), CAB_WINDOW[1] + b) for a, b in mesh.rounded_rect(1.25, 0.62, 0.13, 8)],
                      0.0075, closed=True, resolution=3, material=rubber, parent=root)
        lenses = mesh.copy_of(whole, "Lamp lenses")
        lenses.parent = root
        covers = [mesh.prism("Lens cutter", mesh.rounded_rect(LAMP[0] - 0.008, LAMP[1] - 0.008, LAMP[2] - 0.004), at, across, normal.cross(across), 0.25) for at, normal, across, _ in _lamp_frames()]
        top = Vector((HALF - NOSE + 0.47 * NOSE, 0, _curve(_TOP, 0.47)))
        covers.append(mesh.prism("Lens cutter", mesh.rounded_rect(0.252, 0.077, 0.036), top, (0, 1, 0), Vector((1, 0, -0.52)).normalized(), 0.2))
        mesh.cut(lenses, mesh.merged(covers, "Lens cutters"), "INTERSECT")
        mesh.remove(bpy.data.objects["Lens cutters"])
        lenses.data.materials.clear()
        lenses.data.materials.append(mats["lens"])
        for bead in mesh.boundary_bead(lenses, "Lens seal", 0.008, mats["rubber"]):
            bead.parent = root
        mesh.solidify(lenses, 0.005)
    mesh.remove(whole)
    return root


def _beads(root, whole, mats):
    """Rain standing in beads on the nose, as it does on waxed paint and glass. Each bead is real, clear geometry."""
    wet = mesh.copy_of(whole, "Wet skin")
    wet.parent = root
    bm = bmesh.new()
    bm.from_mesh(wet.data)
    # Only the front of the car, and not its underside, where no rain lands.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < HALF - NOSE - 1.5 or f.normal.z < -0.35], context="FACES")
    bm.to_mesh(wet.data)
    bm.free()
    wet.data.materials.clear()
    bead = mesh.lathe("Bead", [(0.0, -1.0), (0.5, -0.87), (0.87, -0.5), (1.0, 0.0), (0.87, 0.5), (0.5, 0.87), (0.0, 1.0)], (0, 0, 0), "Z", 10, material=mats["water"])
    drops = bpy.data.collections.new("Beads")
    for collection in list(bead.users_collection):
        collection.objects.unlink(bead)
    drops.objects.link(bead)
    for name, count, size, seed in (("Fine beads", 60000, 0.0008, 21), ("Beads", 9000, 0.0019, 22)):
        system = wet.modifiers.new(name, "PARTICLE_SYSTEM").particle_system
        settings = system.settings
        settings.type = "HAIR"
        settings.use_advanced_hair = True
        settings.count = count
        settings.emit_from = "FACE"
        settings.distribution = "RAND"
        settings.use_emit_random = True
        settings.render_type = "COLLECTION"
        settings.instance_collection = drops
        settings.particle_size = size
        settings.size_random = 0.7
        settings.hair_length = 1.0
        system.seed = seed
    wet.show_instancer_for_render = False


def materials_for():
    """Every surface of the train, made once and shared by all its cars."""
    m = materials
    return {
        "paint": m.train_paint("Coach paint"),
        "paint_end": m.train_paint("Driving car paint", face_from=HALF - NOSE + 1.35, front_from=HALF - 2.6),
        "glass": m.glass("Glass"),
        "tinted": m.glass("Tinted glass", (0.6, 0.68, 0.66)),
        "screen": m.glass("Windscreen glass", (0.84, 0.9, 0.88), grime=0.35),
        "rubber": m.plain("Rubber", (0.012, 0.012, 0.013), 0.72, dust=0.25),
        "trim": m.plain("Dark trim", (0.03, 0.03, 0.032), 0.45),
        "steel": m.metal("Stainless steel", (0.62, 0.62, 0.64), 0.28),
        "tread": m.metal("Tread plate", (0.5, 0.5, 0.5), 0.5, dust=0.5),
        "button": m.light("Door button", m.TIDE, 4.0),
        "lens": m.glass("Lamp lens", (0.95, 0.97, 0.97), grime=0.15),
        "lining": m.plain("Wall lining", (0.55, 0.54, 0.5), 0.55),
        "chrome": m.metal("Reflector", (0.85, 0.85, 0.86), 0.08, brushed=False),
        "headlamp": m.light("Headlamp", (1.0, 0.86, 0.66), 1100.0),
        "marker": m.light("Marker lamp", (1.0, 0.9, 0.75), 160.0),
        "tail": m.light("Tail lamp", (1.0, 0.03, 0.01), 40.0),
        "strip": m.light("Ceiling light", (1.0, 0.8, 0.6), 9.0),
        "screen_glow": m.light("Cab display", m.TIDE, 1.2),
        "frame": m.plain("Bogie frame", (0.035, 0.036, 0.04), 0.6, grain=0.3, dust=0.85, dust_colour=(0.1, 0.06, 0.035)),
        "box": m.plain("Underfloor box", (0.05, 0.052, 0.056), 0.5, grain=0.2, dust=0.7, dust_colour=(0.09, 0.06, 0.04)),
        "wheel": m.wheel_steel("Wheel"),
        "disc": m.metal("Brake disc", (0.5, 0.48, 0.47), 0.22, dust=0.2),
        "bellows": m.plain("Bellows", (0.02, 0.02, 0.022), 0.7, dust=0.3),
        "floor": m.plain("Floor", (0.06, 0.07, 0.085), 0.55, grain=0.2),
        "seat": m.scanned("Seat cloth", "denim_fabric_05", 9.0, "2k", tint=(0.55, 0.7, 0.82), bump=0.8),
        "seat_shell": m.plain("Seat shell", (0.045, 0.047, 0.05), 0.45),
        "ceiling": m.plain("Ceiling", (0.62, 0.61, 0.58), 0.5),
        "carbon": m.plain("Carbon strip", (0.02, 0.02, 0.02), 0.5),
        "water": m.glass("Water bead", (1.0, 1.0, 1.0), grime=0.0, ior=1.33),
        "coupler": m.metal("Coupler steel", (0.34, 0.33, 0.33), 0.42, brushed=False, dust=0.55),
        "plough": m.plain("Plough", (0.03, 0.031, 0.034), 0.55, grain=0.5, dust=0.5),
    }


# ---------- The nose: lamps, coupler, wipers, plough and the cab behind the glass ----------


def _aim(obj, direction, up=(0, 0, 1)):
    obj.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()


def nose_parts(root, mats):
    """Everything a close camera sees on the front of a driving car."""
    for at, normal, across, side in _lamp_frames():
        up = normal.cross(across)
        # A dark well behind the clear cover, the shape of the opening, open toward the front.
        well = mesh.prism("Lamp well", mesh.rounded_rect(LAMP[0] + 0.02, LAMP[1] + 0.02, LAMP[2]), at - normal * 0.15, across, up, 0.08, material=mats["trim"], parent=root)
        bm = bmesh.new()
        bm.from_mesh(well.data)
        front = max(bm.faces, key=lambda f: f.calc_center_median().dot(normal))
        bmesh.ops.delete(bm, geom=[front], context="FACES")
        bm.to_mesh(well.data)
        bm.free()
        # Three lamps facing straight ahead: two headlamps toward the outside, one marker lamp toward the middle.
        # Each is a black barrel with a chrome rim, a light source at the back and a glass lens at the front.
        for k, (kind, size) in enumerate((("headlamp", 1.0), ("headlamp", 1.0), ("marker", 0.72))):
            base = at - normal * 0.135 + across * (0.19 - 0.19 * k) * side - Vector((0.03, 0, 0))
            r = 0.062 * size
            mesh.lathe("Lamp barrel", [(r + 0.008, 0.0), (r + 0.008, 0.07), (r, 0.07), (r, 0.0), (r + 0.008, 0.0)], tuple(base), "X", 40, material=mats["trim"], parent=root)
            mesh.lathe("Lamp rim", [(r + 0.008, 0.07), (r + 0.015, 0.066), (r + 0.015, 0.073), (r + 0.008, 0.078), (r + 0.008, 0.07)], tuple(base), "X", 40, material=mats["chrome"], parent=root)
            mesh.lathe("Lamp source", [(0.0, 0.006), (r * 0.9, 0.006), (r * 0.9, 0.0), (0.0, 0.0)], tuple(base), "X", 32, material=mats[kind], parent=root)
            mesh.lathe("Lamp lens", [(0.0, 0.058), (r, 0.058), (r, 0.066), (r * 0.72, 0.083), (r * 0.36, 0.093), (0.0, 0.096)], tuple(base), "X", 40, material=mats["lens"], parent=root)
        beam = bpy.data.lights.new("Headlamp beam", "SPOT")
        beam.energy = 26000
        beam.color = (1.0, 0.86, 0.68)
        beam.spot_size = math.radians(46)
        beam.spot_blend = 0.75
        beam.shadow_soft_size = 0.05
        beam.volume_factor = 0.55
        spot = bpy.data.objects.new("Headlamp beam", beam)
        mesh.link(spot, root)
        spot.location = at + normal * 0.03
        _aim(spot, (1.0, 0.04 * side, -0.045))

    # The third lamp above the windscreen.
    top = Vector((HALF - NOSE + 0.47 * NOSE, 0, _curve(_TOP, 0.47)))
    up = Vector((0.52, 0, 1.0)).normalized()
    for y in (-0.07, 0.07):
        lamp = mesh.lathe("Top emitter", [(0.0, 0.004), (0.022, 0.004), (0.022, 0.0), (0.0, 0.0)], (0, 0, 0), "Z", 20, material=mats["marker"], parent=root)
        lamp.location = top - up * 0.05 + Vector((0, y, 0))
        lamp.rotation_euler = up.to_track_quat("Z", "Y").to_euler()
    mesh.prism("Top bucket", mesh.rounded_rect(0.3, 0.12, 0.04), top - up * 0.075, (0, 1, 0), Vector((1, 0, -0.52)).normalized(), 0.01, material=mats["trim"], parent=root)

    # Automatic coupler: a drawbar, a head with its cone and funnel, the electrical head above it, air hoses below.
    z = 1.05
    steel = mats["frame"]
    mesh.box("Bulkhead", (0.05, 1.0, 0.9), (HALF - 0.62, 0, z + 0.05), 0.0, material=mats["trim"], parent=root)
    mesh.cylinder("Drawbar", 0.085, 0.6, (HALF - 0.32, 0, z), "X", 32, 0.01, material=steel, parent=root)
    mesh.lathe("Bar collar", [(0.085, -0.05), (0.12, -0.04), (0.12, 0.04), (0.085, 0.05)], (HALF - 0.1, 0, z), "X", 32, material=steel, parent=root)
    mesh.box("Coupler head", (0.3, 0.46, 0.34), (HALF + 0.11, 0, z), 0.035, 3, material=steel, parent=root)
    mesh.box("Face plate", (0.03, 0.42, 0.3), (HALF + 0.268, 0, z), 0.008, material=mats["coupler"], parent=root)
    mesh.lathe("Cone", [(0.0, 0.0), (0.075, 0.0), (0.06, 0.05), (0.03, 0.11), (0.012, 0.135), (0.0, 0.14)], (HALF + 0.28, 0.105, z), "X", 32, material=mats["coupler"], parent=root)
    mesh.lathe("Funnel", [(0.085, 0.004), (0.075, 0.0), (0.03, -0.07), (0.0, -0.075)], (HALF + 0.283, -0.105, z), "X", 32, material=mats["coupler"], parent=root)
    mesh.box("Electric head", (0.24, 0.34, 0.11), (HALF + 0.12, 0, z + 0.235), 0.02, material=steel, parent=root)
    flap = mesh.box("Head flap", (0.012, 0.33, 0.12), (HALF + 0.245, 0, z + 0.24), 0.004, material=mats["trim"], parent=root)
    flap.rotation_euler = (0, math.radians(-8), 0)
    for y in (-0.19, 0.19):
        mesh.cylinder("Air pipe", 0.021, 0.2, (HALF + 0.2, y, z - 0.21), "X", 20, 0.003, material=mats["steel"], parent=root)
        hose = [(HALF + 0.1, y, z - 0.21), (HALF - 0.05, y * 1.2, z - 0.33), (HALF - 0.3, y * 1.6, z - 0.36), (HALF - 0.55, y * 1.5, z - 0.22)]
        mesh.smooth_pipe("Air hose", hose, 0.019, material=mats["rubber"], parent=root)

    # The plough: a dark apron under the nose that follows its outline round the front.
    ts = [0.735 + 0.265 * i / 30 for i in range(31)]
    edge = [(HALF - NOSE + NOSE * t, _curve(_PLAN, t) * 0.965 + 0.0, _curve(_BOTTOM, t)) for t in ts]
    run = [(x, -y, zb) for x, y, zb in edge] + [(x, y, zb) for x, y, zb in reversed(edge)]
    upper = [(x + (0.012 if abs(y) < 0.4 else 0), y, zb + 0.09) for x, y, zb in run]
    lower = [(x + 0.03 * _smooth(0.7, 1.0, (x - (HALF - NOSE)) / NOSE), y * 0.97, 0.27 + 0.1 * _smooth(HALF - 1.0, HALF, x)) for x, y, zb in run]
    mid = [((a[0] + b[0]) / 2 + 0.02, (a[1] + b[1]) / 2 * 1.02, (a[2] + b[2]) / 2) for a, b in zip(upper, lower)]
    plough = mesh.loft("Plough", [lower, mid, upper], closed=False, material=mats["plough"], parent=root)
    mesh.solidify(plough, 0.025)
    mesh.round_edges(plough, 0.006, 2, 50)

    # Wipers, parked up the glass: an arm, a link and a blade each.
    side_axis = Vector((0, 1, 0))
    out = Vector((0.552, 0, 0.834))
    for s in (-1, 1):
        pivot = WINDSCREEN_AT + WINDSCREEN_DOWN * 0.8 + side_axis * 0.36 * s + out * 0.035
        along = (-WINDSCREEN_DOWN + side_axis * 0.2 * s).normalized()
        tip = pivot + along * 0.66 + out * 0.035
        mesh.cylinder("Wiper pivot", 0.022, 0.05, pivot - out * 0.02, "Z", 16, 0.003, material=mats["trim"], parent=root).rotation_euler = out.to_track_quat("Z", "Y").to_euler()
        mesh.pipe("Wiper arm", [tuple(pivot), tuple(pivot + along * 0.3 + out * 0.03), tuple(tip)], 0.0065, material=mats["trim"], parent=root)
        mesh.pipe("Wiper link", [tuple(pivot + side_axis * 0.03 * s), tuple(tip + side_axis * 0.03 * s - along * 0.06)], 0.004, material=mats["trim"], parent=root)
        blade_at = tip - along * 0.02 - out * 0.022
        mesh.pipe("Wiper blade", [tuple(blade_at - along * 0.33), tuple(blade_at + along * 0.33)], 0.008, material=mats["rubber"], parent=root)
        mesh.pipe("Blade carrier", [tuple(blade_at - along * 0.3 + out * 0.012), tuple(blade_at + out * 0.022), tuple(blade_at + along * 0.3 + out * 0.012)], 0.004, material=mats["trim"], parent=root)

    # The cab: dark, with only the desk's displays alight.
    cab_x = HALF - NOSE
    mesh.box("Cab wall", (0.05, 2.6, 2.7), (cab_x + 0.55, 0, 2.5), 0.0, material=mats["trim"], parent=root)
    mesh.box("Cab floor", (2.7, 2.0, 0.05), (cab_x + 1.9, 0, 1.55), 0.0, material=mats["floor"], parent=root)
    desk = mesh.box("Desk", (0.75, 1.9, 0.3), (cab_x + 3.45, 0, 2.2), 0.05, 3, material=mats["trim"], parent=root)
    desk.rotation_euler = (0, math.radians(-12), 0)
    for y in (-0.5, -0.17, 0.17, 0.5):
        screen = mesh.box("Display", (0.012, 0.27, 0.19), (cab_x + 3.3, y, 2.45), 0.003, material=mats["screen_glow"], parent=root)
        screen.rotation_euler = (0, math.radians(-28), 0)
        mesh.box("Display case", (0.03, 0.3, 0.22), (cab_x + 3.32, y, 2.44), 0.008, material=mats["trim"], parent=root).rotation_euler = screen.rotation_euler
    mesh.box("Driver seat back", (0.12, 0.5, 0.85), (cab_x + 2.1, 0, 2.45), 0.05, 3, material=mats["seat"], parent=root).rotation_euler = (0, math.radians(8), 0)
    mesh.box("Driver seat", (0.5, 0.5, 0.14), (cab_x + 2.35, 0, 2.0), 0.05, 3, material=mats["seat"], parent=root)
    mesh.box("Driver headrest", (0.1, 0.3, 0.2), (cab_x + 2.03, 0, 2.98), 0.04, 3, material=mats["seat"], parent=root)


# ---------- Bogies ----------


def _helix(name, radius, wire, turns, height, **kwargs):
    points = []
    steps = int(turns * 14)
    for i in range(steps + 1):
        a = 2 * math.pi * turns * i / steps
        points.append((radius * math.cos(a), radius * math.sin(a), height * i / steps))
    return mesh.pipe(name, points, wire, resolution=3, **kwargs)


_WHEEL = [(0.085, -0.09), (0.14, -0.09), (0.15, -0.03), (0.36, -0.02), (0.395, -0.055), (0.47, -0.0675), (0.488, -0.058), (0.486, -0.05),
          (0.462, -0.035), (0.46, 0.0), (0.457, 0.06), (0.452, 0.0675), (0.395, 0.0675), (0.385, 0.03), (0.36, 0.012), (0.15, 0.02),
          (0.14, 0.09), (0.085, 0.09), (0.085, -0.09)]


def wheelset(mats):
    """Two wheels pressed on an axle with two brake discs between them. Turns about its own middle."""
    parts = []
    for s in (-1, 1):
        wheel = mesh.lathe("Wheel", _WHEEL, (0, s * 0.7475, 0), "Y", 96, material=mats["wheel"])
        wheel.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
        parts.append(wheel)
        disc = [(0.1, -0.045), (0.32, -0.045), (0.32, -0.012), (0.29, -0.012), (0.29, 0.012), (0.32, 0.012), (0.32, 0.045), (0.1, 0.045), (0.1, -0.045)]
        parts.append(mesh.lathe("Brake disc", disc, (0, s * 0.33, 0), "Y", 64, material=mats["disc"]))
    axle = [(0.0, -1.13), (0.062, -1.13), (0.065, -0.95), (0.092, -0.84), (0.092, -0.64), (0.08, -0.55), (0.08, 0.55), (0.092, 0.64),
            (0.092, 0.84), (0.065, 0.95), (0.062, 1.13), (0.0, 1.13)]
    parts.append(mesh.lathe("Axle", axle, (0, 0, 0), "Y", 32, material=mats["wheel"]))
    return mesh.join(parts, "Wheelset")


def bogie(mats, proto, dampers=True):
    """A two-axle bogie: frame, axle boxes on coil springs, air springs under the body, dampers and brakes."""
    root = bpy.data.objects.new("Bogie", None)
    mesh.link(root)
    frame, steel, rubber = mats["frame"], mats["steel"], mats["rubber"]
    parts = []
    side = [(-1.72, 0.86), (-0.78, 0.86), (-0.52, 0.66), (0.52, 0.66), (0.78, 0.86), (1.72, 0.86), (1.72, 0.73), (0.82, 0.73), (0.57, 0.49),
            (-0.57, 0.49), (-0.82, 0.73), (-1.72, 0.73)]
    for s in (-1, 1):
        beam = mesh.loft("Side beam", [[(x, s * y, z) for x, z in side] for y in (0.92, 1.12)], closed=True, caps=True, smooth=False)
        mesh.weld(beam)
        mesh.round_edges(beam, 0.018, 2, 30)
        parts.append(beam)
        parts.append(mesh.box("Spring seat", (0.56, 0.34, 0.03), (0, s * 1.02, 0.675), 0.008))
        for x in (-1.25, 1.25):
            parts.append(mesh.box("Axle box", (0.34, 0.2, 0.3), (x, s * 1.02, 0.46), 0.04, 3))
            parts.append(mesh.box("Box wing", (0.82, 0.16, 0.04), (x, s * 1.02, 0.44), 0.01))
            cover = mesh.lathe("Box cover", [(0.0, 0.0), (0.115, 0.0), (0.115, 0.022), (0.09, 0.034), (0.03, 0.04), (0.0, 0.04)], (x, s * 1.12, 0.46), "Y", 32)
            cover.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
            parts.append(cover)
            for k in range(4):
                a = math.pi / 4 + k * math.pi / 2
                bolt = mesh.lathe("Bolt", [(0.0, 0.0), (0.012, 0.0), (0.012, 0.01), (0.0, 0.01)], (x + 0.092 * math.cos(a), s * 1.142, 0.46 + 0.092 * math.sin(a)), "Y", 6)
                bolt.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
                parts.append(bolt)
            for dx in (-0.3, 0.3):
                spring = _helix("Spring", 0.075, 0.015, 5.5, 0.27)
                spring.location = (x + dx, s * 1.02, 0.46)
                parts.append(spring)
            damper = mesh.pipe("Damper", [(x + (0.2 if x > 0 else -0.2), s * 1.14, 0.36), (x + (0.34 if x > 0 else -0.34), s * 1.14, 0.8)], 0.032)
            parts.append(damper)
        if dampers:
            # The long damper between bogie and body that stops the bogie hunting from side to side at speed.
            parts.append(mesh.cylinder("Yaw damper", 0.052, 0.72, (0.95, s * 1.27, 0.8), "X", 24, 0.008))
            parts.append(mesh.cylinder("Yaw rod", 0.022, 0.5, (0.4, s * 1.27, 0.8), "X", 16))
            parts.append(mesh.box("Yaw bracket", (0.12, 0.22, 0.16), (0.1, s * 1.2, 0.8), 0.015))
            parts.append(mesh.box("Body bracket", (0.14, 0.2, 0.3), (1.36, s * 1.25, 0.88), 0.015))
        parts.append(mesh.box("Track brake", (1.15, 0.09, 0.13), (0, s * 0.755, 0.15), 0.012))
        for x in (-0.4, 0.4):
            parts.append(mesh.box("Brake hanger", (0.05, 0.07, 0.36), (x, s * 0.84, 0.36), 0.008))
    for x in (-0.42, 0.42):
        parts.append(mesh.cylinder("Cross tube", 0.085, 1.86, (x, 0, 0.58), "Y", 32))
        parts.append(mesh.cylinder("Motor", 0.26, 0.62, (x * 1.95, 0.02, 0.47), "Y", 40, 0.02))
        parts.append(mesh.box("Gearbox", (0.5, 0.2, 0.56), (x * 2.2, 0.5, 0.45), 0.06, 3))
        for y in (-0.33, 0.33):
            parts.append(mesh.box("Caliper", (0.2, 0.17, 0.2), (x * 2.98 - (0.2 if x > 0 else -0.2), y, 0.72), 0.03, 3))
    joined = mesh.join(parts, "Bogie frame")
    joined.data.materials.clear()
    joined.data.materials.append(frame)
    joined.parent = root
    for s in (-1, 1):
        bag = mesh.lathe("Air spring", [(0.0, 0.0), (0.2, 0.0), (0.29, 0.04), (0.315, 0.12), (0.29, 0.2), (0.2, 0.25), (0.22, 0.27), (0.22, 0.3), (0.0, 0.3)],
                         (0, s * 1.02, 0.69), "Z", 40, material=rubber, parent=root)
    sets = []
    for i, x in enumerate((-1.25, 1.25)):
        one = proto.copy()
        mesh.link(one, root)
        one.location = (x, 0, 0.46)
        sets.append(one)
    root["wheelsets"] = [o.name for o in sets]
    return root


# ---------- Under the floor, inside, on the roof and between the cars ----------


def underfloor(root, mats, seed, kind="mid"):
    """The equipment a train carries under its floor: cases with doors and latches, air tanks, grilles and pipe runs."""
    rng = random.Random(seed)
    parts = []
    x = -7.1
    kinds = ["case", "tanks", "case", "grille", "case", "case", "tanks", "case"]
    rng.shuffle(kinds)
    for item in kinds:
        length = rng.uniform(1.25, 2.3) if item != "tanks" else 1.5
        if x + length > 7.1:
            break
        cx = x + length / 2
        if item == "tanks":
            for y in (-0.85, 0.85):
                tank = [(0.0, -0.7), (0.12, -0.7), (0.19, -0.64), (0.2, -0.55), (0.2, 0.55), (0.19, 0.64), (0.12, 0.7), (0.0, 0.7)]
                parts.append(mesh.lathe("Air tank", tank, (cx, y, 0.66), "X", 32))
                for dx in (-0.4, 0.4):
                    parts.append(mesh.box("Tank strap", (0.05, 0.43, 0.43), (cx + dx, y, 0.68), 0.01))
        else:
            low = rng.uniform(0.33, 0.42)
            parts.append(mesh.box("Case", (length, 2.5, SOLE - 0.03 - low), (cx, 0, (SOLE - 0.03 + low) / 2), 0.03, 3))
            doors = max(1, int(length / 0.75))
            for i in range(doors):
                dx = x + (i + 0.5) * length / doors
                for s in (-1, 1):
                    if item == "grille":
                        for k in range(9):
                            slat = mesh.box("Slat", (length / doors - 0.14, 0.03, 0.012), (dx, s * 1.25, low + 0.12 + k * 0.045), 0.002)
                            slat.rotation_euler = (s * math.radians(35), 0, 0)
                            parts.append(slat)
                    else:
                        parts.append(mesh.box("Case door", (length / doors - 0.06, 0.012, SOLE - low - 0.16), (dx, s * 1.253, (SOLE + low) / 2 - 0.015), 0.004))
                        for dz in (-0.14, 0.14):
                            parts.append(mesh.box("Latch", (0.05, 0.02, 0.085), (dx + (length / doors) / 2 - 0.09, s * 1.262, (SOLE + low) / 2 + dz), 0.004))
        x += length + rng.uniform(0.12, 0.3)
    for s in (-1, 1):
        for k, radius in enumerate((0.022, 0.016, 0.03)):
            parts.append(mesh.pipe("Pipe run", [(-9.2, s * (1.05 + k * 0.07), 0.93 - k * 0.012), (9.2, s * (1.05 + k * 0.07), 0.93 - k * 0.012)], radius))
        front = HALF - NOSE + 0.2 if kind == "end" else HALF - 0.15
        parts.append(mesh.box("Sole bar", (front + HALF - 0.15, 0.06, 0.1), ((front - HALF + 0.15) / 2, s * 1.32, 0.94), 0.01))
    for x in (-HALF + 1.2, HALF - (NOSE + 0.3 if kind == "end" else 1.2)):
        parts.append(mesh.box("End beam", (0.25, 2.3, 0.3), (x, 0, 0.82), 0.03))
    joined = mesh.join(parts, "Underfloor")
    joined.data.materials.clear()
    joined.data.materials.append(mats["box"])
    joined.parent = root
    return joined


def _seat_pair(mats):
    parts = []
    for y in (-0.245, 0.245):
        parts.append(mesh.box("Cushion", (0.47, 0.46, 0.13), (0.02, y, 0.47), 0.045, 3, material=mats["seat"]))
        back = mesh.box("Back", (0.11, 0.46, 0.74), (-0.26, y, 0.86), 0.045, 3, material=mats["seat"])
        back.rotation_euler = (0, math.radians(-11), 0)
        parts.append(back)
        head = mesh.box("Headrest", (0.1, 0.3, 0.2), (-0.345, y, 1.27), 0.04, 3, material=mats["seat"])
        head.rotation_euler = (0, math.radians(-11), 0)
        parts.append(head)
        shell = mesh.box("Shell", (0.03, 0.47, 0.8), (-0.33, y, 0.84), 0.012, material=mats["seat_shell"])
        shell.rotation_euler = (0, math.radians(-11), 0)
        parts.append(shell)
    for y in (-0.5, 0.0, 0.5):
        parts.append(mesh.box("Armrest", (0.34, 0.045, 0.045), (-0.02, y, 0.66), 0.015, material=mats["seat_shell"]))
    parts.append(mesh.box("Seat base", (0.36, 0.8, 0.34), (0, 0, 0.23), 0.02, material=mats["seat_shell"]))
    return mesh.join(parts, "Seats")


def interior(root, kind, mats, seats):
    """What shows through the windows: a floor, rows of seats, luggage racks, the ceiling and its lights."""
    back, front = -HALF + 0.15, (HALF - NOSE + 0.5 if kind == "end" else HALF - 0.15)
    middle, length = (back + front) / 2, front - back
    mesh.box("Floor", (length, 2.66, 0.06), (middle, 0, FLOOR - 0.03), 0.0, material=mats["floor"], parent=root)
    mesh.box("Ceiling", (length, 1.9, 0.03), (middle, 0, 3.47), 0.0, material=mats["ceiling"], parent=root)
    for s in (-1, 1):
        mesh.box("Light strip", (length - 1.0, 0.07, 0.012), (middle, s * 0.6, 3.45), 0.0, material=mats["strip"], parent=root)
        mesh.box("Rack", (length - 4.6, 0.36, 0.012), (middle, s * 1.14, 3.08), 0.0, material=mats["glass"], parent=root)
        mesh.pipe("Rack rail", [(back + 2.3, s * 0.96, 3.085), (front - 2.3, s * 0.96, 3.085)], 0.014, material=mats["steel"], parent=root)
    places = window_places(kind)
    first = not seats.get("used")
    for x0 in places:
        for dx in (-0.49, 0.49):
            x = x0 + dx
            for s in (-1, 1):
                pair = seats["proto"].copy()
                mesh.link(pair, root)
                pair.location = (x, s * 0.82, FLOOR)
                pair.rotation_euler = (0, 0, 0 if x < middle else math.pi)
        for s in (-1, 1):
            mesh.pipe("Rack bracket", [(x0 + 0.97, s * 1.33, 3.2), (x0 + 0.97, s * 0.96, 3.085)], 0.009, material=mats["steel"], parent=root)
    for x in door_places(kind):
        for dx in (-0.75, 0.75):
            for s in (-1, 1):
                mesh.box("Screen", (0.014, 0.82, 1.9), (x + dx, s * 0.93, FLOOR + 0.97), 0.0, material=mats["glass"], parent=root)
                mesh.pipe("Screen post", [(x + dx, s * 0.52, FLOOR), (x + dx, s * 0.52, 3.4)], 0.017, material=mats["steel"], parent=root)
    # Warm light from the ceiling, as from two rows of LED strips.
    count = max(2, int(length / 6))
    for i in range(count):
        lamp = bpy.data.lights.new("Saloon light", "AREA")
        lamp.shape = "RECTANGLE"
        lamp.size = length / count - 0.4
        lamp.size_y = 1.3
        lamp.energy = 38 * (length / count)
        lamp.color = (1.0, 0.8, 0.6)
        holder = bpy.data.objects.new("Saloon light", lamp)
        mesh.link(holder, root)
        holder.location = (back + (i + 0.5) * length / count, 0, 3.43)
        # Lit, but never seen itself: the strips are what a camera sees.
        holder.visible_camera = False
        holder.visible_glossy = False
        holder.visible_transmission = True


def roof(root, kind, mats, pantograph=False):
    """Air-conditioning pods along the roof, and on one car the pantograph that reaches the wire."""
    for x in ((-5.5, 4.5) if kind == "mid" else (-6.0, 1.0)):
        pod = mesh.box("Roof pod", (3.4, 1.7, 0.2), (x, 0, ROOF + 0.02), 0.07, 3, material=mats["box"], parent=root)
    if not pantograph:
        return
    x0, base = -9.0, ROOF + 0.02
    steel, frame = mats["steel"], mats["frame"]
    for dx in (-0.55, 0.55):
        for y in (-0.5, 0.5):
            ribs = [(0.0, 0.0)] + [p for i in range(4) for p in ((0.03, 0.01 + i * 0.045), (0.06, 0.025 + i * 0.045), (0.03, 0.04 + i * 0.045))] + [(0.0, 0.19)]
            mesh.lathe("Roof insulator", ribs, (x0 + dx, y, base), "Z", 20, material=mats["trim"], parent=root)
    mesh.box("Pan base", (1.4, 1.2, 0.07), (x0, 0, base + 0.225), 0.015, material=frame, parent=root)
    knee = (x0 + 0.95, 0, base + 0.92)
    head_z = 5.5 - 0.02
    mesh.pipe("Lower arm", [(x0 - 0.5, 0, base + 0.28), knee], 0.045, material=frame, parent=root)
    for y in (-0.22, 0.22):
        mesh.pipe("Upper arm", [(knee[0], y * 0.3, knee[2]), (x0 - 0.1, y, head_z - 0.12)], 0.022, material=frame, parent=root)
    mesh.pipe("Thrust rod", [(x0 - 0.2, 0.1, base + 0.26), (knee[0] - 0.12, 0.1, knee[2] - 0.1)], 0.016, material=steel, parent=root)
    for dx in (-0.17, 0.17):
        strip = [(x0 - 0.1 + dx, -0.98, head_z - 0.2), (x0 - 0.1 + dx, -0.82, head_z - 0.05), (x0 - 0.1 + dx, -0.62, head_z), (x0 - 0.1 + dx, 0.62, head_z),
                 (x0 - 0.1 + dx, 0.82, head_z - 0.05), (x0 - 0.1 + dx, 0.98, head_z - 0.2)]
        mesh.pipe("Collector", strip, 0.016, material=mats["carbon"], parent=root)
    mesh.pipe("Head frame", [(x0 - 0.27, -0.3, head_z - 0.1), (x0 + 0.07, -0.3, head_z - 0.1), (x0 + 0.07, 0.3, head_z - 0.1), (x0 - 0.27, 0.3, head_z - 0.1)],
              0.012, closed=True, material=steel, parent=root)


def gangway(root, mats):
    """The folding rubber tunnel between two cars, and the end wall it is fixed to."""
    outline = mesh.rounded_rect(1.75, 2.5, 0.3, 8)
    rings = []
    steps = int((GAP + 0.06) / 0.03)
    for i in range(steps + 1):
        grow = 1.0 + (0.035 if i % 2 else 0.0)
        rings.append([(-HALF - GAP - 0.03 + i * 0.03 + 0.03, a * grow, 2.3 + b * grow) for a, b in outline])
    bellows = mesh.loft("Bellows", rings, closed=True, material=mats["bellows"], parent=root)
    mesh.shade_smooth(bellows, 80)
    ring = _ring()
    for x in ((-HALF + 0.02, HALF - 0.02) if root.get("kind") == "mid" else (-HALF + 0.02,)):
        wall = mesh.new_object("End wall", [(x, y * 0.985, SOLE + (z - SOLE) * 0.99) for y, z in ring], [tuple(range(len(ring)))], material=mats["plough"], parent=root, smooth=False)


def car(kind, mats, seats, wheel_proto, seed=1, pantograph=False):
    """One whole car: a body that rides on its springs (shell, cab, inside, underneath, roof) and two bogies."""
    sprung = body(kind, mats)
    sprung["kind"] = kind
    if kind == "end":
        nose_parts(sprung, mats)
    interior(sprung, kind, mats, seats)
    underfloor(sprung, mats, seed, kind)
    roof(sprung, kind, mats, pantograph)
    gangway(sprung, mats)
    markings(sprung, kind, {1: "041-7", 2: "552-3", 3: "618-2"}.get(seed, "700-1"))
    root = bpy.data.objects.new("Vehicle", None)
    mesh.link(root)
    sprung.parent = root
    for x in (-9.5, 9.5):
        # Under the narrowing nose there is no room for the side dampers, so the leading bogie has none.
        one = bogie(mats, wheel_proto, dampers=not (kind == "end" and x > 0))
        one.parent = root
        one.location = (x, 0, 0)
        if x < 0:
            one.rotation_euler = (0, 0, math.pi)
    return root


def _clone(obj, parent=None):
    """A second copy of a car that shares all its meshes, so ten cars cost little more than two."""
    dup = obj.copy()
    mesh.link(dup, parent)
    for child in obj.children:
        _clone(child, dup)
    return dup


def build(cars=6, parent=None):
    """The whole train, its nose tip at the origin, heading toward +x."""
    mats = materials_for()
    root = bpy.data.objects.new("Train", None)
    mesh.link(root, parent)
    seats = {"proto": _seat_pair(mats)}
    wheels = wheelset(mats)
    end = car("end", mats, seats, wheels, seed=1)
    middle = car("mid", mats, seats, wheels, seed=2, pantograph=True) if cars > 2 else None
    plain = car("mid", mats, seats, wheels, seed=3) if cars > 3 else None
    for proto in (seats["proto"], wheels):
        for collection in list(proto.users_collection):
            collection.objects.unlink(proto)
    order = [end]
    for i in range(1, cars - 1):
        source = middle if i == 1 else plain
        order.append(source if source not in order else _clone(source))
    if cars > 1:
        last = _clone(end)
        order.append(last)

        def hide_bellows(obj):
            # The car ahead already carries the tunnel that fills this gap.
            if obj.name.startswith("Bellows"):
                obj.hide_render = True
            for child in obj.children:
                hide_bellows(child)

        hide_bellows(last)
    for i, one in enumerate(order):
        one.parent = root
        one.location = (-HALF - i * (LENGTH + GAP), 0, 0)
        if i == len(order) - 1 and cars > 1:
            one.rotation_euler = (0, 0, math.pi)
    root["cars"] = [o.name for o in order]
    return root


def fcurves(obj):
    action = obj.animation_data.action
    return action.layers[0].strips[0].channelbag(obj.animation_data.action_slot).fcurves


def animate(train, speed, first=1, last=240, start_x=0.0, fps=30):
    """Runs the train at a steady speed, turns its wheels to match, and lets each body ride on its springs."""
    seconds = (last - first) / fps
    train.location = (start_x, 0, 0)
    train.keyframe_insert("location", frame=first)
    train.location = (start_x + speed * seconds, 0, 0)
    train.keyframe_insert("location", frame=last)
    for curve in fcurves(train):
        curve.extrapolation = "LINEAR"
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
    turn = speed * seconds / 0.46
    counts = {"wheels": 0, "cars": 0}

    def straight(obj):
        for curve in fcurves(obj):
            curve.extrapolation = "LINEAR"
            for point in curve.keyframe_points:
                point.interpolation = "LINEAR"

    def visit(obj):
        if obj.name.startswith("Wheelset"):
            counts["wheels"] += 1
            start = (counts["wheels"] * 2.399) % 6.283
            obj.rotation_euler = (0, start, 0)
            obj.keyframe_insert("rotation_euler", frame=first)
            obj.rotation_euler = (0, start + turn, 0)
            obj.keyframe_insert("rotation_euler", frame=last)
            straight(obj)
        if obj.name.startswith("Car ") and speed > 0:
            # Each body rolls, nods and lifts a little on its springs, out of step with its neighbours.
            counts["cars"] += 1
            obj.keyframe_insert("rotation_euler", frame=first)
            obj.keyframe_insert("location", frame=first)
            for curve in fcurves(obj):
                kind = (curve.data_path, curve.array_index)
                strength, scale = {("rotation_euler", 0): (0.007, 26.0), ("rotation_euler", 1): (0.0012, 19.0), ("rotation_euler", 2): (0.0016, 33.0),
                                   ("location", 2): (0.009, 11.0), ("location", 1): (0.008, 24.0)}.get(kind, (0.0, 1.0))
                if strength:
                    noise = curve.modifiers.new("NOISE")
                    noise.strength = strength * 2
                    noise.scale = scale
                    noise.phase = counts["cars"] * 37.1 + curve.array_index * 11.3
                    noise.depth = 1
        for child in obj.children:
            visit(child)

    visit(train)


# ---------- Markings ----------


def _label(name, lines, height, colour):
    """Stencilled lettering as a thin sheet just off the paint, clear wherever there is no ink.
    Only invented numbers and plain technical figures: no operator's name, logo or livery."""
    from pathlib import Path

    from PIL import Image, ImageDraw, ImageFont

    from reveal import assets

    face = ImageFont.truetype(str(Path(__file__).resolve().parents[3] / "assets/fonts/b612-mono.ttf"), 88)
    wide = int(max(face.getlength(line) for line in lines)) + 24
    tall = 118 * len(lines) + 16
    image = Image.new("RGBA", (wide, tall), (255, 255, 255, 0))
    draw = ImageDraw.Draw(image)
    for i, line in enumerate(lines):
        draw.text((12, 8 + 118 * i), line, font=face, fill=(255, 255, 255, 255))
    path = assets.CACHE / "labels" / f"{name}.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path)
    g = materials.Graph(f"Label {name}")
    picture = g.node("ShaderNodeTexImage", Vector=g.node("ShaderNodeTexCoord").outputs["UV"])
    picture.image = bpy.data.images.load(str(path), check_existing=True)
    wear = g.ramp(g.noise(g.coords("Object"), 60.0, 4.0, 0.7), 0.25, 0.55, 0.72, 1.0)
    g.principled(Base__Color=(*colour, 1.0), Roughness=0.45, Alpha=g.math("MULTIPLY", picture.outputs["Alpha"], wear))
    h = height * len(lines)
    w = h * wide / tall
    sheet = mesh.new_object(f"Label {name}", [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, 1, 2, 3)], material=g.material, smooth=False)
    layer = sheet.data.uv_layers.new(name="UVMap")
    for loop, uv in zip(layer.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop.uv = uv
    sheet.visible_shadow = False
    return sheet


def markings(root, kind, number):
    """The lettering every rail vehicle carries: its number, its weights and lengths, and the class by each door."""
    made = {
        "number": (_label(f"number {number}", [f"94 80 4 120 {number}"], 0.062, (0.1, 0.1, 0.11)), -11.55 if kind == "mid" else -11.55, 1.33),
        "data": (_label("data", ["26 100 mm   49 t", "A 160 km/h  R 74 t", "19 000 mm   2.5 m"], 0.03, (0.1, 0.1, 0.11)), -8.05, 1.2),
    }
    places = [("number", made["number"][1], made["number"][2]), ("data", made["data"][1], made["data"][2])]
    made["class"] = (_label("class", ["2"], 0.2, materials.BONE), 0, 0)
    for x in door_places(kind):
        places.append(("class", x - 0.95, 2.52))
    if kind == "end":
        made["unit"] = (_label(f"unit {number}", [f"120 {number[:3]}"], 0.085, (0.1, 0.1, 0.11)), 0, 0)
        places.append(("unit", CAB_WINDOW[0] - 0.1, 1.58))
    used = set()
    for key, x, z in places:
        for s in (-1, 1):
            proto = made[key][0]
            one = proto if key not in used else proto.copy()
            if key in used:
                mesh.link(one)
            used.add(key)
            one.parent = root
            wall = _curve(_PLAN, (x - (HALF - NOSE)) / NOSE) * side_y(z) / W2 if (kind == "end" and x > HALF - NOSE) else side_y(z)
            one.location = (x, s * (wall + 0.0012), z)
            one.rotation_euler = (0, 0, 0 if s < 0 else math.pi)
