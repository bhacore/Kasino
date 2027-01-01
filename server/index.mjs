// Serveren til spil med venner (Cloudflare Worker). Hvert spil er ét "Rum", som holder forbindelserne og bordet.
import { DurableObject } from 'cloudflare:workers';
import * as B from './bord.mjs';
const TEGN = 'ABCDEFGHJKMNPRSTUVXYZ23456789';
const nyKode = () => [...crypto.getRandomValues(new Uint32Array(5))].map(x => TEGN[x % TEGN.length]).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url), fra = req.headers.get('Origin') ?? '';
    // Fremmede sider røber sig altid med Origin. Mangler den, er det ikke en fremmed side.
    const ok = !fra || fra === url.origin || (env.TILLADTE ?? '').split(',').includes(fra);
    const cors = ok && fra ? { 'Access-Control-Allow-Origin': fra, Vary: 'Origin' } : {};
    if (url.pathname === '/ny' && req.method === 'POST') {
      if (!ok) return new Response('Ikke tilladt', { status: 403 });
      for (let i = 0; i < 5; i++) {
        const kode = nyKode();
        if (await env.RUM.get(env.RUM.idFromName(kode)).opret(kode)) return Response.json({ kode }, { headers: cors });
      }
      return new Response('Prøv igen', { status: 503, headers: cors });
    }
    const m = url.pathname.match(/^\/rum\/([A-Z0-9]{5})$/);
    if (m && req.headers.get('Upgrade') === 'websocket') {
      if (!ok) return new Response('Ikke tilladt', { status: 403 });
      return env.RUM.get(env.RUM.idFromName(m[1])).fetch(req);
    }
    return new Response('Findes ikke', { status: 404 });
  },
};

export class Rum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.S = await ctx.storage.get('bord') ?? null; });
  }
  async opret(kode) {
    if (this.S) return false;
    this.S = B.nytBord(kode, Date.now()); await this.gem(); return true;
  }
  async fetch() {
    const [klient, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    return new Response(null, { status: 101, webSocket: klient });
  }
  async gem() {
    await this.ctx.storage.put('bord', this.S);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, B.næste(this.S, Date.now())));
  }
  id(ws) { return ws.deserializeAttachment()?.id; }
  async ud() {
    await this.gem();
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.id(ws); if (!id) continue;
      if (!this.S.pladser.some(p => p.id === id)) { this.luk(ws, 4003, 'fjernet'); continue; }
      try { ws.send(JSON.stringify(B.visning(this.S, id, Date.now()))); } catch {}
    }
  }
  luk(ws, kode, hvorfor) { try { ws.serializeAttachment({}); ws.close(kode, hvorfor); } catch {} }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > 2000) return;
    let b; try { b = JSON.parse(data); } catch { return; }
    if (!b || typeof b !== 'object') return;
    const now = Date.now(), fejl = f => { try { ws.send(JSON.stringify({ t: 'fejl', f })); } catch {} };
    if (!this.S) return fejl('findes ikke');
    if (b.t === 'hej') {
      if (!/^[\w-]{16,64}$/.test(b.id ?? '')) return fejl('ulovligt');
      const f = B.deltag(this.S, b.id, b.navn, now); if (f) return fejl(f);
      for (const x of this.ctx.getWebSockets()) if (x !== ws && this.id(x) === b.id) this.luk(x, 4001, 'andet sted');
      ws.serializeAttachment({ id: b.id, fra: now });
      return this.ud();
    }
    const id = this.id(ws); if (!id) return fejl('ukendt');
    const f = B.besked(this.S, id, b, now);
    if (f) { fejl(f); try { ws.send(JSON.stringify(B.visning(this.S, id, now))); } catch {} return; }
    if (b.t === 'forlad') this.luk(ws, 4002, 'farvel');
    await this.ud();
  }
  async væk(ws) {
    const id = this.id(ws); if (!id || !this.S) return;
    ws.serializeAttachment({});
    if (this.ctx.getWebSockets().some(x => x !== ws && this.id(x) === id)) return;
    B.væk(this.S, id, Date.now()); await this.ud();
  }
  async webSocketClose(ws) { await this.væk(ws); try { ws.close(); } catch {} }
  async webSocketError(ws) { await this.væk(ws); }

  async alarm(info) {
    const now = Date.now(); if (!this.S) return;
    if (now >= this.S.udløb) {
      for (const ws of this.ctx.getWebSockets()) this.luk(ws, 4004, 'udløbet');
      this.S = null; await this.ctx.storage.deleteAll(); return;
    }
    let ændret = B.ur(this.S, now, info?.retryCount > 0);
    for (const ws of this.ctx.getWebSockets()) { // en telefon, der er gået i dvale, lukker ikke altid pænt
      const a = ws.deserializeAttachment(); if (!a?.id) continue;
      const set = Math.max(a.fra, +(this.ctx.getWebSocketAutoResponseTimestamp(ws) ?? 0));
      if (now - set > 60000) { this.luk(ws, 4005, 'tavs'); B.væk(this.S, a.id, now); ændret = true; }
    }
    if (ændret) await this.ud(); else await this.gem();
  }
}
