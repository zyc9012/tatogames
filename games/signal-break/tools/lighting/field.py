"""Turn traced irradiance into the images that the game reads."""

import math
import os
import struct
import time
import zlib

import numpy as np

from probes import basis, dilate, free_cells, quantize

LUMA = np.array([.2126, .7152, .0722], "f")
LEAN = math.radians(38)
QUALITY = float(os.environ.get("QUALITY", "1"))


def save(path, pixels):
    """Write 8-bit RGB as a PNG. bake.ts encodes it for the game."""
    if not np.isfinite(pixels).all():
        raise ValueError(f"Invalid lighting in {path.name}")
    height, width = pixels.shape[:2]
    data = np.clip(np.rint(pixels), 0, 255).astype("uint8")
    rows = np.hstack([np.zeros((height, 1), "uint8"), data.reshape(height, -1)])

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0)) +
                     chunk(b"IDAT", zlib.compress(rows.tobytes(), 1)) + chunk(b"IEND", b""))


def lift(light, fill):
    """How much to brighten a place so that nobody can hide in the dark. The
    fill is mostly white, since blue cloth looks black by lamplight, and fades
    out in the corners, which keeps their contact shadows."""
    light = np.maximum(1e-3, light)
    level = (light @ LUMA)[..., None]
    fill = np.array(fill, "f")
    return 1 + level / (level + .12) * (.35 * (fill @ LUMA) / level + .65 * fill / light)


def irradiance_basis(n):
    """Irradiance per coefficient, as Three evaluates it for a unit normal."""
    x, y, z = n.T
    return np.stack([np.full(len(n), .886227), 1.023328 * y, 1.023328 * z, 1.023328 * x, .858086 * x * y, .858086 * y * z,
                     .743125 * z * z - .247708, .858086 * x * z, .429043 * (x * x - y * y)], 1).astype("f")


def icosahedron():
    g = (1 + math.sqrt(5)) / 2
    points = [p for s in (-1, 1) for t in (-g, g) for p in ((0, s, t), (s, t, 0), (t, 0, s))]
    return np.array(points, "f") / math.hypot(1, g)


def around(count):
    """Directions spread evenly over a sphere."""
    k = np.arange(count) + .5
    y, turn = 1 - 2 * k / count, math.pi * (1 + math.sqrt(5)) * k
    r = np.sqrt(1 - y * y)
    return np.stack([r * np.cos(turn), y, r * np.sin(turn)], 1).astype("f")


def soften(field):
    """Nine coefficients cannot follow a room lit from one side alone: on the
    far side they fall below zero, one colour before the others. Draw such
    cells towards their mean until some light is left everywhere."""
    mean = .886227 * field[..., :1, :]
    away = np.einsum("dk,...kr->...dr", irradiance_basis(around(64)), field) - mean
    share = np.maximum(1e-6, -(away / np.maximum(1e-6, mean)).min((-2, -1)))
    field[..., 1:, :] *= np.minimum(1, .9 / share)[..., None, None]


def inside(info, points):
    """Which points lie within the houses or the ground. Rails and furniture
    are smaller than the solids that stand for them, so those do not count."""
    blocks = info["blocks"]
    hidden = np.zeros(len(points), bool)
    order = np.argsort(points[:, 0])
    along = points[order, 0]
    for block in blocks:
        if block["surface"] not in ("building", "paving"):
            continue
        first, last = np.searchsorted(along, [block["x0"], block["x1"]])
        near = order[first:last]
        if not len(near):
            continue
        p = points[near]
        near = near[(p[:, 2] > block["z0"]) & (p[:, 2] < block["z1"]) & (p[:, 1] > block["bottom"])]
        p = points[near]
        top = block["top"] + block["dx"] * (p[:, 0] - block["x0"]) + block["dz"] * (p[:, 2] - block["z0"])
        held = p[:, 1] < top
        corners = block["outline"]
        if len(corners) < 4:
            for a, b in zip(corners, corners[1:] + corners[:1]):
                held &= (b[0] - a[0]) * (p[:, 2] - a[2]) <= (b[2] - a[2]) * (p[:, 0] - a[0]) + 1e-6
        hidden[near[held]] = True
    return hidden


def exposed(town, buried):
    """Triangles that show although all three corners are buried, as where a
    stone foot runs into the next house and the ground. With the middle of
    what shows of each, and where it faces."""
    faces = town.faces[buried[town.faces].all(1)]
    normals = town.normals[faces].mean(1)
    seen, total = np.zeros(len(faces), int), np.zeros((len(faces), 3))
    steps = 7
    for i in range(steps + 1):
        for j in range(steps + 1 - i):
            share = np.array([i, j, steps - i - j], "f") / steps
            points = np.einsum("k,nkr->nr", share, town.points[faces])
            open_ = ~inside(town.info, points + .02 * normals)
            seen += open_
            total += points * open_[:, None]
    shown = seen > 1
    return faces[shown], (total[shown] / seen[shown, None]).astype("f"), normals[shown]


def relit(town, ratio, buried, shown, light):
    """No open corner lends its light to those triangles. They take what falls
    on the middle of what shows."""
    lent = np.zeros(len(ratio), bool)
    lent[town.faces[~buried[town.faces].all(1)]] = True
    total, count = np.zeros(len(ratio)), np.zeros(len(ratio))
    for corner in shown.T:
        np.add.at(total, corner, light)
        np.add.at(count, corner, 1)
    alone = (count > 0) & ~lent
    out = ratio.copy()
    out[alone] = total[alone] / count[alone]
    return out


def carried(town, ratio, buried):
    """A corner inside a wall takes the light of the open corners on its own
    triangles, so that a face keeps its shade up to where it disappears."""
    total, count = np.zeros(len(ratio)), np.zeros(len(ratio))
    for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
        here, there = town.faces[:, a], town.faces[:, b]
        edge = buried[here] & ~buried[there]
        np.add.at(total, here[edge], ratio[there[edge]])
        np.add.at(count, here[edge], 1)
    return np.where(count > 0, total / np.maximum(1, count), ratio)


def ways(town, faces):
    """Where each triangle faces."""
    normals = town.normals[faces].mean(1)
    return normals / np.maximum(1e-6, np.linalg.norm(normals, axis=1, keepdims=True))


def lengthwise(town, ratio, buried, measure):
    """The ends of a short bar often lie within the frame that holds it, and
    it has no vertices between them. Where nearly no light arrives, take what
    falls on the middle of the faces around the vertex."""
    dark = (ratio < .15) & ~buried
    faces = town.faces[dark[town.faces].any(1)]
    middles, normals = town.points[faces].mean(1), ways(town, faces)
    fall = lambda points, normals: np.where(inside(town.info, points + .02 * normals), 0, measure(points, normals))
    light = fall(middles, normals)
    total, count = np.zeros(len(ratio)), np.zeros(len(ratio))
    for corner in faces.T:
        np.add.at(total, corner, light)
        np.add.at(count, corner, 1)
    out = ratio.copy()
    out[dark] = np.maximum(ratio[dark], .85 * total[dark] / np.maximum(1, count[dark]))

    # The middle may lie behind a cupboard and only the end beside it show.
    # Then take what falls on the face a hand's breadth from the vertex.
    face, corner = np.nonzero((dark & (out < .15))[faces])
    ends, way = town.points[faces[face, corner]], middles[face]
    way = way - ends
    reach = np.minimum(.6, .12 / np.maximum(1e-6, np.linalg.norm(way, axis=1, keepdims=True)))
    np.maximum.at(out, faces[face, corner], .85 * fall((ends + reach * way).astype("f"), normals[face]))
    print("dark vertices", int(dark.sum()), "looked beside", len(face), "raised", int((out > ratio + .1).sum()), flush=True)
    return out


def between(town, ratio, buried, falling, measure):
    """Of a short rail only the piece between two posts shows, and all places
    above may lie within those. Look for the brightest places on faces that are
    still dark, with few samples. Take what falls on the middle of those, but
    no more than the probes give: the light differs along the face."""
    dark = (ratio < .15) & ~buried
    faces = town.faces[dark[town.faces].any(1) & (dark | buried)[town.faces].all(1)]
    steps = 9
    shares = np.array([(i + 1 / 3, j + 1 / 3, steps - i - j - 2 / 3) for i in range(steps) for j in range(steps - i)], "f") / steps
    places, normals = np.einsum("sk,nkr->nsr", shares, town.points[faces]), ways(town, faces)
    points, toward = places.reshape(-1, 3), np.repeat(normals, len(shares), 0)
    light = np.where(inside(town.info, points + .02 * toward), 0, falling(points, toward, .02)).reshape(len(faces), -1)
    bright = light > .5 * light.max(1, keepdims=True)
    middle = (places * bright[..., None]).sum(1, keepdims=True) / np.maximum(1, bright.sum(1))[:, None, None]
    spot = np.where(bright, np.linalg.norm(places - middle, axis=2), np.inf).argmin(1)
    found = np.minimum(1, .85 * measure(places[np.arange(len(faces)), spot], normals))
    out = ratio.copy()
    for corner in faces.T:
        np.maximum.at(out, corner, found)
    print("dark faces", len(faces), "raised", int((out > ratio + .1).sum()), flush=True)
    return out


def texels(town):
    """The place of every texel, two centimetres off the face of its chart."""
    x, y, w, h = town.charts[:, :4].astype(int).T
    corners = town.charts[:, 4:].reshape(-1, 4, 3)
    for i in range(len(x)):
        a, b, c, d = corners[i]
        t, s = np.mgrid[:h[i], :w[i]].astype("f")
        s, t = s / (w[i] - 1), t / (h[i] - 1)
        n = np.cross(b - a, d - a + c - a)
        n = n / np.linalg.norm(n)
        p = (a + (b - a) * s[..., None]) * (1 - t[..., None]) + (c + (d - c) * s[..., None]) * t[..., None] + .02 * n
        yield i, slice(y[i], y[i] + h[i]), slice(x[i], x[i] + w[i]), p


def blur(values):
    padded = np.pad(values, ((1, 1), (1, 1), (0, 0)), "edge")
    row = (padded[:, :-2] + 2 * padded[:, 1:-1] + padded[:, 2:]) / 4
    return (row[:-2] + 2 * row[1:-1] + row[2:]) / 4


def light_map(town):
    """Fill the texels that lie within walls, so that filtering at the edge of
    a face never reaches into the dark. Then smooth the noise that is left."""
    passes = town.light_map(int(640 * QUALITY))
    pieces = list(texels(town))
    points = np.concatenate([p.reshape(-1, 3) for *_, p in pieces])
    buried = inside(town.info, points)
    at = 0
    height, width = passes[0].shape[:2]
    slope = np.zeros((height, width, 2), "f")
    for i, rows, columns, p in pieces:
        shape = p.shape[:2]
        bad = buried[at:at + shape[0] * shape[1]].reshape(shape)
        at += shape[0] * shape[1]
        fields = np.concatenate([q[rows, columns] for q in passes], 2)
        for _ in range(max(shape) if bad.any() and not bad.all() else 0):
            if not bad.any():
                break
            weight = np.pad((~bad).astype("f"), 1)
            values = np.pad(fields * (~bad)[..., None], ((1, 1), (1, 1), (0, 0)))
            count = weight[:-2, 1:-1] + weight[2:, 1:-1] + weight[1:-1, :-2] + weight[1:-1, 2:]
            total = values[:-2, 1:-1] + values[2:, 1:-1] + values[1:-1, :-2] + values[1:-1, 2:]
            fill = bad & (count > 0)
            fields[fill] = total[fill] / count[fill][:, None]
            bad = bad & ~fill
        if min(shape) >= 5:
            fields = blur(fields)
        light = fields[..., :3]
        level = np.maximum(.004, light @ LUMA)
        lean = np.stack([(fields[..., k:k + 3] @ LUMA / level - math.cos(LEAN)) / math.sin(LEAN) for k in (3, 6)], 2)
        slope[rows, columns] = blur(blur(lean)) if min(shape) >= 5 else lean
        passes[0][rows, columns] = light * lift(light, town.info["fill"])
    return passes[0], slope


def probe_grid(town):
    grid = town.info["probeLayout"]
    free = free_cells(town.info)
    cells = np.argwhere(free)
    centres = np.stack([cells[:, 2] + .5, cells[:, 0] + grid["bottom"] + .5, cells[:, 1] + .5], 1).astype("f")
    directions = icosahedron()
    count = len(directions)
    light = town.at_points(np.repeat(centres, count, 0), np.tile(directions, (len(centres), 1)), int(896 * QUALITY))
    fit = np.linalg.pinv(irradiance_basis(directions)).astype("f")
    field = np.zeros((*free.shape, 9, 3), "f")
    field[free] = np.einsum("ck,nkr->ncr", fit, light.reshape(-1, count, 3))
    field *= lift(.886227 * field[..., 0, :], town.info["fill"])[..., None, :]
    soften(field)
    dilate(field, free)
    # Nobody climbs above the eaves, so the volume is the same from there on.
    field[grid["stored"]:] = field[grid["stored"] - 1]
    return field


def sample_probes(field, bottom, points, normals):
    """The irradiance the game reads for a point: half a cell off the surface."""
    p = points + .5 * normals
    at = np.stack([p[:, 1] - bottom, p[:, 2], p[:, 0]], 1) - .5
    size = np.array(field.shape[:3])
    at = np.clip(at, 0, size - 1.001)
    low = np.floor(at).astype(int)
    part = at - low
    terms = np.zeros((len(points), 9, 3), "f")
    for corner in range(8):
        step = np.array([corner & 1, corner >> 1 & 1, corner >> 2])
        weight = np.prod(np.where(step, part, 1 - part), 1)
        cell = low + step
        terms += weight[:, None, None] * field[cell[:, 0], cell[:, 1], cell[:, 2]]
    return np.maximum(0, np.einsum("nc,ncr->nr", irradiance_basis(normals), terms))


def finish(town, folder):
    from neighbours import nearest
    info = town.info
    start = time.time()
    mark = lambda what: print(f"{what}: {time.time() - start:.0f} s", flush=True)

    light, slope = light_map(town)
    mark("light map")
    scale = light / info["lightRange"]
    print("clipped texels", int((scale > 1).any(2).sum()), "mean", light.reshape(-1, 3).mean(0).round(3).tolist(), flush=True)
    scale = np.clip(scale, 0, 1)
    save(folder / "light.png", 255 * np.where(scale < .0031308, 12.92 * scale, 1.055 * scale ** (1 / 2.4) - .055))
    reach = info["slopeRange"]
    code = np.clip(slope, -reach, reach) / (2 * reach) * 255 + 128
    save(folder / "slope.png", np.concatenate([code, np.full((*code.shape[:2], 1), 128)], 2))

    field = probe_grid(town)
    mark("probes")
    grid = info["probeLayout"]
    stored = field[:grid["stored"]].copy()
    stored[..., 1:, :] += 128 / grid["signedScale"]
    image = np.clip(np.rint(quantize(grid, stored)), 0, 255)
    save(folder / "probes.png", image.reshape(-1, image.shape[2] * image.shape[3], 3))

    def falling(points, normals, share=1):
        samples = town.at_points(points, normals, math.ceil(2560 * QUALITY * share))
        return (samples * lift(samples, info["fill"])) @ LUMA

    # Compare each vertex with what the coarse probes would show there.
    def openness(points, normals):
        probe = sample_probes(field, grid["bottom"], points, normals) @ LUMA
        return np.where(probe > .012, falling(points, normals) / np.maximum(.012, probe), 1)

    ratio = openness(town.points, town.normals)
    mark("vertices")
    buried = inside(info, town.points + .02 * town.normals)
    ratio = lengthwise(town, ratio, buried, openness)
    ratio = between(town, ratio, buried, falling, openness)
    ratio = nearest(town.points, town.normals, ratio, buried, info["receivers"])
    ratio = carried(town, ratio, buried)
    print("openness", np.quantile(ratio, [.05, .25, .5, .75, .95]).round(2).tolist(), "buried", int(buried.sum()), flush=True)
    shown, middle, facing = exposed(town, buried)
    ratio = relit(town, ratio, buried, shown, openness(middle, facing))
    buried[shown[:, 0]] = False
    mark(f"{len(shown)} triangles kept")
    # The lowest bit marks vertices that nobody can see. The game drops
    # triangles between three of them. Those in no other triangle repeat the
    # light of the vertex before, which takes the least space.
    idle = buried.copy()
    idle[town.faces[~buried[town.faces].all(1)]] = False
    seen = np.maximum.accumulate(np.where(idle, 0, np.arange(len(idle))))
    code = 2 * np.clip(np.rint(ratio[seen] * 63 / info["openRange"]), 0, 63) + buried
    width = 1024
    height = math.ceil(len(code) / width)
    sheet = np.zeros(width * height, "f")
    sheet[:len(code)] = code
    save(folder / "shades.png", np.repeat(sheet.reshape(height, width, 1), 3, 2))
