import { CONFIG } from "./config.js";
import { finalize } from "./engine.js";

const KEY = "pelita.sessions.v1";
const PIN_KEY = "pelita.pin.v1";

const num = (v, lo, hi, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);

function cleanResult(r) {
  const x = r || {};
  return {
    puzzleId: str(x.puzzleId, 40),
    rule: str(x.rule, 30),
    role: x.role === "post" ? "post" : "pre",
    hints: Math.round(num(x.hints, 0, 3)),
    solved: x.solved === true,
    skipped: x.skipped === true,
    retries: Array.isArray(x.retries)
      ? x.retries.slice(0, 6).map(t => ({ isNew: !!t && t.isNew === true, latency: num(t && t.latency, 0, 600000) }))
      : [],
    ms: num(x.ms, 0, 3600000)
  };
}

// Validasi ketat + hitung ulang indeks dari data mentah (data impor tidak dipercaya begitu saja)
export function sanitizeSession(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.results)) return null;
  const s = {
    v: CONFIG.versi,
    id: str(raw.id, 64),
    nama: str(raw.nama, 40),
    sekolah: str(raw.sekolah, 60),
    minat: Object.keys(CONFIG.minat).includes(raw.minat) ? raw.minat : "belum",
    rapor: num(raw.rapor, 0, 100),
    startedAt: num(raw.startedAt, 0, 4102444800000, Date.now()),
    results: raw.results.slice(0, 40).map(cleanResult)
  };
  return s.id && s.nama && s.sekolah ? finalize(s) : null;
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; }
  catch (e) { return false; }
}

export function loadSessions() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(a) ? a.map(sanitizeSession).filter(Boolean) : [];
  } catch (e) { return []; }
}

export const saveSession = s => write(loadSessions().filter(x => x.id !== s.id).concat(s));
export const deleteSession = id => write(loadSessions().filter(x => x.id !== id));
export const clearAll = () => { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } };

export function mergeSessions(incoming) {
  if (!Array.isArray(incoming)) throw new Error("format file salah");
  const map = new Map(loadSessions().map(s => [s.id, s]));
  incoming.slice(0, 5000).forEach(raw => {
    const s = sanitizeSession(raw);
    if (s) map.set(s.id, s);
  });
  if (!write(Array.from(map.values()))) throw new Error("penyimpanan penuh");
  return map.size;
}

/* ---- PIN guru (penghalang tampilan, bukan enkripsi) ---- */
async function hashPin(pin) {
  const data = new TextEncoder().encode("pelita:" + pin);
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  let x = 5381;
  data.forEach(b => { x = ((x << 5) + x + b) >>> 0; });
  return "d" + x.toString(16);
}
export const hasPin = () => { try { return !!localStorage.getItem(PIN_KEY); } catch (e) { return false; } };
export async function setPin(pin) {
  try { localStorage.setItem(PIN_KEY, await hashPin(pin)); return true; } catch (e) { return false; }
}
export async function checkPin(pin) {
  try { return (await hashPin(pin)) === localStorage.getItem(PIN_KEY); } catch (e) { return false; }
}

/* ---- Ekspor ---- */
// Escape CSV + cegah formula injection di Excel
export function toCSV(rows) {
  const esc = v => {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return rows.map(r => r.map(esc).join(",")).join("\r\n");
}

export function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
