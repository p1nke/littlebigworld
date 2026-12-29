import test from 'node:test';
import assert from 'node:assert/strict';
import { createMonitor, distanceOut } from '../../src/guard/monitor.js';

// A world 400 m wide and 200 m deep. The fast road runs along y = 0, the child belongs below it.
const area = { rings: [[[-200, -200], [200, -200], [200, 0], [-200, 0]]], contains: (x, y) => x > -200 && x < 200 && y > -200 && y < 0 };
const start = () => createMonitor(area);
// feeds one position every `every` seconds; `at(t)` gives { x, y, accuracy }
const run = (m, from, to, at, every = 15) => { const out = []; for (let t = from; t <= to; t += every) out.push({ t, ...m.feed({ accuracy: 10, ...at(t), time: t }) }); return out; };
const events = (list) => list.filter((a) => a.event).map((a) => a.event);
const middle = () => ({ x: 0, y: -100 }), own = () => ({ x: 0, y: -7 }), far = () => ({ x: 0, y: 60 });

test('distance to the edge has the right sign and size, also far away', () => {
  const d = distanceOut(area);
  for (const [x, y, want] of [[0, -100, -100], [0, -7, -7], [0, 20, 20], [230, -100, 30], [0, 140, 140]]) assert.ok(Math.abs(d(x, y) - want) < 3, `${x},${y}: ${d(x, y)} instead of ${want}`);
  assert.ok(d(0, 2000) > 500);
});

test('well inside is inside, on the own pavement is edge, and neither ever alarms', () => {
  const m = start();
  assert.equal(run(m, 0, 600, middle).at(-1).state, 'inside');
  const list = run(m, 615, 8000, own); assert.equal(list.at(-1).state, 'edge'); assert.deepEqual(events(list), []);
});

test('walking away over the road: one alarm, not at once, and `since` says when', () => {
  const m = start(); run(m, 0, 600, own);
  const list = run(m, 615, 1500, (t) => ({ x: 0, y: Math.min(200, -7 + 1.2 * (t - 600)) })); assert.deepEqual(events(list), ['left']);
  const alarm = list.find((a) => a.event); assert.ok(alarm.t - 600 >= 45 && alarm.t - 600 <= 240, `alarm after ${alarm.t - 600} s`);
  assert.equal(list.at(-1).state, 'outside'); assert.equal(list.at(-1).since, alarm.t);
});

test('coming home ends the alarm, but only after a minute inside', () => {
  const m = start(); run(m, 0, 300, middle); assert.deepEqual(events(run(m, 315, 900, far)), ['left']);
  assert.equal(m.feed({ x: 0, y: -100, accuracy: 10, time: 915 }).state, 'outside');
  assert.equal(m.feed({ x: 0, y: 60, accuracy: 10, time: 930 }).state, 'outside');
  const list = run(m, 945, 1200, middle); assert.deepEqual(events(list), ['back']); assert.equal(list.find((a) => a.event).t, 1005); assert.equal(list.at(-1).state, 'inside');
});

test('one wild jump never raises the alarm, at any interval', () => {
  for (const every of [5, 15, 60, 180]) for (const size of [60, 5000]) { const m = start(); run(m, 0, 1800, middle, every); assert.equal(m.feed({ x: 0, y: size, accuracy: 5, time: 1800 + every }).event, undefined); assert.deepEqual(events(run(m, 1800 + 2 * every, 5000, middle, every)), []); }
});

test('the vaguer the position, the later the alarm; too vague is no position at all', () => {
  const wait = (accuracy) => { const m = start(); run(m, 0, 300, middle); return run(m, 315, 4000, () => ({ x: 0, y: 25, accuracy })).find((a) => a.event)?.t ?? Infinity; };
  assert.ok(wait(5) < wait(25), `${wait(5)} and ${wait(25)}`);
  const m = start(); run(m, 0, 300, middle); const list = run(m, 315, 1200, () => ({ x: 0, y: 500, accuracy: 200 }));
  assert.deepEqual(events(list), ['lost']); assert.equal(list.at(-1).state, 'lost');
});

test('phone off: it says it does not know, once, and says when it has the child again', () => {
  const m = start(); assert.equal(m.at(0).state, 'lost'); run(m, 15, 300, middle);
  assert.equal(m.at(600).state, 'inside'); const gone = m.at(900); assert.equal(gone.event, 'lost'); assert.equal(gone.state, 'lost'); assert.equal(gone.since, 900);
  assert.equal(m.at(4000).event, undefined); assert.equal(m.at(4000).since, 900);
  const again = m.feed({ x: 0, y: -100, accuracy: 10, time: 4100 }); assert.equal(again.event, 'found'); assert.equal(again.state, 'inside');
});

test('a silence nobody asked about is still reported, and does not end an alarm', () => {
  const m = start(); run(m, 0, 300, middle); run(m, 315, 900, far);
  const back = m.feed({ x: 0, y: 80, accuracy: 10, time: 5000 }); assert.equal(back.event, 'found'); assert.equal(back.state, 'outside');
});

test('left while the phone was off: the alarm still comes', () => {
  const m = start(); run(m, 0, 300, middle); m.at(1000);
  assert.deepEqual(events(run(m, 2000, 2600, far)), ['found', 'left']);
});

test('late, repeated, broken and empty positions change nothing', () => {
  const m = start(); run(m, 0, 600, middle); const before = m.at(601);
  for (const p of [{ x: 0, y: 500, accuracy: 5, time: 300 }, { x: 0, y: 500, accuracy: 5, time: 600 }, { x: 0, y: 500, accuracy: 5, time: NaN }, { x: NaN, y: 0, accuracy: 5, time: 602 }, { time: 603 }, undefined]) assert.deepEqual(m.feed(p), before);
  // the same wrong position delivered fifty times is one position
  const n = start(); run(n, 0, 600, middle); for (let i = 0; i < 50; i++) n.feed({ x: 0, y: 90, accuracy: 5, time: 615 }); assert.equal(n.at(616).state === 'outside', false);
});

test('a position that arrives after a newer check still counts', () => {
  const m = start(); run(m, 0, 300, middle); m.at(330); assert.equal(m.feed({ x: 0, y: -7, accuracy: 10, time: 320 }).state, 'edge');
});

test('no accuracy given: treated as vague, still works', () => {
  const m = start(); run(m, 0, 300, middle); assert.deepEqual(events(run(m, 315, 1500, () => ({ x: 0, y: 150, accuracy: undefined }))), ['left']);
});

test('a phone left behind is not called outside, but the monitor says how long it has not moved', () => {
  const m = start(); const list = run(m, 0, 7200, (t) => ({ x: 5 * Math.sin(t / 50), y: -60 + 5 * Math.cos(t / 70) })); assert.deepEqual(events(list), []); assert.ok(list.at(-1).still >= 7100);
  assert.equal(m.feed({ x: 60, y: -60, accuracy: 10, time: 7215 }).still, 0);
});
