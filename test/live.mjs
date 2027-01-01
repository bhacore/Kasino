// Spiller et helt spil mod den rigtige server med to spillere og en computer. Brug: node test/live.mjs https://adressen
import A from 'node:assert';
import E from '../docs/engine.js';
const url = process.argv[2] ?? 'http://127.0.0.1:8787', vent = ms => new Promise(r => setTimeout(r, ms));
const side = await fetch(url); A.equal(side.status, 200); A.match(await side.text(), /Spil med venner/);
const q = await fetch(url + '/ny', { method: 'POST' }); A.equal(q.status, 200); const { kode } = await q.json(); A.match(kode, /^[A-Z0-9]{5}$/);
console.log('rum oprettet');
function spiller(navn) {
  const s = { navn, id: 'test-' + crypto.randomUUID(), fejl: [], træk: 0 };
  s.ind = () => new Promise((ok, nej) => {
    const ws = s.ws = new WebSocket(url.replace(/^http/, 'ws') + '/rum/' + kode), t = setTimeout(() => nej(Error('ingen forbindelse')), 15000);
    ws.onopen = () => s.send({ t: 'hej', id: s.id, navn }); ws.onerror = e => nej(Error('websocket: ' + (e.message ?? 'fejl')));
    ws.onmessage = e => { const v = JSON.parse(e.data); if (v.t === 'fejl') return s.fejl.push(v.f); s.v = v; s.hvornår = Date.now(); clearTimeout(t); ok();
      if (v.G) A.ok(v.G.players.slice(1).every(p => p.hand.every(c => c === null)), 'andres kort lækket'); };
  });
  s.send = b => s.ws.send(JSON.stringify(b)); return s;
}
const a = spiller('Anna'), b = spiller('Bo'); await a.ind(); await b.ind();
a.send({ t: 'indst', opt: { bots: 1, lv: 2 } }); a.send({ t: 'start' }); await vent(1500); A.equal(a.v.fase, 'spil'); A.equal(b.v.G.players.length, 3);
console.log('spillet er i gang'); const start = Date.now(); let sidst = -1, genforbundet = false;
while (a.v.G.phase === 'play') {
  A.ok(Date.now() - start < 300000, 'for langsomt'); A.ok(Date.now() - a.hvornår < 20000, 'serveren er gået i stå');
  for (const s of [a, b]) if (s.v.G.turn === 0 && s.v.G.phase === 'play' && s.v.n > sidst) { sidst = s.v.n; s.send({ t: 'traek', n: s.v.n, m: E.think(structuredClone(s.v.G)) }); s.træk++; }
  if (!genforbundet && b.træk === 3) { genforbundet = true; b.ws.close(); await vent(1500); A.ok(a.v.G.players[1].off >= 0, 'udfald vises ikke'); await b.ind(); console.log('genforbundet'); }
  await vent(60);
}
await vent(500); A.deepEqual([a.fejl, b.fejl], [[], []]); A.equal(a.v.G.players.reduce((n, p) => n + p.pile.length, 0), 52);
A.deepEqual(a.v.G.players.map(p => p.score), [1, 2, 0].map((_, k) => b.v.G.players[(k + 2) % 3].score));
console.log(`ok: ${a.træk + b.træk} træk, stilling ${a.v.G.players.map(p => p.score)}, ${Math.round((Date.now() - start) / 1000)} sekunder`);
for (const s of [a, b]) s.send({ t: 'forlad' }); await vent(300); process.exit(0);
