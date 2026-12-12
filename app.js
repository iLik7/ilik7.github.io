// Daftar proyek di hub.
// Nambah proyek baru = tambah SATU baris objek di PROYEK, simpan, push. Selesai.
//   judul    : nama yang tampil di kartu
//   url      : link tujuan (alamat lengkap, https://...)
//   rak      : "belajar" | "tools" | "bisnis" (atau rak baru, lihat RAK di bawah)
//   ket      : 1–2 kalimat penjelasan singkat
//   tag      : label kecil di pojok kartu (opsional)
const PROYEK = [
  { judul: "Kopi 101", url: "https://ilik7.github.io/kopi-101/", rak: "belajar", ket: "Belajar kopi dari kebun sampai cangkir: 6 babak, 30 bab, kuis, kalkulator rasio seduh sampai hitung HPP kedai.", tag: "30 bab" },
  { judul: "Pengetahuan Dunia", url: "https://ilik7.github.io/game-edukasi/", rak: "belajar", ket: "Game 3D jelajah pulau. Bedah batang pohon, kenalan sama xilem dan floem, catat di jurnal, lalu tes di kuis.", tag: "game 3D" },
  { judul: "Latihan CPNS & TOEFL", url: "https://ilik7.github.io/Test-codex/", rak: "belajar", ket: "Simulasi SKD format CAT lengkap timer dan passing grade, plus latihan TOEFL ITP, SKB dan psikotes.", tag: "simulasi" },
  { judul: "BTC Fundamental", url: "https://ilik7.github.io/BTC-Fundamental/", rak: "tools", ket: "Dashboard Bitcoin: fuel gauge siklus, time matrix 2027, simulator 500 hari dan tracker S&P 500.", tag: "dashboard" },
  { judul: "Barokah Ridho Ilahi", url: "https://barokahridhoilahi.com/", rak: "bisnis", ket: "Travel umroh dan haji dari Surabaya: pilihan paket, jadwal keberangkatan dan cara daftar.", tag: "umroh & haji" },
];

// Rak = kelompok kartu. warna ambil dari roast ramp Kopi 101 (data-babak 1–6).
const RAK = {
  belajar: { nama: "belajar", babak: 1, catatan: "buat yang mau pinter" },
  tools:   { nama: "tools",   babak: 3, catatan: "angka-angka & pasar" },
  bisnis:  { nama: "bisnis",  babak: 5, catatan: "usaha keluarga" },
};

const rakEl = document.getElementById("rak");
const chipsEl = document.getElementById("chips");
const hitungEl = document.getElementById("hitung");

function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") n.textContent = v; else n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c) n.append(c);
  return n;
}

function render() {
  let no = 0;
  for (const [kunci, info] of Object.entries(RAK)) {
    const isi = PROYEK.filter(p => p.rak === kunci);
    if (!isi.length) continue;
    const id = "rak-" + kunci;
    const grid = el("ul", { class: "grid", role: "list" });
    isi.forEach((p, i) => {
      no += 1;
      const miring = ((no * 37) % 5) - 2; // rotasi stempel statis, -2..2 derajat
      grid.append(el("li", {}, el("a", {
        class: "kartu", href: p.url, "data-babak": String(info.babak),
        style: `--miring:${miring}deg`,
      }, [
        el("span", { class: "no", "aria-hidden": "true", text: String(no).padStart(2, "0") }),
        p.tag ? el("span", { class: "tag", text: p.tag }) : null,
        el("h3", { class: "judul", text: p.judul }),
        el("p", { class: "ket", text: p.ket }),
        el("span", { class: "buka" }, [
          el("span", { text: "buka" }),
          el("span", { class: "host", text: new URL(p.url).host + new URL(p.url).pathname.replace(/\/$/, "") }),
          el("span", { "aria-hidden": "true", text: "→" }),
        ]),
      ])));
    });
    const seksi = el("section", { class: "seksi", "data-rak": kunci, "data-babak": String(info.babak), "aria-labelledby": id }, [
      el("div", { class: "kepala" }, [
        el("h2", { id, text: info.nama + "." }),
        el("span", { class: "jumlah", text: isi.length + " proyek" }),
        el("span", { class: "tangan catatan", "aria-hidden": "true", text: info.catatan }),
      ]),
      grid,
    ]);
    rakEl.append(seksi);
  }
  hitungEl.textContent = PROYEK.length + " proyek";
}

function chips() {
  const pilihan = [["semua", "semua"], ...Object.entries(RAK).filter(([k]) => PROYEK.some(p => p.rak === k)).map(([k, v]) => [k, v.nama])];
  for (const [kunci, nama] of pilihan) {
    const b = el("button", { type: "button", class: "chip", "aria-pressed": kunci === "semua" ? "true" : "false", "data-saring": kunci, text: nama });
    b.addEventListener("click", () => saring(kunci));
    chipsEl.append(b);
  }
}

function saring(kunci) {
  chipsEl.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.saring === kunci)));
  let n = 0;
  rakEl.querySelectorAll(".seksi").forEach(s => {
    const tampil = kunci === "semua" || s.dataset.rak === kunci;
    s.hidden = !tampil;
    if (tampil) n += s.querySelectorAll(".kartu").length;
  });
  hitungEl.textContent = n + " proyek";
}

render();
chips();
