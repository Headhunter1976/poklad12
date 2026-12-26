// Pokój do gry na kilku telefonach: wysyła swoje ruchy, odbiera cudze i pilnuje, by nikt nikogo nie nadpisał.
import { SERVER_URL } from '../data/server.js';

const ROOM_KEY = 'deck12_room', ID_KEY = 'deck12_me', NAME_KEY = 'deck12_name', URL_KEY = 'deck12_server';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Room {
  // on: { state(state, extra), seats(), status(), gone(), clash(), talk(wiadomość) }
  constructor(storage, on) {
    this.storage = storage; this.on = on; this.code = null; this.seats = []; this.v = this.sv = this.t = 0; this.queue = []; this.online = true; this.run = 0; this.touched = Date.now();
    const get = (k) => { try { return storage.getItem(k); } catch { return null; } };
    this.url = (get(URL_KEY) || SERVER_URL).replace(/\/+$/, ''); this.name = get(NAME_KEY) || ''; this.last = get(ROOM_KEY);
    this.me = get(ID_KEY) || (crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(16).padStart(8, '0')).join('')); this.keep(ID_KEY, this.me);
    // powrót do gry po zgaszeniu ekranu: od razu pytamy o nowości
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.poke(); }); addEventListener('online', () => this.poke());
    addEventListener('pointerdown', () => { const idle = Date.now() - this.touched > 120000; this.touched = Date.now(); if (idle) this.poke(); }, true);
  }
  keep(k, x) { try { if (x === null) this.storage.removeItem(k); else this.storage.setItem(k, x); } catch { /* bez zapisu */ } }
  setName(n) { this.name = n.trim().slice(0, 14); this.keep(NAME_KEY, this.name); }
  get available() { return !!this.url; }
  get mine() { return this.seats.flatMap((s, i) => (s?.me ? [i] : [])); }
  // postać bez telefonu może prowadzić każdy, kto ma w pokoju swoją
  may(i) { return this.mine.length > 0 && (!this.seats[i] || this.seats[i].me); }
  who(i) { return this.seats[i]?.name || null; }
  poke() { this.wake?.(); }

  async ask(path, method = 'GET', body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    try {
      const r = await fetch(this.url + path, { method, signal: c.signal, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ me: this.me, t: this.t, ...body }) } : {}) });
      const data = r.status === 204 ? null : await r.json().catch(() => null); if (r.status >= 500) throw new Error(data?.error || 'serwer');
      if (this.code && data?.talk) for (const m of data.talk) if (m.n > this.t) { this.t = m.n; if (!m.me) this.on.talk(m); }
      this.setOnline(true); return { status: r.status, data };
    } catch (e) { this.setOnline(false); throw e; } finally { clearTimeout(t); }
  }
  setOnline(x) { if (x !== this.online) { this.online = x; this.on.status(); } }

  async create(state) {
    const { status, data } = await this.ask('/room', 'POST', { state }); if (status !== 201) throw new Error('nie udało się');
    this.enter(data); return data.code;
  }
  async join(code) {
    const { status, data } = await this.ask(`/room/${encodeURIComponent(code)}?me=${this.me}`); if (status !== 200) return null;
    this.enter(data); return data.state;
  }
  enter(d) { this.code = d.code; this.v = this.t = d.v; this.sv = d.sv; this.seats = d.seats; this.queue = []; this.touched = Date.now(); this.keep(ROOM_KEY, d.code); this.loop(++this.run); }
  leave() { this.run++; this.poke(); this.code = null; this.seats = []; this.queue = []; this.keep(ROOM_KEY, null); }

  async seat(i, take, force = false) {
    const { status, data } = await this.ask(`/room/${this.code}/seat`, 'POST', { seat: i, take, force, name: this.name });
    if (data?.seats && data.v >= this.v) { this.seats = data.seats; if (data.sv === this.sv) this.v = data.v; this.on.seats(); }
    return status === 200;
  }
  // dymek ('say') albo wskazanie pokoju ('point'); false = serwer jest w starszej wersji
  async talk(seat, kind, x) { const { status } = await this.ask(`/room/${this.code}/talk`, 'POST', { seat, kind, x }); this.touched = Date.now(); this.poke(); return status === 200 ? true : status === 405 ? false : null; }
  // ruchy wysyłane po kolei, w tej samej kolejności, w jakiej je zrobiono
  send(state, extra) { this.queue.push({ state, extra }); this.poke(); }

  async loop(run) {
    while (run === this.run) {
      let ok = true;
      try { if (this.queue.length) await this.flush(run); else if (!document.hidden || this.eager) await this.pull(run); } catch { ok = false; }
      if (run !== this.run) return;
      if (this.queue.length && ok) continue;
      const pause = !ok ? 2500 : document.hidden ? (this.eager && Date.now() - this.touched < 1800000 ? 8000 : 60000) : Date.now() - this.touched > 120000 ? 5000 : 1300;
      await Promise.race([wait(pause), new Promise((r) => { this.wake = r; })]);
    }
  }
  async flush(run) {
    const { state, extra } = this.queue[0], { status, data } = await this.ask(`/room/${this.code}`, 'PUT', { base: this.sv, state, extra }); if (run !== this.run) return;
    if (status === 200) { this.queue.shift(); this.v = data.v; this.sv = data.sv; this.seats = data.seats; this.on.seats(); return; }
    if (status === 404) return this.on.gone();
    this.queue = [];                                 // ktoś był szybszy albo zwolniono naszą postać: obowiązuje stan z serwera
    this.v = this.sv = 0; await this.pull(run); this.on.clash();
  }
  async pull(run) {
    const { status, data } = await this.ask(`/room/${this.code}?v=${this.v}&sv=${this.sv}&t=${this.t}&me=${this.me}`); if (run !== this.run) return;
    if (status === 404) return this.on.gone(); if (!data) return;
    if (this.queue.length && data.state) return;      // mamy własny ruch w drodze; serwer rozstrzygnie przy wysyłaniu
    const step = data.sv - this.sv, fresh = data.sv !== this.sv; this.v = data.v; this.sv = data.sv; this.seats = data.seats; this.on.seats();
    if (fresh && data.state) this.on.state(data.state, step === 1 ? data.extra : {});
  }
}
