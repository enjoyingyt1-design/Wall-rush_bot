const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;

const srv = http.createServer((req, res) => {
  fs.readFile(path.join(__dirname, 'index.html'), (err, data) => {
    if (err) { res.writeHead(404); return res.end('index.html not found'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server: srv });
let waiting = null;
const rooms = new Map();
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const num = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

function pair(a, b) {
  a.peer = b; b.peer = a;
  const aFirst = Math.random() < 0.5;
  send(a, { t: 'match', first: aFirst, n: b.nm });
  send(b, { t: 'match', first: !aFirst, n: a.nm });
}
function leave(ws) {
  if (waiting === ws) waiting = null;
  if (ws.room) { rooms.delete(ws.room); ws.room = null; }
  if (ws.peer) { send(ws.peer, { t: 'left' }); ws.peer.peer = null; ws.peer = null; }
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'find') {
      ws.nm = String(m.n || 'Игрок').slice(0, 12);
      if (waiting && waiting !== ws && waiting.readyState === 1) { const a = waiting; waiting = null; pair(a, ws); }
      else { waiting = ws; send(ws, { t: 'wait' }); }
    } else if (m.t === 'room') {
      ws.nm = String(m.n || 'Игрок').slice(0, 12);
      let c; do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms.has(c));
      rooms.set(c, ws); ws.room = c; send(ws, { t: 'code', c });
    } else if (m.t === 'join') {
      ws.nm = String(m.n || 'Игрок').slice(0, 12);
      const c = String(m.c), h = rooms.get(c);
      if (h && h !== ws && h.readyState === 1) { rooms.delete(c); h.room = null; pair(h, ws); }
      else send(ws, { t: 'nocode' });
    } else if (m.t === 'act' && ws.peer && m.a) {
      const a = m.a;
      if (a.t === 'm' && num(a.r, 0, 10) && num(a.c, 0, 10)) send(ws.peer, { t: 'act', a: { t: 'm', r: a.r, c: a.c } });
      else if (a.t === 'w' && num(a.i, 1, 10) && num(a.j, 1, 10) && (a.o === 'h' || a.o === 'v')) send(ws.peer, { t: 'act', a: { t: 'w', i: a.i, j: a.j, o: a.o } });
    } else if (m.t === 'cancel') leave(ws);
  });
  ws.on('close', () => leave(ws));
});

srv.listen(PORT, () => console.log('Wall Rush server on ' + PORT));
