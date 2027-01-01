"""Step 1 of 3: takes the shapes, skeletons, moves and pictures the site needs out of the Quaternius packs.

    python scripts/avatars/extract.py <folder with the unpacked packs>

Needs Python with numpy and Pillow. Writes to models/work, which Git ignores,
because some packs may not be shared. See avatars/README.md.
"""
import glob, json, os, struct, sys
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
FROM = sys.argv[1]
OUT = 'models/work/'
os.makedirs(OUT + 'pictures', exist_ok=True)
EVERY = [f.replace('\\', '/') for f in glob.glob(glob.escape(FROM) + '/**/*.*', recursive=True)]
EVERY = [f for f in EVERY if '/Legacy/' not in f and 'nreal Normal' not in f and 'Normals-Unreal' not in f and '_Unreal' not in f]


def find(end):
    """The pack file whose path ends like this."""
    hits = [f for f in EVERY if f.endswith('/' + end)]
    if not hits:
        raise SystemExit(f'Not found in the packs: {end}')
    return min(hits, key=len)


def load(path):
    if path.endswith('.glb'):
        b = open(path, 'rb').read()
        size = struct.unpack('<I', b[12:16])[0]
        return json.loads(b[20:20 + size]), b[28 + size:]
    import base64
    j = json.load(open(path, encoding='utf-8'))
    uri = j['buffers'][0]['uri']
    if uri.startswith('data:'):
        return j, base64.b64decode(uri.split(',', 1)[1])
    return j, open(os.path.join(os.path.dirname(path), uri.replace('%20', ' ')), 'rb').read()


def read(j, b, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    kind = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(b, kind, a['count'] * wide, at).reshape(-1, wide)


blob = bytearray()
def put(a, kind):
    a = np.ascontiguousarray(a).astype(kind)
    while len(blob) % 4:
        blob.append(0)
    at = len(blob)
    blob.extend(a.tobytes())
    return [at, int(a.size), {'f4': 'f', 'u1': 'b', 'u4': 'i'}[kind]]


def rig_of(path):
    """Every node above and inside the skeleton, and how the body was attached to it."""
    j, b = load(path)
    skin = j['skins'][0]
    parent = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}
    keep = []
    for k in skin['joints']:
        line = [k]
        while line[-1] in parent:
            line.append(parent[line[-1]])
        keep += [n for n in reversed(line) if n not in keep]
    nodes = [{'n': j['nodes'][k].get('name', str(k)), 'parent': keep.index(parent[k]) if k in parent else -1, 't': j['nodes'][k].get('translation', [0, 0, 0]), 'r': j['nodes'][k].get('rotation', [0, 0, 0, 1]), 's': j['nodes'][k].get('scale', [1, 1, 1])} for k in keep]
    return {'nodes': nodes, 'joints': [keep.index(k) for k in skin['joints']], 'inverse': put(read(j, b, skin['inverseBindMatrices']).ravel(), 'f4')}


parts = {}
def part(name, sources, pick=lambda mesh, material: True, bones=None, above=None):
    """Joins the chosen meshes. `bones` keeps only the skin those bones move, such as a head; `above` adds the neck."""
    V, I, base = [[], [], [], [], []], [], 0
    for path in sources if isinstance(sources, list) else [sources]:
        j, b = load(path)
        names = [j['nodes'][k]['name'] for k in j['skins'][0]['joints']]
        for m in j['meshes']:
            for q in m['primitives']:
                if not pick(m['name'], j['materials'][q['material']]['name']):
                    continue
                A = q['attributes']
                p, J = read(j, b, A['POSITION']), read(j, b, A['JOINTS_0']).astype(int)
                W = read(j, b, A['WEIGHTS_0']).astype(float)
                uv = read(j, b, A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.full((len(p), 2), 0.5)
                idx = read(j, b, q['indices']).reshape(-1, 3).astype(int)
                if bones:
                    want = [i for i, n in enumerate(names) if n.startswith(bones)]
                    ok = (np.where(np.isin(J, want), W, 0).sum(1) / W.sum(1)) > 0.5
                    if above:
                        ok |= (p[:, 1] > above) & (abs(p[:, 0]) < 0.17)
                    idx = idx[ok[idx].all(1)]
                used = np.unique(idx)
                new = np.zeros(len(p), int)
                new[used] = np.arange(len(used))
                for list_, a in zip(V, [p, read(j, b, A['NORMAL']), uv, J, W]):
                    list_.append(a[used])
                I.append(new[idx] + base)
                base += len(used)
    p, n, u, J, W = [np.vstack(x) for x in V]
    parts[name] = {'p': put(p, 'f4'), 'n': put(n, 'f4'), 'u': put(u, 'f4'), 'j': put(J, 'u1'), 'w': put(W / W.sum(1, keepdims=True), 'f4'), 'i': put(np.vstack(I).ravel(), 'u4')}


def moves(path, names):
    j, b = load(path)
    out = {}
    for a in j['animations']:
        name = a['name'].split('|')[-1]
        if name in names:
            out[names[name]] = [{'n': j['nodes'][c['target']['node']].get('name'), 'w': c['target']['path'], 't': put(read(j, b, a['samplers'][c['sampler']]['input']), 'f4'), 'v': put(read(j, b, a['samplers'][c['sampler']]['output']).ravel(), 'f4')} for c in a['channels']]
    missing = set(names.values()) - set(out)
    if missing:
        raise SystemExit(f'{path} has no {missing}')
    return out


def picture(name, source, size):
    Image.open(source if '/' in source else find(source + '.png')).convert('RGB').resize((size, size), Image.LANCZOS).save(f'{OUT}pictures/{name}.webp', quality=84, method=6)


rigs, clips = {}, {}
LIBRARY = find('Unreal-Godot/UAL1_Standard.glb')
rigs['library'] = rig_of(LIBRARY)
clips['library'] = moves(LIBRARY, {'Idle_Loop': 'idle', 'Walk_Loop': 'walk', 'Jog_Fwd_Loop': 'jog', 'Sprint_Loop': 'run', 'Sitting_Idle_Loop': 'sit', 'Sitting_Talking_Loop': 'chat'})
ARMS = ('lowerarm', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb')
for g, Name, neck in (('m', 'Male', 1.40), ('f', 'Female', 1.34)):
    body = find(f'Godot - UE/{Name}.glb')
    rigs[g] = rig_of(body)
    part(g + '_head', body, lambda m, t: 'Body' in m, ('Head', 'neck'), neck)
    part(g + '_eyes', body, lambda m, t: t == 'MI_Eyes')
    part(g + '_brows', body, lambda m, t: 'Eyebrow' in m or 'Eyelash' in m)
    part(g + '_hair', body, lambda m, t: m.startswith('Hair'))
    part(g + '_arms', body, lambda m, t: 'Body' in m, ARMS)
    for o in ('Peasant', 'Ranger'):
        pieces = sorted(f for f in EVERY if f'/Modular Parts/{Name}_{o}_' in f and f.endswith('.gltf'))
        part(f'{g}_{o.lower()}', [f for f in pieces if 'Hood' not in f])
        if o == 'Ranger':
            part(g + '_hood', [f for f in pieces if 'Hood' in f])
    for r in ('Elf', 'Orc'):
        race, k = find(f'{r}_{Name}.glb'), f'{g}_{r.lower()}'
        part(k + '_head', race, lambda m, t: 'Body' in m, ('Head', 'neck'), neck)
        part(k + '_arms', race, lambda m, t: 'Body' in m, ARMS)
        part(k + '_eyes', race, lambda m, t: 'Eyes' in t)
        part(k + '_hair', race, lambda m, t: 'Hair' in t)
        for c in (1, 2, 3):
            picture(f'{k}{c}', f'T_{r}_{Name}_BaseColor_{c}', 1024)
    picture(g + '_skin1', f'T_Human_{Name}_BaseColor', 1024)
    picture(g + '_skin2', f'T_Regular_{Name}_Dark_BaseColor', 1024)
    picture(g + '_skin_n', f'T_Human_{Name}_Normal', 512)
for o in ('Peasant', 'Ranger'):
    for c in (1, 2, 3):
        picture(f'{o.lower()}{c}', f'T_{o}_BaseColor' if c == 1 else f'T_{o}_{c}_BaseColor', 1024)
    picture(o.lower() + '_n', f'T_{o}_Normal', 1024)
    picture(o.lower() + '_o', f'T_{o}_ORM', 512)
for name, source, size in (('m_hair', 'T_Hair_1_BaseColor', 512), ('f_hair', 'T_Hair_2_BaseColor', 512), ('wild_hair', 'T_FantasyHair_BaseColor_1', 512)):
    picture(name, source, size)
    # Hair becomes light grey, so any color can be laid over it.
    grey = np.asarray(Image.open(f'{OUT}pictures/{name}.webp').convert('L')).astype(float)
    middle = np.percentile(grey, 90 if name == 'wild_hair' else 50)
    grey = np.clip((grey / middle) ** (0.6 if name == 'wild_hair' else 1.3) * 205, 0, 255).astype('u1')
    Image.fromarray(grey).convert('RGB').save(f'{OUT}pictures/{name}.webp', quality=84, method=6)
# The colors of our own pieces, in the order of NOON in extras.mjs.
Image.fromarray(np.repeat(np.repeat(np.array([[[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in json.load(open('scripts/avatars/noon.json'))]], 'u1'), 32, 0), 32, 1)).save(OUT + 'pictures/noon.webp', lossless=True)

WEAPONS = ('Imp_Mace', 'Puglin_Stick', 'Hellwarden_Sword', 'Skeleton_Axe', 'Skeleton_Sword', 'Tidebreaker_Anchor')
for Name in ('Imp', 'Puglin', 'Lycan', 'Skeleton_A', 'Skeleton_B', 'Hellwarden', 'Tidebreaker'):
    path = find(f'GLB (Godot-Unreal)/{Name}.glb')
    rigs[Name.lower()] = rig_of(path)
    part(Name.lower() + '_body', path, lambda m, t: m not in WEAPONS)
for Name in ('Imp', 'Puglin', 'Lycan', 'Skeleton', 'Hellwarden', 'Tidebreaker'):
    def best(kind, c, strict=False):
        mine = [f for f in EVERY if f.rsplit('/', 1)[-1].startswith(f'T_{Name}_{kind}')]
        for end in (f'{kind}_{c}.png', f'{kind}.png') + (() if strict else (f'{kind}_1.png',)):
            hit = [f for f in mine if f.endswith(end)]
            if hit:
                return hit[0]
    low = Name.lower()
    picture(low + '_n', best('Normal', 1), 512)
    for c in (1, 2, 3):
        picture(f'{low}{c}', best('BaseColor', c), 1024)
        picture(f'{low}{c}_o', best('ORM', c), 256)
        # Some colors have no glow of their own.
        if best('Emissive', c, True):
            picture(f'{low}{c}_e', best('Emissive', c, True), 512)

for Name in ('George', 'Leela', 'Mike', 'Stan'):
    path, low = find(f'{Name}.gltf'), Name.lower()
    rigs[low] = rig_of(path)
    clips[low] = moves(path, {'Idle': 'idle', 'Walk': 'walk', 'Run': 'jog'})
    part(low + '_body', path)
    for c in (1, 2, 3, 4, 5):
        picture(f'{low}{c}', f'{Name}_Texture' if c == 1 else f'{Name}_{c - 1}_Texture', 1024)
# Eyes are tiny on screen.
for name, source in (('eye', 'T_Eye_Brown'), ('eye_elf', 'T_Eye_Green'), ('eye_orc', 'T_Eye_Orc')):
    hits = [f for f in EVERY if f.endswith(f'/{source}.png')]
    if hits:
        picture(name, min(hits, key=len), 128)
    else:
        # Only inside the model file.
        j, b = load(find('Elf_Male.glb' if 'Green' in source else 'Orc_Male.glb'))
        import io
        i = next(i for i in j['images'] if i.get('name', '').startswith(source))
        v = j['bufferViews'][i['bufferView']]
        Image.open(io.BytesIO(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB').resize((128, 128), Image.LANCZOS).save(f'{OUT}pictures/{name}.webp', quality=84)

json.dump({'rigs': rigs, 'parts': parts, 'clips': clips}, open(OUT + 'work.json', 'w'))
open(OUT + 'work.bin', 'wb').write(blob)
print(len(parts), 'parts,', len(rigs), 'skeletons,', len(os.listdir(OUT + 'pictures')), 'pictures')
