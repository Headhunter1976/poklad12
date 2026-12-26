// Serwer pokoi do gry na kilku telefonach (Cloudflare Worker + baza D1 podpięta pod nazwą DB).
// Wklej cały plik w edytorze Workera i naciśnij Deploy. Niczego nie trzeba tu zmieniać.
// Pokój to jeden wiersz: stan gry, miejsca graczy i numer wersji. Telefony co chwilę pytają, czy wersja się zmieniła.
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-max-age': '86400' };
const reply = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: HEAD });
const LETTERS = 'ABCDEFGHJKLMNPRSTUWXYZ';     // bez I, O, Q i V, bo łatwo je pomylić
const MAX = 400000, DAY = 86400000, SEATS = 4;
const newCode = () => [...crypto.getRandomValues(new Uint32Array(5))].map((x) => LETTERS[x % LETTERS.length]).join('');
const okId = (x) => typeof x === 'string' && /^[a-z0-9-]{16,40}$/i.test(x);
const cleanName = (x) => String(x || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Gracz';

// Telefon dostaje imiona i informację „to ja”, ale nigdy cudzych identyfikatorów
const view = (row, me, withState) => ({
  code: row.code, v: row.v, sv: row.sv, seats: JSON.parse(row.seats).map((s) => s && { name: s.name, me: s.id === me }),
  ...(withState ? { state: JSON.parse(row.state), extra: JSON.parse(row.extra) } : {}),
});
const find = (db, code) => db.prepare('SELECT * FROM rooms WHERE code = ?').bind(code).first();

async function handle(request, env) {
  if (request.method === 'OPTIONS') return reply(null, 204);
  const url = new URL(request.url), [, top, rawCode, what] = url.pathname.split('/'), db = env.DB;
  if (!top) return reply(db ? { ok: true, info: 'Serwer gry działa. Możesz zamknąć tę stronę.' } : { ok: false, info: 'Serwer działa, ale brakuje bazy. Dodaj w ustawieniach powiązanie D1 o nazwie DB.' });
  if (top !== 'room') return reply({ error: 'nie ma takiej strony' }, 404);
  if (!db) return reply({ error: 'brak bazy DB' }, 500);

  let body = {};
  if (request.method !== 'GET') {
    const text = await request.text(); if (text.length > MAX) return reply({ error: 'za duże' }, 413);
    try { body = JSON.parse(text); } catch { return reply({ error: 'zły format' }, 400); }
    if (!body || !okId(body.me)) return reply({ error: 'brak identyfikatora' }, 400);
  }

  // nowy pokój
  if (request.method === 'POST' && !rawCode) {
    if (!body.state || typeof body.state !== 'object') return reply({ error: 'brak stanu gry' }, 400);
    await db.prepare('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, v INTEGER, sv INTEGER, state TEXT, extra TEXT, seats TEXT, at INTEGER)').run();
    await db.prepare('DELETE FROM rooms WHERE at < ?').bind(Date.now() - 14 * DAY).run();      // stare pokoje znikają same
    for (let i = 0; i < 5; i++) {
      const row = { code: newCode(), v: 1, sv: 1, state: JSON.stringify(body.state), extra: '{}', seats: JSON.stringify(Array(SEATS).fill(null)) };
      const r = await db.prepare('INSERT OR IGNORE INTO rooms (code, v, sv, state, extra, seats, at) VALUES (?, 1, 1, ?, ?, ?, ?)').bind(row.code, row.state, row.extra, row.seats, Date.now()).run();
      if (r.meta.changes) return reply(view(row, body.me, false), 201);
    }
    return reply({ error: 'spróbuj ponownie' }, 503);
  }

  const code = String(rawCode || '').toUpperCase();
  if (!/^[A-Z]{5}$/.test(code)) return reply({ error: 'nie ma takiego pokoju' }, 404);
  const row = await find(db, code).catch(() => null);
  if (!row) return reply({ error: 'nie ma takiego pokoju' }, 404);

  // czy coś się zmieniło?
  if (request.method === 'GET') {
    if (+url.searchParams.get('v') === row.v) return reply(null, 204);
    return reply(view(row, url.searchParams.get('me'), +url.searchParams.get('sv') !== row.sv));
  }

  // ruch w grze: zapisuje się tylko wtedy, gdy telefon znał najnowszy stan
  if (request.method === 'PUT') {
    if (!JSON.parse(row.seats).some((s) => s?.id === body.me)) return reply({ error: 'najpierw wybierz postać' }, 403);
    if (!body.state || typeof body.state !== 'object') return reply({ error: 'brak stanu gry' }, 400);
    const r = await db.prepare('UPDATE rooms SET state = ?, extra = ?, v = v + 1, sv = sv + 1, at = ? WHERE code = ? AND sv = ?').bind(JSON.stringify(body.state), JSON.stringify(body.extra || {}), Date.now(), code, +body.base).run();
    const now = await find(db, code);
    return r.meta.changes ? reply({ v: now.v, sv: now.sv, seats: view(now, body.me, false).seats }) : reply(view(now, body.me, true), 409);
  }

  // zajęcie albo zwolnienie postaci
  if (request.method === 'POST' && what === 'seat') {
    const i = body.seat; if (!Number.isInteger(i) || i < 0 || i >= SEATS) return reply({ error: 'zła postać' }, 400);
    for (let k = 0, cur = row; k < 4 && cur; k++, cur = await find(db, code)) {
      const seats = JSON.parse(cur.seats);
      if (seats[i] && seats[i].id !== body.me && !body.force) return reply(view(cur, body.me, false), 409);
      seats[i] = body.take ? { id: body.me, name: cleanName(body.name) } : null;
      const r = await db.prepare('UPDATE rooms SET seats = ?, v = v + 1, at = ? WHERE code = ? AND v = ?').bind(JSON.stringify(seats), Date.now(), code, cur.v).run();
      if (r.meta.changes) return reply(view({ ...cur, v: cur.v + 1, seats: JSON.stringify(seats) }, body.me, false));
    }
    return reply({ error: 'spróbuj ponownie' }, 503);
  }
  return reply({ error: 'nieznane polecenie' }, 405);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); } catch (e) { console.error(e); return reply({ error: 'błąd serwera' }, 500); }
  },
};
