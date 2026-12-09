import { CONFIG } from "./config.js";

const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const MAX_COST = 4;

// Biaya belajar satu soal: jumlah petunjuk yang dipakai; tidak terpecahkan = maksimum
export const cost = r => (r.solved ? r.hints : MAX_COST);

function pairGain(pre, post) {
  const a = cost(pre), b = cost(post);
  if (a === 0) return 1 - b / MAX_COST;   // sudah paham sejak awal: nilai bergantung konsistensi
  return clamp((a - b) / a, 0, 1);        // seberapa berkurang kebutuhan petunjuk
}

export function computeIndex(results, cfg = CONFIG) {
  const byRule = {};
  results.forEach(r => { (byRule[r.rule] = byRule[r.rule] || {})[r.role] = r; });

  // 1. Lonjakan belajar: transfer dari soal awal ke soal akhir dengan aturan sama
  const pairs = Object.values(byRule).filter(g => g.pre && g.post);
  const gain = avg(pairs.map(g => pairGain(g.pre, g.post)));

  // 2. Perubahan strategi: setelah salah, memilih jawaban baru dan mempertimbangkannya dulu
  const retries = results.flatMap(r => r.retries || []);
  const strategy = retries.length
    ? avg(retries.map(t => (t.isNew && t.latency >= cfg.jedaMinimalMs ? 1 : 0)))
    : 1;

  // 3. Ketekunan: dari soal yang terasa sulit, berapa yang tidak ditinggalkan
  const hard = results.filter(r => r.hints > 0 || r.skipped);
  const persistence = hard.length ? 1 - hard.filter(r => r.skipped).length / hard.length : 1;

  const w = cfg.bobot;
  const index = Math.round(100 * (w.lonjakan * gain + w.strategi * strategy + w.ketekunan * persistence));
  return { index: clamp(index, 0, 100), gain, strategy, persistence };
}

export function classify(index, rapor, cfg = CONFIG) {
  const t = cfg.ambang;
  if (index >= t.permataIndeks && index - rapor >= t.permataSelisih) return "permata";
  if (index >= t.unggul) return "unggul";
  if (index >= t.berkembang) return "berkembang";
  return "pendampingan";
}

// Hitung ulang semua turunan dari data mentah (jawaban + rapor)
export function finalize(s) {
  const d = computeIndex(s.results);
  s.index = d.index;
  s.detail = { gain: d.gain, strategy: d.strategy, persistence: d.persistence };
  s.kelas = classify(d.index, s.rapor);
  return s;
}

export function matchOpportunities(s, opps) {
  return opps
    .filter(o => s.index >= (o.minIndeks || 0) &&
      (!o.bidang || o.bidang.includes("semua") || s.minat === "belum" || o.bidang.includes(s.minat)))
    .sort((a, b) => (b.minIndeks || 0) - (a.minIndeks || 0));
}

export function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = avg(xs), my = avg(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

// Uji keadilan: bandingkan rata-rata indeks dan rapor per sekolah
export function schoolStats(sessions) {
  const g = new Map();
  sessions.forEach(s => {
    const key = s.sekolah.trim().toLowerCase().replace(/\s+/g, " ");
    if (!g.has(key)) g.set(key, { sekolah: s.sekolah.trim(), idx: [], rapor: [] });
    const o = g.get(key);
    o.idx.push(s.index); o.rapor.push(s.rapor);
  });
  return Array.from(g.values()).map(v => ({
    sekolah: v.sekolah, n: v.idx.length,
    rataIndeks: Math.round(avg(v.idx)), rataRapor: Math.round(avg(v.rapor)),
    selisih: Math.round(avg(v.idx) - avg(v.rapor))
  }));
}
