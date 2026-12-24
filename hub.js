// Mesin hub: lima huruf dari balok, tiap balok punya pegas sendiri.
// Huruf disentuh  -> baloknya nyusun ulang jadi benda, warna layar nyebar dari situ.
// Huruf diklik    -> semua balok kehempas, layar jadi warna situs tujuan, baru pindah halaman.
// Daftar situsnya ada di index.html, gambarnya di bentuk.js.
import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, InstancedBufferAttribute,
  InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector2, Vector3, WebGLRenderer,
} from "./vendor/three.js";
import { BENTUK, cetakHuruf } from "./bentuk.js";
import { buatSuara } from "./suara.js";

const akar = document.documentElement;
const kanvas = document.querySelector("#panggung");
const papan = document.querySelector(".papan");
const tombolJeda = document.querySelector(".jeda");
const warnaBrowser = document.querySelector('meta[name="theme-color"]');
const gaya = getComputedStyle(akar);
const AWAL = {
  nama: document.querySelector("h1").textContent,
  ket: "",
  dunia: gaya.getPropertyValue("--dunia").trim(),
  tinta: gaya.getPropertyValue("--tinta").trim(),
};
const tenang = matchMedia("(prefers-reduced-motion: reduce)").matches;

let rend;
try {
  rend = new WebGLRenderer({ canvas: kanvas, antialias: true, powerPreference: "high-performance" });
} catch {
  akar.classList.remove("d3");
  throw new Error("WebGL ga jalan di sini, jadi hub-nya tampil sebagai daftar biasa.");
}
akar.classList.add("d3", "siap");

const campur = (a, b, f) => a + (b - a) * f;
const jepit = (x, a, b) => Math.min(b, Math.max(a, x));
const susul = (laju, dt) => 1 - Math.exp(-laju * dt); // buat ngejar nilai secara halus, ga peduli fps

// ---------- Warna dunia ----------
// Layar dan huruf yang diam warnanya selalu sama. Warna baru nyebar kayak gelombang, petak demi petak.
const MAKS_GELOMBANG = 6;
const seragam = {
  uDasar: { value: new Color(AWAL.dunia) },
  uCat: { value: Array.from({ length: MAKS_GELOMBANG }, () => new Color()) },
  uGel: { value: Array.from({ length: MAKS_GELOMBANG }, () => new Vector3(0, 0, -1)) },
  uLayar: { value: new Vector2(1, 1) },
  uPetak: { value: 10 },
};
const GLSL_DUNIA = /* glsl */ `
  uniform vec3 uDasar, uCat[${MAKS_GELOMBANG}], uGel[${MAKS_GELOMBANG}];
  uniform vec2 uLayar;
  uniform float uPetak;
  float acak(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 dunia(vec2 px, float geser) {
    vec3 c = uDasar;
    for (int i = 0; i < ${MAKS_GELOMBANG}; i++) {
      float sisa = uGel[i].z - distance(px, uGel[i].xy) - geser;
      if (sisa > 0.0) c = mix(uCat[i], vec3(1.0), 0.4 * (1.0 - smoothstep(0.0, uPetak * 5.0, sisa)));
    }
    return c;
  }`;
// Bayangan ga dicampur hitam: warnanya dipekatin, jadi kuning turun ke oranye, bukan ke cokelat butek.
const GLSL_CAT = /* glsl */ `
  vec3 cat(vec3 c, float terang) {
    float gelap = clamp(1.0 - terang, 0.0, 1.0);
    vec3 b = pow(max(c, vec3(1e-4)), vec3(1.0 + 0.95 * gelap)) * mix(vec3(1.0), vec3(0.56, 0.5, 0.62), gelap);
    float silau = clamp(terang - 1.0, 0.0, 0.5);
    return mix(b * (1.0 + silau * 0.5), vec3(1.0), silau * 0.45);
  }`;

function bahan(vertex, dasar) {
  const b = new MeshLambertMaterial();
  b.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, seragam);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${vertex.atas}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${vertex.isi}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${dasar.atas}\n${GLSL_CAT}`)
      .replace("#include <opaque_fragment>", `${dasar.isi}\n#include <opaque_fragment>`);
  };
  b.customProgramCacheKey = () => vertex.isi + dasar.isi;
  return b;
}
const bahanBalok = bahan({
  atas: `attribute vec3 aWarna; attribute vec2 aTeduh; attribute float aNyala; varying vec3 vWarna; varying float vTeduh; ${GLSL_DUNIA}`,
  isi: `
    vec4 pusat = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vWarna = mix(dunia((pusat.xy / pusat.w * 0.5 + 0.5) * uLayar, 0.0), aWarna, aNyala);
    vTeduh = mix(aTeduh.x, aTeduh.y, aNyala);`,
}, {
  atas: "varying vec3 vWarna; varying float vTeduh;",
  isi: "outgoingLight = cat(vWarna, outgoingLight.g * vTeduh);",
});
const bahanTembok = bahan({ atas: "", isi: "" }, {
  atas: GLSL_DUNIA,
  isi: `
    vec2 petak = floor((gl_FragCoord.xy - uLayar * 0.5) / uPetak);
    outgoingLight = cat(dunia((petak + 0.5) * uPetak + uLayar * 0.5, acak(petak) * uPetak * 7.0), outgoingLight.g);`,
});

// ---------- Panggung ----------
const adegan = new Scene();
const kamera = new PerspectiveCamera(28, 1, 1, 400);
const SEKITAR = 0.44; // porsi cahaya yang nyampe ke tempat teduh
const matahari = new DirectionalLight("#fff", 1);
matahari.castShadow = true;
matahari.shadow.mapSize.set(2048, 2048);
matahari.shadow.radius = 2.2;
matahari.shadow.bias = -0.0006;
matahari.shadow.normalBias = 0.05;
rend.shadowMap.enabled = true;
adegan.add(matahari, matahari.target, new AmbientLight("#fff", SEKITAR * Math.PI));
const tembok = new Mesh(new PlaneGeometry(600, 600), bahanTembok);
tembok.position.z = -9;
tembok.receiveShadow = true;
adegan.add(tembok);

// Kubus dengan sudut dipotong tipis. Arah cahayanya dihalusin di potongannya, jadi kelihatan bulat padahal cuma 44 segitiga.
function kubus(besar, potong) {
  const h = besar / 2, d = h - potong, pos = [], nor = [], idx = [], no = {};
  const kode = (sumbu, a) => `${sumbu}${a.join()}`;
  for (let s = 0; s < 3; s++) for (const p of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const a = []; a[s] = p; a[(s + 1) % 3] = u; a[(s + 2) % 3] = v;
    no[kode(s, a)] = pos.length / 3;
    a.forEach((n, i) => { pos.push(n * (i === s ? h : d)); nor.push(i === s ? p : 0); });
  }
  const segitiga = (a, b, c) => {
    const [A, B, C] = [a, b, c].map((i) => new Vector3().fromArray(pos, i * 3));
    const keluar = B.clone().sub(A).cross(C.clone().sub(A)).dot(A.clone().add(B).add(C)) > 0;
    idx.push(...(keluar ? [a, b, c] : [a, c, b]));
  };
  const segiempat = (a, b, c, e) => { segitiga(a, b, c); segitiga(b, e, c); };
  const T = [-1, 1];
  for (let s = 0; s < 3; s++) {
    const u = (s + 1) % 3, v = (s + 2) % 3;
    const titik = (sumbu, p, q, r) => { const a = []; a[s] = p; a[u] = q; a[v] = r; return no[kode(sumbu, a)]; };
    for (const p of T) segiempat(titik(s, p, -1, -1), titik(s, p, 1, -1), titik(s, p, -1, 1), titik(s, p, 1, 1));
    for (const q of T) for (const r of T) segiempat(titik(u, -1, q, r), titik(u, 1, q, r), titik(v, -1, q, r), titik(v, 1, q, r));
  }
  for (const x of T) for (const y of T) for (const z of T) segitiga(...[0, 1, 2].map((s) => no[kode(s, [x, y, z])]));
  // Kubus polos di ekor daftar, cuma dipakai waktu ngitung bayangan. Lebih enteng, dan ga ada celah.
  const inti = idx.length, sudut = pos.length / 3;
  for (const x of T) for (const y of T) for (const z of T) { pos.push(x * h, y * h, z * h); nor.push(x, y, z); }
  for (let s = 0; s < 3; s++) for (const p of T) {
    const no8 = (q, r) => { const a = []; a[s] = p; a[(s + 1) % 3] = q; a[(s + 2) % 3] = r; return sudut + (a[0] + 1) * 2 + (a[1] + 1) + (a[2] + 1) / 2; };
    segiempat(no8(-1, -1), no8(1, -1), no8(-1, 1), no8(1, 1));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  g.setDrawRange(0, inti);
  return { g, inti, semua: idx.length };
}
const { g: geoBalok, inti: INTI, semua: SEMUA } = kubus(1, 0.12);

// ---------- Huruf ----------
const [JADI_HURUF, JADI_BENDA, LEPAS, JATUH] = [0, 1, 2, 3];
const PEGAS = 120, REDAM = 12.5;
const NOL = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 };

class Huruf {
  constructor(a, i) {
    const { huruf, bentuk, dunia, tinta, sampul } = a.dataset;
    Object.assign(this, { a, i, bentuk, dunia, tinta, sampul, teks: a.querySelector(".nama") });
    this.nama = this.teks.textContent;
    this.ket = a.querySelector(".ket").textContent;
    const cetakan = cetakHuruf(huruf);
    this.lebar = cetakan.lebar;
    this.benda = (BENTUK[bentuk] || BENTUK.jendela)();

    // Balok bawah huruf jadi balok bawah benda, dengan sedikit acakan. Yang kelebihan ngumpet (skala 0).
    const urut = (daftar) => daftar.map((b) => [b.y + Math.random() * 7, b]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
    const A = urut(cetakan.balok), B = urut(this.benda.balok);
    const N = this.N = Math.max(A.length, B.length);
    const isi = (kolom) => new Float32Array(N * kolom);
    this.huruf = isi(4); this.jadi = isi(4); // x, y, z, skala
    this.pos = isi(3); this.laju = isi(3); this.skala = isi(1); this.nyala = isi(1); this.putar = isi(1);
    this.poros = isi(3); this.liar = isi(3); this.telat = isi(1); this.lentur = isi(1); this.saklar = isi(1);
    this.mode = new Uint8Array(N); this.tuju = new Uint8Array(N); this.bagian = new Uint8Array(N);
    this.hidup = [];
    const warna = isi(3), teduh = isi(2), c = new Color();
    for (let n = 0, pa = -1, pb = -1; n < N; n++) {
      const ia = Math.floor((n * A.length) / N), ib = Math.floor((n * B.length) / N), p = A[ia], q = B[ib];
      this.huruf.set([p.x, p.y, p.z, ia === pa ? 0 : 1], n * 4);
      this.jadi.set([q.x, q.y, q.z, ib === pb ? 0 : 1], n * 4);
      if (q.hidup && ib !== pb) this.hidup.push([n, q]);
      pa = ia; pb = ib;
      this.bagian[n] = q.bagian;
      c.set(q.warna).toArray(warna, n * 3);
      teduh.set([p.teduh, q.teduh], n * 2);
      const v = new Vector3().randomDirection();
      v.toArray(this.poros, n * 3);
      v.randomDirection().toArray(this.liar, n * 3);
      this.telat[n] = ((p.y + 12) / 24) * 0.2 + Math.random() * 0.12;
      this.lentur[n] = 0.7 + Math.random() * 0.6;
    }
    const geo = geoBalok.clone();
    geo.setAttribute("aWarna", new InstancedBufferAttribute(warna, 3));
    geo.setAttribute("aTeduh", new InstancedBufferAttribute(teduh, 2));
    this.aNyala = new InstancedBufferAttribute(this.nyala, 1).setUsage(DynamicDrawUsage);
    geo.setAttribute("aNyala", this.aNyala);
    const m = this.mesh = new InstancedMesh(geo, bahanBalok, N);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.castShadow = m.receiveShadow = true;
    m.onBeforeShadow = () => geo.setDrawRange(INTI, SEMUA - INTI);
    m.onAfterShadow = () => geo.setDrawRange(0, INTI);
    m.frustumCulled = false;
    adegan.add(m);

    this.x = this.y = 0; // posisi di tata letak
    this.geserX = this.geserY = 0; // geseran dari posisi itu
    this.minggir = 0; // tujuan geserX, dihitung sama aturBaris()
    this.rot = { x: 0, y: 0, z: 0 };
    this.besar = 1;
    this.sejak = 0; // kapan terakhir disentuh
    this.bangun = 0; // simulasinya jalan sampai jam segini
    this.matriks = (this.benda.bagian || []).map(() => new Matrix4());
  }

  ubah(mode) {
    this.sejak = jam;
    this.bangun = jam + 3;
    for (let n = 0; n < this.N; n++) {
      this.tuju[n] = mode;
      this.saklar[n] = jam + this.telat[n] * (mode === JADI_BENDA ? 1 : 0.8);
    }
  }

  // Balok turun dari atas layar dan numpuk jadi huruf.
  jatuh(tunda) {
    this.bangun = jam + 5;
    for (let n = 0; n < this.N; n++) {
      const [x, y, z, s] = this.huruf.subarray(n * 4, n * 4 + 4);
      this.mode[n] = JATUH; this.tuju[n] = JADI_HURUF;
      this.nyala[n] = this.putar[n] = 0;
      this.skala[n] = s;
      this.pos.set([x, y + ruang.h / 2 - this.y + 30, z], n * 3);
      this.laju.set([0, 0, 0], n * 3);
      this.saklar[n] = jam + tunda + ((y + 12) / 24) * 0.6 + Math.random() * 0.14;
    }
  }

  langkah(dt, muter) {
    if (jam > this.bangun && aktif !== this.i) return;
    const { pos, laju, huruf, jadi, mode, skala, nyala, liar, lentur, putar } = this;
    if (tenang) {
      for (let n = 0; n < this.N; n++) {
        const m = mode[n] = this.tuju[n], t = m === JADI_BENDA ? jadi : huruf;
        for (let k = 0; k < 3; k++) pos[n * 3 + k] = t[n * 4 + k];
        skala[n] = t[n * 4 + 3];
        nyala[n] = m;
      }
      return;
    }
    for (let n = 0, a = 0, b = 0; n < this.N; n++, a += 3, b += 4) {
      if (this.saklar[n] <= jam && mode[n] !== this.tuju[n] && mode[n] < LEPAS) {
        const kaget = this.tuju[n] === JADI_BENDA ? 26 : 16;
        laju[a] += pos[a] * 1.6 + liar[a] * kaget;
        laju[a + 1] += pos[a + 1] * 0.8 + liar[a + 1] * kaget;
        laju[a + 2] += liar[a + 2] * kaget + 14;
        mode[n] = this.tuju[n];
      }
      const m = mode[n];
      if (m === JATUH) {
        if (this.saklar[n] > jam) continue;
        laju[a + 1] -= 300 * dt;
        pos[a + 1] += laju[a + 1] * dt;
        if (pos[a + 1] <= huruf[b + 1]) {
          pos[a + 1] = huruf[b + 1];
          laju[a + 1] *= -0.16;
          laju[a + 2] += liar[a + 2] * 5;
          mode[n] = JADI_HURUF;
        }
        continue;
      }
      if (m === LEPAS) {
        laju[a + 1] -= 60 * dt;
        pos[a] += laju[a] * dt; pos[a + 1] += laju[a + 1] * dt; pos[a + 2] += laju[a + 2] * dt;
        putar[n] += 9 * dt;
        skala[n] = Math.max(0, skala[n] - dt * 1.5);
        continue;
      }
      const t = m === JADI_BENDA ? jadi : huruf, k = PEGAS * lentur[n];
      laju[a] += ((t[b] - pos[a]) * k - laju[a] * REDAM) * dt;
      laju[a + 1] += ((t[b + 1] - pos[a + 1]) * k - laju[a + 1] * REDAM) * dt;
      laju[a + 2] += ((t[b + 2] - pos[a + 2]) * k - laju[a + 2] * REDAM) * dt;
      pos[a] += laju[a] * dt; pos[a + 1] += laju[a + 1] * dt; pos[a + 2] += laju[a + 2] * dt;
      skala[n] += (t[b + 3] - skala[n]) * muter;
      nyala[n] += ((m === JADI_BENDA ? 1 : 0) - nyala[n]) * muter * 0.7;
    }
  }

  // Taruh hasil simulasi ke layar.
  pasang() {
    if (jam > this.bangun + 0.1 && aktif !== this.i) return;
    const { pos, skala, nyala, poros, putar, mode, bagian } = this, e = this.mesh.instanceMatrix.array;
    for (let n = 0, a = 0, o = 0; n < this.N; n++, a += 3, o += 16) {
      const s = skala[n];
      let x = pos[a], y = pos[a + 1], z = pos[a + 2], sudut = putar[n];
      if (mode[n] < LEPAS) {
        const t = mode[n] === JADI_BENDA ? this.jadi : this.huruf, b = n * 4;
        const jauh = Math.abs(t[b] - x) + Math.abs(t[b + 1] - y) + Math.abs(t[b + 2] - z);
        sudut = putar[n] = jauh > 0.6 ? Math.min((jauh - 0.6) * 0.2, 2.6) : 0;
      }
      if (sudut) {
        const ax = poros[a], ay = poros[a + 1], az = poros[a + 2], c = Math.cos(sudut), d = Math.sin(sudut), k = 1 - c;
        e[o] = (k * ax * ax + c) * s; e[o + 1] = (k * ax * ay + d * az) * s; e[o + 2] = (k * ax * az - d * ay) * s;
        e[o + 4] = (k * ax * ay - d * az) * s; e[o + 5] = (k * ay * ay + c) * s; e[o + 6] = (k * ay * az + d * ax) * s;
        e[o + 8] = (k * ax * az + d * ay) * s; e[o + 9] = (k * ay * az - d * ax) * s; e[o + 10] = (k * az * az + c) * s;
      } else {
        e[o] = e[o + 5] = e[o + 10] = s;
        e[o + 1] = e[o + 2] = e[o + 4] = e[o + 6] = e[o + 8] = e[o + 9] = 0;
      }
      e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
      const f = nyala[n];
      if (bagian[n] && f > 0.001) { // ikut gerakan kelompoknya
        const p = this.matriks[bagian[n]].elements;
        for (let k = 0; k < 16; k += 4) {
          const i = e[o + k], j = e[o + k + 1], l = e[o + k + 2], w = k === 12 ? 1 : 0;
          e[o + k] = campur(i, p[0] * i + p[4] * j + p[8] * l + p[12] * w, f);
          e[o + k + 1] = campur(j, p[1] * i + p[5] * j + p[9] * l + p[13] * w, f);
          e[o + k + 2] = campur(l, p[2] * i + p[6] * j + p[10] * l + p[14] * w, f);
        }
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aNyala.needsUpdate = true;
  }

  // Gerakan khas tiap benda, plus noleh ke arah kursor.
  hidupkan(dt) {
    const on = aktif === this.i, t = jam - this.sejak, k = { y: 0, rx: 0, ry: 0, rz: 0 };
    if (on) {
      const { bagian = [], gerak, goyang, hadap } = this.benda, diam = tenang || jeda;
      const w = diam ? 1.2 : t;
      bagian.forEach((f, i) => { if (f) { const m = { ...NOL }; f(w, m); susun(this.matriks[i], m); } });
      for (const [n, b] of this.hidup) {
        const h = { dx: 0, dy: 0, dz: 0, s: 1, langsung: false };
        gerak(w, b, h);
        this.jadi.set([b.x + h.dx, b.y + h.dy, b.z + h.dz, h.s], n * 4);
        if (h.langsung && this.mode[n] === JADI_BENDA) this.pos.set([b.x + h.dx, b.y + h.dy, b.z + h.dz], n * 3);
      }
      if (!diam) goyang?.(t, k);
      k.rx += hadap[0] - kursor.y * 0.22;
      k.ry += hadap[1] + kursor.x * 0.4;
    } else if (!tenang && !jeda) {
      k.ry = Math.sin(jam * 0.7 + this.i * 1.1) * 0.05 + kursor.x * 0.16;
      k.rx = Math.sin(jam * 0.55 + this.i * 1.9) * 0.03 - kursor.y * 0.1;
    }
    const f = tenang ? 1 : susul(9, dt), g = tenang ? 1 : susul(on ? 7 : 9, dt);
    this.geserX = campur(this.geserX, this.minggir, f);
    this.geserY = campur(this.geserY, k.y, on ? susul(24, dt) : f);
    this.besar = campur(this.besar, aktif < 0 || on ? 1 : KECIL, f);
    for (const s of ["x", "y", "z"]) this.rot[s] = campur(this.rot[s], k["r" + s], g);
    this.mesh.position.set(this.x + this.geserX, this.y + this.geserY, 0);
    this.mesh.rotation.set(this.rot.x, this.rot.y, this.rot.z);
    this.mesh.scale.setScalar(this.besar);
    const geser = `translateX(${(this.geserX * ruang.s).toFixed(1)}px)`;
    if (geser !== this.geserLama) this.a.style.transform = this.geserLama = geser;
  }
}
const bantu = [new Matrix4(), new Matrix4(), new Matrix4(), new Matrix4()];
function susun(m, g) {
  const [z, y, x, poros] = bantu;
  m.makeTranslation(g.px + g.x, g.py + g.y, g.pz + g.z);
  m.multiply(z.makeRotationZ(g.rz)).multiply(y.makeRotationY(g.ry)).multiply(x.makeRotationX(g.rx));
  m.multiply(poros.makeTranslation(-g.px, -g.py, -g.pz));
}

// ---------- Keadaan ----------
let jam = 0; // detik sejak dibuka
let aktif = -1, jeda = false, pergi = false, macet;
let lolos = false; // true = klik ini dari berangkat(), biarin browser yang ngurus
const kursor = { x: 0, y: 0, tx: 0, ty: 0, ada: false }; // -1..1 dari tengah layar
const ruang = { w: 80, h: 45, s: 17, tepi: 3, baris: [] }; // ukuran layar dalam satuan balok, s = piksel per balok
const KECIL = 0.84; // ukuran huruf lain waktu ada satu yang jadi benda
const gelombang = [];
const H = [...document.querySelectorAll(".huruf a")].map((a, i) => new Huruf(a, i));

function sebar(warna, x, y, hempas = false) {
  if (tenang) { seragam.uDasar.value.set(warna); return; }
  if (gelombang.length === MAKS_GELOMBANG) seragam.uDasar.value.copy(gelombang.shift().warna);
  const jauh = Math.hypot(ruang.w / 2 + Math.abs(x), ruang.h / 2 + Math.abs(y)) + 9;
  gelombang.push({ warna: new Color(warna), x, y, jauh, mulai: jam, lama: hempas ? 0.5 : 0.95, r: 0, hempas });
}

function majukanGelombang() {
  for (const g of gelombang) {
    const u = jepit((jam - g.mulai) / g.lama, 0, 1), dulu = g.r;
    g.r = g.jauh * (1 - (1 - u) ** 1.7);
    for (const h of H) { // yang kelewatan gelombang ikut kesenggol
      if (h.i === aktif && !g.hempas) continue;
      const dx = h.x + h.geserX - g.x, dy = h.y + h.geserY - g.y;
      if (Math.hypot(dx, dy) - 18 > g.r || Math.hypot(dx, dy) + 18 < dulu) continue;
      h.bangun = Math.max(h.bangun, jam + 2);
      for (let n = 0, a = 0; n < h.N; n++, a += 3) {
        const x = dx + h.pos[a], y = dy + h.pos[a + 1], d = Math.hypot(x, y);
        if (d <= dulu || d > g.r || h.mode[n] === LEPAS || (h.mode[n] === JATUH && !g.hempas)) continue;
        const i = 1 / (d + 1);
        if (g.hempas) {
          h.mode[n] = LEPAS;
          h.laju[a] = x * i * 46 + h.liar[a] * 26;
          h.laju[a + 1] = y * i * 40 + h.liar[a + 1] * 26 + 14;
          h.laju[a + 2] = 50 + h.liar[a + 2] * 40;
        } else {
          h.laju[a] += x * i * 9;
          h.laju[a + 1] += y * i * 9;
          h.laju[a + 2] += 20 + h.liar[a + 2] * 8;
        }
      }
    }
  }
  while (gelombang.length && jam - gelombang[0].mulai >= gelombang[0].lama) seragam.uDasar.value.copy(gelombang.shift().warna);
  const px = ruang.s * rend.getPixelRatio();
  for (let i = 0; i < MAKS_GELOMBANG; i++) {
    const g = gelombang[i], v = seragam.uGel.value[i];
    if (!g) { v.z = -1; continue; }
    v.set(seragam.uLayar.value.x / 2 + g.x * px, seragam.uLayar.value.y / 2 + g.y * px, g.r * px);
    seragam.uCat.value[i].copy(g.warna);
  }
}

function tulis({ nama, ket, tinta, dunia }) {
  for (const lama of papan.children) {
    lama.classList.add("pergi");
    setTimeout(() => lama.remove(), 240);
  }
  const baru = document.createElement("div");
  if (!papan.children.length) baru.className = "diam"; // pertama kali: gantiin judul asli tanpa gerak
  for (const [jenis, kelas, isi] of [["div", "judul", nama], ["p", "", ket]]) {
    if (!isi) continue;
    const luar = document.createElement(jenis), dalam = document.createElement("span");
    luar.className = kelas;
    dalam.textContent = isi;
    luar.append(dalam);
    baru.append(luar);
  }
  papan.append(baru);
  akar.style.setProperty("--tinta", tinta);
  akar.style.setProperty("--dunia", dunia);
  warnaBrowser.content = dunia;
}

function sentuh(i, bunyi = true) {
  if (i === aktif || pergi) return;
  if (bunyi) bunyikan((s) => (i < 0 ? s.bubar() : s.susun(i, H[i].bentuk)));
  const asal = H[aktif] || H[i];
  if (aktif >= 0) { H[aktif].ubah(JADI_HURUF); H[aktif].a.classList.remove("nyala"); }
  aktif = i;
  aturBaris();
  if (i >= 0) {
    H[i].ubah(JADI_BENDA);
    H[i].a.classList.add("nyala");
    sebar(H[i].dunia, H[i].x, H[i].y);
    tulis(H[i]);
  } else {
    sebar(AWAL.dunia, asal.x, asal.y);
    tulis(AWAL);
  }
}

function berangkat(i) {
  if (pergi) return;
  const tunggu = aktif === i ? jepit(450 - (jam - H[i].sejak) * 1000, 0, 450) : 450; // kasih waktu bendanya jadi dulu
  sentuh(i);
  pergi = true;
  setTimeout(() => {
    akar.classList.add("berangkat");
    bunyikan((s) => s.hempas());
    for (const h of H) { // yang masih nunggu giliran jatuh di atas layar ga usah nongol lagi
      for (let n = 0; n < h.N; n++) if (h.mode[n] === JATUH && h.y + h.pos[n * 3 + 1] > ruang.h / 2) { h.mode[n] = LEPAS; h.skala[n] = 0; }
    }
    sebar(H[i].sampul, H[i].x, H[i].y, true);
    akar.style.setProperty("--dunia", H[i].sampul);
    warnaBrowser.content = H[i].sampul;
    setTimeout(() => { lolos = true; H[i].a.click(); lolos = false; }, 500);
    macet = setTimeout(ulang, 7000); // batal pindah atau sinyal putus: jangan ditinggal layar kosong
  }, tunggu);
}

function ulang() {
  if (!pergi) return;
  clearTimeout(macet);
  pergi = false;
  akar.classList.remove("berangkat");
  if (aktif >= 0) H[aktif].a.classList.remove("nyala");
  aktif = -1;
  gelombang.length = 0;
  seragam.uDasar.value.set(AWAL.dunia);
  aturBaris();
  tulis(AWAL);
  buka();
}

// ---------- Tata letak ----------
// Benda lebih lebar dari hurufnya. Huruf sebaris mengecil dan minggir seperlunya aja, yang jauh ga usah gerak.
function aturBaris() {
  const CELAH = 2, batas = ruang.w / 2 - ruang.tepi;
  for (const b of ruang.baris) {
    const k = b.findIndex((h) => h.i === aktif);
    for (const h of b) {
      h.minggir = 0;
      // kotak kliknya ikut ukuran yang kelihatan
      const l = (h.i === aktif ? Math.max(h.benda.lebar, h.lebar + h.celah) : k < 0 ? h.lebar + h.celah : h.lebar * KECIL + CELAH) * ruang.s;
      Object.assign(h.a.style, { left: `${(ruang.w / 2 + h.x) * ruang.s - l / 2}px`, width: `${l}px` });
    }
    if (k < 0) continue;
    const setengah = b.map((h, j) => (j === k ? h.benda.lebar : h.lebar * KECIL) / 2);
    const sisi = (dari, ke) => setengah.slice(dari, ke).reduce((n, x) => n + x * 2 + CELAH, 0);
    const x = [];
    x[k] = jepit(b[k].x, sisi(0, k) + setengah[k] - batas, batas - sisi(k + 1) - setengah[k]);
    for (let j = k - 1; j >= 0; j--) x[j] = Math.min(b[j].x, x[j + 1] - setengah[j + 1] - CELAH - setengah[j]);
    for (let j = k + 1; j < b.length; j++) x[j] = Math.max(b[j].x, x[j - 1] + setengah[j - 1] + CELAH + setengah[j]);
    b.forEach((h, j) => { h.minggir = x[j] - h.x; });
  }
}

// Layar lebar: satu baris. Layar tegak: dua baris, dibagi biar lebarnya mirip.
function tata() {
  const w = kanvas.clientWidth, h = kanvas.clientHeight, dpr = Math.min(devicePixelRatio, mutu.dpr);
  rend.setPixelRatio(dpr);
  rend.setSize(w, h, false);
  rend.getDrawingBufferSize(seragam.uLayar.value);

  const CELAH = 4, TINGGI = 24;
  const lebarBaris = (b) => b.reduce((n, x) => n + x.lebar, (b.length - 1) * CELAH);
  let baris = [H];
  if (w / h < 0.95) {
    let bagus = Infinity;
    for (let k = 1; k < H.length; k++) {
      const coba = [H.slice(0, k), H.slice(k)], l = Math.max(...coba.map(lebarBaris));
      if (l < bagus) { bagus = l; baris = coba; }
    }
  }
  const tepi = parseFloat(getComputedStyle(document.querySelector(".kepala")).paddingLeft);
  const label = parseFloat(gaya.getPropertyValue("--label")), jarak = baris.length > 1 ? 18 : 0;
  const atas = tepi + parseFloat(gaya.getPropertyValue("--kepala")) + 8, bawah = h - tepi * 0.7;
  const penuh = Math.max(...baris.map(lebarBaris));
  const s = Math.max(2, Math.min((w - tepi * 2) / (penuh + 2), (bawah - atas - baris.length * label - (baris.length - 1) * jarak) / (baris.length * TINGGI)));
  Object.assign(ruang, { w: w / s, h: h / s, s, tepi: Math.max(1, (tepi * 0.45) / s), baris });

  const total = baris.length * (TINGGI * s + label) + (baris.length - 1) * jarak;
  let y = atas + (bawah - atas - total) / 2;
  for (const b of baris) {
    const isi = b.reduce((n, x) => n + x.lebar, 0), celah = Math.min(9, (penuh - isi) / Math.max(1, b.length - 1));
    let x = w / 2 - ((isi + celah * (b.length - 1)) * s) / 2;
    for (const o of b) {
      o.x = (x + (o.lebar * s) / 2 - w / 2) / s;
      o.y = (h / 2 - y - (TINGGI * s) / 2) / s;
      o.celah = celah;
      Object.assign(o.a.style, { top: `${y}px`, height: `${TINGGI * s + label}px` });
      x += (o.lebar + celah) * s;
    }
    y += TINGGI * s + label + jarak;
  }

  aturBaris();
  basi = 0;

  kamera.aspect = w / h;
  kamera.position.z = ruang.h / 2 / Math.tan((kamera.fov * Math.PI) / 360);
  kamera.far = kamera.position.z + 60;
  kamera.updateProjectionMatrix();
  seragam.uPetak.value = s * dpr;
  Object.assign(matahari.shadow.camera, { left: -ruang.w / 2 - 12, right: ruang.w / 2 + 12, top: ruang.h / 2 + 14, bottom: -ruang.h / 2 - 14, near: 20, far: 170 });
  matahari.shadow.camera.updateProjectionMatrix();
}

// ---------- Putaran ----------
const mutu = { dpr: 2, lambat: 0 }; // turun sendiri kalau HP-nya ngos-ngosan
let pamer = 0, pamerKe = -1; // kapan & huruf mana yang giliran unjuk gigi

function maju(dt) {
  jam += dt;
  if (!pergi && !jeda && !tenang && jam > pamer) {
    pamerKe = pamerKe + 1 >= H.length ? -1 : pamerKe + 1;
    sentuh(pamerKe, false);
    pamer = jam + (pamerKe < 0 ? 3 : 3.8);
  }
  const f = susul(6, dt), t = jam * 0.35;
  if (!kursor.ada && !jeda && !tenang) Object.assign(kursor, { tx: Math.sin(t) * 0.5, ty: Math.cos(t * 0.8) * 0.3 });
  kursor.x = campur(kursor.x, kursor.tx, f);
  kursor.y = campur(kursor.y, kursor.ty, f);
  // matahari ngikutin kursor, bayangannya jadi ikut geser
  matahari.position.set(-0.32 + kursor.x * 0.42, 0.52 + kursor.y * 0.28, 1).normalize();
  matahari.intensity = ((1 - SEKITAR) / matahari.position.z) * Math.PI; // sisi depan selalu persis sewarna tembok
  matahari.position.multiplyScalar(95);

  majukanGelombang();
  for (const h of H) h.hidupkan(dt);
  const kali = Math.max(1, Math.ceil(dt * 120)), sub = dt / kali, muter = susul(12, sub);
  for (let i = 0; i < kali; i++) for (const h of H) h.langkah(sub, muter);
  for (const h of H) h.pasang();
}

let lalu = 0, basi = 0; // basi = sudah berapa frame ga ada yang berubah
function bingkai(kini) {
  requestAnimationFrame(bingkai);
  const nyata = (kini - lalu) / 1000;
  lalu = kini;
  maju(Math.min(nyata, 1 / 24));
  // Lagi dijeda dan ga ada yang gerak: ga usah gambar ulang, hemat baterai.
  const diam = (jeda || tenang) && !gelombang.length && H.every((h) => jam > h.bangun) && Math.abs(kursor.x - kursor.tx) + Math.abs(kursor.y - kursor.ty) < 0.002;
  if ((basi = diam ? basi + 1 : 0) > 20) return;
  rend.render(adegan, kamera);
  mutu.lambat = nyata > 1 / 38 && nyata < 0.5 ? mutu.lambat + 1 : Math.max(0, mutu.lambat - 1);
  if (mutu.lambat > 50 && mutu.dpr > 1) {
    mutu.dpr = mutu.dpr > 1.5 ? 1.5 : 1;
    mutu.lambat = 0;
    tata();
  }
}

// ---------- Kontrol ----------
const SEPI = 7; // detik tanpa sentuhan sebelum pamer lagi
let lepas, tekan = null, pakaiKeyboard = false;

function arahkan(e) {
  pakaiKeyboard = false;
  Object.assign(kursor, { tx: (e.clientX / innerWidth) * 2 - 1, ty: 1 - (e.clientY / innerHeight) * 2, ada: true });
  const a = document.elementFromPoint(e.clientX, e.clientY)?.closest(".huruf a");
  clearTimeout(lepas);
  pamerKe = -1;
  if (a) {
    pamer = Infinity; // selama masih di hurufnya, jangan direbut
    sentuh(H.findIndex((h) => h.a === a));
  } else {
    pamer = jam + SEPI;
    lepas = setTimeout(() => sentuh(-1), 450);
  }
}
function tinggalkan() {
  kursor.ada = false;
  pamer = jam + SEPI;
  clearTimeout(lepas);
  lepas = setTimeout(() => sentuh(-1), 450);
}
addEventListener("pointermove", (e) => { sapu(e.clientX, e.clientY); arahkan(e); }, { passive: true });
addEventListener("pointerdown", (e) => { tekan = [e.clientX, e.clientY]; arahkan(e); }, { passive: true });
akar.addEventListener("pointerleave", tinggalkan);
addEventListener("pointercancel", tinggalkan);

// Kursor yang lewat kenceng nyenggol baloknya.
const sapuan = { x: 0, y: 0, t: 0, bunyi: 0 };
function sapu(px, py) {
  const kini = performance.now(), dt = Math.max(8, kini - sapuan.t) / 1000;
  const x = (px - innerWidth / 2) / ruang.s, y = (innerHeight / 2 - py) / ruang.s;
  const vx = jepit((x - sapuan.x) / dt, -160, 160), vy = jepit((y - sapuan.y) / dt, -160, 160), v = Math.hypot(vx, vy);
  const baru = kini - sapuan.t > 120;
  Object.assign(sapuan, { x, y, t: kini });
  if (baru || v < 25 || tenang || pergi) return;
  for (const h of H) {
    const dx = h.x + h.geserX - x, dy = h.y + h.geserY - y;
    if (Math.abs(dx) > 16 || Math.abs(dy) > 18) continue;
    if (kini - sapuan.bunyi > 70 && Math.abs(dx) < h.lebar / 2 && Math.abs(dy) < 12) {
      sapuan.bunyi = kini;
      bunyikan((s) => s.senggol(v / 230));
    }
    h.bangun = Math.max(h.bangun, jam + 2.5);
    for (let n = 0, a = 0; n < h.N; n++, a += 3) {
      const d = (dx + h.pos[a]) ** 2 + (dy + h.pos[a + 1]) ** 2;
      if (d > 20 || h.mode[n] >= LEPAS) continue;
      const f = (1 - d / 20) * 0.3;
      h.laju[a] += vx * f + h.liar[a] * v * f * 0.5;
      h.laju[a + 1] += vy * f + h.liar[a + 1] * v * f * 0.5;
      h.laju[a + 2] += Math.abs(h.liar[a + 2]) * v * f;
    }
  }
}

H.forEach((h, i) => {
  h.a.draggable = false;
  h.a.addEventListener("focus", () => {
    if (!h.a.matches(":focus-visible")) return;
    clearTimeout(lepas);
    pakaiKeyboard = true;
    pamer = Infinity;
    pamerKe = -1;
    sentuh(i);
  });
  h.a.addEventListener("blur", () => { if (pakaiKeyboard) tinggalkan(); });
  h.a.addEventListener("click", (e) => {
    const geser = tekan && e.detail && Math.hypot(e.clientX - tekan[0], e.clientY - tekan[1]) > 14;
    if (geser) return e.preventDefault(); // habis nyapu pakai jari, bukan ngeklik
    if (lolos || tenang || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    berangkat(i);
  });
});

// ---------- Suara ----------
// Browser baru ngebolehin suara setelah ada klik atau ketikan, jadi nyalanya nunggu itu.
let audio, suara, bisu = false;
try { bisu = localStorage.getItem("bisu") === "1"; } catch { /* penyimpanan diblokir, ga apa-apa */ }
const tombolSuara = document.querySelector(".suara");

function bunyikan(f) { if (suara && !bisu) f(suara); }
function nyalakanSuara() {
  if (bisu || !window.AudioContext) return;
  if (!audio) { audio = new AudioContext(); suara = buatSuara(audio); }
  if (audio.state !== "running") audio.resume().catch(() => {});
  tombolSuara.setAttribute("aria-pressed", "true");
}
for (const e of ["click", "pointerup", "keydown"]) {
  addEventListener(e, (x) => { if (!tombolSuara.contains(x.target)) nyalakanSuara(); }, { capture: true, passive: true });
}
tombolSuara.addEventListener("click", () => {
  bisu = tombolSuara.getAttribute("aria-pressed") === "true";
  if (bisu) tombolSuara.setAttribute("aria-pressed", "false");
  else { nyalakanSuara(); bunyikan((s) => s.susun(0)); }
  try { localStorage.setItem("bisu", bisu ? "1" : "0"); } catch { /* sama */ }
});

document.querySelector(".tombol").hidden = false;
tombolJeda.hidden = tenang;
tombolJeda.addEventListener("click", () => {
  jeda = !jeda;
  tombolJeda.setAttribute("aria-pressed", String(jeda));
  if (!jeda) pamer = jam + 1;
});

addEventListener("resize", tata);
// Balik ke sini lagi (tombol back, atau link-nya kebuka di tab lain): halamannya masih kosong bekas kehempas, jadi ulang dari awal.
addEventListener("pageshow", (e) => { if (e.persisted) ulang(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) ulang(); });

function buka() {
  pamer = jam + 3.4;
  pamerKe = -1;
  for (const h of H) h.jatuh(0.15 + h.i * 0.13);
}

tata();
tulis(AWAL);
buka();
document.fonts?.ready.then(tata);
requestAnimationFrame((t) => { lalu = t; bingkai(t); });
