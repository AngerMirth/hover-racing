"""Packs the free Quaternius 'Universal Base Characters' (CC0) into what the game loads.
Run: python3 -I scripts/ubc-pack.py <unzipped pack folder> assets/models
Body, eyes and eyebrows keep their skeleton; hair pieces go in as plain meshes (the game hangs them on the head bone). Textures are shrunk."""
import json, struct, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
BODY = SRC + 'Base Characters/Godot - UE/'
HAIR = SRC + 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/'
DT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(path):
    g = json.load(open(path)); blob = open(path[:-5] + '.bin', 'rb').read()
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; t = np.dtype('<' + DT[a['componentType']]); n = NC[a['type']]
        step = bv.get('byteStride', 0) or t.itemsize * n; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.stack([np.frombuffer(blob, t, n, off + k * step) for k in range(a['count'])])
    return g, acc

def put(arr, ctype, kind, minmax=False):
    arr = np.ascontiguousarray(arr, dtype='<' + DT[ctype])
    while len(blob) % 4: blob.append(0)
    out['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes}); blob.extend(arr.tobytes())
    a = {'bufferView': len(out['bufferViews']) - 1, 'componentType': ctype, 'type': kind, 'count': len(arr)}
    if minmax: a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    out['accessors'].append(a); return len(out['accessors']) - 1
# the woman's head sits about 4 cm lower and is a little smaller: styles cut for one are moved onto the other
HEAD, GROW, LIFT = np.array([0.0, 1.668, 0.0], dtype='f4'), np.array([1.035, 1.02, 1.035], dtype='f4'), np.array([0.0, 0.046, -0.003], dtype='f4')
def onto_him(P): return (HEAD + (P - HEAD) * GROW + LIFT).astype('f4')
def onto_her(P): return (HEAD + (P - LIFT - HEAD) / GROW).astype('f4')
same = lambda P: P
def prim(acc, p, skinned, fit=lambda P: P):
    at = p['attributes']; attrs = {'POSITION': put(fit(acc(at['POSITION'])), 5126, 'VEC3', True), 'NORMAL': put(acc(at['NORMAL']), 5126, 'VEC3'), 'TEXCOORD_0': put(acc(at['TEXCOORD_0']), 5126, 'VEC2')}
    if skinned:
        attrs['JOINTS_0'] = put(acc(at['JOINTS_0']), 5121, 'VEC4')
        w = acc(at['WEIGHTS_0']); w = w / 65535.0 if w.dtype == np.uint16 else (w / 255.0 if w.dtype == np.uint8 else w)
        attrs['WEIGHTS_0'] = put(w, 5126, 'VEC4')
    return {'attributes': attrs, 'indices': put(acc(p['indices']), 5123, 'SCALAR')}

for file, source, hairs in [
    ('male', 'Superhero_Male_FullBody', [('Hair_SimpleParted', 'Hair_SimpleParted', same), ('Hair_Buzzed', 'Hair_Buzzed', same), ('Hair_Long', 'Hair_Long', onto_him), ('Hair_Buns', 'Hair_Buns', onto_him), ('Hair_Beard', 'Hair_Beard', same)]),
    ('female', 'Superhero_Female_FullBody', [('Hair_SimpleParted', 'Hair_SimpleParted', onto_her), ('Hair_Buzzed', 'Hair_BuzzedFemale', same), ('Hair_Long', 'Hair_Long', same), ('Hair_Buns', 'Hair_Buns', same)])]:
  out = {'asset': {'version': '2.0', 'generator': 'ubc-pack'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'skins': []}
  blob = bytearray()
  # ---- body with its skeleton
  g, acc = load(BODY + source + '.gltf')
  names = {'MI_Superhero_Male': 'body', 'MI_Superhero_Female': 'body', 'MI_Eyes': 'eyes', 'MI_Hair_1': 'brows', 'MI_Hair_2': 'brows'}
  for i, n in enumerate(g['nodes']):
      m = {k: v for k, v in n.items() if k in ('name', 'translation', 'rotation', 'scale', 'children')}
      if 'mesh' in n:
          p = g['meshes'][n['mesh']]['primitives'][0]; name = names[g['materials'][p['material']]['name']]
          out['meshes'].append({'name': name, 'primitives': [prim(acc, p, True)]}); m.update(name=name, mesh=len(out['meshes']) - 1, skin=0)
      out['nodes'].append(m)
  out['scenes'][0]['nodes'] = g['scenes'][0]['nodes']
  skin = g['skins'][0]
  out['skins'].append({'joints': skin['joints'], 'inverseBindMatrices': put(acc(skin['inverseBindMatrices']), 5126, 'MAT4')})
  # ---- hair and beard, as plain meshes in the body's own space
  for name, h, fit in hairs:
      g2, acc2 = load(HAIR + h + '.gltf'); p = g2['meshes'][0]['primitives'][0]
      out['meshes'].append({'name': name, 'primitives': [prim(acc2, p, False, fit)]}); out['nodes'].append({'name': name, 'mesh': len(out['meshes']) - 1}); out['scenes'][0]['nodes'].append(len(out['nodes']) - 1)

  out['buffers'] = [{'byteLength': len(blob)}]
  js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob.extend(b'\0' * (-len(blob) % 4))
  open(OUT + file + '.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))

for src, dst, size in [('Base Characters/Textures/T_Superhero_Male_Ligh.png', 'male-skin-light', 1024), ('Base Characters/Textures/T_Superhero_Male_Dark.png', 'male-skin-dark', 1024),
                       ('Base Characters/Textures/T_Eye_Brown.png', 'eye', 256), ('Base Characters/Textures/T_Hair_1_BaseColor.png', 'hair', 512), ('Base Characters/Textures/T_Hair_2_BaseColor.png', 'hair2', 512),
                       ('Base Characters/Textures/T_Superhero_Female_Light_BaseColor.png', 'female-skin-light', 1024), ('Base Characters/Textures/T_Superhero_Female_Dark_BaseColor.png', 'female-skin-dark', 1024)]:
    Image.open(SRC + src).convert('RGB').resize((size, size), Image.LANCZOS).save(OUT + dst + '.webp', quality=90, method=6)
