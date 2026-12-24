# ilik7.github.io

Halaman depan semua situs iLik7. Namanya lima huruf, situsnya lima, jadi tiap huruf itu satu pintu. Hurufnya dari balok 3D: disentuh, baloknya nyusun ulang jadi benda; diklik, langsung masuk ke situsnya.

**Live:** https://ilik7.github.io/

## Nambah situs

1. Di `index.html`, tambah satu `<a>` di dalam `<nav class="huruf">`:

   ```html
   <a href="https://ilik7.github.io/nama-repo/" data-huruf="!" data-dunia="#FF9ECF" data-tinta="#3A0520" data-sampul="#FFFFFF">
     <span class="nama">Nama Situs</span>
     <span class="ket">Satu kalimat soal isinya.</span>
   </a>
   ```

2. Ganti "Lima huruf, lima situs" di `<h1>` sama di bagian `<head>`.

Arti tiap `data-` ada di komentar `index.html`. Tanpa `data-bentuk`, bendanya jendela browser. Huruf yang udah digambar: `i`, `l`, `k`, `7`, `!`. Huruf atau benda baru digambar di `bentuk.js`, satu karakter = satu balok.

## Isi

| File | Buat apa |
| --- | --- |
| `index.html` | Daftar situs. Link biasa, jadi tetap jalan tanpa WebGL atau JavaScript |
| `bentuk.js` | Gambar huruf dan benda |
| `hub.js` | Fisika balok, warna, tata letak, sentuhan |
| `style.css` | Tulisan dan warna awal |
| `vendor/three.js` | three.js r188, cuma bagian yang dipakai |

## Coba di komputer

Harus lewat server, ga bisa dobel klik file-nya:

```bash
python3 -m http.server
```

## Bikin ulang `vendor/three.js`

Cuma perlu kalau mau naik versi atau nambah bagian di `vendor/three.entry.js`:

```bash
npm i --no-save three@0.188.0 esbuild && npx esbuild vendor/three.entry.js --bundle --format=esm --minify --outfile=vendor/three.js
```

Hurufnya pakai font Rubik (lisensi OFL, ada di `font/`).
