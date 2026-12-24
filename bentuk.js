// Semua bentuk balok di hub: huruf (GLIF) dan benda (BENTUK).
// 1 karakter / 1 koordinat = 1 balok. Ga ada hubungannya sama three.js, isinya cuma posisi dan warna.

// ---------- Huruf ----------
// Tinggi wajib 24 baris, lebar bebas. "#" = ada balok. Mau huruf baru? Gambar aja di sini.
const batang = (isi, n) => Array(n).fill(isi).join("\n");
export const GLIF = {
  i: `.######.
${batang("########", 5)}
.######.
........
........
.######.
${batang("########", 13)}
.######.`,
  l: `.######.
${batang("########", 22)}
.######.`,
  k: `.######...........
${batang("########..........", 8)}
########..#######.
########.########.
################..
###############...
##############....
#############.....
############......
############......
#############.....
##############....
###############...
################..
#################.
########.#########
.######...#######.`,
  7: `.##############.
${batang("################", 5)}
.###############
........########
........########
.......########.
.......########.
.......########.
......########..
......########..
......########..
.....########...
.....########...
.....########...
....########....
....########....
....########....
...########.....
...########.....
....######......`,
  "!": `.######.
${batang("########", 13)}
.######.
........
........
.######.
${batang("########", 5)}
.######.`,
};

const TEBAL = 6; // tebal huruf ke arah belakang

// ---------- Tukang cetak ----------
// Acak yang hasilnya selalu sama, biar bentuknya ga berubah tiap dibuka.
function dadu(benih) {
  return () => {
    benih = (benih + 0x6d2b79f5) | 0;
    let t = Math.imul(benih ^ (benih >>> 15), 1 | benih);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Cetak {
  isi = new Map();
  kunci(x, y, z, b) { return (((b * 128 + x + 64) * 128 + y + 64) * 128) + z + 64; }
  ada(x, y, z, b = 0) { return this.isi.has(this.kunci(x, y, z, b)); }
  // bagian = nomor kelompok yang geraknya barengan (0 = diam). hidup = data buat balok yang gerak sendiri.
  taruh(x, y, z, warna, bagian = 0, hidup = null) {
    this.isi.set(this.kunci(x, y, z, bagian), { x, y, z, warna, bagian, hidup });
  }
  // Isi semua sel di kotak [x0..x1, y0..y1, z0..z1] yang lolos uji. Warna boleh teks atau fungsi.
  ruang([x0, x1, y0, y1, z0, z1], uji, warna, bagian = 0) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      if (!uji || uji(x, y, z)) this.taruh(x, y, z, typeof warna === "function" ? warna(x, y, z) : warna, bagian);
    }
  }
  // Buang balok yang ketutup semua sisinya, terus hitung "teduh": pojokan yang kejepit jadi lebih gelap.
  // simpan(b) = true buat balok yang wajib tetap ada walau ketutup (nanti kebuka waktu bendanya gerak).
  selesai(simpan = (b) => b.hidup) {
    const hasil = [];
    for (const b of this.isi.values()) {
      const { x, y, z, bagian: g } = b;
      if (!simpan(b) && this.ada(x + 1, y, z, g) && this.ada(x - 1, y, z, g) && this.ada(x, y + 1, z, g)
        && this.ada(x, y - 1, z, g) && this.ada(x, y, z + 1, g) && this.ada(x, y, z - 1, g)) continue;
      let tetangga = -1;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) if (this.ada(x + i, y + j, z + k, g)) tetangga++;
      hasil.push({ ...b, teduh: 1 - 0.4 * Math.min(1, Math.max(0, (tetangga - 17) / 8)) });
    }
    return hasil;
  }
}

export function cetakHuruf(teks) {
  const baris = (GLIF[teks] || GLIF["!"]).split("\n");
  const lebar = Math.max(...baris.map((b) => b.length));
  const c = new Cetak();
  baris.forEach((b, r) => [...b].forEach((isi, x) => {
    if (isi === "#") for (let z = 0; z < TEBAL; z++) c.taruh(x, baris.length - 1 - r, z, "#fff");
  }));
  const balok = c.selesai();
  for (const b of balok) {
    b.x -= (lebar - 1) / 2;
    b.y -= (baris.length - 1) / 2;
    b.z -= (TEBAL - 1) / 2;
  }
  return { lebar, balok };
}

// ---------- Benda ----------
// Tiap benda punya:
//   balok   : daftar balok
//   lebar   : tempat yang dipakai di barisnya, dalam balok
//   hadap   : [miring depan-belakang, noleh kiri-kanan] waktu dipajang, radian
//   bagian  : fungsi gerak per kelompok, isi objek { x, y, z, rx, ry, rz } dengan poros px, py, pz
//   gerak   : (t, balok, keluar) buat balok yang gerak sendiri, isi keluar.dx/dy/dz/s
//   goyang  : (t, keluar) gerakan seluruh benda
// t = detik sejak hurufnya disentuh.
const halus = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// Pengetahuan Dunia: pulau kecil, pohonnya kebuka selapis-selapis kayak lagi dibedah.
function pohon() {
  const c = new Cetak(), r = dadu(7);
  const pilih = (...w) => w[Math.floor(r() * w.length)];
  const cakram = (y, rx, rz, warna) => c.ruang([-11, 11, y, y, -8, 8], (x, _, z) => (x / rx) ** 2 + (z / rz) ** 2 <= 1, warna);
  cakram(-7, 9.6, 7.4, () => pilih("#5BC94F", "#4FBB47", "#66D158"));
  cakram(-8, 9.2, 7, () => pilih("#8F5B33", "#9C6539"));
  cakram(-9, 7.8, 5.8, () => pilih("#7A4A28", "#87532E"));
  cakram(-10, 5.4, 4.2, () => pilih("#8E93A6", "#7E8397"));
  cakram(-11, 2.8, 2.4, () => pilih("#7E8397", "#6F7488"));
  c.ruang([-1, 1, -6, 0, -1, 1], (x, _, z) => Math.abs(x) + Math.abs(z) < 2, () => pilih("#7A4B2A", "#8A5631"));
  const daun = [[0, 4.6, 0, 7.4, 5.6, 6.2], [-4.6, 2.2, 1, 4.2, 3.4, 4], [4.8, 2.8, -0.5, 4.2, 3.6, 4]];
  const didalam = (x, y, z) => daun.some(([a, b, d, i, j, k]) => ((x - a) / i) ** 2 + ((y - b) / j) ** 2 + ((z - d) / k) ** 2 <= 1);
  c.ruang([-10, 10, -2, 11, -7, 7], didalam, (x, y, z) => {
    // bagian dalam: kelihatan waktu tajuknya kebuka
    if ([1, -1].every((d) => didalam(x + d, y, z) && didalam(x, y, z + d))) return Math.hypot(x, z) < 1.6 ? "#C98B4F" : Math.hypot(x, z) < 2.6 ? "#F0C98A" : "#B9EE7C";
    const tinggi = y + (r() - 0.5) * 3 - x * 0.25;
    if (z > 1 && r() < 0.04) return "#FF5A3C";
    return tinggi > 6 ? "#6FDB5C" : tinggi > 2.5 ? "#3FB950" : "#258A41";
  });
  for (const [x, z, w] of [[-7, 3, "#fff"], [-5, 5, "#FF8FB1"], [4, 5, "#fff"], [7, 2, "#FFD23F"], [2, 6, "#FF8FB1"]]) c.taruh(x, -6, z, w);
  // berlian kuning, penanda objek di gamenya
  c.ruang([6, 10, 8, 12, -2, 2], (x, y, z) => Math.abs(x - 8) + Math.abs(y - 10) + Math.abs(z) <= 2, (x, y) => (y > 10 ? "#FFF0A0" : "#FFD21F"), 1);
  const lapis = (y) => (y < -9 ? -2 : y < -7 ? -1 : y < 1 ? 0 : y < 4 ? 1 : y < 7 ? 2 : 3);
  for (const b of c.isi.values()) b.hidup = { naik: b.bagian ? 1 : lapis(b.y) };
  const balok = c.selesai((b) => lapis(b.y) !== lapis(b.y + 1));
  return {
    balok, lebar: 20, hadap: [0.22, -0.3],
    bagian: [null, (t, m) => { m.px = 8; m.py = 10; m.ry = t * 2.2; m.y = Math.sin(t * 3) * 0.7; }],
    gerak: (t, b, k) => { k.dy = (b.hidup.naik + 0.6) * 1.05 * halus(0.8, 1.4, t % 3.6) * (1 - halus(2.5, 3.1, t % 3.6)); },
    goyang: (t, k) => { k.ry = Math.sin(t * 0.9) * 0.45; },
  };
}

// Latihan CPNS & TOEFL: lembar jawaban yang lagi dibuletin pensil.
function ujian() {
  const c = new Cetak();
  const kunci = [1, 3, 0, 2, 1], kolom = [-5, -2, 1, 4], baris = [4, 1, -2, -5, -8];
  c.ruang([-8, 7, -11, 11, 0, 0], (x, y) => !((x === -8 || x === 7) && Math.abs(y) === 11), "#F6F8FF");
  c.ruang([-6, 1, 8, 9, 0, 0], null, "#FF6F91");
  c.ruang([4, 5, 8, 9, 0, 0], null, "#FFC93C");
  baris.forEach((y, r) => {
    c.taruh(-7, y, 0, "#8E9BCB");
    kolom.forEach((x, k) => {
      for (const i of [0, 1]) for (const j of [0, 1]) {
        c.taruh(x + i, y - j, 0, "#B4C0EA");
        if (k === kunci[r]) c.taruh(x + i, y - j, 1, "#1B2140", 0, { r });
      }
    });
  });
  // pensil berdiri, ujungnya di titik nol; dimiringin sama fungsi geraknya
  const p = (x, z) => Math.abs(x) < 3 && Math.abs(z) < 3 && Math.abs(x) + Math.abs(z) < 4;
  c.ruang([-2, 2, 0, 17, -2, 2], (x, y, z) => {
    if (y < 2) return x === 0 && z === 0;
    if (y < 4) return Math.abs(x) + Math.abs(z) < 2;
    if (y < 6) return Math.abs(x) < 2 && Math.abs(z) < 2;
    return p(x, z);
  }, (x, y, z) => {
    if (y < 2) return "#20243A";
    if (y < 6) return "#F2CC96";
    if (y < 14) return Math.abs(x) === 2 && Math.abs(z) < 2 ? "#F5A800" : Math.abs(x) + Math.abs(z) === 3 ? "#FFB90A" : "#FFD12E";
    if (y < 16) return "#C9D2E3";
    return "#FF7D9C";
  }, 1);
  const LANGKAH = 0.44, MULAI = 0.75, PUTAR = LANGKAH * 5 + 1.3;
  const titik = kunci.map((k, r) => [kolom[k] + 0.5, baris[r] - 0.5]);
  return {
    balok: c.selesai(), lebar: 21, hadap: [-0.05, 0.3],
    bagian: [null, (t, m) => {
      const u = Math.max(0, t - MULAI) % PUTAR, r = Math.min(4, Math.floor(u / LANGKAH));
      const a = titik[(r + 4) % 5], b = titik[r], f = u >= LANGKAH * 5 ? 1 : halus(0, 0.4, u / LANGKAH - r);
      const coret = u < LANGKAH * 5 && f === 1 ? 1 : 0;
      const angkat = Math.sin(f * Math.PI) * 1.6 + (coret ? 0 : f === 1 ? 1.4 : 0);
      m.x = a[0] + (b[0] - a[0]) * f + Math.sin(t * 34) * 0.55 * coret;
      m.y = a[1] + (b[1] - a[1]) * f + Math.cos(t * 41) * 0.45 * coret;
      m.z = 1.9 + angkat;
      m.rz = -0.95; m.rx = 0.3;
    }],
    gerak: (t, b, k) => {
      const u = t < MULAI ? -1 : (t - MULAI) % PUTAR;
      k.s = u > (b.hidup.r + 0.7) * LANGKAH && u < PUTAR - 0.2 ? 1 : 0;
    },
    goyang: (t, k) => { k.ry = Math.sin(t * 0.8) * 0.22; },
  };
}

// BTC Fundamental: koin muter di atas candle yang naik turun.
function koin() {
  const c = new Cetak();
  const B = ["..#.#...", "######..", ".##..##.", ".##..##.", ".#####..", ".##..##.", ".##...##", ".##..##.", "######..", "..#.#..."];
  const R = 8.6;
  const jauh = (x, y) => x * x + (y - 5) ** 2;
  c.ruang([-9, 9, -4, 14, -1, 1], (x, y) => jauh(x, y) <= R * R, (x, y) => (jauh(x, y) > (R - 1.7) ** 2 ? "#F07C0C" : "#FFA41F"), 1);
  B.forEach((b, r) => [...b].forEach((isi, k) => {
    if (isi !== "#") return;
    const x = k - 3, y = 9 - r;
    c.taruh(x, y, 2, "#FFF6DC", 1);
    c.taruh(-x, y, -2, "#FFF6DC", 1);
  }));
  for (let i = 0; i < 5; i++) {
    const naik = i !== 1 && i !== 3;
    for (let y = 0; y < 9; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
      if (y > 6 && (x || z)) continue; // baris 7 dan 8 = sumbu
      c.taruh(-8 + i * 4 + x, -12 + y, z, naik ? "#12A566" : "#F4504A", 0, { i, y });
    }
  }
  return {
    balok: c.selesai(), lebar: 20, hadap: [0.1, 0],
    bagian: [null, (t, m) => {
      const u = t / 1.7, n = Math.floor(u);
      m.py = 5; m.ry = Math.PI * (n + halus(0.35, 1, u - n)); m.y = Math.sin(t * 2.4) * 0.5;
    }],
    gerak: (t, b, k) => {
      const { i, y } = b.hidup;
      const tinggi = 3.6 + 1.9 * Math.sin(t * 2.1 + i * 1.7) + 1.1 * Math.sin(t * 3.7 + i * 2.9);
      if (y > 6) { // sumbu tipis selalu nongkrong di pucuk candle
        k.s = 0.45;
        k.dy = tinggi - 0.5 + 0.2 + (y - 7) * 0.45 - y;
      } else {
        k.s = Math.min(1, Math.max(0, tinggi - y));
        k.dy = (k.s - 1) / 2;
      }
    },
    goyang: (t, k) => { k.ry = Math.sin(t * 0.8) * 0.2; },
  };
}

// Kopi 101: cangkir blirik hijau, isinya kopi tubruk, ada uapnya.
function cangkir() {
  const c = new Cetak(), r = dadu(19);
  const blirik = () => { const a = r(); return a < 0.2 ? "#F4FBF2" : a < 0.36 ? "#8FCFA4" : a < 0.68 ? "#1F8A55" : "#17764A"; };
  const jari = (y) => (y < -6 ? 4.6 : y < -5 ? 5.6 : 6.3 + (y + 5) * 0.12);
  c.ruang([-8, 8, -7, 4, -8, 8], (x, y, z) => {
    const d = Math.hypot(x, z);
    return d <= jari(y) && (y <= 2 || d > jari(y) - 1.25);
  }, (x, y, z) => {
    const d = Math.hypot(x, z), dalam = d <= jari(y) - 1.25;
    if (y === 4) return "#123A5C";
    if (y === 2 && dalam) return d > jari(2) - 2.3 ? "#A5693A" : r() < 0.07 ? "#8A5229" : "#3B1D0F";
    return blirik();
  });
  // sisi dalam bibir cangkir putih
  for (const b of c.isi.values()) if (b.y > 2 && b.y < 4 && Math.hypot(b.x, b.z) < jari(b.y) - 0.6) b.warna = "#FDFEFB";
  c.ruang([5, 12, -6, 3, -1, 1], (x, y, z) => { const d = Math.hypot(x - 7, y + 1.4); return d > 2.2 && d <= 4.1 && x > 6 && Math.abs(z) < 2; }, (x, y, z) => (z ? blirik() : "#123A5C"));
  c.ruang([-11, 11, -9, -8, -11, 11], (x, y, z) => { const d = Math.hypot(x, z); return y === -9 ? d <= 7 : d <= 10.6; },
    (x, y, z) => (y === -8 && Math.hypot(x, z) > 9.6 ? "#123A5C" : blirik()));
  for (let a = 0; a < 3; a++) for (let n = 0; n < 9; n++) {
    c.taruh([-3, 1, 3][a], 5 + n, [1, -2, 2][a], "#fff", 0, { fase: n / 9 + a * 0.31, a });
  }
  const balok = c.selesai();
  for (const b of balok) b.y += 1;
  return {
    balok, lebar: 23, hadap: [0.53, -0.3],
    gerak: (t, b, k) => {
      const { fase, a } = b.hidup, p = (t * 0.32 + fase) % 1;
      k.dy = 3 + p * 12 - b.y;
      k.dx = Math.sin(p * 7 + a * 2 + t * 0.6) * (0.6 + p * 1.6);
      k.s = Math.sin(p * Math.PI) ** 0.8 * 1.2 * halus(0.4, 1, t);
      k.langsung = p < 0.06;
    },
    goyang: (t, k) => { k.ry = Math.sin(t * 0.9) * 0.35; k.rz = Math.sin(t * 1.3) * 0.05; },
  };
}

// Umroh: koper jamaah, pakai sabuk pengaman dan gagang yang ketarik.
function koper() {
  const c = new Cetak();
  const sudut = (x, y) => Math.abs(x) > 6 && (y > 5 || y < -9);
  c.ruang([-7, 7, -10, 6, -3, 3], (x, y, z) => !sudut(x, y) && !(Math.abs(z) === 3 && (Math.abs(x) === 7 || y === 6 || y === -10)),
    (x, y, z) => {
      if (y >= -3 && y <= -1) return Math.abs(x) <= 1 && z > 2 ? "#FFF6DC" : "#0A4634";
      return Math.abs(x) % 3 === 2 && Math.abs(z) === 3 ? "#E39A14" : "#FFBE2E";
    });
  c.ruang([-1, 1, -4, 0, 4, 4], (x, y) => Math.abs(x) === 1 || y === -4 || y === 0, "#FFF6DC");
  c.ruang([-2, 2, 7, 8, 0, 1], (x, y) => y === 8 || Math.abs(x) === 2, "#0A4634");
  for (const x of [-5, 5]) for (const z of [-2, 2]) c.ruang([x - 1, x, -12, -11, z, z], null, "#14202B");
  // gagang tarik
  c.ruang([-4, 4, 3, 13, -2, -2], (x, y) => Math.abs(x) === 4 || y >= 12, (x, y) => (y >= 12 ? "#14202B" : "#D5DEE8"), 1);
  // label nama
  c.ruang([-1, 1, -5, 0, 0, 0], (x, y) => y < 0 || x === 0, (x, y) => (y === 0 ? "#14202B" : y === -3 && x < 1 ? "#F4504A" : "#fff"), 2);
  return {
    balok: c.selesai(), lebar: 17, hadap: [0.12, -0.5],
    bagian: [null,
      (t, m) => { m.y = -6.5 * (1 - halus(0.5, 1, t) * (1 - halus(2.6, 3.1, t % 3.8))); },
      (t, m) => { m.x = 4.6; m.y = 7.4; m.z = 4.2; m.rz = Math.sin(t * 5.2) * 0.35; },
    ],
    goyang: (t, k) => { const l = Math.max(0, Math.sin(t * 5.2)); k.y = l * 1.3; k.rz = Math.sin(t * 2.6) * 0.07; k.ry = Math.sin(t * 0.8) * 0.3; },
  };
}

// Bentuk bawaan buat proyek baru yang belum punya benda sendiri: jendela browser + kursor.
function jendela() {
  const c = new Cetak();
  c.ruang([-10, 10, -8, 8, -1, 0], (x, y) => !(Math.abs(x) === 10 && Math.abs(y) === 8), (x, y) => (y > 5 ? "#2A2F4F" : "#F6F8FF"));
  [["#FF5F57", -8], ["#FFC02E", -5], ["#2BC840", -2]].forEach(([w, x]) => c.ruang([x, x + 1, 6, 7, 1, 1], null, w));
  c.ruang([-8, -1, -5, 3, 1, 1], null, "#FF8A3D");
  for (const [y, p] of [[3, 7], [1, 5], [-1, 7], [-3, 4]]) c.ruang([1, 1 + p, y, y, 1, 1], null, "#A9B4DA");
  const panah = ["#......", "##.....", "###....", "####...", "#####..", "######.", "####...", "#.##...", "...##.."];
  panah.forEach((b, r) => [...b].forEach((isi, x) => { if (isi === "#") for (const z of [0, 1]) c.taruh(x, -r, z, "#14182E", 1); }));
  return {
    balok: c.selesai(), lebar: 21, hadap: [0, -0.4],
    bagian: [null, (t, m) => { const k = Math.max(0, Math.sin(t * 4)) ** 6; m.x = 1 + Math.sin(t * 1.3) * 3; m.y = -2 + Math.cos(t * 1.7) * 2; m.z = 4 - k * 2; }],
    goyang: (t, k) => { k.ry = Math.sin(t * 0.8) * 0.3; },
  };
}

export const BENTUK = { pohon, ujian, koin, cangkir, koper, jendela };
