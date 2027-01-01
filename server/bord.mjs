// Et bord: venteværelse, pladser og selve spillet. Ren logik uden netværk, så det kan testes for sig.
import E from '../docs/engine.js';
const BOTS = ['Karla', 'Viggo', 'Asta'];
const TÆNK = 2600;          // så lang tid viser telefonerne et træk, før det næste må komme
const OVERTAG = 15000;      // så længe skal en spiller have været væk, før computeren må tage over
const VÆRT = 180000;        // så længe må værten være væk fra venteværelset
export const LEVETID = 12 * 3600e3;

export const rensNavn = s => String(s ?? '').replace(/[^\p{L}\p{N} .\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim() || 'Spiller';

export const nytBord = (kode, now) => ({
  kode, fase: 'lobby', n: 0, G: null, m: null, due: 0, udløb: now + LEVETID, vært: null, pladser: [],
  opt: { sp: 2, ko: 1, cancel: true, help: true, lv: 1, bots: 0 },
});

const mennesker = S => S.pladser.filter(p => !p.ai);
const plads = (S, id) => S.pladser.findIndex(p => !p.ai && p.id === id);

// Hvornår skal computeren spille næste gang? 0 = det er ikke dens tur, eller ingen er på.
function planlæg(S, now, pause = 0) {
  const p = S.fase === 'spil' && S.G.phase === 'play' && S.pladser[S.G.turn];
  S.due = p && (p.ai || p.auto) && mennesker(S).some(q => q.on) ? now + TÆNK + pause : 0;
}
function spil(S, m, now) {
  const G = S.G, by = G.turn;
  E.apply(G, m); S.n++; S.m = { h: m.h, type: m.type, keys: m.keys, V: m.V, by };
  const sidsten = G.phase === 'play' && !G.deck.length && G.players.every(q => q.hand.length === 4);
  planlæg(S, now, sidsten ? 2200 : 0);
}

export function deltag(S, id, navn, now) {
  let i = plads(S, id); navn = rensNavn(navn);
  if (i < 0) {
    if (S.fase !== 'lobby') return 'igang';
    if (S.pladser.length >= 4) return 'fuldt';
    const brugt = S.pladser.map(p => p.navn); let n = navn, k = 2;
    while (brugt.includes(n) || n === 'Du') n = `${navn.slice(0, 10)} ${k++}`;
    S.pladser.push({ id, navn: n, on: true, off: 0, auto: false });
    S.opt.bots = Math.min(S.opt.bots, 4 - S.pladser.length);
    S.vært ??= id;
  } else Object.assign(S.pladser[i], { on: true, off: 0, auto: false });
  S.udløb = now + LEVETID; planlæg(S, now);
  return '';
}
export function væk(S, id, now) {
  const p = S.pladser[plads(S, id)]; if (!p || !p.on) return;
  p.on = false; p.off = now; planlæg(S, now);
}
function nyVært(S) { S.vært = (mennesker(S).find(p => p.on) ?? mennesker(S)[0])?.id ?? null; }

// Behandler en besked fra en spiller. Returnerer '' eller en fejl.
export function besked(S, id, b, now) {
  const i = plads(S, id); if (i < 0) return 'ukendt';
  const vært = S.vært === id, G = S.G;
  S.udløb = now + LEVETID;
  if (b.t === 'forlad') {
    if (S.fase === 'lobby') { S.pladser.splice(i, 1); if (vært) nyVært(S); }
    else { Object.assign(S.pladser[i], { on: false, off: now, auto: true }); if (vært) nyVært(S); planlæg(S, now); }
    return '';
  }
  if (S.fase === 'lobby') {
    if (!vært) return 'kun værten';
    if (b.t === 'indst') {
      const o = S.opt, q = b.opt ?? {};
      for (const k of ['sp', 'ko']) if (q[k] === 1 || q[k] === 2) o[k] = q[k];
      for (const k of ['cancel', 'help']) if (typeof q[k] === 'boolean') o[k] = q[k];
      if ([0, 1, 2].includes(q.lv)) o.lv = q.lv;
      if (Number.isInteger(q.bots)) o.bots = Math.max(0, Math.min(q.bots, 4 - S.pladser.length));
      return '';
    }
    if (b.t === 'fjern') {
      const p = S.pladser[b.i]; if (!p || p.id === id) return 'kan ikke fjernes';
      S.pladser.splice(b.i, 1); return '';
    }
    if (b.t === 'start') {
      if (S.pladser.length + S.opt.bots < 2) return 'for få';
      const navne = S.pladser.map(p => p.navn);
      for (const navn of BOTS.filter(x => !navne.includes(x)).slice(0, S.opt.bots)) S.pladser.push({ ai: true, navn, on: true });
      // navnene står som §0§, §1§ …, så hver spiller kan få "Du" på sin egen plads
      S.G = E.newGame({ ...S.opt, n: S.pladser.length - 1 }, S.pladser.map((_, k) => `§${k}§`));
      S.fase = 'spil'; S.n++; S.m = null; planlæg(S, now); return '';
    }
    return 'ukendt besked';
  }
  if (b.n !== S.n) return 'gammel';
  if (b.t === 'traek') {
    if (G.phase !== 'play' || G.turn !== i) return 'ikke din tur';
    const q = b.m ?? {}, bord = G.table.map(t => t.c[0]);
    if (!Number.isInteger(q.h) || !['tag', 'byg', 'ud', 'ryd'].includes(q.type) || !Array.isArray(q.keys) || q.keys.length > 52) return 'ulovligt';
    const keys = q.type === 'ryd' ? bord : q.type === 'ud' ? [] : [...new Set(q.keys)];
    if (keys.some(k => !bord.includes(k))) return 'ulovligt';
    const m = { h: q.h, type: q.type, keys, V: q.type === 'byg' && Number.isInteger(q.V) ? q.V : undefined };
    if (E.why(G, i, m)) return 'ulovligt';
    spil(S, m, now); return '';
  }
  if (b.t === 'naeste') {
    if (G.phase === 'play') return 'gammel';
    if (G.phase === 'done') for (const p of G.players) p.score = 0, G.round = 0;
    G.dealer = (G.dealer + 1) % G.players.length; E.deal(G); delete G.win;
    S.n++; S.m = null; planlæg(S, now); return '';
  }
  if (b.t === 'overtag') {
    const p = S.pladser[G.turn];
    if (G.phase !== 'play' || p.ai || p.auto || p.on || now - p.off < OVERTAG) return 'endnu ikke';
    p.auto = true; planlæg(S, now); return '';
  }
  return 'ukendt besked';
}

// Kaldes af uret. Returnerer true, hvis noget har ændret sig.
// forsigtig = sidste forsøg gik galt, så spil et træk, der er hurtigt at regne ud.
export function ur(S, now, forsigtig = false) {
  let ændret = false;
  if (S.due && now >= S.due) { spil(S, E.think(structuredClone(S.G), forsigtig ? Math.min(1, S.opt.lv) : S.opt.lv, 100), now); ændret = true; }
  if (S.fase === 'lobby') {
    const v = S.pladser.find(p => p.id === S.vært);
    if (v && !v.on && now - v.off >= VÆRT && S.pladser.some(p => p.on)) { nyVært(S); ændret = true; }
  }
  return ændret;
}
// Næste gang uret skal ringe
export function næste(S, now) {
  const t = [S.udløb]; if (S.due) t.push(S.due);
  if (S.pladser.some(p => !p.ai && p.on)) t.push(now + 30000); // hold øje med tabte forbindelser
  return Math.min(...t);
}

// Det, én spiller må se: egen plads er altid nummer 0, og andres kort er kun et antal.
export function visning(S, id, now) {
  const i = plads(S, id), N = S.pladser.length;
  const ud = { t: 'rum', kode: S.kode, fase: S.fase, n: S.n, vært: S.vært === id, opt: S.opt,
    pladser: S.pladser.map(p => ({ navn: p.navn, ai: !!p.ai, on: !!p.on, vært: !p.ai && p.id === S.vært, mig: !p.ai && p.id === id })) };
  if (S.fase !== 'spil') return ud;
  const G = S.G, rot = k => k < 0 ? k : (k - i + N) % N, idx = k => (k + i) % N, tom = a => Array(a.length).fill(null);
  const navn = k => k === i ? 'Du' : S.pladser[k].navn, rund = a => a && a.map((_, k) => a[idx(k)]);
  ud.G = {
    opt: G.opt, round: G.round, dealer: rot(G.dealer), turn: rot(G.turn), last: rot(G.last), phase: G.phase,
    deck: tom(G.deck), table: G.table.map(t => t.v ? { ...t, own: rot(t.own) } : t),
    log: G.log.replace(/§(\d)§/g, (_, k) => navn(+k)), res: rund(G.res), win: G.win?.map(rot),
    players: rund(G.players).map((q, k) => {
      const p = S.pladser[idx(k)];
      return { name: navn(idx(k)), score: q.score, sv: q.sv, pile: tom(q.pile), hand: k ? tom(q.hand) : q.hand,
        auto: !!p.auto, ...(!p.ai && !p.on ? { off: now - p.off } : {}) };
    }),
  };
  ud.m = S.m && { ...S.m, by: rot(S.m.by) };
  return ud;
}
