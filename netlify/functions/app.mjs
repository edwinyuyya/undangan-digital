// Menjalankan aplikasi Express yang sama di dalam Netlify Function.
// Express dijalankan di port lokal milik fungsi, lalu setiap request diteruskan ke sana.
// Dengan cara ini kode server tetap sama persis untuk hosting lain (VPS, Railway, dll).
// server.cjs dibuat saat build (npm run build:fn): seluruh server + dependensinya dalam satu file.
import app from '../build/server.cjs';

let base;
async function boot() {
  if (base) return base;
  await app.init();
  base = await new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${srv.address().port}`));
    srv.on('error', reject);
  });
  return base;
}

const HOP = ['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade', 'expect'];

export default async (req, context) => {
  const target = await boot();
  const url = new URL(req.url);
  const headers = new Headers(req.headers);
  HOP.forEach(h => headers.delete(h));
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  if (context && context.ip) headers.set('x-forwarded-for', context.ip);
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const res = await fetch(target + url.pathname + url.search, {
    method: req.method, headers, redirect: 'manual',
    body: hasBody ? await req.arrayBuffer() : undefined,
  });
  const out = new Headers(res.headers);
  ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive'].forEach(h => out.delete(h));
  return new Response(hasBody || req.method !== 'HEAD' ? await res.arrayBuffer() : null, { status: res.status, headers: out });
};

export const config = {
  path: ['/api/*', '/i/*', '/p/*', '/qr/*', '/healthz'],
  preferStatic: true,
};
