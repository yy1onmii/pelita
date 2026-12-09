// Generator soal. Tiap aturan punya soal awal (pre) dan soal akhir (post)
// dengan angka dan tampilan berbeda, untuk mengukur transfer belajar.

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sgn = n => (n > 0 ? "+" : "-") + Math.abs(n);

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const NAMA_ATURAN = {
  "pola-ulang": "Pola gambar berulang",
  "tambah-tetap": "Tambah tetap",
  "selisih-naik": "Selisih yang naik",
  "kali-tetap": "Kali tetap",
  "dua-deret": "Dua deret bergantian",
  "fibonacci": "Jumlah dua angka"
};

const KONTEKS = {
  pre: ["Ikan di jaring tiap jam", "Tunas bambu bertambah", "Telur ayam tiap hari", "Pengunjung warung"],
  post: ["Hasil panen (kg) tiap hari", "Buku di perpustakaan desa", "Stok barang di toko", "Bibit yang tumbuh"]
};

const GAMBAR = {
  pre: [
    { nama: "Hasil laut di pasar", isi: ["🐟", "🦀", "🐚", "🐙", "🐬", "🐳"] },
    { nama: "Hewan di desa", isi: ["🐄", "🐓", "🐐", "🐖", "🐑", "🐴"] }
  ],
  post: [
    { nama: "Hasil kebun", isi: ["🌾", "🍌", "🍍", "🌽", "🍎", "🍉"] },
    { nama: "Alam sekitar", isi: ["⭐", "🌙", "☀️", "☁️", "🔥", "🌊"] }
  ]
};

// 4 pilihan jawaban: jawaban benar + 3 pengecoh yang masuk akal
function numOptions(ans, wrong) {
  const set = new Set(wrong.filter(w => Number.isInteger(w) && w > 0 && w !== ans));
  for (let k = 1; set.size < 3; k++) {
    const c = ans + (k % 2 ? k : -k);
    if (c > 0 && c !== ans) set.add(c);
  }
  const options = shuffle([ans, ...Array.from(set).slice(0, 3)]);
  return { options, answer: options.indexOf(ans) };
}

const GEN = {
  "pola-ulang"(role) {
    const pool = pick(GAMBAR[role]);
    const L = rnd(3, 4), k = rnd(1, L - 1);
    const isi = shuffle(pool.isi);
    const siklus = isi.slice(0, L);
    const options = shuffle(isi.slice(0, 4));
    const seq = Array.from({ length: 2 * L + k }, (_, i) => siklus[i % L]);
    const ans = siklus[k];
    return {
      rule: "pola-ulang", konteks: pool.nama, seq, options, answer: options.indexOf(ans),
      hints: [
        "Cari kelompok gambar yang terus berulang.",
        "Kelompoknya ada " + L + " gambar: " + siklus.join(" ") + ".",
        "Kelompok terakhir baru sampai gambar ke-" + k + ". Gambar ke-" + (k + 1) + " kelompok itu apa?"
      ],
      penjelasan: "Kelompok " + siklus.join("") + " terus berulang."
    };
  },

  "tambah-tetap"(role) {
    const a = rnd(2, 15), d = rnd(3, 9);
    const seq = [0, 1, 2, 3].map(i => a + i * d);
    const last = seq[3], ans = last + d;
    return {
      rule: "tambah-tetap", konteks: pick(KONTEKS[role]), seq,
      ...numOptions(ans, [ans + 1, ans - 1, ans + d, ans - d]),
      hints: [
        "Hitung selisih antara dua angka yang bersebelahan.",
        "Selisihnya selalu sama: +" + d + ".",
        "Tambahkan " + d + " ke " + last + "."
      ],
      penjelasan: "Setiap angka bertambah " + d + ". Jadi " + last + " + " + d + " = " + ans + "."
    };
  },

  "selisih-naik"(role) {
    const a = rnd(1, 9), d0 = rnd(1, 3);
    const seq = [a];
    let diff = d0;
    for (let i = 0; i < 4; i++) { seq.push(seq[i] + diff); diff++; }
    const last = seq[4], nd = d0 + 4, ans = last + nd;
    return {
      rule: "selisih-naik", konteks: pick(KONTEKS[role]), seq,
      ...numOptions(ans, [last + (nd - 1), ans + 1, ans - 1, ans + 2]),
      hints: [
        "Hitung selisih antara dua angka yang bersebelahan.",
        "Selisihnya +" + d0 + ", +" + (d0 + 1) + ", +" + (d0 + 2) + ", +" + (d0 + 3) + ". Selisihnya ikut naik 1 tiap langkah.",
        "Selisih berikutnya +" + nd + ". Tambahkan ke " + last + "."
      ],
      penjelasan: "Selisih naik " + d0 + ", " + (d0 + 1) + ", " + (d0 + 2) + ", " + (d0 + 3) + ", lalu " + nd + ". Jadi " + last + " + " + nd + " = " + ans + "."
    };
  },

  "kali-tetap"(role) {
    const a = rnd(1, 3), r = rnd(2, 4);
    const seq = [0, 1, 2, 3].map(i => a * r ** i);
    const last = seq[3], ans = last * r;
    return {
      rule: "kali-tetap", konteks: pick(KONTEKS[role]), seq,
      ...numOptions(ans, [last + (last - seq[2]), last * (r + 1), ans + r, ans - r]),
      hints: [
        "Bandingkan tiap angka dengan angka sebelumnya: ditambah atau dikali?",
        seq[1] + " = " + seq[0] + " × " + r + " dan " + seq[2] + " = " + seq[1] + " × " + r + ".",
        "Kalikan " + last + " dengan " + r + "."
      ],
      penjelasan: "Setiap angka dikali " + r + ". Jadi " + last + " × " + r + " = " + ans + "."
    };
  },

  "dua-deret"(role) {
    const a = rnd(2, 20), da = rnd(2, 5);
    const turun = Math.random() < 0.5;
    const db = rnd(5, 12) * (turun ? -1 : 1);
    const b = turun ? rnd(60, 100) : rnd(5, 30);
    const A = [0, 1, 2, 3].map(i => a + i * da);
    const B = [0, 1, 2, 3].map(i => b + i * db);
    const tanyaA = Math.random() < 0.5;
    const seq = [A[0], B[0], A[1], B[1], A[2], B[2]];
    if (!tanyaA) seq.push(A[3]);
    const D = tanyaA ? A : B, step = tanyaA ? da : db, other = tanyaA ? B[3] : A[3];
    const ans = D[3], nama = tanyaA ? "pertama" : "kedua";
    return {
      rule: "dua-deret", konteks: pick(KONTEKS[role]), seq,
      ...numOptions(ans, [other, ans + 1, ans - 1, ans + (tanyaA ? db : da)]),
      hints: [
        "Pisahkan angka urutan ganjil (ke-1, 3, 5) dari urutan genap (ke-2, 4, 6).",
        "Deret pertama: " + A.slice(0, 3).join(", ") + ", … Deret kedua: " + B.slice(0, 3).join(", ") + ", …",
        "Angka yang dicari ada di deret " + nama + ". Deret itu berubah " + sgn(step) + " tiap langkah."
      ],
      penjelasan: "Dua deret bergantian. Deret " + nama + " berubah " + sgn(step) + " tiap langkah, jadi " + D[2] + " " + sgn(step) + " = " + ans + "."
    };
  },

  "fibonacci"(role) {
    const a = rnd(1, 4), b = rnd(1, 5);
    const seq = [a, b];
    for (let i = 2; i < 6; i++) seq.push(seq[i - 1] + seq[i - 2]);
    const x = seq[4], y = seq[5], ans = x + y;
    return {
      rule: "fibonacci", konteks: pick(KONTEKS[role]), seq,
      ...numOptions(ans, [2 * y - x, ans + 1, ans - 1, y * 2]),
      hints: [
        "Coba jumlahkan dua angka yang berurutan.",
        seq[0] + " + " + seq[1] + " = " + seq[2] + ", lalu " + seq[1] + " + " + seq[2] + " = " + seq[3] + ".",
        "Jumlahkan dua angka terakhir: " + x + " + " + y + "."
      ],
      penjelasan: "Setiap angka adalah jumlah dua angka sebelumnya. " + x + " + " + y + " = " + ans + "."
    };
  }
};

// 12 soal: 6 aturan (acak urutan) di fase awal, lalu 6 aturan yang sama di fase akhir
export function buildSet() {
  const rules = Object.keys(GEN);
  const make = role => shuffle(rules).map(rule => ({ id: rule + "-" + role, role, ...GEN[rule](role) }));
  return make("pre").concat(make("post"));
}
