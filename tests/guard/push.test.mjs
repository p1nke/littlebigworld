import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, open, toB64, fromB64, newKeyPair, requestFor } from '../../src/guard/push.js';

test('matches the worked example in the Web Push standard (RFC 8291, section 5), byte for byte', async () => {
  const receiver = { publicKey: fromB64('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'), privateKey: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94' };
  const sender = { publicKey: fromB64('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
  const auth = 'BTBZMqHH6r4Tts7J_aSIgg', salt = fromB64('DGv6ra1nlYgDCS1FRnbzlw');
  const packet = await seal('When I grow up, I want to be a watermelon', { endpoint: 'https://push.example.net/push/x', keys: { p256dh: toB64(receiver.publicKey), auth } }, { keyPair: sender, salt });
  assert.equal(toB64(packet), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  assert.equal(await open(packet, receiver, auth), 'When I grow up, I want to be a watermelon');
});

test('a sealed message opens only for the right parent and never twice the same', async () => {
  const parent = await newKeyPair(), stranger = await newKeyPair(), auth = toB64(crypto.getRandomValues(new Uint8Array(16)));
  const sub = { endpoint: 'https://push.example.net/push/abc', keys: { p256dh: toB64(parent.publicKey), auth } }, text = JSON.stringify({ kind: 'left', at: '14:05' });
  const a = await seal(text, sub), b = await seal(text, sub);
  assert.equal(await open(a, parent, auth), text);
  assert.notEqual(toB64(a), toB64(b));
  await assert.rejects(open(a, stranger, auth));
  const broken = a.slice(); broken[broken.length - 1] ^= 1; await assert.rejects(open(broken, parent, auth));
});

test('the request names the right push company, expires within a day and shows nothing readable', async () => {
  const parent = await newKeyPair(), sender = await newKeyPair(), endpoint = 'https://fcm.googleapis.com/wp/some-token';
  const r = await requestFor('left:51.27937,12.36377', { subscription: { endpoint, keys: { p256dh: toB64(parent.publicKey), auth: toB64(new Uint8Array(16)) } }, sender });
  const [, token, key] = r.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/), [h, p, s] = token.split('.');
  const claims = JSON.parse(new TextDecoder().decode(fromB64(p)));
  assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.ok(claims.exp * 1000 - Date.now() <= 24 * 3600e3 && claims.exp * 1000 > Date.now());
  const pub = await crypto.subtle.importKey('raw', fromB64(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64(s), new TextEncoder().encode(`${h}.${p}`)));
  assert.ok(!new TextDecoder('latin1').decode(r.body).includes('51.27937') && !JSON.stringify(r.headers).includes('51.27937'));
});
