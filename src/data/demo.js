// The sample places. They come with the app, so they work without any map service.
import { DataError, cancelled, isOffline } from './errors.js';
import { t } from '../i18n/index.js';

const DEMOS = [
  { id: 'leipzig-suedvorstadt', name: 'Leipzig, Südvorstadt', mapDate: 'about 2014', note: 'A school and a playground are within reach, but most other places lie across two busy roads.' },
  { id: 'leipzig-south', name: 'Markkleeberg near Leipzig', mapDate: 'about 2014', note: 'A quiet estate with a kindergarten, closed in by busy roads: the library is just out of reach.' },
  { id: 'leipzig-loessnig', name: 'Leipzig, Lößnig', mapDate: 'about 2014', note: 'A tiny world: a few streets between fast roads, with every playground on the other side.' },
  { id: 'utrecht', name: 'Utrecht', mapDate: '2015-10', note: 'A big world: slow streets almost everywhere, with schools, parks and playgrounds in it.' },
  { id: 'heidelberg', name: 'Heidelberg', mapDate: 'about 2017', note: 'A lively world where one school and two playgrounds are cut off by a busy road.' },
  { id: 'helsinki-kallio', name: 'Helsinki, Kallio', mapDate: '2022-03', note: 'A map with streets only: it shows how far a child can walk, but no playgrounds or schools.' },
];
// Another language may bring its own sentence as `data.demo.<id>`.
const noteOf = (d) => { const key = `data.demo.${d.id}`, said = t(key); return said === key ? d.note : said; };

export const listDemos = () => DEMOS.map((d) => ({ id: d.id, name: d.name, note: noteOf(d), mapDate: d.mapDate }));

export async function loadDemo(id, { signal } = {}) {
  if (!DEMOS.some((d) => d.id === id)) throw new RangeError(`no sample place called ${id}`);
  let res; try { res = await fetch(new URL(`../../demo/${id}.json`, import.meta.url), { signal }); } catch (e) {
    if (signal?.aborted) throw cancelled();
    throw new DataError(isOffline() ? 'offline' : 'blocked', `the sample place could not be loaded: ${e.message}`);
  }
  if (!res.ok) throw new DataError('blocked', `the sample place could not be loaded: ${res.status}`);
  return res.json();
}
