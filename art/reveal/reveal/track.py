"""A main line at night after rain, to real sizes: 60E1 rail (172 mm tall, 72 mm head, 150 mm foot),
concrete sleepers 2.6 m long every 0.6 m, crushed-stone ballast, a cable trough, a service path
that holds puddles, and the overhead line on its masts. The top of the rail is height zero."""

import math
import random

import bmesh
import bpy
from mathutils import Vector

from reveal import materials, mesh

GAUGE = 1.435
RAIL_Y = GAUGE / 2 + 0.036
SLEEPER_GAP = 0.6
BALLAST_TOP = -0.225
CESS = -0.74
WIRE = 5.5

# Half of the 60E1 outline as (y, z) with the rail's top at zero: head, web, foot.
_HALF_RAIL = [(0.0, 0.0), (0.02, -0.001), (0.031, -0.006), (0.036, -0.014), (0.036, -0.037), (0.03, -0.046),
              (0.012, -0.052), (0.00825, -0.062), (0.00825, -0.135), (0.014, -0.146), (0.06, -0.158), (0.075, -0.1605),
              (0.075, -0.172), (0.0, -0.172)]


def _rail_outline():
    right = _HALF_RAIL[:-1]
    left = [(-y, z) for y, z in reversed(_HALF_RAIL[1:])]
    return right + left


def _sleeper(steel, concrete, plastic):
    """One concrete sleeper with its rail seats, pads and spring clips."""
    bm = bmesh.new()
    # Along its length the top dips in the middle and the ends are chamfered, as cast sleepers are.
    stations = [(-1.3, 0.2, 0.26), (-1.24, 0.215, 0.29), (-0.95, 0.215, 0.3), (-0.5, 0.2, 0.3), (-0.3, 0.175, 0.28),
                (0.3, 0.175, 0.28), (0.5, 0.2, 0.3), (0.95, 0.215, 0.3), (1.24, 0.215, 0.29), (1.3, 0.2, 0.26)]
    rings = []
    for y, height, width in stations:
        top = width * 0.56 / 2
        rings.append([bm.verts.new((x, y, z)) for x, z in ((-width / 2, -height), (width / 2, -height), (top, 0.0), (-top, 0.0))])
    for a, b in zip(rings, rings[1:]):
        for i in range(4):
            bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(reversed(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    data = bpy.data.meshes.new("Sleeper")
    bm.to_mesh(data)
    bm.free()
    body = bpy.data.objects.new("Sleeper", data)
    mesh.link(body)
    data.materials.append(concrete)
    mesh.round_edges(body, 0.012, 2, 20)
    parts = [body]
    for side in (-1, 1):
        y0 = side * RAIL_Y
        parts.append(mesh.box("Pad", (0.16, 0.17, 0.008), (0, y0, 0.004), 0.002, material=plastic))
        for inner in (-1, 1):
            y = y0 + inner * 0.115
            parts.append(mesh.box("Guide", (0.15, 0.06, 0.03), (0, y, 0.012), 0.004, material=plastic))
            parts.append(mesh.lathe("Screw", [(0, 0.02), (0.019, 0.02), (0.019, 0.045), (0.011, 0.045), (0.011, 0.058), (0, 0.058)],
                                    (0, y + inner * 0.012, 0.0), "Z", 6, material=steel))
            # The spring clip: a bar bent into a W that presses on the rail's foot.
            s = -inner
            clip = [(-0.045, 0.045 * s, 0.022), (-0.05, -0.01 * s, 0.03), (-0.035, -0.035 * s, 0.028), (-0.02, 0.01 * s, 0.03),
                    (0.0, 0.03 * s, 0.03), (0.02, 0.01 * s, 0.03), (0.035, -0.035 * s, 0.028), (0.05, -0.01 * s, 0.03), (0.045, 0.045 * s, 0.022)]
            bar = mesh.smooth_pipe("Clip", clip, 0.0065, per=5, material=steel)
            bar.location = (0, y, 0)
            parts.append(bar)
    sleeper = mesh.join(parts, "Sleeper")
    mesh.shade_smooth(sleeper, 40)
    return sleeper


def _stones(count=14, seed=7):
    """Crushed rock: sharp, flat-sided lumps of different shapes."""
    rng = random.Random(seed)
    collection = bpy.data.collections.new("Stones")
    for i in range(count):
        bm = bmesh.new()
        squash = (rng.uniform(0.7, 1.2), rng.uniform(0.6, 1.0), rng.uniform(0.4, 0.75))
        for _ in range(rng.randint(9, 14)):
            v = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized() * rng.uniform(0.75, 1.0)
            bm.verts.new((v.x * squash[0], v.y * squash[1], v.z * squash[2]))
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=0.06, segments=1, affect="EDGES")
        data = bpy.data.meshes.new(f"Stone{i}")
        bm.to_mesh(data)
        bm.free()
        stone = bpy.data.objects.new(f"Stone{i}", data)
        collection.objects.link(stone)
    return collection


def _scatter(name, emitter, stones, count, size, seed, material):
    for stone in stones.objects:
        if not stone.data.materials:
            stone.data.materials.append(material)
    system = emitter.modifiers.new(name, "PARTICLE_SYSTEM").particle_system
    settings = system.settings
    settings.type = "HAIR"
    settings.use_advanced_hair = True
    settings.count = count
    settings.emit_from = "FACE"
    settings.distribution = "RAND"
    settings.use_emit_random = True
    settings.render_type = "COLLECTION"
    settings.instance_collection = stones
    settings.use_collection_pick_random = True
    settings.particle_size = size
    settings.size_random = 0.45
    settings.use_rotations = True
    settings.rotation_mode = "NOR"
    settings.rotation_factor_random = 0.35
    settings.phase_factor = 1.0
    settings.phase_factor_random = 2.0
    settings.hair_length = 1.0
    system.seed = seed
    emitter.show_instancer_for_render = True
    emitter.show_instancer_for_viewport = True


def _strip(name, section, x0, x1, step, material, parent):
    """Ground with one cross-section, run along the track, with faces small enough to carry stones."""
    xs = [x0 + i * step for i in range(int(round((x1 - x0) / step)) + 1)]
    # Listed from the far side to the near side, so that the faces look up.
    rings = [[(x, y, z) for y, z in reversed(section)] for x in xs]
    return mesh.loft(name, rings, closed=False, material=material, parent=parent, smooth=False)


def _mast(steel, concrete, insulator, wire):
    """A steel mast with the arm that holds the wires over the track."""
    parts = [mesh.box("Footing", (0.7, 0.7, 0.9), (0, 0, CESS + 0.25), 0.02, material=concrete)]
    half, flange, web = 0.12, 0.017, 0.01
    outline = [(-half, -half), (half, -half), (half, -half + flange), (web / 2, -half + flange), (web / 2, half - flange),
               (half, half - flange), (half, half), (-half, half), (-half, half - flange), (-web / 2, half - flange),
               (-web / 2, -half + flange), (-half, -half + flange)]
    post = mesh.loft("Post", [[(x, y, z) for x, y in outline] for z in (CESS + 0.6, 8.4)], closed=True, caps=True, material=steel, smooth=False)
    parts.append(post)
    parts.append(mesh.box("Plate", (0.42, 0.42, 0.03), (0, 0, CESS + 0.71), 0.004, material=steel))
    reach = 3.3
    # Top tube, stay tube and the registration arm that pulls the contact wire sideways.
    parts.append(mesh.pipe("Tube", [(0, 0.13, 7.6), (0, reach + 0.25, 7.05)], 0.03, material=steel))
    parts.append(mesh.pipe("Stay", [(0, 0.13, 5.95), (0, reach - 0.2, 6.95)], 0.024, material=steel))
    parts.append(mesh.pipe("Arm", [(0, reach - 1.25, 6.35), (0, reach - 1.1, 5.72), (0, reach + 0.2, WIRE + 0.04)], 0.014, material=steel))
    for y, z, tilt in ((0.42, 7.53, -9.5), (0.4, 6.06, 17.5)):
        ribs = [(0.0, -0.17)] + [p for i in range(7) for p in ((0.028, -0.15 + i * 0.045), (0.06, -0.135 + i * 0.045), (0.028, -0.12 + i * 0.045))] + [(0.0, 0.17)]
        cone = mesh.lathe("Insulator", ribs, (0, y, z), "Y", 24, material=insulator)
        cone.rotation_euler = (math.radians(tilt), 0, 0)
        parts.append(cone)
    return mesh.join(parts, "Mast")


def build(parent=None, start=-330.0, end=150.0, near=(-16.0, 14.0), seed=3):
    """The line from `start` to `end` along x. Real stones lie within `near`, where the camera stands."""
    root = bpy.data.objects.new("Track", None)
    mesh.link(root, parent)
    rail = materials.rail_steel("Rail")
    steel = materials.metal("Fastening steel", (0.32, 0.27, 0.23), 0.55, brushed=False, dust=0.8)
    galvanised = materials.metal("Galvanised steel", (0.55, 0.57, 0.6), 0.5, brushed=False, dust=0.25)
    plastic = materials.plain("Fastening plastic", (0.02, 0.02, 0.022), 0.6, dust=0.5)
    concrete = materials.scanned("Sleeper concrete", "concrete_floor_worn_001", 0.7, "2k", wet=0.9, tint=(0.55, 0.53, 0.5))
    ballast = materials.scanned("Ballast", "gravel_stones", 0.22, "4k", wet=0.7, tint=(1.7, 1.6, 1.5), bump=2.5)
    stone = materials.scanned("Ballast stone", "gravel_stones", 3.0, "2k", wet=0.7, tint=(2.3, 2.15, 2.0), bump=0.6, vary=0.45)
    path = materials.scanned("Service path", "asphalt_02", 0.45, "4k", wet=1.0, puddles=1.0, tint=(0.75, 0.75, 0.78))
    trough = materials.scanned("Trough", "concrete_floor_worn_001", 0.9, "2k", wet=1.0, puddles=0.5, tint=(0.62, 0.61, 0.6))
    verge = materials.scanned("Verge", "forest_ground_04", 0.4, "2k", wet=0.8, tint=(0.5, 0.5, 0.5))
    porcelain = materials.plain("Insulator", (0.2, 0.09, 0.05), 0.2, coat=0.6, dust=0.3)
    copper = materials.metal("Contact wire", (0.42, 0.25, 0.16), 0.4, dust=0.3)

    outline = _rail_outline()
    for side in (-1, 1):
        for track_y in (0.0, 4.0):
            bar = mesh.extrude_profile("Rail", outline, start, end, material=rail, parent=root)
            bar.location = (0, track_y + side * RAIL_Y, 0)
            mesh.shade_smooth(bar, 30)

    sleeper = _sleeper(steel, concrete, plastic)
    sleeper.parent = root
    rng = random.Random(seed)
    first = True
    x = math.ceil(start / SLEEPER_GAP) * SLEEPER_GAP
    while x < end:
        for track_y in (0.0, 4.0):
            one = sleeper if first else sleeper.copy()
            if not first:
                mesh.link(one, root)
            first = False
            one.location = (x + rng.uniform(-0.012, 0.012), track_y + rng.uniform(-0.015, 0.015), -0.18 + rng.uniform(-0.004, 0.004))
            one.rotation_euler = (0, 0, rng.uniform(-0.006, 0.006))
        x += SLEEPER_GAP

    # Ballast: flat between the sleepers, a shoulder, then a slope down to the cess on the near side.
    bed = [(-2.62, CESS), (-2.2, -0.47), (-1.78, BALLAST_TOP - 0.02), (-1.3, BALLAST_TOP), (1.3, BALLAST_TOP), (2.0, BALLAST_TOP),
           (2.7, BALLAST_TOP), (5.3, BALLAST_TOP), (5.8, BALLAST_TOP - 0.02), (6.25, -0.47), (6.65, CESS)]
    _strip("Ballast far", bed, start, near[0], 6.0, ballast, root)
    _strip("Ballast far", bed, near[1], end, 6.0, ballast, root)
    close = _strip("Ballast", [p for p in mesh.spline(bed, 5)], near[0], near[1], 0.25, ballast, root)
    stones = _stones()
    area = (near[1] - near[0]) * 9.3
    _scatter("Stones", close, stones, int(area * 430), 0.034, 11, stone)
    _scatter("Top stones", close, stones, int(area * 120), 0.04, 12, stone)

    # Near side: the concrete cable trough, then a service path that holds water, then rough ground.
    lid_x = math.ceil(start / 0.5) * 0.5
    lids = []
    lid = mesh.box("Trough lid", (0.495, 0.42, 0.06), (0, 0, 0), 0.008, material=trough)
    lid.parent = root
    while lid_x < end:
        one = lid if not lids else lid.copy()
        if lids:
            mesh.link(one, root)
        lids.append(one)
        one.location = (lid_x, -2.9 + rng.uniform(-0.006, 0.006), CESS + 0.1 + rng.uniform(-0.006, 0.006))
        one.rotation_euler = (rng.uniform(-0.01, 0.01), rng.uniform(-0.012, 0.012), rng.uniform(-0.008, 0.008))
        lid_x += 0.5
    mesh.box("Trough", (end - start, 0.5, 0.2), ((start + end) / 2, -2.9, CESS - 0.03), 0.0, material=trough, parent=root)
    ground = mesh.new_object("Service path", [(start, -3.15, CESS), (end, -3.15, CESS), (end, -5.4, CESS - 0.02), (start, -5.4, CESS - 0.02)], [(0, 1, 2, 3)],
                             material=path, parent=root, smooth=False)
    mesh.new_object("Verge", [(start, -5.4, CESS - 0.02), (end, -5.4, CESS - 0.02), (end, -60, CESS - 0.3), (start, -60, CESS - 0.3)], [(0, 1, 2, 3)],
                    material=verge, parent=root, smooth=False)
    mesh.new_object("Cess", [(start, -2.62, CESS), (end, -2.62, CESS), (end, -3.15, CESS), (start, -3.15, CESS)], [(0, 1, 2, 3)], material=ballast, parent=root, smooth=False)
    mesh.new_object("Far ground", [(start, 6.65, CESS), (end, 6.65, CESS), (end, 80, CESS - 0.4), (start, 80, CESS - 0.4)], [(0, 3, 2, 1)],
                    material=verge, parent=root, smooth=False)

    # The overhead line: masts every 60 m on both outer sides, a contact wire, a carrying wire and droppers.
    mast = _mast(galvanised, concrete, porcelain, copper)
    mast.parent = root
    span = 60.0
    # Placed so that no mast stands between the camera and the train coming.
    positions = [x for x in (-33.0 + i * span for i in range(-8, 6)) if start < x < end - 8]
    first = True
    for i, x in enumerate(positions):
        for track_y, side in ((0.0, -1), (4.0, 1)):
            one = mast if first else mast.copy()
            if not first:
                mesh.link(one, root)
            first = False
            one.location = (x + (0.0 if side < 0 else 7.0), track_y + side * 3.3, 0)
            one.rotation_euler = (0, 0, 0 if side < 0 else math.pi)
    for track_y, shift in ((0.0, 0.0), (4.0, 7.0)):
        contact, carrier = [], []
        for i, x in enumerate(positions):
            stagger = 0.2 * (1 if i % 2 else -1)
            contact.append((x + shift, track_y + stagger, WIRE))
            carrier.append((x + shift, track_y + stagger * 0.5, 7.05))
            if i + 1 < len(positions):
                for k in range(1, 6):
                    t = k / 6
                    sag = 4 * t * (1 - t)
                    cx = x + shift + span * t
                    carrier.append((cx, track_y, 7.05 - 0.95 * sag))
                    mesh.pipe("Dropper", [(cx, track_y + stagger * (1 - 2 * t), WIRE), (cx, track_y, 7.05 - 0.95 * sag)], 0.0025, material=copper, parent=root)
        mesh.pipe("Contact wire", contact, 0.0062, material=copper, parent=root)
        mesh.pipe("Carrying wire", carrier, 0.0055, material=copper, parent=root)
    return root
