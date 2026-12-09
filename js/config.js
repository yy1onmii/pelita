export const CONFIG = {
  versi: 1,
  // Bobot indeks: hipotesis awal, harus dikalibrasi lewat uji coba
  bobot: { lonjakan: 0.5, strategi: 0.25, ketekunan: 0.25 },
  ambang: { unggul: 65, berkembang: 40, permataIndeks: 65, permataSelisih: 20 },
  jedaMinimalMs: 1500,       // jeda minimum agar percobaan ulang dianggap "dipikirkan"
  minKelompokKeadilan: 5,    // di bawah ini, rata-rata sekolah belum bisa dipercaya
  minat: {
    sains: "Sains & Matematika",
    teknologi: "Teknologi & Komputer",
    sosial: "Sosial & Ekonomi",
    seni: "Seni & Bahasa",
    belum: "Belum tahu"
  }
};
