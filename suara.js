// Efek suara, semuanya dibikin langsung di browser. Ga ada file audio.
export function buatSuara(ctx) {
  const keluar = ctx.createDynamicsCompressor(), utama = ctx.createGain();
  utama.gain.value = 1.2;
  utama.connect(keluar).connect(ctx.destination);
  const desis = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), isi = desis.getChannelData(0);
  for (let n = 0; n < isi.length; n++) isi[n] = Math.random() * 2 - 1;
  const acak = (a, b) => a + Math.random() * (b - a);

  // Volume naik cepat ke v, terus habis dalam `lama` detik.
  function amplop(t, v, lama, tujuan, naik = 0.002) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + naik);
    g.gain.exponentialRampToValueAtTime(0.0001, t + naik + lama);
    g.connect(tujuan);
    return g;
  }
  function nada(t, dari, ke, v, lama, tujuan, jenis = "sine", naik) {
    const o = ctx.createOscillator();
    o.type = jenis;
    o.frequency.setValueAtTime(dari, t);
    o.frequency.exponentialRampToValueAtTime(ke, t + lama);
    o.connect(amplop(t, v, lama, tujuan, naik));
    o.start(t); o.stop(t + lama + 0.1);
  }
  function angin(t, dari, ke, v, lama, tujuan, q = 1, naik) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = desis; s.loop = true;
    f.type = "bandpass"; f.Q.value = q;
    f.frequency.setValueAtTime(dari, t);
    f.frequency.exponentialRampToValueAtTime(ke, t + lama);
    s.connect(f).connect(amplop(t, v, lama, tujuan, naik));
    s.start(t, Math.random() * 0.8); s.stop(t + lama + 0.1);
  }
  // Satu balok kayu nyentuh balok lain.
  function balok(t, f, v, tujuan) {
    nada(t, f * 1.5, f, v, 0.045, tujuan, "triangle");
    angin(t, f * 4, f * 3, v * 0.6, 0.014, tujuan, 2);
  }

  const BENDA = {
    pohon(t, k) { // daun kesenggol, terus burung
      for (let n = 0; n < 5; n++) angin(t + n * 0.07, acak(3500, 6000), 3000, 0.09, 0.09, k, 0.8, 0.02);
      for (const d of [0.34, 0.45, 0.62]) nada(t + d, 2600, 3700, 0.07, 0.07, k, "sine", 0.01);
    },
    ujian(t, k) { // pensil ngarsir
      for (let n = 0; n < 7; n++) angin(t + n * 0.075, n % 2 ? 3200 : 2300, n % 2 ? 2300 : 3200, 0.16, 0.055, k, 1.6, 0.012);
    },
    koin(t, k) {
      nada(t, 1976, 1976, 0.13, 0.09, k, "square");
      nada(t + 0.08, 2637, 2637, 0.13, 0.5, k, "square");
    },
    cangkir(t, k) { // sendok kena cangkir
      for (const d of [0, 0.17]) for (const [f, v] of [[2350, 0.16], [3790, 0.09], [5620, 0.05]]) nada(t + d, f, f, v, 0.38, k);
    },
    koper(t, k) { // gagang ditarik, terus ngunci
      angin(t, 900, 3000, 0.16, 0.26, k, 3, 0.03);
      balok(t + 0.3, 240, 0.4, k); balok(t + 0.36, 420, 0.3, k);
    },
  };

  let lama = null;
  function jalur() { // suara baru motong suara sebelumnya, biar ga numpuk
    const t = ctx.currentTime;
    if (lama) { lama.gain.setValueAtTime(1, t); lama.gain.linearRampToValueAtTime(0.0001, t + 0.05); }
    lama = ctx.createGain();
    lama.connect(utama);
    return lama;
  }
  return {
    susun(i, benda) {
      const k = jalur(), t = ctx.currentTime + 0.01, dasar = 330 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12);
      for (let n = 0; n < 22; n++) balok(t + (n / 22) ** 0.8 * 0.42 + acak(0, 0.02), dasar * acak(0.85, 1.2) * (1 + n / 44), acak(0.1, 0.28), k);
      BENDA[benda]?.(t + 0.48, k);
    },
    bubar() {
      const k = jalur(), t = ctx.currentTime + 0.01;
      for (let n = 0; n < 12; n++) balok(t + n * 0.024 + acak(0, 0.012), acak(300, 420) * (1 - n / 34), acak(0.06, 0.16), k);
    },
    hempas() {
      const k = jalur(), t = ctx.currentTime + 0.01;
      nada(t, 170, 45, 0.8, 0.32, k);
      angin(t, 500, 4500, 0.5, 0.42, k, 0.7, 0.05);
      for (let n = 0; n < 16; n++) balok(t + 0.02 + acak(0, 0.36), acak(280, 900), acak(0.08, 0.22), k);
    },
    senggol(kuat) { balok(ctx.currentTime, acak(380, 620), 0.05 + 0.12 * kuat, utama); },
  };
}
