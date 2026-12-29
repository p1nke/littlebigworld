#!/usr/bin/env python3
"""Cut a small area out of an OpenStreetMap .osm.pbf file, in the same JSON shape that the Overpass API returns.

  python3 tools/extract.py city.osm.pbf 51.2794 12.3638 1600 demo/leipzig.json --name "Leipzig" --home 51.2794,12.3638

Keeps only what the app reads. Needs: pip install osmium. Output is OpenStreetMap data under the ODbL.
"""
import argparse, json, math, sys
import osmium

KEEP = {'highway', 'railway', 'name', 'ref', 'maxspeed', 'zone:maxspeed', 'maxspeed:type', 'source:maxspeed', 'zone:traffic', 'motorroad', 'foot', 'access', 'area', 'indoor',
        'sidewalk', 'sidewalk:left', 'sidewalk:right', 'sidewalk:both', 'crossing', 'crossing_ref', 'crossing:signals', 'crossing:markings', 'crossing:island', 'footway', 'path',
        'cycleway', 'tunnel', 'bridge', 'layer', 'leisure', 'amenity', 'shop', 'landuse', 'natural', 'waterway', 'water', 'place', 'type', 'sport',
        'isced:level', 'school', 'school:type', 'school:FR', 'grades', 'min_age', 'max_age', 'operator', 'preschool', 'after_school', 'nursery', 'access:conditional', 'surface', 'lit'}
LEISURE = {'playground', 'park', 'pitch', 'garden', 'nature_reserve', 'sports_centre', 'swimming_area', 'swimming_pool', 'bathing_place', 'beach_resort', 'recreation_ground', 'common', 'dog_park', 'schoolyard', 'track'}
AMENITY = {'school', 'kindergarten', 'childcare', 'library', 'ice_cream', 'community_centre', 'youth_centre', 'toilets', 'drinking_water', 'fountain', 'toy_library'}
SHOP = {'kiosk', 'convenience', 'supermarket', 'bakery', 'confectionery', 'toys', 'books'}
LANDUSE = {'grass', 'forest', 'recreation_ground', 'village_green', 'meadow', 'allotments', 'cemetery', 'construction', 'basin', 'reservoir', 'railway', 'quarry'}
NATURAL = {'wood', 'water', 'beach', 'grassland', 'heath', 'scrub', 'coastline', 'bay', 'wetland', 'cliff', 'shingle', 'sand'}
WATERWAY = {'river', 'canal', 'stream', 'riverbank', 'dock'}
RAIL = {'rail', 'light_rail', 'narrow_gauge', 'tram', 'level_crossing', 'crossing'}

def wanted(t):
    return ('highway' in t and t['highway'] not in ('proposed', 'construction', 'street_lamp', 'bus_stop')) or t.get('railway') in RAIL or t.get('leisure') in LEISURE \
        or t.get('amenity') in AMENITY or t.get('shop') in SHOP or t.get('landuse') in LANDUSE or t.get('natural') in NATURAL or t.get('waterway') in WATERWAY

def tags(o): return {k: v for k, v in ((x.k, x.v) for x in o.tags) if k in KEEP}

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
            if t and near(n.location.lat, n.location.lon) and wanted(t): ntag[n.id] = tags(n); loc[n.id] = (n.location.lat, n.location.lon); used.add(n.id)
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
    json.dump(out, open(o.out, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(o.out, 'nodes', len(used), 'ways', len(ways), 'relations', len(rel_hit), 'kB', len(json.dumps(out)) // 1024)

if __name__ == '__main__': main()
