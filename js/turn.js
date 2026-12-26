// Sygnał „Twoja tura”: napis na ekranie, dźwięk, wibracja, przypomnienie, powiadomienie i ekran, który nie gaśnie.
import { play } from './sound.js';

const KEY = 'deck12_notify', REMIND = [30000, 90000], AWAKE = 600000;
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* brak wibracji */ } };
const banner = document.getElementById('turn_banner');
let timers = [], hide = 0, touched = Date.now(), lock = null, asking = false, inRoom = false, wanted = false;
try { wanted = localStorage.getItem(KEY) === 'on'; } catch { /* bez zapisu */ }

const reg = async () => { try { return await navigator.serviceWorker?.getRegistration(); } catch { return null; } };
const closeNotes = async () => { try { (await (await reg())?.getNotifications({ tag: 'deck12-turn' }))?.forEach((n) => n.close()); } catch { /* brak powiadomień */ } };

function showBanner(title, text) {
  banner.querySelector('b').textContent = title; banner.querySelector('span').textContent = text; banner.hidden = false;
  // popover trafia ponad otwarte okna; starsze przeglądarki pokażą napis pod nimi
  try { if (banner.matches(':popover-open')) banner.hidePopover(); banner.showPopover(); } catch { /* bez popover */ }
  clearTimeout(hide); hide = setTimeout(hideBanner, 2600);
}
function hideBanner() { clearTimeout(hide); try { banner.hidePopover(); } catch { /* bez popover */ } banner.hidden = true; }

export function turnSignal(title, text) {
  turnOver(); showBanner(title, text); play('turn'); buzz([90, 60, 90, 60, 200]); if (document.hidden) notify(title, text);
  // przypomnienie tylko wtedy, gdy przez ten czas nikt nie dotknął ekranu
  const since = Date.now();
  timers = REMIND.map((ms) => setTimeout(() => { if (touched > since || document.hidden) return; showBanner(title, 'Drużyna czeka na twój ruch.'); play('turn'); buzz([90, 60, 90]); }, ms));
}
export function turnOver() { timers.forEach(clearTimeout); timers = []; hideBanner(); closeNotes(); }

// ---------- powiadomienie, gdy gra jest w tle ----------
export const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator && location.protocol === 'https:' && window === window.top;
export const notifyOn = () => canNotify() && wanted && Notification.permission === 'granted';
export async function toggleNotify() {
  if (notifyOn()) wanted = false;
  else { wanted = true; if (Notification.permission === 'default') await Notification.requestPermission(); }
  try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch { /* bez zapisu */ }
  return notifyOn();
}
export const notifyLabel = () => `Powiadomienia o turze: ${notifyOn() ? 'włączone' : canNotify() && wanted && Notification.permission === 'denied' ? 'zablokowane w przeglądarce' : 'wyłączone'}`;
async function notify(title, body) {
  if (!notifyOn()) return;
  try { await (await reg())?.showNotification(title, { body, tag: 'deck12-turn', renotify: true, icon: 'icons/icon-192.png', vibrate: [90, 60, 90, 60, 200] }); } catch { /* przeglądarka odmówiła */ }
}

// ---------- ekran nie gaśnie w pokoju (10 minut od ostatniego dotknięcia) ----------
export function keepAwake(on = inRoom) {
  inRoom = on; const want = on && !document.hidden && Date.now() - touched < AWAKE;
  if (want && !lock && !asking && navigator.wakeLock) {
    asking = true;
    navigator.wakeLock.request('screen').then((l) => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }).catch(() => {}).finally(() => { asking = false; if (!inRoom) keepAwake(); });
  } else if (!want && lock) { lock.release().catch(() => {}); lock = null; }
}
addEventListener('pointerdown', () => { touched = Date.now(); if (!banner.hidden) hideBanner(); keepAwake(); }, true);
document.addEventListener('visibilitychange', () => { keepAwake(); if (!document.hidden) closeNotes(); });
setInterval(() => keepAwake(), 60000);
