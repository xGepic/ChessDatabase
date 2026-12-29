// Serves this folder for local viewing: npm start. The site itself needs no build and no Node; any static web server does.
import { exec } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';

const root = import.meta.dirname, port = 8050;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname), file = join(root, path.endsWith('/') ? path + 'index.html' : path);
    if (!file.startsWith(root + sep)) throw new Error('outside the folder');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. If the website already runs in another terminal, open http://localhost:${port}; otherwise close the program that holds the port.` : e.message);
  process.exit(1);
}).listen(port, '127.0.0.1', () => {
  console.log(`Chess Database website: http://localhost:${port}  (Ctrl+C stops it)`);
  if (process.platform === 'win32' && !process.env.CI) exec(`start http://localhost:${port}`);
});
