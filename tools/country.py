#!/usr/bin/env python3
"""Cut a country's OpenStreetMap file into the small files the website serves itself: maps/<code>/.

  python3 -I tools/country.py fi finland.osm.pbf --poly finland.poly --out maps [--register addresses.csv]

Makes:  index.json   which tiles exist, which address files exist, the date
        t/z-x-y.map  the streets of one tile, everything the app reads and nothing else
        a/<letters>  streets, house numbers and places whose name has a word that begins with these letters
What is kept of the map is decided by src/data/keep.js, for the outside services and for these files alike.
Needs Node and: pip install osmium shapely numpy. With osmium-tool installed it is several times faster. How it all fits: docs/COUNTRY-FILES.md.
Output is OpenStreetMap data under the ODbL.
"""
import argparse, collections, csv, gzip, json, math, pathlib, re, shutil, struct, subprocess, sys, tempfile, unicodedata
from array import array
import numpy as np, osmium, shapely
from shapely import wkb
from shapely.geometry import Polygon, box as shape_box
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
def plain_json(path, name): return json.loads(re.search(r'export const ' + name + r' = (\{.*?\n\});', (ROOT / path).read_text('utf8'), re.S).group(1))
LISTS, COUNTRIES = plain_json('src/data/keep.js', 'LISTS'), plain_json('src/data/countries.js', 'COUNTRIES')
WANT = {k: set(v.split()) for k, v in LISTS['want'].items()}
KEEP = set(LISTS['tags'].split()) | set(LISTS['schoolTags'].split())
TOP, DEEPEST, EDGE_DEPTH, FULL = 8, 14, 12, 60000     # tiles: the coarsest, the finest, the finest along a border, and how many points are too many
SHARD, LONGEST = 90000, 9                             # address files: how many characters are too many, and how long their names get
E6 = 1_000_000

def say(*a): print(*a, flush=True)
def wanted(t): return any(t.get(k) in v for k, v in WANT.items())
def slim(tags):
    out = {}
    for t in tags:
        if t.k in KEEP or re.fullmatch(r'name:[a-z]{2}', t.k): out[t.k] = t.v
    return out

PLAIN = str.maketrans({'đ': 'd', 'ð': 'd', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'ł': 'l', 'þ': 'th', 'ı': 'i'})
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.category(c).startswith('M')).translate(PLAIN)
def words(s): return [w for w in re.split(r'[\W_]+', fold(s)) if w]

# --------------------------------------------------------------------------------------------------------- reading the big file

def only(pbf, folder, name, *filters):
    """A smaller file with just these things, when osmium-tool is there. Without it, the big one."""
    if not shutil.which('osmium'): return pbf
    out = folder / f'{name}.osm.pbf'; subprocess.run(['osmium', 'tags-filter', '--overwrite', '-o', str(out), str(pbf), *filters], check=True); say(name, out.stat().st_size // E6, 'MB'); return str(out)

class Points:
    """Millions of points in little memory: numbers in order, and where they are."""
    def __init__(s): s.ids, s.lat, s.lon = array('q'), array('i'), array('i')
    def add(s, i, loc): s.ids.append(i); s.lat.append(round(loc.lat * E6)); s.lon.append(round(loc.lon * E6))
    def done(s):
        ids = np.frombuffer(s.ids, np.int64); order = np.argsort(ids, kind='stable')
        s.ids, s.lat, s.lon = ids[order], np.frombuffer(s.lat, np.int32)[order], np.frombuffer(s.lon, np.int32)[order]
    def at(s, ids):
        i = np.minimum(np.searchsorted(s.ids, ids), len(s.ids) - 1) if len(s.ids) else np.zeros(len(ids), int)
        return i, (s.ids[i] == ids if len(s.ids) else np.zeros(len(ids), bool))

class TagTable:
    def __init__(s): s.at, s.list = {}, []
    def add(s, t):
        k = json.dumps(t, sort_keys=True, ensure_ascii=False)
        if k not in s.at: s.at[k] = len(s.list); s.list.append(k)
        return s.at[k]
    def judged(s):
        """keep.js decides: what stays of each set of tags, and whether a line, an area or a point with them is wanted."""
        js = "import rl from 'node:readline'; const k = await import(process.argv[1]); for await (const l of rl.createInterface({ input: process.stdin })) { const t = JSON.parse(l); process.stdout.write(JSON.stringify([k.slimTags(t), k.wanted(t), k.uselessWay(t), !t.highway || k.AREA_STREET.test(t.highway)]) + '\\n'); }"
        out = subprocess.run(['node', '--input-type=module', '-e', js, (ROOT / 'src/data/keep.js').as_uri()], input='\n'.join(s.list) + '\n', capture_output=True, text=True, check=True).stdout
        return [json.loads(l) for l in out.splitlines()]

def read_map(pbf):
    tags, pts, node_tags, rels = TagTable(), Points(), {}, []
    way_id, way_tag, refs, starts = array('q'), array('i'), array('q'), array('q', [0])
    say('looking at big areas')
    for r in osmium.FileProcessor(pbf, osmium.osm.RELATION):
        if r.tags.get('type') == 'multipolygon' and wanted(r.tags): rels.append((r.id, tags.add(slim(r.tags)), [(m.ref, m.role) for m in r.members if m.type == 'w']))
    of_rel = {w for _, _, m in rels for w, _ in m}
    say('reading points and lines')
    for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY):
        if o.is_node():
            pts.add(o.id, o.location)
            if len(o.tags):
                t = slim(o.tags)
                if t: node_tags[o.id] = tags.add(t)
        elif o.id in of_rel or wanted(o.tags):
            way_id.append(o.id); way_tag.append(tags.add(slim(o.tags))); refs.extend([n.ref for n in o.nodes]); starts.append(len(refs))
    pts.done(); said = tags.judged()
    return dict(tags=tags, said=said, pts=pts, node_tags=node_tags, rels=[r for r in rels if said[r[1]][1] and said[r[1]][3]], way_id=np.array(way_id, np.int64), way_tag=np.array(way_tag, np.int32), refs=np.array(refs, np.int64), starts=np.array(starts, np.int64))

# ------------------------------------------------------------------------------------------------------------------- the tiles

def lon_of(x, z): return x / 2**z * 360 - 180
def lat_of(y, z): return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2**z))))
def tile_at(lat, lon, z): return int((lon + 180) / 360 * 2**z), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z)

def number(out, v):
    v = (v << 1) ^ (v >> 63)
    while v > 127: out.append(v & 127 | 128); v >>= 7
    out.append(v)

class Cutter:
    def __init__(s, m, area, out, places):
        s.m, s.area, s.out, s.files, s.bytes, s.biggest, s.places = m, area, out, 0, 0, 0, places
        pts, way_tag, said = m['pts'], m['way_tag'], m['said']
        in_rel = {w for _, _, mem in m['rels'] for w, _ in mem}
        good = np.array([said[t][1] and not said[t][2] for t in way_tag], bool) | np.isin(m['way_id'], np.fromiter(in_rel, np.int64, len(in_rel)))
        s.at, there = pts.at(m['refs']); n = np.diff(m['starts']); s.way_of = np.repeat(np.arange(len(n)), n)
        good &= np.bincount(s.way_of[~there], minlength=len(n)) == 0           # half a line is no line
        a = np.nonzero((s.way_of[:-1] == s.way_of[1:]) & good[s.way_of[:-1]])[0]
        s.seg = np.stack([s.way_of[a], np.minimum(pts.lat[s.at[a]], pts.lat[s.at[a + 1]]), np.minimum(pts.lon[s.at[a]], pts.lon[s.at[a + 1]]), np.maximum(pts.lat[s.at[a]], pts.lat[s.at[a + 1]]), np.maximum(pts.lon[s.at[a]], pts.lon[s.at[a + 1]])]).T
        lone = [(i, t) for i, t in m['node_tags'].items() if said[t][1]]; ids = np.array([i for i, _ in lone], np.int64); at, ok = pts.at(ids); s.lone = at[ok]
        s.rels_of = collections.defaultdict(list)
        for i, (_, _, mem) in enumerate(m['rels']):
            for w, _ in mem: s.rels_of[w].append(i)
        s.place_lat, s.place_lon = np.array([p['lat'] for p in places]), np.array([p['lon'] for p in places])
    def cut(s, z, x, y, seg, lone):
        """→ this tile as text: x = not ours, 0 = nothing there, 1 = a file, ( … ) = four smaller ones"""
        w, e, n, so = lon_of(x, z), lon_of(x + 1, z), lat_of(y, z), lat_of(y + 1, z); shape = shape_box(w, so, e, n)
        if not s.area.intersects(shape): return 'x'
        inside = shapely.contains(s.area, shape); b = [round(v * E6) for v in (so, w, n, e)]
        seg = seg[(seg[:, 1] <= b[2]) & (seg[:, 3] >= b[0]) & (seg[:, 2] <= b[3]) & (seg[:, 4] >= b[1])]
        la, lo = s.m['pts'].lat[lone], s.m['pts'].lon[lone]; lone = lone[(la <= b[2]) & (la >= b[0]) & (lo <= b[3]) & (lo >= b[1])]
        if inside and not len(seg) and not len(lone): return '0'
        if not inside and z >= EDGE_DEPTH: return 'x'
        ways = np.unique(seg[:, 0]); size = int((s.m['starts'][ways + 1] - s.m['starts'][ways]).sum()) + len(lone)
        if not inside or (size > FULL and z < DEEPEST):
            four = [s.cut(z + 1, 2 * x + i, 2 * y + j, seg, lone) for j in (0, 1) for i in (0, 1)]
            return four[0] if set(four) <= {'x'} or set(four) == {'0'} else '(' + ''.join(four) + ')'
        s.write(z, x, y, ways, lone, (so, w, n, e)); return '1'
    def write(s, z, x, y, ways, lone, b):
        m, pts, said = s.m, s.m['pts'], s.m['said']; order = np.argsort(m['way_id'][ways]); ways = ways[order]
        here = [s.at[m['starts'][w]:m['starts'][w + 1]] for w in ways]; used = np.unique(np.concatenate([*here, lone]).astype(np.int64)); table, tag_at = [], {}
        def tag(i):
            t = said[i][0] if i >= 0 else None
            if not t: return 0
            k = json.dumps(t, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
            if k not in tag_at: table.append(k); tag_at[k] = len(table)
            return tag_at[k]
        out = bytearray(); number(out, len(used))
        for column in (pts.ids[used], pts.lat[used], pts.lon[used]):
            for v in np.diff(column.astype(np.int64), prepend=0).tolist(): number(out, v)
        named = [(i, tag(m['node_tags'].get(int(p), -1))) for i, p in enumerate(pts.ids[used])]; named = [(i, t) for i, t in named if t]; number(out, len(named)); last = 0
        for i, t in named: number(out, i - last); number(out, t); last = i
        number(out, len(ways)); last = 0; rels = set()
        for w, at in zip(ways.tolist(), here):
            i = int(m['way_id'][w]); number(out, i - last); last = i; number(out, tag(int(m['way_tag'][w]))); number(out, len(at)); before = 0
            for p in np.searchsorted(used, at).tolist(): number(out, p - before); before = p
            rels.update(s.rels_of.get(i, ()))
        number(out, len(rels)); last = 0
        for r in sorted(rels, key=lambda r: m['rels'][r][0]):
            i, t, mem = m['rels'][r]; number(out, i - last); last = i; number(out, tag(t)); number(out, len(mem)); before = 0
            for w, role in mem: number(out, w - before); before = w; number(out, {'outer': 0, 'inner': 1}.get(role, 2))
        near = np.nonzero((s.place_lat >= b[0]) & (s.place_lat <= b[2]) & (s.place_lon >= b[1]) & (s.place_lon <= b[3]))[0] if len(s.places) else []
        head = json.dumps({'tags': '\0', 'places': [[s.places[i]['name'], s.places[i]['town'], round(s.places[i]['lat'], 4), round(s.places[i]['lon'], 4)] for i in near]}, ensure_ascii=False, separators=(',', ':')).replace('"\\u0000"', '[' + ','.join(table) + ']').encode()
        data = gzip.compress(struct.pack('<I', len(head)) + head + bytes(out), 9, mtime=0); (s.out / f'{z}-{x}-{y}.map').write_bytes(data); s.files += 1; s.bytes += len(data); s.biggest = max(s.biggest, len(data))

# ---------------------------------------------------------------------------------------------------------------- the addresses

def read_poly(path):
    outer, holes, ring, hole = [], [], None, False
    for line in pathlib.Path(path).read_text().splitlines()[1:]:
        v = line.split()
        if not v: continue
        if v[0] == 'END':
            if ring: (holes if hole else outer).append(Polygon(ring).buffer(0)); ring = None
            continue
        if ring is None: ring, hole = [], v[0].startswith('!'); continue
        ring.append((float(v[0]), float(v[1])))
    return unary_union(outer).difference(unary_union(holes)) if holes else unary_union(outer)

def other_names(t, name): return sorted({v for k, v in t.items() if re.fullmatch(r'name:(fi|sv|se|hr|it|sr|en)|alt_name|short_name|old_name|official_name', k) for v in v.split(';') if v and v != name and not re.search(r'[\u0370-\u1cff\u3000-\uffff]', v)})

RANK = {'city': 5, 'town': 4, 'suburb': 3, 'borough': 3, 'village': 3, 'quarter': 2, 'neighbourhood': 1, 'hamlet': 1}
def read_places(pbf):
    out = []
    for o in osmium.FileProcessor(pbf, osmium.osm.NODE):
        kind = o.tags.get('place') if len(o.tags) else None
        if kind in RANK and o.tags.get('name'):
            t = {x.k: x.v for x in o.tags}; people = re.sub(r'\D', '', t.get('population', '').split('.')[0])[:8]
            out.append(dict(name=t['name'], also=other_names(t, t['name']), rank=RANK[kind], people=int(people or 0), lat=o.location.lat, lon=o.location.lon, town=''))
    return out

def read_towns(pbf, level):
    shapes, names, make = [], [], osmium.geom.WKBFactory()
    for o in osmium.FileProcessor(pbf).with_areas(osmium.filter.KeyFilter('admin_level')):
        if o.is_area() and o.tags.get('boundary') == 'administrative' and o.tags.get('admin_level') == str(level) and o.tags.get('name'):
            try: shapes.append(wkb.loads(make.create_multipolygon(o), hex=True))
            except RuntimeError: continue
            t = {x.k: x.v for x in o.tags}; names.append((t['name'], other_names(t, t['name']), t.get('ref', '') or t.get('ref:kunta', '')))
    return shapes, names

def read_doors(pbf, m):
    """Every house number, and every named street even without one: (street, number, lat, lon)"""
    pts = m['pts']; out, extra = [], {}
    def door(t, lat, lon):
        street = t.get('addr:street') or t.get('addr:place'); n = t.get('addr:housenumber')
        if street and n:
            for one in re.split(r'[;,]', n)[:12]:
                if one.strip(): out.append((street.strip(), one.strip()[:10], lat, lon))
    for o in osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.KeyFilter('addr:housenumber')):
        if o.is_node(): door(o.tags, o.location.lat, o.location.lon)
        elif o.is_way():
            l = [n.location for n in o.nodes if n.location.valid()][:-1]
            if l: door(o.tags, sum(p.lat for p in l) / len(l), sum(p.lon for p in l) / len(l))
    for i, tag in enumerate(m['way_tag'].tolist()):
        t = m['said'][tag][0]
        if not t or 'highway' not in t or 'name' not in t: continue
        a, b = m['starts'][i], m['starts'][i + 1]; at, ok = pts.at(m['refs'][(a + b) // 2:(a + b) // 2 + 1])
        if ok[0]: out.append((t['name'], '', pts.lat[at[0]] / E6, pts.lon[at[0]] / E6))
        full = json.loads(m['tags'].list[tag]); also = other_names(full, t['name'])
        if also: extra.setdefault(t['name'], set()).update(also)
    return out, extra

def read_register(path):
    """An official list of addresses as CSV with a heading: columns are found by name, coordinates have to be degrees."""
    with open(path, newline='', encoding='utf-8-sig') as f:
        start = f.read(4096); f.seek(0); rows = csv.reader(f, delimiter=max(',;\t', key=start.count)); head = [h.strip().lower() for h in next(rows)]
        def col(*names): return next((i for n in names for i, h in enumerate(head) if h.startswith(n)), None)
        street, no, lat, lon = col('street', 'katu'), col('house_number', 'housenumber', 'number', 'talo'), col('lat'), col('lon', 'lng')
        if None in (street, no, lat, lon): sys.exit(f'The register has other columns than expected: {head}')
        for r in rows:
            try: la, lo = float(r[lat]), float(r[lon])
            except (ValueError, IndexError): continue
            if r[street].strip() and 30 < la < 75 and -30 < lo < 50: yield (r[street].strip(), r[no].strip()[:10], la, lo)

def number_key(n): m = re.match(r'(\d+)(.*)', n); return (int(m.group(1)), m.group(2)) if m else (10**9, n)

def write_addresses(doors, extra, places, shapes, names, out, dull, area):
    """Streets by town and by part of town. A name that comes up twice in one town, kilometres apart, is two streets."""
    dull = set(dull.split()); say(len(doors), 'doors and street pieces')
    lat, lon = np.array([d[2] for d in doors]), np.array([d[3] for d in doors]); town = np.full(len(doors), -1)
    spots = [p['lat'] for p in places], [p['lon'] for p in places]; place_town = np.full(len(places), -1)
    if shapes:
        tree = shapely.STRtree(shapes)
        for which, la, lo in ((town, lat, lon), (place_town, *map(np.array, spots))):
            for a in range(0, len(la), 200000): i, j = tree.query(shapely.points(lo[a:a + 200000], la[a:a + 200000]), predicate='within'); which[a + i] = j
    big = [i for i, p in enumerate(places) if p['rank'] >= 4]
    kx = math.cos(math.radians(float(lat.mean()))) if len(lat) else 1
    part_tree = shapely.STRtree(shapely.points(np.array(spots[1]) * kx, np.array(spots[0]))) if places else None
    big_tree = shapely.STRtree(shapely.points(np.array(spots[1])[big] * kx, np.array(spots[0])[big])) if big else None
    for i, p in enumerate(places): p['town'] = names[place_town[i]][0] if place_town[i] >= 0 else ''
    groups = collections.defaultdict(list)
    for i, d in enumerate(doors): groups[(int(town[i]), fold(d[0]))].append(i)
    entries, town_people = [], {names[place_town[i]][0]: p['people'] for i, p in enumerate(places) if place_town[i] >= 0 and p['name'] == names[place_town[i]][0]}
    for (tw, _), who in groups.items():
        # neighbours in a grid of about 1.5 km belong together
        cells = collections.defaultdict(list)
        for i in who: cells[(int(lat[i] * 74), int(lon[i] * kx * 74))].append(i)
        left = set(cells)
        while left:
            queue, mine = [left.pop()], []
            while queue:
                c = queue.pop(); mine += cells[c]
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        n = (c[0] + dy, c[1] + dx)
                        if n in left: left.remove(n); queue.append(n)
            name = collections.Counter(doors[i][0] for i in mine).most_common(1)[0][0]; nums = {}
            for i in mine:
                if doors[i][1] and re.search(r'\d', doors[i][1]): nums.setdefault(re.sub(r'\s+', '', doors[i][1].lower()), i)
            pick = [i for i in mine if not doors[i][1]] or mine; mid_lat, mid_lon = float(np.median(lat[pick])), float(np.median(lon[pick]))
            mid = min(pick, key=lambda i: (lat[i] - mid_lat)**2 + ((lon[i] - mid_lon) * kx)**2); la, lo = lat[mid], lon[mid]
            spot = shapely.points(lo * kx, la); near = int(part_tree.nearest(spot)) if part_tree else None
            part = places[near]['name'] if near is not None and shapely.distance(spot, part_tree.geometries[near]) < 0.03 else ''
            tname, tpeople = (names[tw][0], town_people.get(names[tw][0], 0)) if tw >= 0 else ('', 0)
            if tw < 0 and big_tree is not None: p = places[big[int(big_tree.nearest(spot))]]; tname, tpeople = p['name'], p['people']
            flat, py, px = [], 0, 0
            for n in sorted(nums, key=number_key): i = nums[n]; y, x = round((lat[i] - la) * 1e5), round((lon[i] - lo) * 1e5); flat += [int(n) if n.isdigit() else n, y - py, x - px]; py, px = y, x
            entries.append(['s', name, sorted(extra.get(name, ())), tname, part if part != tname else '', round(la, 5), round(lo, 5), len(str(tpeople)) if tpeople else 0, flat])
    towns_also = {n: a for n, a, _ in names}
    for i, p in enumerate(places): entries.append(['p', p['name'], p['also'], p['town'] if p['town'] != p['name'] else '', '', round(p['lat'], 5), round(p['lon'], 5), p['rank'] + len(str(p['people'])) if p['people'] else p['rank'], []])
    # each street in the file of every word somebody may search it by
    shards = collections.defaultdict(list); text = [json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in entries]
    for i, e in enumerate(entries):
        ws = {w for n in (e[1], *e[2]) for w in words(n)}; best = {w for w in ws if w not in dull and not w.isdigit() and len(w) > 1} or {w for w in ws if not w.isdigit()} or ws
        for w in best: shards[(w + '_' * LONGEST)[:LONGEST]].append(i)
    keys, total, biggest = [], 0, 0
    def put(prefix, inside):
        nonlocal total, biggest
        which = sorted({i for k in inside for i in shards[k]}); size = sum(len(text[i]) + 1 for i in which)
        if len(prefix) < 2 or (size > SHARD and len(prefix) < LONGEST and not prefix.endswith('_')):
            parts = collections.defaultdict(list)
            for k in inside: parts[k[:len(prefix) + 1]].append(k)
            for p in sorted(parts): put(p, parts[p])
            return
        data = gzip.compress(('[' + ',\n'.join(text[i] for i in which) + ']').encode(), 9, mtime=0); (out / (safe(prefix) + '.a')).write_bytes(data); keys.append(prefix); total += len(data); biggest = max(biggest, len(data))
    put('', sorted(shards)); used = {e[3] for e in entries}
    return keys, dict(streets=sum(e[0] == 's' for e in entries), numbers=sum(len(e[8]) // 3 for e in entries), places=len(places), files=len(keys), bytes=total, biggest=biggest), {n: a for n, a in towns_also.items() if a and n in used}

def safe(prefix): return ''.join(c if c in 'abcdefghijklmnopqrstuvwxyz0123456789_' else '-%x-' % ord(c) for c in prefix)

# ------------------------------------------------------------------------------------------------------------------ all together

def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('code', choices=sorted(COUNTRIES)); a.add_argument('pbf'); a.add_argument('--poly'); a.add_argument('--out', default='maps'); a.add_argument('--register'); a.add_argument('--credit', default='')
    o = a.parse_args(); land = COUNTRIES[o.code]; out = pathlib.Path(o.out) / o.code; shutil.rmtree(out, ignore_errors=True); (out / 't').mkdir(parents=True); (out / 'a').mkdir()
    head = osmium.io.Reader(o.pbf).header(); date = head.get('osmosis_replication_timestamp', '')[:10] or head.get('timestamp', '')[:10]
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp); keys = [f'nwr/{k}=' + ','.join(sorted(v)) for k, v in WANT.items()]
        streets = only(o.pbf, tmp, 'map', *keys); m = read_map(streets); say(len(m['pts'].ids), 'points,', len(m['way_id']), 'lines')
        if o.poly: area = read_poly(o.poly)
        else: b = land['box']; area = shape_box(b[1], b[0], b[3], b[2])      # only for trying things out: without the border, everything counts as ours
        shapely.prepare(area); places = read_places(only(o.pbf, tmp, 'places', 'n/place')); shapes, names = read_towns(only(o.pbf, tmp, 'towns', 'r/boundary=administrative'), land['town']); say(len(places), 'places,', len(names), 'towns')
        doors, extra = read_doors(only(o.pbf, tmp, 'doors', 'nw/addr:housenumber'), m)
        if o.register: before = len(doors); doors += read_register(o.register); say(len(doors) - before, 'addresses from the register')
        shards, about, also = write_addresses(doors, extra, places, shapes, names, out / 'a', land['dull'], area); del doors; say('addresses', about)
    c = Cutter(m, area, out / 't', places); w, s, e, n = area.bounds; x0, y0 = tile_at(n, w, TOP); x1, y1 = tile_at(s, e, TOP); tiles = {}
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            t = c.cut(TOP, x, y, c.seg, c.lone)
            if t != 'x': tiles[f'{x}-{y}'] = t
    (out / 'index.json').write_text(json.dumps(dict(date=date, credit=o.credit, top=TOP, tiles=tiles, shards=' '.join(shards), towns=also), ensure_ascii=False, separators=(',', ':')))
    report = dict(country=o.code, date=date, tiles=dict(files=c.files, bytes=c.bytes, biggest=c.biggest), addresses=about, index=(out / 'index.json').stat().st_size); (out / 'about.json').write_text(json.dumps(report, indent=1)); say(json.dumps(report))
    if not c.files or not about['streets']: sys.exit('Nothing came out. Something is wrong with the file.')

if __name__ == '__main__': main()
