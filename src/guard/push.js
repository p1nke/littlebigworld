// A sealed message straight from one phone to another, with no server of ours in between.
//
// The parent's browser hands out a push address (standard Web Push). Whoever holds the pairing code can send
// messages to it; the push company in the middle sees that a message passes, but cannot read it.
// Standards: RFC 8291 (sealing), RFC 8188 (packing), RFC 8292 (showing who sends).
const te = new TextEncoder(), td = new TextDecoder(), subtle = globalThis.crypto.subtle;
export const toB64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

async function derive(salt, secret, info, bytes) {
  const key = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}
// { publicKey: Uint8Array(65), privateKey: base64url } ↔ a usable key
const jwk = (pub, d) => ({ kty: 'EC', crv: 'P-256', x: toB64(pub.slice(1, 33)), y: toB64(pub.slice(33, 65)), ...(d && { d }) });
const secretKey = (pub, d) => subtle.importKey('jwk', jwk(pub, d), P256, false, ['deriveBits']);
const openKey = (pub) => subtle.importKey('raw', pub, P256, false, []);

export async function newKeyPair() {
  const k = await subtle.generateKey(P256, true, ['deriveBits']);
  return { publicKey: new Uint8Array(await subtle.exportKey('raw', k.publicKey)), privateKey: (await subtle.exportKey('jwk', k.privateKey)).d };
}

async function contentKeys(ownPub, ownPriv, otherPub, receiverPub, senderPub, auth, salt) {
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: await openKey(otherPub) }, await secretKey(ownPub, ownPriv), 256));
  const ikm = await derive(auth, shared, join(te.encode('WebPush: info\0'), receiverPub, senderPub), 32);
  return { key: await derive(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce: await derive(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12) };
}

// Seals a text for one subscription { endpoint, keys: { p256dh, auth } }. `fixed` exists only for the standard's own test example.
export async function seal(text, subscription, fixed = {}) {
  const receiverPub = fromB64(subscription.keys.p256dh), auth = fromB64(subscription.keys.auth);
  const own = fixed.keyPair || (await newKeyPair()), salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const { key, nonce } = await contentKeys(own.publicKey, own.privateKey, receiverPub, receiverPub, own.publicKey, auth, salt);
  const body = join(te.encode(text), new Uint8Array([2]));     // 2 marks the last (only) record
  const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), body));
  return join(salt, new Uint8Array([0, 0, 16, 0, own.publicKey.length]), own.publicKey, sealed);   // record size 4096
}

// The browser does this for real messages; it is here to test the other half.
export async function open(packet, receiver, authB64) {
  const salt = packet.slice(0, 16), n = packet[20], senderPub = packet.slice(21, 21 + n), auth = fromB64(authB64);
  const { key, nonce } = await contentKeys(receiver.publicKey, receiver.privateKey, senderPub, receiver.publicKey, senderPub, auth, salt);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']), packet.slice(21 + n)));
  let end = plain.length - 1; while (end >= 0 && plain[end] === 0) end--;
  return td.decode(plain.slice(0, end));
}

// The signed note that tells the push company this sender is allowed to use this address (valid for at most a day).
export async function passFor(endpoint, sender, { contact = 'mailto:nobody@example.org', hours = 12, now = Date.now() } = {}) {
  const part = (o) => toB64(te.encode(JSON.stringify(o))), head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + Math.min(24, hours) * 3600, sub: contact });
  const key = await subtle.importKey('jwk', jwk(sender.publicKey, sender.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${head}.${toB64(new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head))))}, k=${toB64(sender.publicKey)}`;
}

// Everything needed to send one message. Works from an app; browsers are not allowed to call push addresses themselves.
export async function requestFor(text, pairing, { ttlSeconds = 3600, urgent = true, topic } = {}) {
  return {
    method: 'POST', url: pairing.subscription.endpoint, body: await seal(text, pairing.subscription),
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttlSeconds), Urgency: urgent ? 'high' : 'normal', ...(topic && { Topic: topic }), Authorization: await passFor(pairing.subscription.endpoint, pairing.sender) },
  };
}
