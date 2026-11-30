// Zero-dependency local preview server that behaves like GitHub Pages for this site:
// folders serve index.html, unknown paths get 404.html with status 404.
// Usage: node scripts/serve.mjs [port]      (default 8000)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};

async function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^([/\\])+/, '');
  let file = join(ROOT, clean);
  if (!file.startsWith(ROOT)) return null;
  if (file.split(sep).some((part) => part === '.git' || part === 'node_modules')) return null;
  try {
    const info = await stat(file);
    if (info.isDirectory()) {
      if (!urlPath.endsWith('/')) return { redirect: urlPath + '/' };
      file = join(file, 'index.html');
      await stat(file);
    }
    return { file };
  } catch { return null; }
}

export function startServer(port = 8000) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const found = await resolveFile(url.pathname);
    if (found && found.redirect) { res.writeHead(301, { Location: found.redirect + url.search }); res.end(); return; }
    const file = found ? found.file : join(ROOT, '404.html');
    const body = await readFile(file);
    res.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8000;
  startServer(port).then(() => {
    console.log(`Portfolio preview: http://localhost:${port}/`);
    for (const t of ['thoughtful', 'modern', 'creative', 'classic']) console.log(`  ${t.padEnd(10)} http://localhost:${port}/?theme=${t}`);
    console.log('Press Ctrl+C to stop.');
  });
}
