"""Path trace every surface of an exported Y-up town with Cycles.

A receiver is one flat piece of an image with a known position and normal.
Receivers gather light but are invisible to it, so any set of points can be
measured in the same scene: the charts of the light map, the probe cells and
single vertices.
"""

import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np

LEAN = math.radians(38)


def render_settings():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == kind
            scene.cycles.device = "GPU"
            break
    cycles = scene.cycles
    cycles.max_bounces = cycles.diffuse_bounces = 5
    cycles.transparent_max_bounces = 24
    cycles.sample_clamp_indirect = 6
    cycles.use_adaptive_sampling = False
    # Sample texel centres exactly: a jittered edge texel would start in a wall.
    cycles.pixel_filter_type = "BOX"
    cycles.filter_width = .01
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 0
    return scene


def attribute(nodes, name):
    node = nodes.new("ShaderNodeAttribute")
    node.attribute_name = name
    return node


def material(name, kind, opacity=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    diffuse = tree.nodes.new("ShaderNodeBsdfDiffuse")
    surface = diffuse.outputs[0]
    if kind != "receiver":
        tree.links.new(attribute(tree.nodes, "albedo").outputs["Color"], diffuse.inputs["Color"])
    else:
        diffuse.inputs["Color"].default_value = (1, 1, 1, 1)
        lean = attribute(tree.nodes, "lean")
        normal = tree.nodes.new("ShaderNodeNewGeometry")
        add = tree.nodes.new("ShaderNodeVectorMath")
        unit = tree.nodes.new("ShaderNodeVectorMath")
        unit.operation = "NORMALIZE"
        tree.links.new(normal.outputs["True Normal"], add.inputs[0])
        tree.links.new(lean.outputs["Vector"], add.inputs[1])
        tree.links.new(add.outputs[0], unit.inputs[0])
        tree.links.new(unit.outputs[0], diffuse.inputs["Normal"])
        image = tree.nodes.new("ShaderNodeTexImage")
        image.name = "target"
        tree.nodes.active = image
    if kind == "glow":
        emission = tree.nodes.new("ShaderNodeEmission")
        tree.links.new(attribute(tree.nodes, "emit").outputs["Color"], emission.inputs["Color"])
        both = tree.nodes.new("ShaderNodeAddShader")
        tree.links.new(surface, both.inputs[0])
        tree.links.new(emission.outputs[0], both.inputs[1])
        surface = both.outputs[0]
    if opacity < 1:
        clear = tree.nodes.new("ShaderNodeBsdfTransparent")
        mix = tree.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = opacity
        tree.links.new(clear.outputs[0], mix.inputs[1])
        tree.links.new(surface, mix.inputs[2])
        surface = mix.outputs[0]
    tree.links.new(surface, out.inputs["Surface"])
    return mat


def mesh_object(name, corners, mat, faces=None, uv=None):
    """Build an object from (n, 3, 3) triangles with optional face colours."""
    count = len(corners)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(3 * count)
    mesh.vertices.foreach_set("co", corners.astype("f").ravel())
    mesh.loops.add(3 * count)
    mesh.loops.foreach_set("vertex_index", np.arange(3 * count, dtype="i"))
    mesh.polygons.add(count)
    mesh.polygons.foreach_set("loop_start", np.arange(0, 3 * count, 3, dtype="i"))
    if uv is not None:
        layer = mesh.uv_layers.new(name="chart")
        layer.uv.foreach_set("vector", uv.astype("f").ravel())
    mesh.update()
    for key, values in (faces or {}).items():
        layer = mesh.attributes.new(key, "FLOAT_COLOR" if key != "lean" else "FLOAT_VECTOR", "FACE")
        if key == "lean":
            layer.data.foreach_set("vector", values.astype("f").ravel())
        else:
            rgba = np.ones((count, 4), "f")
            rgba[:, :3] = values
            layer.data.foreach_set("color", rgba.ravel())
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def sky(path, strength, pale=None):
    """Light the scene with the visible panorama, laid out like Three's."""
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes["Background"]
    background.inputs["Strength"].default_value = strength
    coordinates = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    join = tree.nodes.new("ShaderNodeCombineXYZ")
    flip = tree.nodes.new("ShaderNodeMath")
    flip.operation = "MULTIPLY"
    flip.inputs[1].default_value = -1
    image = tree.nodes.new("ShaderNodeTexEnvironment")
    image.image = bpy.data.images.load(str(path))
    tree.links.new(coordinates.outputs["Generated"], split.inputs[0])
    tree.links.new(split.outputs["X"], join.inputs["X"])
    tree.links.new(split.outputs["Z"], flip.inputs[0])
    tree.links.new(flip.outputs[0], join.inputs["Y"])
    tree.links.new(split.outputs["Y"], join.inputs["Z"])
    tree.links.new(join.outputs[0], image.inputs["Vector"])
    color = image.outputs["Color"]
    if pale is not None:
        grey = tree.nodes.new("ShaderNodeHueSaturation")
        grey.inputs["Saturation"].default_value = pale
        tree.links.new(color, grey.inputs["Color"])
        color = grey.outputs["Color"]
    tree.links.new(color, background.inputs["Color"])
    return background


def light(kind, name, energy, color):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def aim(obj, toward):
    from mathutils import Vector
    obj.rotation_euler = Vector(toward).to_track_quat("Z", "Y").to_euler()


class Town:
    def __init__(self, folder):
        self.info = info = json.loads((folder / "scene.json").read_text())
        raw = np.fromfile(folder / "scene.bin", dtype="<f4")
        size = info["triangles"] * 16
        triangles = raw[:size].reshape(-1, 16)
        self.charts = raw[size:size + info["charts"] * 16].reshape(-1, 16)
        rest = raw[size + info["charts"] * 16:]
        points, normals, at = [], [], 0
        for count in info["receivers"]:
            points.append(rest[at:at + 3 * count].reshape(-1, 3))
            normals.append(rest[at + 3 * count:at + 6 * count].reshape(-1, 3))
            at += 6 * count
        self.points, self.normals = np.concatenate(points), np.concatenate(normals)
        # Each batch counts its vertices from zero.
        faces, first = [], 0
        for count, vertices in zip(info["faces"], info["receivers"]):
            faces.append(rest[at:at + 3 * count].reshape(-1, 3).astype(int) + first)
            at += 3 * count
            first += vertices
        self.faces = np.concatenate(faces)
        assert at == len(rest) and len(self.points) == info["vertices"]

        self.scene = render_settings()
        corners = triangles[:, :9].reshape(-1, 3, 3)
        area = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1)
        lit = triangles[:, 12:15].sum(1) > 0
        opacity = triangles[:, 15]
        real = area > 1e-7
        parts = [(f"walls {o:.2f}", "wall", real & ~lit & (opacity == o), float(o)) for o in np.unique(opacity)]
        for name, kind, mask, share in [*parts, ("panes", "glow", real & lit, 1)]:
            faces = {"albedo": np.minimum(.88, triangles[mask, 9:12])}
            if kind == "glow":
                faces["emit"] = triangles[mask, 12:15]
            mesh_object(name, corners[mask], material(name, kind, share), faces)
        deep = info["probeLayout"]["bottom"]
        land = np.array([[[-400, deep, 400], [400, deep, 400], [400, deep, -400]],
                         [[-400, deep, 400], [400, deep, -400], [-400, deep, -400]]], "f")
        mesh_object("land", land, material("land", "wall"), {"albedo": np.full((2, 3), .09)})

        self.background = sky(folder / "sky.png", info["sky"], info.get("pale"))
        strength = max(info["sunshine"])
        color = [c / strength for c in info["sunshine"]]
        # The glow around the sun is weaker and redder than the disc.
        self.haze = light("SUN", "haze", .11 * strength, [c ** 1.85 for c in color])
        self.haze.data.angle = math.radians(50)
        self.sun = light("SUN", "sun", strength, color)
        self.sun.data.angle = math.radians(.53)
        for obj in (self.haze, self.sun):
            aim(obj, info["sun"])
        self.lamps = []
        for i, lamp in enumerate(info["lamps"]):
            peak = max(lamp["color"])
            colour = [c / peak for c in lamp["color"]]
            # Both kinds give the same irradiance straight ahead.
            if "facing" in lamp:
                obj = light("AREA", f"lamp{i}", math.pi * peak, colour)
                obj.data.shape = "DISK"
                obj.data.size = 2 * lamp["radius"]
                aim(obj, [-c for c in lamp["facing"]])
            else:
                obj = light("POINT", f"lamp{i}", 4 * math.pi * peak, colour)
                obj.data.shadow_soft_size = lamp["radius"]
            obj.location = lamp["at"]
            self.lamps.append(obj)
        self.receiver = material("receiver", "receiver")
        print(len(corners), "triangles,", len(self.charts), "charts,", len(self.points), "vertices,", len(self.lamps), "lamps", flush=True)

    def bake(self, obj, width, height, samples):
        """Irradiance at every texel that the receiver covers."""
        for flag in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
            setattr(obj, flag, False)
        image = bpy.data.images.new("bake", width, height, float_buffer=True, alpha=False)
        image.colorspace_settings.name = "Non-Color"
        self.receiver.node_tree.nodes["target"].image = image
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        total = np.zeros((height, width, 3), "f")
        self.scene.cycles.samples = samples
        for sun in (False, True):
            # The game draws direct sunlight itself. Keep only what it lights up.
            self.sun.hide_render = not sun
            self.haze.hide_render = sun
            self.background.inputs["Strength"].default_value = 0 if sun else self.info["sky"]
            for lamp in self.lamps:
                lamp.hide_render = sun
            bpy.data.materials["panes"].node_tree.nodes["Emission"].inputs["Strength"].default_value = 0 if sun else 1
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"} if sun else {"DIRECT", "INDIRECT"}, margin=0, use_clear=True)
            pixels = np.empty(width * height * 4, "f")
            image.pixels.foreach_get(pixels)
            total += pixels.reshape(height, width, 4)[..., :3]
        bpy.data.images.remove(image)
        mesh = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
        if not np.isfinite(total).all():
            raise ValueError("Invalid irradiance")
        return total * math.pi

    def at_points(self, points, normals, samples):
        """Irradiance at single points, each measured by a tiny triangle."""
        out = np.empty((len(points), 3), "f")
        width = 1024
        for start in range(0, len(points), width * width):
            p = points[start:start + width * width]
            n = normals[start:start + width * width]
            size = np.linalg.norm(n, axis=1, keepdims=True)
            n = np.where(size > .5, n / np.maximum(size, .5), np.array([[0, 1, 0]], "f"))
            count = len(p)
            height = math.ceil(count / width)
            side = np.where(abs(n[:, :1]) < .8, np.array([[1, 0, 0]], "f"), np.array([[0, 0, 1]], "f"))
            u = np.cross(side, n)
            u /= np.linalg.norm(u, axis=1, keepdims=True)
            v = np.cross(n, u)
            middle = p + .006 * n
            shape = np.array([(-.4, -.36), (.4, -.36), (0, .44)], "f")
            corners = middle[:, None] + .0016 * (shape[None, :, :1] * u[:, None] + shape[None, :, 1:] * v[:, None])
            texel = np.stack([np.arange(count) % width, np.arange(count) // width], 1) + .5
            uv = (texel[:, None] + shape[None]) / [width, height]
            obj = mesh_object("points", corners, self.receiver, {"lean": np.zeros((count, 3))}, uv)
            out[start:start + count] = self.bake(obj, width, height, samples).reshape(-1, 3)[:count]
        return out

    def light_map(self, samples):
        width, height = self.info["atlas"]
        x, y, w, h = self.charts[:, :4].T
        a, b, c, d = (self.charts[:, 4 + 3 * i:7 + 3 * i] for i in range(4))
        # A triangle joins its two upper corners, and its last row is one point.
        across, up = b - a, c - a
        normal = np.cross(across, d - a + up)
        normal /= np.linalg.norm(normal, axis=1, keepdims=True)
        axis_u = across / np.maximum(1e-6, np.linalg.norm(across, axis=1, keepdims=True))
        axis_v = np.cross(normal, axis_u)

        def corner(s, t):
            # Keep the outermost samples a centimetre inside the face.
            wide = np.maximum(.03, np.maximum(np.linalg.norm(across, axis=1), np.linalg.norm(d - c, axis=1)))
            tall = np.maximum(.03, np.maximum(np.linalg.norm(up, axis=1), np.linalg.norm(d - b, axis=1)))
            s = np.clip(np.full(len(a), s, "f"), .012 / wide, 1 - .012 / wide)[:, None]
            t = np.clip(np.full(len(a), t, "f"), .012 / tall, 1 - .012 / tall)[:, None]
            # Reach half a texel beyond the outer centres so that all are covered.
            gu, gv = .5 / (w - 1)[:, None], .5 / (h - 1)[:, None]
            s = s + np.sign(s - .5) * gu
            t = t + np.sign(t - .5) * gv
            low, high = a + (b - a) * s, c + (d - c) * s
            return low + (high - low) * t + .004 * normal

        p = [corner(s, t) for s, t in ((0, 0), (1, 0), (0, 1), (1, 1))]
        q = [np.stack([x + s * w, y + t * h], 1) / [width, height] for s, t in ((0, 0), (1, 0), (0, 1), (1, 1))]
        corners = np.stack([np.stack([p[0], p[1], p[2]], 1), np.stack([p[1], p[3], p[2]], 1)], 1).reshape(-1, 3, 3)
        uv = np.stack([np.stack([q[0], q[1], q[2]], 1), np.stack([q[1], q[3], q[2]], 1)], 1).reshape(-1, 3, 2)
        axes = [np.repeat(axis, 2, axis=0) * math.tan(LEAN) for axis in (axis_u, axis_v)]
        flat = np.zeros_like(axes[0])
        passes = []
        for lean, share in ((flat, 1), (axes[0], .5), (axes[1], .5)):
            passes.append(self.bake(mesh_object("charts", corners, self.receiver, {"lean": lean}, uv), width, height, int(samples * share)))
            print("light map pass", len(passes), "done", flush=True)
        return passes


def main(folder):
    from field import finish
    finish(Town(folder), folder)


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).parent))
    main(Path(sys.argv[sys.argv.index("--") + 1]))
