"""Kit mínimo de modelagem procedural para Blender (bpy) – Plantão PE.

Convenções (documentadas em .claude/skills/hospital-equipment-builder):
- Unidades em metros, escala humana real.
- Origem do objeto no centro da base (z = 0 é o chão).
- Frente do objeto voltada para -Y do Blender (vira +Z no glTF/Godot).
- Peças que o Godot precisa encontrar (tela, gaveta etc.) ficam como objetos
  separados com nome fixo: "screen", "drawer_N", "paddles"...
"""
import math

import bpy  # noqa: I001 (bpy precisa ser importado antes de bmesh)
import bmesh
from mathutils import Matrix, Vector

_MATS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATS.clear()


def mat(name, color, metal=0.0, rough=0.5, emission=None, alpha=1.0):
    key = name
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except AttributeError:
            m.blend_method = "BLEND"
    _MATS[key] = m
    return m


# Paleta de materiais comuns em UPA
def M(name):
    table = {
        "inox": ((0.78, 0.79, 0.80), 1.0, 0.25),
        "aco_pintado": ((0.72, 0.74, 0.76), 0.4, 0.45),
        "cromado": ((0.9, 0.9, 0.92), 1.0, 0.1),
        "plastico_branco": ((0.88, 0.88, 0.86), 0.0, 0.45),
        "plastico_bege": ((0.82, 0.78, 0.68), 0.0, 0.5),
        "plastico_cinza": ((0.35, 0.36, 0.38), 0.0, 0.5),
        "plastico_preto": ((0.05, 0.05, 0.06), 0.0, 0.4),
        "borracha": ((0.03, 0.03, 0.03), 0.0, 0.85),
        "napa_azul": ((0.07, 0.18, 0.38), 0.0, 0.35),
        "napa_preta": ((0.05, 0.05, 0.06), 0.0, 0.35),
        "napa_verde": ((0.13, 0.35, 0.30), 0.0, 0.35),
        "vermelho": ((0.70, 0.05, 0.05), 0.1, 0.35),
        "amarelo": ((0.95, 0.75, 0.05), 0.0, 0.4),
        "verde_o2": ((0.05, 0.40, 0.15), 0.3, 0.35),
        "azul_cadeira": ((0.12, 0.30, 0.60), 0.5, 0.4),
        "mdf": ((0.76, 0.64, 0.48), 0.0, 0.55),
        "mdf_branco": ((0.90, 0.90, 0.88), 0.0, 0.5),
        "granito": ((0.20, 0.19, 0.19), 0.0, 0.2),
        "vidro": ((0.75, 0.85, 0.88), 0.0, 0.05),
        "tela_desligada": ((0.02, 0.03, 0.03), 0.0, 0.15),
        "agua": ((0.45, 0.65, 0.95), 0.0, 0.05),
        "tecido_branco": ((0.92, 0.93, 0.94), 0.0, 0.8),
        "lona_azul": ((0.25, 0.45, 0.70), 0.0, 0.75),
        "tronco": ((0.30, 0.22, 0.14), 0.0, 0.9),
        "folhagem": ((0.12, 0.32, 0.10), 0.0, 0.8),
        "pneu": ((0.04, 0.04, 0.04), 0.0, 0.9),
        "farol": ((1.0, 0.95, 0.85), 0.0, 0.1),
        "laranja": ((0.95, 0.40, 0.05), 0.0, 0.4),
    }
    c, me, r = table[name]
    if name in ("vidro", "agua"):
        return mat(name, c, me, r, alpha=0.35)
    if name == "farol":
        return mat(name, c, me, r, emission=(0.6, 0.6, 0.5))
    return mat(name, c, me, r)


def _obj_from_bm(name, bm, material, smooth=False):
    me = bpy.data.meshes.new(name)
    if smooth:
        for f in bm.faces:
            f.smooth = True
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material is not None:
        me.materials.append(material)
    return ob


def box(size, loc=(0, 0, 0), material=None, bevel=0.0, name="box", rot=(0, 0, 0), base=True):
    """Caixa com tamanho (x,y,z). loc = centro da base se base=True."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, calc_uvs=True)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=2,
                        affect="EDGES", profile=0.5)
    z = loc[2] + (size[2] / 2 if base else 0)
    m = Matrix.Translation((loc[0], loc[1], z)) @ _rot(rot)
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return _obj_from_bm(name, bm, material)


def _rot(rot):
    return (Matrix.Rotation(math.radians(rot[2]), 4, "Z") @ Matrix.Rotation(math.radians(rot[1]), 4, "Y")
            @ Matrix.Rotation(math.radians(rot[0]), 4, "X"))


def cyl(r, depth, loc=(0, 0, 0), material=None, rot=(0, 0, 0), seg=20, name="cyl", r2=None, base=True):
    """Cilindro (ou cone se r2) ao longo de Z local. loc = centro da base se base=True."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r,
                          radius2=r if r2 is None else r2, depth=depth)
    if base:
        bmesh.ops.translate(bm, vec=Vector((0, 0, depth / 2)), verts=bm.verts)
    m = Matrix.Translation(loc) @ _rot(rot)
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    ob = _obj_from_bm(name, bm, material, smooth=True)
    return ob


def sphere(r, loc=(0, 0, 0), material=None, seg=16, name="sphere", scale=(1, 1, 1), noise=0.0, seed=0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r)
    if noise:
        import random
        rnd = random.Random(seed)
        for v in bm.verts:
            v.co *= 1.0 + (rnd.random() - 0.5) * noise
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return _obj_from_bm(name, bm, material, smooth=True)


def torus(R, r, loc=(0, 0, 0), material=None, rot=(0, 0, 0), name="torus", seg=24, arc=360.0):
    """Toro (ou arco de toro) no plano XY local."""
    bm = bmesh.new()
    rings = []
    n_maj = max(4, int(seg * arc / 360))
    closed = arc >= 360
    steps = n_maj if closed else n_maj + 1
    n_min = 8
    for i in range(steps):
        a = math.radians(arc) * i / n_maj
        ring = []
        for j in range(n_min):
            b = 2 * math.pi * j / n_min
            x = (R + r * math.cos(b)) * math.cos(a)
            y = (R + r * math.cos(b)) * math.sin(a)
            z = r * math.sin(b)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(steps if closed else steps - 1):
        a, b2 = rings[i], rings[(i + 1) % steps]
        for j in range(n_min):
            bm.faces.new((a[j], a[(j + 1) % n_min], b2[(j + 1) % n_min], b2[j]))
    m = Matrix.Translation(loc) @ _rot(rot)
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return _obj_from_bm(name, bm, material, smooth=True)


def tube(points, r, material=None, name="tube", n_min=8):
    """Tubo ao longo de uma polilinha (cabos, mangueiras, armações)."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        side = d.cross(up).normalized()
        up2 = side.cross(d).normalized()
        ring = [bm.verts.new(p + (side * math.cos(2 * math.pi * j / n_min) + up2 * math.sin(2 * math.pi * j / n_min)) * r)
                for j in range(n_min)]
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(n_min):
            bm.faces.new((a[j], a[(j + 1) % n_min], b[(j + 1) % n_min], b[j]))
    return _obj_from_bm(name, bm, material, smooth=True)


def wheel(loc, r=0.05, w=0.03, axis="X", name="roda"):
    rot = (0, 90, 0) if axis == "X" else (90, 0, 0)
    return cyl(r, w, loc=loc, material=M("borracha"), rot=rot, seg=14, name=name, base=False)


def caster(loc, r=0.05):
    """Rodízio hospitalar: garfo + roda."""
    x, y, z = loc
    box((0.03, 0.05, 0.06), (x, y, z + r * 1.2), M("cromado"), name="garfo")
    wheel((x, y, z + r), r=r, w=0.035)


def finish(path, keep=()):
    """Une as malhas (exceto `keep`) e exporta GLB."""
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    join = [o for o in objs if o.name.split(".")[0] not in keep]
    if len(join) > 1:
        with bpy.context.temp_override(active_object=join[0], selected_editable_objects=join,
                                       selected_objects=join):
            bpy.ops.object.join()
    if join:
        join[0].name = "body"
    for o in bpy.context.scene.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False,
                              export_apply=True, export_yup=True)
    tris = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    return tris
