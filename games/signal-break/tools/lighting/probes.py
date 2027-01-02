"""The grid of light probes and Three's nine real SH coefficients."""

import numpy as np


def basis(x, y, z):
    return [.282095, .488603*y, .488603*z, .488603*x, 1.092548*x*y, 1.092548*y*z,
            .315392*(3*z*z-1), 1.092548*x*z, .546274*(x*x-y*y)]


def free_cells(scene):
    grid = scene["probeLayout"]
    shape = (grid["layers"], grid["depth"], grid["width"])
    free = np.ones(shape, dtype=bool)
    y = np.arange(shape[0]) + grid["bottom"] + .5
    for block in scene["blocks"]:
        corners = block["outline"]
        for x in range(int(block["x0"]), min(shape[2], int(block["x1"]) + 1)):
            for z in range(int(block["z0"]), min(shape[1], int(block["z1"]) + 1)):
                if any((b[0]-a[0])*(z+.5-a[2]) > (b[2]-a[2])*(x+.5-a[0]) + 1e-6
                       for a, b in zip(corners, corners[1:] + corners[:1])):
                    continue
                top = block["top"] + block["dx"]*(x+.5-block["x0"]) + block["dz"]*(z+.5-block["z0"])
                free[:, z, x] &= (y > top) | (y < block["bottom"])
    return free


def dilate(field, valid):
    # Trilinear samples near a wall must not blend with black cells in stone.
    for _ in range(3):
        count = np.zeros(valid.shape, dtype="f")
        total = np.zeros_like(field)
        for axis in range(3):
            for step in [-1, 1]:
                mask = np.roll(valid, step, axis)
                edge = [slice(None)] * 3
                edge[axis] = 0 if step == 1 else -1
                mask[tuple(edge)] = False
                count += mask
                total += np.roll(field, step, axis) * mask[..., None, None]
        fill = ~valid & (count > 0)
        field[fill] = total[fill] / count[fill, None, None]
        valid |= fill


def quantize(grid, values):
    values[..., 0, :] *= grid["baseScale"]
    values[..., 1:, :] *= grid["signedScale"]
    # Rows are (height, north-to-south); nine horizontal strips run east.
    return values.transpose(0, 1, 3, 2, 4)
