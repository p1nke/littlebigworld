#!/usr/bin/env node
// A small web server for trying the app on this computer or on a phone in the same Wi-Fi. Needs nothing but Node.
//
//   npm run serve                      this computer only, http://localhost:8080
//   npm run serve -- --phone           also reachable from a phone in the same Wi-Fi; prints the address to type
//   npm run serve -- --port 9000       another port
//   npm run serve -- dist/preview      another folder
import { createServer } from 'node:http';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.geojson': 'application/geo+json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

// → the file to send, or null. Never anything outside the folder, never hidden files such as .git.
function find(root, address) {
  let path;
  try { path = decodeURIComponent(new URL(address, 'http://x').pathname); } catch { return null; }
  if (path.includes('\0') || path.split(/[\\/]/).some((part) => part.startsWith('.') || part === 'node_modules')) return null;
  try {
    let file = join(root, path), info = statSync(file);
    if (info.isDirectory()) {
      if (!path.endsWith('/')) return { moved: path + '/' };          // so that relative links inside the page work
      file = join(file, 'index.html'); info = statSync(file);
    }
    const real = realpathSync(file);
    return info.isFile() && real.startsWith(realpathSync(root) + sep) ? { file: real, info } : null;
  } catch { return null; }
}

// Starts serving `root`. port 0 picks a free one. → { port, url, server, close() }
export function serve({ root, port = 8080, host = '127.0.0.1', onRequest } = {}) {
  const server = createServer((req, res) => {
    const got = req.method === 'GET' || req.method === 'HEAD' ? find(root, req.url) : null;
    onRequest?.(req, got);
    if (!got) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found\n'); return; }
    if (got.moved) { res.writeHead(301, { location: encodeURI(got.moved) }).end(); return; }
    // "no-cache" means: keep a copy, but always ask whether it is still the newest. So a changed file shows up at the next reload.
    const tag = `"${got.info.size.toString(36)}-${Math.round(got.info.mtimeMs).toString(36)}"`;
    const head = { 'cache-control': 'no-cache', etag: tag, 'content-type': TYPES[extname(got.file).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    res.writeHead(200, { ...head, 'content-length': got.info.size });
    if (req.method === 'HEAD') res.end(); else createReadStream(got.file).on('error', () => res.destroy()).pipe(res);
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => ok({ server, port: server.address().port, url: `http://localhost:${server.address().port}/`, close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }) }));
  });
}

async function main(args) {
  const value = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 && !!args.splice(i, 1); };
  const port = Number(value('--port') ?? process.env.PORT ?? 8080), phone = flag('--phone');
  const root = resolve(args[0] || fileURLToPath(new URL('..', import.meta.url)));
  let site;
  try { site = await serve({ root, port, host: phone ? '0.0.0.0' : '127.0.0.1' }); } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: npm run serve -- --port ${port + 1}` : e.message); process.exit(1);
  }
  console.log(`Serving ${root}\n\n  on this computer   ${site.url}`);
  if (phone) {
    const own = Object.values(networkInterfaces()).flat().filter((n) => n.family === 'IPv4' && !n.internal).map((n) => n.address);
    for (const a of own) console.log(`  on your phone      http://${a}:${site.port}/`);
    console.log(own.length ? '\nThe phone must be in the same Wi-Fi. Anyone in that Wi-Fi can open the page while this runs.\nInstalling, offline use and "where am I" need a secure (https) address, so they do not work this way.' : '\nNo network found that a phone could use.');
  }
  console.log('\nStop with Ctrl+C.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main(process.argv.slice(2));
