const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const store = require('./lib/store');

function error(status, message) { throw Object.assign(new Error(message), { status }); }
async function input(req, allowEmpty = false, limit = 65536) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) error(413, '入力が長すぎます。');
    chunks.push(chunk);
  }
  if (allowEmpty && size === 0) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  error(400, 'JSONオブジェクトを指定してください。');
}
async function api(req, url, searchParams) {
  if (req.method === 'GET') {
    if (url === '/api/report') return store.report(searchParams.get('range') ?? 'week');
    if (url === '/api/state') return store.state();
    if (url === '/api/export') return store.exportData();
    if (url === '/api/wallet') return store.wallet();
    if (url === '/api/gacha/history') return store.gachaHistory();
    if (url === '/api/habits') return store.habits();
    if (url === '/api/capsules') return store.capsules();
    if (url === '/api/support-requests') return store.supportRequests();
  }
  if (req.method === 'POST') {
    if (url === '/api/import') return store.importData(await input(req, false, 2 * 1024 * 1024));
    if (url === '/api/gacha/spin') return store.spin();
    if (url === '/api/habits') return store.createHabit(await input(req));
    if (url === '/api/capsules') return store.createCapsule(await input(req));
    if (url === '/api/support-requests') return store.createSupportRequest(await input(req));
    const respond = url.match(/^\/api\/support-requests\/([^/]+)\/respond$/);
    if (respond) return store.respondSupportRequest(respond[1], await input(req));
    if (url === '/api/demo/reset') return store.reset();
    if (url === '/api/demo/advance') return store.advance((await input(req)).days);
    const check = url.match(/^\/api\/habits\/([^/]+)\/checkin$/);
    const archive = url.match(/^\/api\/habits\/([^/]+)\/(archive|unarchive)$/);
    const move = url.match(/^\/api\/habits\/([^/]+)\/move$/);
    if (archive) return store.setHabitArchived(archive[1], archive[2] === 'archive');
    if (move) return store.moveHabit(move[1], (await input(req)).direction);
    const freeze = url.match(/^\/api\/habits\/([^/]+)\/freeze$/);
    const open = url.match(/^\/api\/capsules\/([^/]+)\/open$/);
    const advance = url.match(/^\/api\/habits\/([^/]+)\/advance-checkin$/);
    const hint = url.match(/^\/api\/capsules\/([^/]+)\/hint$/);
    if (advance) return store.advanceCheckin(advance[1]);
    if (hint) return store.useHint(hint[1]);
    if (check) return store.checkin(check[1]);
    if (freeze) return store.applyFreeze(freeze[1], (await input(req, true)).periodKey);
    if (open) return store.openCapsule(open[1]);
  }
  error(404, 'APIが見つかりません。');
}
const files = new Map([['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']], ['/style.css', ['style.css', 'text/css']]]);
http.createServer(async (req, res) => {
  try {
    const { pathname: url, searchParams } = new URL(req.url, 'http://localhost');
    if (url.startsWith('/api/')) {
      const result = await api(req, url, searchParams);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(result));
    }
    if (req.method !== 'GET' || !files.has(url)) error(404, 'ページが見つかりません。');
    const [name, type] = files.get(url);
    const data = await readFile(path.join(__dirname, 'public', name));
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    res.end(data);
  } catch (err) {
    res.writeHead(err.status || 500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: err.status ? err.message : 'サーバーエラーです。' }));
  }
}).listen(process.env.PORT || 3000, () => console.log(`つづけるカプセル: http://localhost:${process.env.PORT || 3000}`));
