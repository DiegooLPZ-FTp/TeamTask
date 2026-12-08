// Servidor del frontend para desarrollo local sin Docker (npm run web).
//
// Sirve los archivos de ../../frontend y reenvía /api/* al backend, igual
// que Caddy en producción. Sólo para desarrollo: en producción el
// frontend lo sirve el servicio `web` de compose.yaml.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.WEB_PORT || 8080);
const API_URL = new URL(process.env.API_URL || 'http://127.0.0.1:3000');
const ROOT = path.resolve(__dirname, '../../frontend');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function proxyToApi(req, res) {
  const upstream = http.request(
    {
      hostname: API_URL.hostname,
      port: API_URL.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: API_URL.host }
    },
    (apiRes) => {
      res.writeHead(apiRes.statusCode, apiRes.headers);
      apiRes.pipe(res);
    }
  );

  upstream.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ message: 'El backend no está disponible.' }));
  });

  req.pipe(upstream);
}

function serveFile(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }

  if (pathname.endsWith('/')) pathname += 'index.html';

  // Evita salir de la carpeta del frontend (../) y no publica el Caddyfile.
  const file = path.resolve(ROOT, `.${pathname}`);
  if (!file.startsWith(ROOT + path.sep) || path.basename(file) === 'Caddyfile') {
    res.writeHead(404);
    return res.end('No encontrado');
  }

  fs.readFile(file, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end('No encontrado');
    }

    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    return res.end(content);
  });
}

http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/')) return proxyToApi(req, res);
    return serveFile(req, res);
  })
  .listen(PORT, () => {
    console.log(`Frontend en http://localhost:${PORT} (API en ${API_URL.origin})`);
  });
