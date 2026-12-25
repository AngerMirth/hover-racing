"""Packs chosen clips of Quaternius' free 'Universal Animation Library' (CC0) for the trial character, without its mannequin.
Run: python3 -I scripts/ual-pack.py <unzipped library folder> assets/models"""
import json, struct, sys
import numpy as np

SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
CLIPS = ['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Driving_Loop',
         'Fixing_Kneeling', 'Interact', 'PickUp_Table', 'Push_Loop', 'Dance_Loop', 'Punch_Cross', 'Hit_Chest', 'Death01']
BODIES = [('male', 'moves', 0.949), ('female', 'moves-female', 0.932)]   # body, file to write, how high the hips stand (the mannequin's: 0.917)
NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}

def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); blob = b[28 + n:]
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; k = NC[a['type']]; assert a['componentType'] == 5126
        step = bv.get('byteStride', 0) or 4 * k; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.stack([np.frombuffer(blob, '<f4', k, off + j * step) for j in range(a['count'])])
    return g, acc

g, acc = load(SRC + 'Unreal-Godot/UAL1_Standard.glb')
joints = g['skins'][0]['joints']; name = {j: g['nodes'][j]['name'] for j in joints}
def qm(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a, 'f8'), -1, 0); bx, by, bz, bw = np.moveaxis(np.asarray(b, 'f8'), -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)
def rests(gl):
    par = {c: i for i, n in enumerate(gl['nodes']) for c in n.get('children', [])}
    def world(i):
        q = np.array(gl['nodes'][i].get('rotation', [0, 0, 0, 1]), 'f8'); return qm(world(par[i]), q) if i in par else q
    return {n['name']: (world(i), world(par[i]) if i in par else np.array([0, 0, 0, 1.0])) for i, n in enumerate(gl['nodes']) if 'name' in n}
inv = lambda q: q * [-1, -1, -1, 1]
for who, dst, hips in BODIES:
    out = {'asset': {'version': '2.0', 'generator': 'ual-pack'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(joints)))}], 'nodes': [{'name': name[j]} for j in joints], 'animations': [], 'accessors': [], 'bufferViews': [], 'buffers': []}
    blob = bytearray()
    def put(arr, kind, minmax=False):
        arr = np.ascontiguousarray(arr, dtype='<f4'); out['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes}); blob.extend(arr.tobytes())
        a = {'bufferView': len(out['bufferViews']) - 1, 'componentType': 5126, 'type': kind, 'count': len(arr)}
        if minmax: a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        out['accessors'].append(a); return len(out['accessors']) - 1
    HIPS = hips / 0.917
    # his T-pose is not quite the mannequin's (chest and neck lean differently): turn each joint's keys so the movement from T-pose carries over, not the raw angle
    with open(OUT + who + '.glb', 'rb') as f: b = f.read()
    his, theirs = rests(json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]])), rests(g)
    fit = {n: (qm(inv(his[n][1]), theirs[n][1]), qm(inv(theirs[n][0]), his[n][0])) for n in name.values() if n in his}
    found = {a['name']: a for a in g['animations']}
    for clip in CLIPS:
        a = found[clip]; samplers, channels, times = [], [], {}
        for c in a['channels']:
            j, path = c['target'].get('node'), c['target']['path']
            if j not in name or 'leaf' in name[j] or name[j] == 'root' or not (path == 'rotation' or (path == 'translation' and name[j] == 'pelvis')): continue
            s = a['samplers'][c['sampler']]; t = acc(s['input']); v = acc(s['output'])
            if path == 'translation': v = v * HIPS
            else: v = qm(qm(fit[name[j]][0], v), fit[name[j]][1]).astype('<f4')
            if np.abs(v - v[0]).max() < 1e-4: t, v = t[[0, -1]], v[[0, -1]]
            key = t.tobytes()
            if key not in times: times[key] = put(t, 'SCALAR', True)
            samplers.append({'input': times[key], 'output': put(v, 'VEC4' if path == 'rotation' else 'VEC3'), 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': joints.index(j), 'path': path}})
        out['animations'].append({'name': clip, 'samplers': samplers, 'channels': channels})
    out['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(OUT + dst + '.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
# how fast the ground has to move under each travelling clip
rm, racc = load(SRC + 'Unreal-Godot/UAL1_Standard_RM.glb')
root = next(j for j in rm['skins'][0]['joints'] if rm['nodes'][j]['name'] == 'root')
for a in rm['animations']:
    if a['name'] not in CLIPS: continue
    for c in a['channels']:
        if c['target']['node'] == root and c['target']['path'] == 'translation':
            s = a['samplers'][c['sampler']]; t = racc(s['input'])[:, 0]; v = racc(s['output']); d = np.linalg.norm(v[-1] - v[0])
            if d > 0.2: print(a['name'], round(float(d / (t[-1] - t[0]) * HIPS), 2), 'm/s')
