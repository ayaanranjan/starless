# Builds one static Kestrel rocket (no animation, no gantry) and saves kestrel_rocket.blend.
# Run: Blender.app/Contents/MacOS/Blender -b --python make_rocket.py
import bpy, math, os
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kestrel_rocket.blend")

def mat(name, color, metal=0.0, rough=0.5, emit=None, alpha=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    m.diffuse_color = (*color, 1); m.metallic = metal; m.roughness = rough  # colour in Solid view too
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = 2.0
    if alpha is not None:
        b.inputs["Transmission Weight"].default_value = alpha
        b.inputs["IOR"].default_value = 1.45
    return m

M = {
 "Hull_Metal":   mat("Hull_Metal",   (0.62, 0.60, 0.54), 0.85, 0.38),
 "Nose_Metal":   mat("Nose_Metal",   (0.70, 0.67, 0.60), 0.85, 0.30),
 "Dark_Bands":   mat("Dark_Bands",   (0.03, 0.03, 0.03), 0.6, 0.5),
 "Fins_Red":     mat("Fins_Red",     (0.42, 0.10, 0.06), 0.5, 0.45),
 "Engine_Dark":  mat("Engine_Dark",  (0.09, 0.085, 0.08), 0.9, 0.35),
 "Window_Frame": mat("Window_Frame", (0.10, 0.10, 0.10), 0.9, 0.25),
 "Window_Glass": mat("Window_Glass", (0.55, 0.75, 0.85), 0.0, 0.03, alpha=1.0),
 "Hatch":        mat("Hatch",        (0.55, 0.53, 0.47), 0.7, 0.45),
 "Antenna":      mat("Antenna",      (0.47, 0.47, 0.47), 0.9, 0.3),
 "Hatch_Lamp":   mat("Hatch_Lamp",   (0.0, 0.0, 0.0), 0, 0.5, emit=(0.13, 1.0, 0.53)),
}

def finish(o, name, mname, smooth=True, bevel=0.0):
    o.name = name; o.data.name = name
    o.data.materials.append(M[mname])
    if smooth: bpy.ops.object.shade_smooth()
    if bevel:
        md = o.modifiers.new("Bevel", 'BEVEL'); md.width = bevel; md.segments = 2
    return o

def cyl(name, r1, r2, h, z, mname, verts=64, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=h, location=(0, 0, z))
    return finish(bpy.context.object, name, mname, bevel=bevel)

# Game units are metres. Game Y-up -> Blender Z-up.
hull = cyl("Hull", 2.2, 2.0, 18, 12, "Hull_Metal", verts=96)
nose = cyl("Nose_Cone", 2.0, 0.08, 5.5, 23.75, "Nose_Metal", verts=96)
cyl("Engine_Ring", 2.25, 2.25, 0.4, 3.0, "Dark_Bands")
bell = cyl("Engine_Bell", 2.0, 1.2, 2.4, 1.6, "Engine_Dark", verts=48)
cyl("Band_Lower", 2.21, 2.21, 0.5, 6.0, "Dark_Bands", verts=96)  # dark stripe like the game texture
cyl("Band_Upper", 2.08, 2.08, 0.5, 17.0, "Dark_Bands", verts=96)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.12, depth=2.2, location=(0, 0, 27.2))
finish(bpy.context.object, "Antenna", "Antenna")

# four fins
for i in range(4):
    a = i * math.pi / 2 + math.pi / 4
    bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * 2.6, math.sin(a) * 2.6, 5.0))
    f = bpy.context.object; f.scale = (0.18, 2.6, 4.5); f.rotation_euler = (0, 0, a - math.pi / 2 + math.pi / 2)
    f.rotation_euler.z = a
    f.scale = (2.6, 0.18, 4.5)
    finish(f, f"Fin_{i+1}", "Fins_Red", smooth=False, bevel=0.03)

# hatch on +Y side (game +Z)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.2, 5.2)); h = bpy.context.object; h.scale = (1.5, 0.2, 2.1)
finish(h, "Hatch_Frame", "Window_Frame", smooth=False, bevel=0.03)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.32, 5.2)); h = bpy.context.object; h.scale = (1.2, 0.12, 1.8)
finish(h, "Hatch_Door", "Hatch", smooth=False, bevel=0.02)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.95, 2.4, 6.3)); h = bpy.context.object; h.scale = (0.25, 0.1, 0.25)
finish(h, "Hatch_Lamp", "Hatch_Lamp", smooth=False)

# portholes: real cut openings + frame ring + glass disc (3 around the upper hull)
bpy.context.view_layer.objects.active = hull
for i, (ang, z) in enumerate([(math.radians(90), 15.0), (math.radians(210), 15.0), (math.radians(330), 15.0)]):
    r_at = 2.2 - (z - 3.0) / 18 * 0.2
    dirv = Vector((math.cos(ang), math.sin(ang), 0))
    pos = dirv * r_at + Vector((0, 0, z))
    rot = (math.pi / 2, 0, ang - math.pi / 2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.55, depth=1.2, location=pos + dirv * -0.1, rotation=rot)
    cutter = bpy.context.object; cutter.name = f"cutter_{i}"
    bpy.context.view_layer.objects.active = hull
    md = hull.modifiers.new(f"Cut{i}", 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'
    bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.6, minor_radius=0.09, major_segments=48, minor_segments=16, location=pos + dirv * 0.03, rotation=rot)
    finish(bpy.context.object, f"Window_Frame_{i+1}", "Window_Frame")
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.55, depth=0.06, location=pos - dirv * 0.08, rotation=rot)
    finish(bpy.context.object, f"Window_Glass_{i+1}", "Window_Glass")

# hull gets a little thickness so cut windows show depth
bpy.context.view_layer.objects.active = hull
sd = hull.modifiers.new("Solidify", 'SOLIDIFY'); sd.thickness = 0.08; sd.offset = -1
bpy.ops.object.modifier_apply(modifier="Solidify")
bpy.ops.object.shade_smooth()

# neutral studio so it opens ready to look at
bpy.ops.object.light_add(type='SUN', location=(10, -10, 30)); s = bpy.context.object; s.data.energy = 3; s.rotation_euler = (math.radians(50), 0, math.radians(35))
bpy.ops.object.light_add(type='AREA', location=(-9, 7, 14)); a_ = bpy.context.object; a_.data.energy = 4000; a_.data.size = 8
a_.rotation_euler = (math.radians(75), 0, math.radians(-55))
bpy.ops.object.camera_add(location=(24, -24, 15), rotation=(math.radians(78), 0, math.radians(45))); bpy.context.scene.camera = bpy.context.object
bpy.context.object.data.lens = 50
w = bpy.data.worlds.new("World"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.04, 0.045, 0.05, 1)
bpy.context.scene.world = w

# group into one empty so it moves as a single rocket
bpy.ops.object.empty_add(location=(0, 0, 0)); root = bpy.context.object; root.name = "Kestrel_Rocket"
for o in list(bpy.data.objects):
    if o.type == 'MESH': o.parent = root
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type == 'VIEW_3D':
            for sp in area.spaces:
                if sp.type == 'VIEW_3D': sp.shading.type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=out)
print("SAVED", out)
