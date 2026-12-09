import { CONFIG } from "./config.js";
import { buildSet, NAMA_ATURAN } from "./puzzles.js";
import { finalize, matchOpportunities, schoolStats, pearson } from "./engine.js";
import { loadSessions, saveSession, deleteSession, mergeSessions, clearAll,
         download, toCSV, hasPin, setPin, checkPin } from "./store.js";

const app = document.getElementById("app");
const nav = document.getElementById("nav");
const statusEl = document.getElementById("status");
const LABEL = { permata: "💎 Permata", unggul: "Unggul", berkembang: "Berkembang", pendampingan: "Perlu pendampingan" };
let unlocked = false;
let OPPS = null;

/* ================= Util ================= */
// Pembuat elemen aman: tanpa innerHTML, jadi input pengguna tidak bisa menyuntik HTML
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v === false || v == null) return;
    if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  });
  kids.flat().forEach(c => {
    if (c == null || c === false) return;
    el.append(c instanceof Node ? c : String(c));
  });
  return el;
}
const mount = (...n) => { app.replaceChildren(...n); window.scrollTo(0, 0); };
const uid = () => (window.crypto && crypto.randomUUID)
  ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2);
const safeUrl = u => (/^https?:\/\//i.test(String(u)) ? u : null);
const r2 = x => Math.round((x || 0) * 100) / 100;
const getPref = k => { try { return localStorage.getItem("pelita." + k); } catch (e) { return null; } };
const setPref = (k, v) => { try { localStorage.setItem("pelita." + k, v); } catch (e) { /* abaikan */ } };

/* ================= Suara ================= */
const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
let suara = getPref("suara") === "1";
function speak(text, force) {
  if (!canSpeak || (!suara && !force)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "id-ID";
    u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* abaikan */ }
}

/* ================= Mode siswa ================= */
function showHome() {
  unlocked = false;
  if (canSpeak) speechSynthesis.cancel();
  const f = h("form", { class: "card" },
    h("h2", {}, "Ayo Main Teka-teki"),
    h("label", {}, "Nama panggilan",
      h("input", { name: "nama", required: true, maxlength: 40, autocomplete: "off" })),
    h("label", {}, "Sekolah",
      h("input", { name: "sekolah", required: true, maxlength: 60, autocomplete: "off" })),
    h("label", {}, "Bidang yang kamu minati",
      h("select", { name: "minat" },
        Object.entries(CONFIG.minat).map(([k, v]) => h("option", { value: k, selected: k === "belum" }, v)))),
    h("label", {}, "Rata-rata nilai rapor (0–100, diisi guru)",
      h("input", { name: "rapor", type: "number", min: 0, max: 100, step: "any", inputmode: "decimal", required: true })),
    h("label", { class: "check" },
      h("input", { name: "izin", type: "checkbox", required: true }),
      "Orang tua/wali setuju data disimpan di HP ini."),
    h("button", { type: "submit" }, "Mulai"));
  f.addEventListener("submit", e => {
    e.preventDefault();
    const d = new FormData(f);
    const rapor = Number(d.get("rapor"));
    if (!Number.isFinite(rapor) || rapor < 0 || rapor > 100) return;
    startGame({
      nama: String(d.get("nama")).trim(),
      sekolah: String(d.get("sekolah")).trim(),
      minat: String(d.get("minat")),
      rapor
    });
  });
  mount(f);
}

function startGame(student) {
  const session = { id: uid(), ...student, startedAt: Date.now(), results: [] };
  playPuzzle(session, buildSet(), 0);
}

function playPuzzle(session, set, i) {
  if (i >= set.length) return finish(session);
  const p = set[i];
  const maxH = p.hints.length;
  const born = Date.now();
  const st = { hints: 0, tried: [], retries: [], solved: false, skipped: false, t0: born, tLast: born };
  let recorded = false;

  const bacaan = p.rule === "pola-ulang"
    ? "Lihat gambar-gambar ini. Gambar apa yang berikutnya?"
    : "Urutan angka: " + p.seq.join(", ") + ". Angka berikutnya berapa?";

  const note = h("p", { class: "note", role: "status", "aria-live": "polite" },
    "Pilih jawaban yang tepat. Kalau salah, kamu dapat petunjuk.");
  const box = h("div", { class: "opts" });

  function record() {
    if (recorded) return false;   // cegah ketukan ganda
    recorded = true;
    session.results.push({
      puzzleId: p.id, rule: p.rule, role: p.role,
      hints: st.hints, solved: st.solved, skipped: st.skipped,
      retries: st.retries, ms: Date.now() - st.t0
    });
    return true;
  }
  const next = h("button", { class: "hidden", onClick: () => { if (record()) playPuzzle(session, set, i + 1); } }, "Lanjut ➜");
  const skip = h("button", { class: "ghost hidden", onClick: () => { st.skipped = true; if (record()) playPuzzle(session, set, i + 1); } }, "Lewati");

  function lock() {
    box.querySelectorAll("button").forEach(b => { b.disabled = true; });
    skip.classList.add("hidden");
    next.classList.remove("hidden");
  }

  function answer(idx, btn) {
    if (st.solved || Date.now() - born < 400) return;  // abaikan ketukan tak sengaja
    const now = Date.now();
    if (st.tried.length) st.retries.push({ isNew: !st.tried.includes(idx), latency: now - st.tLast });
    st.tried.push(idx);
    if (idx === p.answer) {
      st.solved = true;
      btn.classList.add("ok");
      note.textContent = "🎉 Benar! " + p.penjelasan;
      speak("Benar! " + p.penjelasan);
      return lock();
    }
    btn.classList.add("bad");
    if (st.hints < maxH) {
      st.hints++;
      const petunjuk = p.hints[st.hints - 1];
      note.textContent = "💡 Petunjuk " + st.hints + "/" + maxH + ": " + petunjuk;
      speak("Petunjuk. " + petunjuk);
      skip.classList.remove("hidden");   // "Lewati" baru muncul setelah mencoba
      st.tLast = Date.now();
    } else {
      box.children[p.answer].classList.add("ok");
      note.textContent = "Jawabannya " + p.options[p.answer] + ". " + p.penjelasan;
      speak("Jawabannya " + p.options[p.answer] + ". " + p.penjelasan);
      lock();
    }
  }

  p.options.forEach((o, idx) =>
    box.append(h("button", { class: "opt", onClick: e => answer(idx, e.currentTarget) }, String(o))));

  mount(h("div", { class: "card" },
    h("div", { class: "row top" },
      h("small", {}, "Soal " + (i + 1) + "/" + set.length + " • " + p.konteks),
      canSpeak ? h("button", { class: "ghost mini", "aria-label": "Bacakan soal", onClick: () => speak(bacaan, true) }, "🔊") : null),
    h("progress", { value: i, max: set.length }),
    h("div", { class: "seq" }, p.seq.map(x => h("span", {}, String(x))), h("span", { class: "q" }, "?")),
    box, note,
    h("div", { class: "row" }, skip, next)));
  speak(bacaan);
}

function finish(session) {
  finalize(session);
  const ok = saveSession(session);
  // Siswa tidak melihat angka indeks: mencegah pelabelan
  mount(h("div", { class: "card" },
    h("h2", {}, "Selesai! 🎉"),
    h("p", {}, "Terima kasih sudah bermain. Hebat sudah mau mencoba sampai akhir!"),
    ok ? null : h("p", { class: "warn" }, "⚠️ Data gagal disimpan (penyimpanan penuh atau mode privat). Beri tahu guru."),
    h("button", { onClick: showHome }, "Pemain berikutnya")));
  speak("Selesai. Hebat sudah mau mencoba sampai akhir!");
}

/* ================= Mode guru ================= */
async function loadOpps() {
  if (OPPS) return OPPS;
  try {
    const r = await fetch("data/opportunities.json");
    const j = await r.json();
    if (Array.isArray(j)) OPPS = j.filter(o => o && typeof o.nama === "string");
  } catch (e) { /* luring tanpa cache: kosong */ }
  return OPPS || [];
}

function table(head, rows) {
  return h("div", { class: "scroll" }, h("table", {},
    h("thead", {}, h("tr", {}, head.map(x => h("th", {}, x)))),
    h("tbody", {}, rows.map(r => h("tr", {}, r.map(c => h("td", {}, c)))))));
}

function bar(label, v) {
  const fill = h("i");
  fill.style.width = Math.round(v * 100) + "%";
  return h("div", { class: "bar" },
    h("span", {}, label + ": " + Math.round(v * 100) + "%"),
    h("div", { class: "track" }, fill));
}

function gemCard(s, opps) {
  const match = matchOpportunities(s, opps);
  return h("div", { class: "gem" },
    h("strong", {}, s.nama + " — " + s.sekolah),
    h("div", {}, "Indeks " + s.index + " • rapor " + s.rapor + " • selisih +" + (s.index - s.rapor) +
      " • minat: " + CONFIG.minat[s.minat]),
    h("ul", {}, match.length
      ? match.map(o => {
          const u = safeUrl(o.url);
          return h("li", {},
            u ? h("a", { href: u, target: "_blank", rel: "noopener" }, o.nama) : o.nama,
            " (" + o.jenis + ") – " + o.info);
        })
      : h("li", {}, "Belum ada peluang yang cocok.")));
}

function openTeacher() {
  if (unlocked) return showTeacher();
  const exists = hasPin();
  const err = h("p", { class: "warn", role: "alert" });
  const f = h("form", { class: "card" },
    h("h2", {}, exists ? "Masuk Guru" : "Buat PIN Guru"),
    h("p", {}, exists ? "Masukkan PIN." : "Buat PIN 4–6 angka agar data siswa tidak dibuka sembarang orang."),
    h("label", {}, "PIN",
      h("input", { name: "pin", type: "password", inputmode: "numeric", pattern: "[0-9]{4,6}", maxlength: 6, required: true, autocomplete: "off" })),
    err,
    h("button", { type: "submit" }, exists ? "Masuk" : "Simpan PIN"));
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const pin = String(new FormData(f).get("pin"));
    let ok;
    if (exists) ok = await checkPin(pin);
    else { await setPin(pin); ok = true; }
    if (ok) { unlocked = true; showTeacher(); }
    else err.textContent = "PIN salah.";
  });
  mount(f);
}

async function showTeacher() {
  const sessions = loadSessions().sort((a, b) => b.index - a.index);
  const opps = await loadOpps();
  const gems = sessions.filter(s => s.kelas === "permata");
  const r = sessions.length >= 8 ? pearson(sessions.map(s => s.index), sessions.map(s => s.rapor)) : null;

  mount(
    h("div", { class: "card" },
      h("h2", {}, "💎 Permata Tersembunyi (" + gems.length + ")"),
      gems.length ? gems.map(s => gemCard(s, opps)) : h("p", {}, "Belum ada siswa yang terdeteksi.")),

    h("div", { class: "card" },
      h("h2", {}, "Semua Siswa (" + sessions.length + ")"),
      table(["Nama (ketuk)", "Sekolah", "Rapor", "Indeks", "Status"],
        sessions.map(s => [
          h("button", { class: "link", onClick: () => showDetail(s.id) }, s.nama),
          s.sekolah, s.rapor, s.index, LABEL[s.kelas] || "-"]))),

    h("div", { class: "card" },
      h("h2", {}, "Pemeriksaan Keadilan"),
      h("p", {}, "Jika sekolah dengan rapor rendah punya rata-rata indeks setara sekolah lain, instrumen tidak sekadar mencerminkan kualitas sekolah. Rata-rata dengan n kecil (⚠️) belum bisa dipercaya."),
      table(["Sekolah", "n", "Rata indeks", "Rata rapor", "Selisih"],
        schoolStats(sessions).map(x => [
          x.sekolah, x.n < CONFIG.minKelompokKeadilan ? x.n + " ⚠️" : x.n,
          x.rataIndeks, x.rataRapor, (x.selisih > 0 ? "+" : "") + x.selisih])),
      h("p", {}, r === null
        ? "Korelasi indeks–rapor muncul setelah minimal 8 siswa."
        : "Korelasi indeks–rapor (r) = " + r.toFixed(2) +
          ". Jika r mendekati 1, indeks hampir sama dengan rapor dan tidak menambah informasi. Jika mendekati 0, periksa apakah indeks valid. Interpretasi perlu analisis lanjutan.")),

    h("div", { class: "card" },
      h("h2", {}, "Data & Pengaturan"),
      h("div", { class: "col" },
        h("button", { onClick: exportCSV }, "Ekspor CSV"),
        h("button", { onClick: exportJSON }, "Ekspor JSON (untuk digabung)"),
        h("label", {}, "Impor JSON dari HP guru lain",
          h("input", { type: "file", accept: ".json,application/json", onChange: importFile })),
        h("button", { class: "ghost", onClick: changePin }, "Ganti PIN"),
        h("button", { class: "danger", onClick: wipe }, "Hapus semua data"))));
}

function showDetail(id) {
  const s = loadSessions().find(x => x.id === id);
  if (!s) return showTeacher();
  const d = s.detail;
  const byRule = {};
  s.results.forEach(x => { (byRule[x.rule] = byRule[x.rule] || {})[x.role] = x; });
  const fmt = x => (!x ? "-" : x.solved ? x.hints + " petunjuk" : "belum bisa");
  mount(
    h("div", { class: "card" },
      h("h2", {}, s.nama),
      h("p", {}, s.sekolah + " • minat: " + CONFIG.minat[s.minat]),
      h("p", {}, "Indeks " + s.index + " • rapor " + s.rapor + " • " + (LABEL[s.kelas] || "-")),
      bar("Lonjakan belajar", d.gain),
      bar("Perubahan strategi", d.strategy),
      bar("Ketekunan", d.persistence),
      h("h2", {}, "Kebutuhan petunjuk per aturan"),
      table(["Aturan", "Awal", "Akhir"],
        Object.entries(byRule).map(([rule, g]) => [NAMA_ATURAN[rule] || rule, fmt(g.pre), fmt(g.post)])),
      h("div", { class: "col" },
        h("button", { onClick: () => editRapor(s) }, "Ubah nilai rapor"),
        h("button", { class: "danger", onClick: () => {
          if (confirm("Hapus data " + s.nama + "?")) { deleteSession(s.id); showTeacher(); }
        } }, "Hapus siswa ini"),
        h("button", { class: "ghost", onClick: showTeacher }, "← Kembali"))));
}

function editRapor(s) {
  const v = prompt("Nilai rapor baru (0–100):", String(s.rapor));
  if (v === null) return;
  const n = Number(v);
  if (v.trim() === "" || !Number.isFinite(n) || n < 0 || n > 100) { alert("Masukkan angka 0–100."); return; }
  s.rapor = n;
  finalize(s);
  saveSession(s);
  showDetail(s.id);
}

async function changePin() {
  const p = prompt("PIN baru (4–6 angka):");
  if (p === null) return;
  if (/^\d{4,6}$/.test(p)) { await setPin(p); alert("PIN diganti."); }
  else alert("PIN harus 4–6 angka.");
}

function exportCSV() {
  const head = ["nama", "sekolah", "minat", "rapor", "indeks", "status", "lonjakan", "strategi", "ketekunan", "waktu"];
  const rows = loadSessions().map(s => [
    s.nama, s.sekolah, s.minat, s.rapor, s.index, s.kelas,
    r2(s.detail.gain), r2(s.detail.strategy), r2(s.detail.persistence),
    new Date(s.startedAt).toISOString()]);
  download("pelita-hasil.csv", "\uFEFF" + toCSV([head].concat(rows)), "text/csv;charset=utf-8");
}

function exportJSON() {
  download("pelita-data.json", JSON.stringify(loadSessions()), "application/json");
}

function importFile(e) {
  const input = e.target, f = input.files[0];
  if (!f) return;
  if (f.size > 2e6) { alert("File terlalu besar."); input.value = ""; return; }
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const n = mergeSessions(JSON.parse(rd.result));
      alert("Berhasil. Total data: " + n);
      showTeacher();
    } catch (err) { alert("Gagal impor: " + err.message); }
  };
  rd.readAsText(f);
}

function wipe() {
  if (confirm("Hapus SEMUA data siswa di HP ini? Ekspor dulu jika perlu.")) { clearAll(); showTeacher(); }
}

/* ================= Boot ================= */
let installEvt = null;
const installBtn = h("button", { class: "hidden", onClick: async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null;
  installBtn.classList.add("hidden");
} }, "⬇ Pasang");

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installEvt = e;
  installBtn.classList.remove("hidden");
});

nav.append(h("button", { onClick: showHome }, "Main"), h("button", { onClick: openTeacher }, "Guru"));
if (canSpeak) {
  const b = h("button", { "aria-label": "Suara soal", onClick: () => {
    suara = !suara;
    setPref("suara", suara ? "1" : "0");
    b.textContent = suara ? "🔊 Aktif" : "🔇 Mati";
    if (!suara) speechSynthesis.cancel();
  } }, suara ? "🔊 Aktif" : "🔇 Mati");
  nav.append(b);
}
nav.append(installBtn);

showHome();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  navigator.serviceWorker.ready.then(() => {
    statusEl.textContent = "✓ Siap dipakai tanpa internet";
    setTimeout(() => { statusEl.textContent = ""; }, 5000);
  });
}
