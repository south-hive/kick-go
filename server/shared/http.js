'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const web = path.resolve(__dirname, '../../web');

// Index public assets at startup. Requests only look up known files, never filesystem paths.
const files = Object.create(null);
function indexAssets(dir) {
  for (const item of fs.readdirSync(path.join(web, dir), { withFileTypes: true })) {
    if (!/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(item.name)) continue;
    const file = path.posix.join(dir, item.name);
    if (item.isDirectory()) {
      indexAssets(file);
    } else if (item.isFile() && (/\.(html|js|css|woff2|svg|png|mp3|webm|wasm|orb|json)$/.test(file) ||
               /(?:-LICENSE|music-credits)\.txt$/.test(file))) {
      files['/' + file] = file;
      if (item.name === 'index.html') files['/' + (dir ? dir + '/' : '')] = file;
    }
  }
}
indexAssets('');
const redirects = new Map(require('../../scripts/pages').legacyPages.map(name => ['/' + name + '.html', '/' + name + '/']));
for (const url of Object.keys(files)) {
  if (url.length > 1 && url.endsWith('/')) redirects.set(url.slice(0, -1), url);
}
const binaryTypes = { '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.orb': 'application/octet-stream', '.woff2': 'font/woff2', '.png': 'image/png' };
const types = { '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

function createHttpServer() {
  return http.createServer((req, res) => {
    let pathname, search;
    try { ({ pathname, search } = new URL(req.url, 'http://localhost')); } catch { res.writeHead(400); res.end(); return; }
    if (pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); return; }
    if (redirects.has(pathname)) { res.writeHead(302, { Location: redirects.get(pathname) + search }); res.end(); return; }
    const file = files[pathname];
    if (!file) { res.writeHead(404); res.end('Not found'); return; }
    fs.readFile(path.join(web, file), (err, data) => {
      if (err) { res.writeHead(500); res.end('Unable to load asset'); return; }
      res.writeHead(200, { 'Content-Type': binaryTypes[path.extname(file)] || types[path.extname(file)] + '; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); res.end(data);
    });
  });
}
module.exports = { createHttpServer };
