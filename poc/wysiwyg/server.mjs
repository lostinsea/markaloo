import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const imports = Object.fromEntries([
  ['marked', 'lib/marked.esm.js'],
  ...['orderedmap', 'prosemirror-commands', 'prosemirror-model', 'prosemirror-schema-list',
    'prosemirror-state', 'prosemirror-transform', 'prosemirror-view'].map(name => [name, 'dist/index.js']),
].map(([name, path]) => [name, `/node_modules/${name}/${path}`]));

const files = new Map([
  ...['editor.mjs', 'source.mjs', 'commands.mjs'].map(file => [`/${file}`, 'text/javascript']),
  ...Object.values(imports).map(url => [url, 'text/javascript']),
  ['/editor.css', 'text/css'],
]);
const local = path => new URL(`.${path}`, import.meta.url);
const html = await readFile(local('/index.html'), 'utf8');
const port = Number(process.argv[2] ?? 4173);
const address = '127.0.0.1';

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' || req.headers.host !== `${address}:${server.address().port}`) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.url === '/') {
    const nonce = randomBytes(16).toString('base64');
    const map = `<script type="importmap" nonce="${nonce}">${JSON.stringify({ imports })}</script>`;
    res.setHeader('Content-Security-Policy',
      `default-src 'none'; script-src 'self' 'nonce-${nonce}'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html.replace('<!-- IMPORT_MAP -->', map));
    return;
  }
  const mime = files.get(req.url);
  if (!mime) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const data = await readFile(local(req.url));
    res.writeHead(200, { 'Content-Type': `${mime}; charset=utf-8` }).end(data);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Run npm ci in the POC directory before starting.');
  }
});

server.listen(port, address, () => console.log(`http://${address}:${server.address().port}`));
