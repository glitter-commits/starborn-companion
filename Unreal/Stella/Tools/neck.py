"""Validate an open neck loop across two independent Blender imports."""
from collections import Counter, defaultdict
from math import cos, radians, isfinite
from mathutils.kdtree import KDTree

# Blender scene units, normally metres. Never weld or move the source vertices.
POSITION = 1e-5
NORMAL_DOT = cos(radians(.25))
WEIGHT = 1e-4


def boundaries(meshes, rig):
    """Rejoin coincident UV splits for topology only. Retain every corner normal."""
    loops = []
    for obj in meshes:
        mesh = obj.data
        # Physical boundary edges have exactly one incident polygon.
        uses = Counter(loop.edge_index for loop in mesh.loops)
        edges = [tuple(e.vertices) for e in mesh.edges if uses[e.index] == 1]
        if not edges:
            continue
        ids = sorted({i for edge in edges for i in edge})
        matrix = obj.matrix_world.copy()
        normal_matrix = matrix.to_3x3().inverted().transposed()
        points = {i: matrix @ mesh.vertices[i].co for i in ids}
        tree = KDTree(len(ids))
        for i, p in points.items():
            tree.insert(p, i)
        tree.balance()
        welded = {i: min(j for _, j, _ in tree.find_range(p, POSITION)) for i, p in points.items()}
        counts = Counter(tuple(sorted((welded[a], welded[b]))) for a, b in edges)
        graph = defaultdict(set)
        for (a, b), count in counts.items():
            if a != b and count == 1:
                graph[a].add(b)
                graph[b].add(a)
        if not graph:
            continue
        corners = defaultdict(list)
        normals = mesh.corner_normals
        for face_corner in mesh.loops:
            i = face_corner.vertex_index
            if i in welded and welded[i] in graph:
                corners[i].append((normal_matrix @ normals[face_corner.index].vector).normalized())
        groups = {g.index: g.name for g in obj.vertex_groups if g.name in rig.data.bones}
        samples = defaultdict(list)
        keys = list(mesh.shape_keys.key_blocks)[1:] if mesh.shape_keys else []
        for i in ids:
            if welded[i] not in graph:
                continue
            weights = {groups[g.group]: g.weight for g in mesh.vertices[i].groups if g.group in groups and g.weight>0}
            total = sum(weights.values())
            if not total:
                raise ValueError(f'{obj.name} vertex {i} has no skin weights')
            moved = [k.name for k in keys if (matrix @ k.data[i].co - points[i]).length > POSITION]
            samples[welded[i]].append((points[i], corners[i], {k:v/total for k,v in weights.items()}, moved, i))
        unseen = set(graph)
        while unseen:
            todo = [unseen.pop()]
            part = set(todo)
            while todo:
                for n in graph[todo.pop()]:
                    if n in unseen:
                        unseen.remove(n)
                        part.add(n)
                        todo.append(n)
            if len(part)>=3 and all(len(graph[i])==2 for i in part):
                loops.append((obj.name, {i:(samples[i],graph[i]) for i in part}))
    return loops


def find_ring(loops, anchor):
    choices=[]
    for name, ring in loops:
        if anchor is None or any((samples[0][0]-anchor).length<=POSITION for samples,_ in ring.values()):
            choices.append((name,ring))
    if len(choices)!=1:
        raise ValueError(f'Found {len(choices)} candidate neck rings. Supply one body seam vertex in neck-anchor.json and check open edges.')
    return choices[0]


def compare(body, heads):
    body_name, reference = body
    anchor = next(iter(reference.values()))[0][0][0]
    head_name, candidate = find_ring(heads,anchor)
    if len(reference)!=len(candidate):
        raise ValueError(f'Neck vertex count differs, body {len(reference)}, head {len(candidate)}')
    tree=KDTree(len(candidate))
    for i,(samples,_) in candidate.items():
        tree.insert(samples[0][0],i)
    tree.balance()
    match={}
    max_gap=0.
    for i,(body_samples,_) in reference.items():
        p, normals, weights, _, _ = body_samples[0]
        hits=tree.find_range(p,POSITION)
        if len(hits)!=1:
            raise ValueError(f'Neck position mismatch at {body_name} vertex {i}, {len(hits)} candidates')
        j=hits[0][1]
        match[i]=j
        for name, samples in ((body_name,body_samples),(head_name,candidate[j][0])):
            for point, face_normals, influence, moved, vertex in samples:
                where=f'{name} vertex {vertex}'
                gap=(point-p).length
                if not isfinite(gap) or gap>POSITION:
                    raise ValueError('Split position mismatch at '+where)
                max_gap=max(max_gap,gap)
                if not normals or not face_normals or any(not n.dot(normals[0])>=NORMAL_DOT for n in face_normals):
                    raise ValueError('Split normal mismatch at '+where)
                if any(abs(weights.get(b,0)-influence.get(b,0))>WEIGHT for b in weights.keys()|influence.keys()):
                    raise ValueError('Skin weight mismatch at '+where)
                if moved:
                    raise ValueError(f'Shape {moved[0]} moves the neck at {where}')
    if len(set(match.values()))!=len(reference) or any(
            {match[k] for k in neighbours}!=candidate[match[i]][1] for i,(_,neighbours) in reference.items()):
        raise ValueError('Neck edge connectivity mismatch')
    return {'vertices':len(reference),'max_gap':max_gap,'status':'passed'}
