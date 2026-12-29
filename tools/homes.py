#!/usr/bin/env python3
"""Take the homes out of an OpenStreetMap .osm.pbf file, as far as the map can tell a home from a shed.

  python3 -I tools/homes.py city.osm.pbf homes.json --name "Leipzig" --date "about 2014"

The map draws buildings, not families. This is how a building gets kept:

  1. SAYS SO   the tag names a home: building=house, apartments, residential, terrace, detached, houseboat, ...
  2. PLAIN     building=yes says nothing about its use. It is kept only if nothing speaks against it:
               - no tag for another use (shop, school, office, church, power, ...)
               - it does not stand in allotments, industry, retail, garages, railway land, a school yard, a sports ground, ...
               - where the map gives house numbers to nearly every sure home (90% or more), it must have one too
               - elsewhere it must have one, or cover 50 to 3000 square metres. Smaller ones are sheds and garages,
                 larger ones are halls
  3. Everything else (garage, shed, industrial, school, church, construction, ...) is left out.

Writes one JSON object with columns, one entry per home:
  lat, lon  centre of the building, degrees times 100000 (about a metre)
  m2        footprint
  doors     house numbers in the building (0 = the map gives none). A block of flats often has many in one building
  sure      1 = says so, 0 = plain
plus `box` (south, west, north, east: where the map ends) and `how` (what was kept and dropped, and why).

Needs: pip install osmium. The output is OpenStreetMap data under the ODbL.
"""
import argparse, collections, json, math
import osmium

SAYS_SO = {'house', 'apartments', 'residential', 'terrace', 'detached', 'semidetached_house', 'semi_detached', 'semi', 'bungalow', 'dormitory', 'farm', 'houseboat',
           'static_caravan', 'cabin', 'villa', 'flats', 'row_house', 'terraced_house', 'townhouse', 'maisonette', 'tenement', 'ger', 'stilt_house'}
OTHER_USE = ('amenity', 'shop', 'office', 'craft', 'industrial', 'leisure', 'tourism', 'man_made', 'power', 'railway', 'public_transport', 'aeroway', 'military', 'healthcare',
             'emergency', 'religion', 'telecom', 'abandoned', 'disused', 'ruins', 'demolished', 'razed')
NOT_HOME_LAND = {'allotments', 'industrial', 'commercial', 'retail', 'railway', 'garages', 'farmyard', 'military', 'port', 'harbour', 'quarry', 'landfill', 'cemetery',
                 'construction', 'brownfield', 'greenhouse_horticulture', 'depot', 'recreation_ground', 'plant_nursery', 'religious', 'education'}
NOT_HOME_GROUNDS = {'amenity': {'school', 'kindergarten', 'childcare', 'college', 'university', 'hospital', 'prison', 'parking', 'grave_yard', 'place_of_worship', 'fuel'},
                    'leisure': {'sports_centre', 'stadium', 'marina', 'park', 'pitch', 'playground', 'golf_course'},
                    'tourism': {'zoo', 'camp_site', 'caravan_site', 'theme_park', 'museum'},
                    'aeroway': {'aerodrome'}}
SMALL, LARGE, NUMBERED = 50, 3000, 0.9


def verdict(tags):
    """'sure' | 'plain' | None, from the building's own tags alone."""
    b = tags.get('building', 'no')
    if b in SAYS_SO:
        return 'sure'
    if b != 'yes':
        return None
    if tags.get('building:use', '').split(';')[0] == 'residential' or tags.get('residential'):
        return 'sure'
    return None if any(tags.get(k, 'no') != 'no' for k in OTHER_USE) else 'plain'


def not_home_ground(tags):
    if tags.get('landuse') in NOT_HOME_LAND:
        return tags['landuse']
    for k, vs in NOT_HOME_GROUNDS.items():
        if tags.get(k) in vs:
            return tags[k]
    return None


def numbers(text):
    """How many house numbers does '12', '12a,12b' or '3;5;7' stand for?"""
    return len([p for p in (text or '').replace(';', ',').split(',') if p.strip()])


class Rings:
    """Point-in-polygon for many shapes at once. Shapes are (outer rings, inner rings, label), points are (lat, lon)."""

    def __init__(self, shapes, size=0.002):
        self.size, self.cells, self.shapes = size, collections.defaultdict(list), shapes
        for i, (outer, _, _) in enumerate(shapes):
            for ring in outer:
                ys, xs = [p[0] for p in ring], [p[1] for p in ring]
                for a in range(int(min(ys) // size), int(max(ys) // size) + 1):
                    for b in range(int(min(xs) // size), int(max(xs) // size) + 1):
                        if not self.cells[a, b] or self.cells[a, b][-1] != i:
                            self.cells[a, b].append(i)

    def at(self, lat, lon):
        for i in self.cells.get((int(lat // self.size), int(lon // self.size)), ()):
            outer, inner, label = self.shapes[i]
            if any(inside(lat, lon, r) for r in outer) and not any(inside(lat, lon, r) for r in inner):
                yield i, label


def inside(y, x, ring):
    hit = False
    for (y1, x1), (y2, x2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def measure(ring):
    """(square metres, centre lat, centre lon) of a closed ring."""
    la0, lo0 = ring[0]
    kx, ky = 111320 * math.cos(math.radians(la0)), 110574
    a = cx = cy = 0
    for (y1, x1), (y2, x2) in zip(ring, ring[1:]):
        X1, Y1, X2, Y2 = (x1 - lo0) * kx, (y1 - la0) * ky, (x2 - lo0) * kx, (y2 - la0) * ky
        c = X1 * Y2 - X2 * Y1
        a += c
        cx += (X1 + X2) * c
        cy += (Y1 + Y2) * c
    if abs(a) < 1e-6:
        return 0, sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    return abs(a) / 2, la0 + cy / (3 * a) / ky, lo0 + cx / (3 * a) / kx


class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.buildings, self.grounds, self.numbers, self.edge = [], [], [], [90, 180, -90, -180]

    def node(self, n):
        la, lo, e = n.location.lat, n.location.lon, self.edge
        e[0], e[1], e[2], e[3] = min(e[0], la), min(e[1], lo), max(e[2], la), max(e[3], lo)
        if 'addr:housenumber' in n.tags:
            self.numbers.append((la, lo, numbers(n.tags['addr:housenumber'])))

    def area(self, a):          # closed ways and multipolygons alike
        t = {x.k: x.v for x in a.tags}
        building, ground = t.get('building', 'no') != 'no', not_home_ground(t)
        if not building and not ground:
            return
        outer = [[(n.lat, n.lon) for n in r] for r in a.outer_rings()]
        inner = [[(n.lat, n.lon) for n in i] for r in a.outer_rings() for i in a.inner_rings(r)]
        if not outer:
            return
        if building:
            self.buildings.append((t, outer, inner))
        else:
            self.grounds.append((outer, inner, ground))


def header_box(path):
    r = osmium.io.Reader(path)
    b = r.header().box()
    r.close()
    return [b.bottom_left.lat, b.bottom_left.lon, b.top_right.lat, b.top_right.lon] if b.valid() else None


def pick(buildings, grounds, points):
    """Applies the three rules. Returns (homes, how)."""
    land, dropped, kept, found = Rings(grounds), collections.Counter(), collections.Counter(), []
    doors = [numbers(t.get('addr:housenumber')) for t, _, _ in buildings]
    own = Rings([(o, i, None) for _, o, i in buildings], 0.0005)
    for la, lo, n in points:
        for i, _ in own.at(la, lo):
            doors[i] += n
    votes = [verdict(t) for t, _, _ in buildings]
    sure = [i for i, v in enumerate(votes) if v == 'sure']
    share = sum(doors[i] > 0 for i in sure) / len(sure) if sure else 0
    must_have_number = share >= NUMBERED
    for i, (t, outer, inner) in enumerate(buildings):
        v = votes[i]
        if not v:
            dropped['other building: ' + t['building'] if t['building'] != 'yes' else 'plain, but tagged for another use'] += 1
            continue
        shape = max(((*measure(r), r) for r in outer), key=lambda s: s[0])
        m2, la, lo = sum(measure(r)[0] for r in outer) - sum(measure(r)[0] for r in inner), shape[1], shape[2]
        on = next((g for _, g in land.at(la, lo)), None)
        if v == 'sure' and on == 'allotments' and not doors[i]:
            dropped['says house, but stands in allotments without a number'] += 1
        elif v == 'plain' and on and not (on == 'farmyard' and doors[i]):
            dropped['plain, stands on: ' + on] += 1
        elif v == 'plain' and must_have_number and not doors[i]:
            dropped['plain, no house number where homes have them'] += 1
        elif v == 'plain' and not doors[i] and m2 < SMALL:
            dropped[f'plain, under {SMALL} m2'] += 1
        elif v == 'plain' and not doors[i] and m2 > LARGE:
            dropped[f'plain, over {LARGE} m2'] += 1
        else:
            kept[t['building'] if v == 'sure' else 'yes'] += 1
            found.append((la, lo, m2, doors[i], 1 if v == 'sure' else 0))
    how = {'buildings': len(buildings), 'homes': len(found), 'saysSo': sum(h[4] for h in found), 'plain': sum(1 - h[4] for h in found), 'doors': sum(h[3] for h in found),
           'sureHomesWithNumber': round(share, 3), 'plainNeedsNumber': must_have_number, 'kept': dict(kept.most_common()), 'dropped': dict(dropped.most_common(40))}
    return found, how


def main():
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('pbf')
    a.add_argument('out')
    a.add_argument('--name', default='')
    a.add_argument('--date', default='', help='what is known about the age of the map')
    o = a.parse_args()
    r = Reader()
    r.apply_file(o.pbf, locations=True)
    found, how = pick(r.buildings, r.grounds, r.numbers)
    found.sort()
    out = {'name': o.name, 'mapDate': o.date, 'box': [round(v, 6) for v in header_box(o.pbf) or r.edge], 'attribution': '© OpenStreetMap contributors, ODbL', 'how': how,
           'lat': [round(h[0] * 1e5) for h in found], 'lon': [round(h[1] * 1e5) for h in found], 'm2': [round(h[2]) for h in found], 'doors': [h[3] for h in found], 'sure': [h[4] for h in found]}
    with open(o.out, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(how, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
