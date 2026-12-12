# ilik7.github.io — rak proyek

Halaman depan yang ngumpulin semua web buatan Gilang (iLik7) dalam satu tempat. Pengunjung tinggal pilih kartu, klik, langsung kebuka.

**Live:** https://ilik7.github.io/

Statis murni: `index.html` + `style.css` + `app.js`. Ga ada build step, ga ada pelacak, ga ada analytics.

## Nambah proyek baru

Buka `app.js`, tambah **satu baris** di array `PROYEK`:

```js
{ judul: "Nama Proyek", url: "https://ilik7.github.io/nama-repo/", rak: "belajar", ket: "Satu-dua kalimat penjelasan.", tag: "label kecil" },
```

- `rak` pilih `belajar`, `tools` atau `bisnis`. Mau rak baru? Tambah satu entri di objek `RAK` (nama, nomor warna `babak` 1–6, catatan tangan).
- Urutan kartu ngikutin urutan baris di array.
- Commit, push ke `main`, GitHub Pages update sendiri dalam 1–2 menit.

Jangan lupa: repo proyeknya sendiri harus udah nyalain GitHub Pages (Settings → Pages) biar link-nya hidup.

## Desain

Visual ngikutin `DESIGN.md` di repo [kopi-101](https://github.com/ilik7/kopi-101): kertas krem, tinta espresso, aksen ceri, warna rak dari roast ramp (`data-babak`). Komponen baru di sini:

- **Kartu proyek** — turunan Content card + Kartu babak: Krema, border tinta 1.5px, `--radius-card`, strip atas 8px `var(--babak)`, nomor mono, stempel tag miring, judul Fraunces 600, keterangan Geist Seduh, baris "buka → host" dipisah garis Garis. Bisa diklik, jadi pakai `--shadow-ink` (naik waktu hover, turun waktu ditekan).
- **Kepala rak** — judul rak Fraunces 600 warna `var(--babak)`, jumlah proyek mono, catatan Caveat, garis putus-putus tinta di bawah.
