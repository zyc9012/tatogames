import numpy as np
from mathutils.kdtree import KDTree


def nearest(points, normals, values, hidden, batches):
    """Give vertices inside a wall most of the light of their nearest open
    neighbour that faces the same way, so that a face does not darken towards
    an edge nobody sees."""
    out = values.copy()
    at = 0
    for count in batches:
        inner = np.flatnonzero(hidden[at:at + count]) + at
        outer = np.flatnonzero(~hidden[at:at + count]) + at
        if len(inner) and len(outer):
            tree = KDTree(len(outer))
            for i in outer:
                tree.insert(points[i].tolist(), int(i))
            tree.balance()
            for i in inner:
                near = tree.find_n(points[i].tolist(), 12)
                index = next((j for _, j, _ in near if normals[i] @ normals[j] > .7), near[0][1])
                out[i] = .85 * values[index]
        at += count
    return out
