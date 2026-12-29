#!/usr/bin/env python3
"""Cut a small area out of an OpenStreetMap .osm.pbf file, in the same JSON shape that the Overpass API returns.

  python3 tools/extract.py city.osm.pbf 51.2794 12.3638 1600 demo/leipzig.json --name "Leipzig" --home 51.2794,12.3638

Keeps only what the app reads, by the rules in src/data/keep.js. Needs Node and: pip install osmium. Output is OpenStreetMap data under the ODbL.
"""
import argparse, json, math, pathlib, re, subprocess
import osmium

ROOT = pathlib.Path(__file__).resolve().parent.parent
# One list for everybody: what the app downloads and what a sample place holds is the same thing.
LISTS = json.loads(re.search(r'export const LISTS = (\{.*?\n\});', (ROOT / 'src/data/keep.js').read_text('utf8'), re.S).group(1))
WANT = {k: set(v.split()) for k, v in LISTS['want'].items()}
TIDY = "import fs from 'node:fs'; const [lib, file] = process.argv.slice(1); const { tidy } = await import(lib); const d = JSON.parse(fs.readFileSync(file)); d.elements = tidy(d.elements); fs.writeFileSync(file, JSON.stringify(d)); console.log(file, d.elements.length, 'things,', Math.round(fs.statSync(file).size / 1024), 'kB');"

def wanted(t): return any(t.get(k) in v for k, v in WANT.items())
def tags(o): return {x.k: x.v for x in o.tags}

def main():
    a = argparse.ArgumentParser(); a.add_argument('pbf'); a.add_argument('lat', type=float); a.add_argument('lon', type=float); a.add_argument('radius', type=float); a.add_argument('out')
    a.add_argument('--name', default=''); a.add_argument('--home', default=''); a.add_argument('--date', default='')
    o = a.parse_args(); ky = 110574; kx = 111320 * math.cos(math.radians(o.lat)); R = o.radius
    near = lambda lat, lon, r=R: abs(lat - o.lat) * ky <= r and abs(lon - o.lon) * kx <= r
    rel_ways, rels = {}, []
    class Rel(osmium.SimpleHandler):
        def relation(s, r):
            t = {x.k: x.v for x in r.tags}
            if t.get('type') == 'multipolygon' and wanted(t): rels.append((r.id, tags(r), [(m.ref, m.role) for m in r.members if m.type == 'w']))
    Rel().apply_file(o.pbf)
    for i, (_, _, ms) in enumerate(rels):
        for ref, role in ms: rel_ways.setdefault(ref, []).append(i)
    ways, used, loc, ntag, rel_hit = {}, set(), {}, {}, set()
    class H(osmium.SimpleHandler):
        def node(s, n):
            t = {x.k: x.v for x in n.tags}
            if not t: return
            ntag[n.id] = t                   # crossings, lights and gates matter only on a road; the tidying drops the rest
            if wanted(t) and near(n.location.lat, n.location.lon): loc[n.id] = (n.location.lat, n.location.lon); used.add(n.id)
        def way(s, w):
            t = {x.k: x.v for x in w.tags}; part = w.id in rel_ways
            if not (wanted(t) or part): return
            try: pts = [(n.ref, n.lat, n.lon) for n in w.nodes]
            except osmium.InvalidLocationError: return
            if not any(near(p[1], p[2]) for p in pts): return
            ways[w.id] = {'type': 'way', 'id': w.id, 'nodes': [p[0] for p in pts], 'tags': tags(w)}
            for i, la, lo in pts: loc[i] = (la, lo); used.add(i)
            if part: rel_hit.update(rel_ways[w.id])
    H().apply_file(o.pbf, locations=True)
    el = []
    for i in sorted(used):
        e = {'type': 'node', 'id': i, 'lat': round(loc[i][0], 6), 'lon': round(loc[i][1], 6)}
        if ntag.get(i): e['tags'] = ntag[i]
        el.append(e)
    el += [ways[k] for k in sorted(ways)]
    for i in sorted(rel_hit):
        rid, t, ms = rels[i]; el.append({'type': 'relation', 'id': rid, 'tags': t, 'members': [{'type': 'way', 'ref': r, 'role': role} for r, role in ms]})
    home = [float(v) for v in o.home.split(',')] if o.home else [o.lat, o.lon]
    out = {'name': o.name, 'mapDate': o.date, 'centre': {'lat': o.lat, 'lon': o.lon}, 'radius': R, 'home': {'lat': home[0], 'lon': home[1]},
           'attribution': '© OpenStreetMap contributors, ODbL', 'elements': el}
    with open(o.out, 'w', encoding='utf8') as f: json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    subprocess.run(['node', '--input-type=module', '-e', TIDY, (ROOT / 'src/data/keep.js').as_uri(), o.out], check=True)

if __name__ == '__main__': main()
