"""Small tools for building real geometry: lofted shells, cut openings, bevelled parts, pipes."""

import math

import bmesh
import bpy
from mathutils import Vector


def link(obj, parent=None, collection=None):
    (collection or bpy.context.scene.collection).objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def new_object(name, verts, faces, parent=None, material=None, smooth=True, collection=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    link(obj, parent, collection)
    if material is not None:
        data.materials.append(material)
    if smooth:
        shade_smooth(obj)
    return obj


def shade_smooth(obj, angle=35.0):
    """Smooth where a surface curves and sharp at real corners, as a pressed or cast part is."""
    data = obj.data
    for polygon in data.polygons:
        polygon.use_smooth = True
    if hasattr(data, "set_sharp_from_angle"):
        data.set_sharp_from_angle(angle=math.radians(angle))
    return obj


def spline(points, per=8, closed=False):
    """A smooth curve through 2D or 3D points (Catmull-Rom), as more points."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    out = []
    last = n if closed else n - 1
    for i in range(last):
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed or i + 2 < n else pts[-1]
        for k in range(per):
            t = k / per
            out.append(
                0.5
                * (
                    2 * p1
                    + (p2 - p0) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                    + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t
                )
            )
    if not closed:
        out.append(pts[-1])
    return out


def loft(name, rings, closed=True, caps=False, **kwargs):
    """A skin over rings of points. Every ring has the same number of points."""
    count = len(rings[0])
    verts = [p for ring in rings for p in ring]
    faces = []
    around = count if closed else count - 1
    for r in range(len(rings) - 1):
        for i in range(around):
            a = r * count + i
            b = r * count + (i + 1) % count
            faces.append((a, b, b + count, a + count))
    if caps:
        faces.append(tuple(reversed(range(count))))
        faces.append(tuple(range((len(rings) - 1) * count, len(rings) * count)))
    return new_object(name, verts, faces, **kwargs)


def extrude_profile(name, profile, x0, x1, **kwargs):
    """A 2D outline in (y, z), run along x. Used for rails, beams and mouldings."""
    rings = [[(x, y, z) for (y, z) in profile] for x in (x0, x1)]
    return loft(name, rings, closed=True, caps=True, **kwargs)


def box(name, size, at=(0, 0, 0), bevel=0.0, segments=2, **kwargs):
    """A block with its edges rounded, because no real edge is perfectly sharp."""
    sx, sy, sz = (s / 2 for s in size)
    verts = [(x, y, z) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    obj = new_object(name, verts, faces, smooth=False, **kwargs)
    obj.location = at
    if bevel > 0:
        round_edges(obj, bevel, segments)
    return obj


def round_edges(obj, width, segments=2, angle=40.0):
    modifier = obj.modifiers.new("Bevel", "BEVEL")
    modifier.width = width
    modifier.segments = segments
    modifier.limit_method = "ANGLE"
    modifier.angle_limit = math.radians(angle)
    modifier.harden_normals = True
    shade_smooth(obj, 50)
    return obj


def cylinder(name, radius, depth, at=(0, 0, 0), axis="Y", segments=48, bevel=0.0, **kwargs):
    """A turned part lying along an axis."""
    return lathe(name, [(0, -depth / 2), (radius, -depth / 2), (radius, depth / 2), (0, depth / 2)], at, axis, segments, bevel, **kwargs)


def lathe(name, outline, at=(0, 0, 0), axis="Y", segments=64, bevel=0.0, **kwargs):
    """Turns an outline of (radius, height) round an axis, as a wheel or a bolt is turned on a lathe."""
    rings = []
    for step in range(segments):
        a = 2 * math.pi * step / segments
        ring = []
        for radius, h in outline:
            u, v = radius * math.cos(a), radius * math.sin(a)
            ring.append({"X": (h, u, v), "Y": (u, h, v), "Z": (u, v, h)}[axis])
        rings.append(ring)
    count = len(outline)
    verts = [p for ring in rings for p in ring]
    faces = []
    for r in range(segments):
        for i in range(count - 1):
            a = r * count + i
            b = ((r + 1) % segments) * count + i
            if outline[i][0] == 0 and outline[i + 1][0] == 0:
                continue
            faces.append((a, a + 1, b + 1, b))
    obj = new_object(name, verts, faces, **kwargs)
    obj.location = at
    weld(obj)
    if bevel > 0:
        round_edges(obj, bevel, 2, 30)
    return obj


def weld(obj, distance=1e-5):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=distance)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def pipe(name, points, radius, closed=False, resolution=6, **kwargs):
    """A round bar or cable bent through points."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = resolution
    curve.use_fill_caps = True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for point, at in zip(line.points, points):
        point.co = (*at, 1.0)
    line.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, curve)
    link(obj, kwargs.get("parent"), kwargs.get("collection"))
    if kwargs.get("material") is not None:
        curve.materials.append(kwargs["material"])
    return obj


def smooth_pipe(name, points, radius, per=6, **kwargs):
    return pipe(name, [tuple(p) for p in spline(points, per)], radius, **kwargs)


def rounded_rect(width, height, radius, segments=6):
    """The outline of a rounded rectangle about the origin, as (u, v) points."""
    radius = min(radius, width / 2 - 1e-4, height / 2 - 1e-4)
    out = []
    corners = ((width / 2 - radius, height / 2 - radius, 0), (-width / 2 + radius, height / 2 - radius, 90),
               (-width / 2 + radius, -height / 2 + radius, 180), (width / 2 - radius, -height / 2 + radius, 270))
    for cx, cy, start in corners:
        for k in range(segments + 1):
            a = math.radians(start + 90 * k / segments)
            out.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
    return out


def prism(name, outline, origin, u, v, depth, **kwargs):
    """An outline in the plane (u, v) at `origin`, pushed `depth` both ways along its normal. A cutter."""
    origin, u, v = Vector(origin), Vector(u).normalized(), Vector(v).normalized()
    n = u.cross(v).normalized()
    rings = [[origin + u * a + v * b + n * d for a, b in outline] for d in (-depth, depth)]
    obj = loft(name, rings, closed=True, caps=True, smooth=False, **kwargs)
    weld(obj)
    return obj


def boolean(target, cutter, operation="DIFFERENCE"):
    """Cuts with Blender's exact solver, then makes it part of the mesh."""
    modifier = target.modifiers.new("Cut", "BOOLEAN")
    modifier.operation = operation
    modifier.solver = "EXACT"
    modifier.object = cutter
    apply_modifiers(target)
    return target


def cut(target, cutter, operation="DIFFERENCE"):
    """Cuts an opening in a skin, or keeps only the piece inside the cutter, and leaves no walls behind.

    The solver fills the cut with the cutter's own sides. Those faces are marked with a second
    material slot and removed, so what is left is the skin alone, open at the cut."""
    while len(target.data.materials) < 2:
        target.data.materials.append(None)
    while len(cutter.data.materials) < 2:
        cutter.data.materials.append(None)
    for polygon in cutter.data.polygons:
        polygon.material_index = 1
    boolean(target, cutter, operation)
    bm = bmesh.new()
    bm.from_mesh(target.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 1], context="FACES")
    bm.to_mesh(target.data)
    bm.free()
    return target


def merged(objects, name):
    """Several cutters as one, so a whole row of openings is cut at once."""
    bm = bmesh.new()
    for obj in objects:
        bm.from_mesh(obj.data)
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    one = bpy.data.objects.new(name, data)
    link(one)
    for obj in objects:
        remove(obj)
    return one


def apply_modifiers(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    data = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    old = obj.data
    obj.modifiers.clear()
    obj.data = data
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return obj


def copy_of(obj, name):
    dup = obj.copy()
    dup.data = obj.data.copy()
    dup.name = name
    for collection in obj.users_collection:
        collection.objects.link(dup)
    return dup


def remove(obj):
    data = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if data is not None and data.users == 0:
        (bpy.data.meshes if isinstance(data, bpy.types.Mesh) else bpy.data.curves).remove(data)


def solidify(obj, thickness, offset=-1.0):
    modifier = obj.modifiers.new("Thickness", "SOLIDIFY")
    modifier.thickness = thickness
    modifier.offset = offset
    modifier.use_even_offset = True
    modifier.use_quality_normals = True
    return obj


def boundary_bead(obj, name, radius, material, parent=None):
    """A rubber bead along the open edge of a panel: its seal."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    edges = [e for e in bm.edges if e.is_boundary]
    loops = []
    left = set(edges)
    while left:
        edge = left.pop()
        loop = [edge.verts[0], edge.verts[1]]
        grew = True
        while grew:
            grew = False
            for e in list(left):
                if loop[-1] in e.verts:
                    loop.append(e.other_vert(loop[-1]))
                    left.discard(e)
                    grew = True
        loops.append([v.co.copy() for v in loop])
    bm.free()
    beads = []
    for i, loop in enumerate(loops):
        if len(loop) < 4:
            continue
        closed = (loop[0] - loop[-1]).length < 1e-6
        bead = pipe(f"{name}.{i}", [tuple(p) for p in (loop[:-1] if closed else loop)], radius, closed=closed, resolution=3,
                    material=material, parent=parent)
        bead.matrix_world = obj.matrix_world.copy() if parent is None else bead.matrix_world
        if parent is not None:
            bead.matrix_parent_inverse = obj.matrix_parent_inverse.copy()
            bead.location, bead.rotation_euler, bead.scale = obj.location, obj.rotation_euler, obj.scale
        beads.append(bead)
    return beads


def join(objects, name):
    """Makes several parts one object, to keep the scene light. The new object sits at the origin
    with the parts where they stood, so it can then be placed like any other."""
    objects = [o for o in objects if o is not None]
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    materials = []
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        data = bpy.data.meshes.new_from_object(evaluated, depsgraph=depsgraph)
        data.transform(obj.matrix_world)
        slots = []
        for material in data.materials:
            if material not in materials:
                materials.append(material)
            slots.append(materials.index(material))
        start = len(bm.faces)
        bm.from_mesh(data)
        bm.faces.ensure_lookup_table()
        for face in bm.faces[start:]:
            face.material_index = slots[face.material_index] if slots else 0
        bpy.data.meshes.remove(data)
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    for material in materials:
        data.materials.append(material)
    joined = bpy.data.objects.new(name, data)
    for collection in objects[0].users_collection:
        collection.objects.link(joined)
    for obj in objects:
        remove(obj)
    return joined
