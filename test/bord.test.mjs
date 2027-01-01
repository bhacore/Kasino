// Tester serverens bord: adgang, snyd, skjulte kort, udfald og hele partier.
import A from 'node:assert';
import E from '../docs/engine.js';
import * as B from '../server/bord.mjs';
const id = k => 'spiller-' + String(k).repeat(12);
let now = 1e12;
const lav = (n, opt = {}) => { const S = B.nytBord('ABCDE', now); for (let k = 0; k < n; k++) A.equal(B.deltag(S, id(k), 'S' + k, now), ''); A.equal(B.besked(S, id(0), { t: 'indst', opt }, now), ''); return S; };
const kort = o => { const s = new Set; JSON.stringify(o, (k, v) => (k === 'hand' && v.forEach(c => c !== null && s.add(c)), v)); return s; };

// venteværelse
{ const S = lav(1); A.equal(B.besked(S, id(0), { t: 'start' }, now), 'for få'); A.equal(S.fase, 'lobby');
  B.deltag(S, id(1), '<img src=x>', now); A.equal(S.pladser[1].navn, 'img srcx'); A.equal(B.besked(S, id(1), { t: 'start' }, now), 'kun værten');
  B.deltag(S, id(2), 'S0', now); A.equal(S.pladser[2].navn, 'S0 2'); B.deltag(S, id(3), 'du', now);
  A.equal(B.deltag(S, id(4), 'x', now), 'fuldt'); A.equal(B.besked(S, id(0), { t: 'fjern', i: 3 }, now), ''); A.equal(S.pladser.length, 3);
  B.besked(S, id(0), { t: 'indst', opt: { bots: 9, sp: 7, help: 'x' } }, now); A.equal(S.opt.bots, 1); A.equal(S.opt.sp, 2); A.equal(S.opt.help, true);
  B.besked(S, id(0), { t: 'forlad' }, now); A.equal(S.vært, id(1)); A.equal(B.besked(S, id(1), { t: 'start' }, now), ''); A.equal(S.G.players.length, 3);
  A.equal(B.deltag(S, id(7), 'x', now), 'igang'); }
// vært forsvinder fra venteværelset
{ const S = lav(2); B.væk(S, id(0), now); A.equal(B.ur(S, now + 60000), false); A.equal(B.ur(S, now + 200000), true); A.equal(S.vært, id(1)); }

let træk = 0, snyd = 0, partier = 0, overtaget = 0;
for (let g = 0; g < 60; g++) {
  const n = 1 + g % 4, bots = n === 1 ? 1 + g % 3 : g % (5 - n), S = lav(n, { bots, sp: 1 + g % 2, lv: g % 3, cancel: g % 3 > 0 });
  A.equal(B.besked(S, id(0), { t: 'start' }, now), ''); const N = n + bots; let runder = 0;
  while (S.G.phase !== 'done' && runder < 40) {
    if (S.G.phase === 'score') { const q = { t: 'naeste', n: S.n }; A.equal(B.besked(S, id(n - 1), q, now), ''); A.equal(B.besked(S, id(0), q, now), 'gammel'); runder++; continue; }
    const G = S.G, tur = G.turn;
    for (let k = 0; k < n; k++) { // hvad kan spilleren se?
      const v = B.visning(S, id(k), now), t = JSON.stringify(v);
      A.deepEqual(v.G.players[0].hand, G.players[k].hand); A.equal(v.G.players[0].name, 'Du'); A.equal(v.G.turn, (tur - k + N) % N);
      A.ok(v.G.players.slice(1).every(q => q.hand.every(c => c === null)) && v.G.players.every(q => q.pile.every(c => c === null)) && v.G.deck.every(c => c === null));
      A.ok(!t.includes('spiller-') && !t.includes('§')); A.deepEqual([...kort(v)].sort(), [...new Set(G.players[k].hand)].sort());
      for (const b of v.G.table) if (b.v) A.equal(v.G.players[b.own].hand.length, G.players[(b.own + k) % N].hand.length);
    }
    if (S.pladser[tur].ai || S.pladser[tur].auto) { A.ok(S.due); now = S.due; A.equal(B.ur(S, now), true); træk++; continue; }
    A.equal(S.due, 0);
    if (Math.random() < .03) { // spilleren falder ud, og en anden lader computeren tage over
      B.væk(S, id(tur), now); const o = { t: 'overtag', n: S.n }, anden = id((tur + 1) % n);
      if (n > 1) { A.equal(B.besked(S, anden, o, now + 5000), 'endnu ikke'); now += 20000; A.equal(B.besked(S, anden, o, now), ''); A.ok(S.due); now = S.due; B.ur(S, now); overtaget++; }
      A.equal(B.deltag(S, id(tur), 'x', now), ''); A.equal(S.pladser[tur].auto, false); continue;
    }
    const før = JSON.stringify(S.G), m = E.think(structuredClone(G)), ok = { t: 'traek', n: S.n, m };
    for (let k = 0; k < n; k++) if (k !== tur) { A.equal(B.besked(S, id(k), ok, now), 'ikke din tur'); snyd++; }
    const fremmed = [...Array(52).keys()].find(c => !G.players[tur].hand.includes(c));
    for (const x of [{ ...m, h: fremmed }, ...(m.type === 'tag' || m.type === 'byg' ? [{ ...m, keys: [99] }] : []), { ...m, type: 'vind' }, { ...m, keys: 'x' }, null, { h: m.h, type: 'byg', keys: G.table.map(t => t.c[0]), V: 99 }, { h: m.h, type: 'ryd', keys: [] }].filter(x => !(x?.type === 'ryd' && m.h === 4))) { A.equal(B.besked(S, id(tur), { ...ok, m: x }, now), 'ulovligt'); snyd++; }
    A.equal(B.besked(S, id(tur), { ...ok, n: S.n - 1 }, now), 'gammel'); A.equal(JSON.stringify(S.G), før);
    A.equal(B.besked(S, id(tur), ok, now), ''); træk++; A.equal(B.besked(S, id(tur), ok, now), 'gammel');
  }
  A.equal(S.G.phase, 'done'); partier++;
  A.equal(B.besked(S, id(0), { t: 'naeste', n: S.n }, now), ''); A.equal(S.G.round, 1); A.ok(S.G.players.every(p => p.score === 0));
  for (let k = 0; k < n; k++) B.væk(S, id(k), now); A.equal(S.due, 0); // ingen på: uret står stille
}
console.log(`bordet: ${partier} partier, ${træk} træk, ${snyd} snydeforsøg afvist, ${overtaget} overtaget af computeren`);
