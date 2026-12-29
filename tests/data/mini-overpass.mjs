// A tiny stand-in for an Overpass server: understands just the kind of question we ask, as the language guide describes it.
// It throws on anything else, so a missing bracket or an unknown word fails the test. It is not the real thing.
export function answer(query, world) {
  const settings = query.match(/^\[out:json\]\[timeout:\d+\]\[maxsize:\d+\];/); if (!settings) throw new Error('settings');
  let rest = query.slice(settings[0].length), printed = null; const sets = {}, id = (e) => e.type + e.id;
  const eat = (re) => { const m = rest.match(re); if (m) rest = rest.slice(m[0].length); return m; };
  const nodes = new Map(world.filter((e) => e.type === 'node').map((n) => [n.id, n]));
  const inBox = (n, b) => !!n && n.lat >= b[0] && n.lon >= b[1] && n.lat <= b[2] && n.lon <= b[3];
  const touches = (e, b) => (e.type === 'node' ? inBox(e, b) : e.type === 'way' ? e.nodes.some((n) => inBox(nodes.get(n), b)) : e.members.some((m) => world.some((w) => w.type === m.type && w.id === m.ref && touches(w, b))));
  const statement = () => {
    let m = eat(/^\.(\w+);/); if (m) return sets[m[1]];
    m = eat(/^(nwr|node|way|rel)/); if (!m) throw new Error('unexpected: ' + rest.slice(0, 40));
    const kinds = { nwr: ['node', 'way', 'relation'], rel: ['relation'] }[m[1]] || [m[1]], tests = [];
    for (;;) {
      if ((m = eat(/^\[(\w+)~"([^"]*)"\]/))) { const [, k, re] = m; tests.push((e) => e.tags?.[k] !== undefined && new RegExp(re).test(e.tags[k])); }
      else if ((m = eat(/^\[(\w+)=(\w+)\]/))) { const [, k, v] = m; tests.push((e) => e.tags?.[k] === v); }
      else if ((m = eat(/^\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/))) { const b = m.slice(1).map(Number); if (b[0] >= b[2] || b[1] >= b[3]) throw new Error('box'); tests.push((e) => touches(e, b)); }
      else if ((m = eat(/^\((w|r)\.(\w+)\)/))) { const of = sets[m[2]], refs = new Set(m[1] === 'w' ? of.filter((e) => e.type === 'way').flatMap((w) => w.nodes) : of.filter((e) => e.type === 'relation').flatMap((r) => r.members.filter((x) => x.type === 'way').map((x) => x.ref))); tests.push((e) => refs.has(e.id)); }
      else break;
    }
    if (!eat(/^;/)) throw new Error('missing ; before ' + rest.slice(0, 40));
    return world.filter((e) => kinds.includes(e.type) && tests.every((f) => f(e)));
  };
  while (rest) {
    if (eat(/^out body qt;/)) { printed = sets._; continue; }
    if (!eat(/^\(/)) throw new Error('unexpected: ' + rest.slice(0, 40));
    const all = new Map(); while (!rest.startsWith(')')) { if (!rest) throw new Error('open bracket'); for (const e of statement()) all.set(id(e), e); }
    const m = eat(/^\)(?:->\.(\w+))?;/); if (!m) throw new Error('unexpected: ' + rest.slice(0, 40)); sets[m[1] || '_'] = [...all.values()];
  }
  return { version: 0.6, osm3s: { timestamp_osm_base: '2026-12-20T10:00:00Z' }, elements: printed };
}
