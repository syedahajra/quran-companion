// Cuts an MP3 into exact pieces without re-encoding, so every ayah starts and stops where it should
// and the phone only ever has to play one short clip after another (which keeps working with the screen off).
(function (root) {
  const RATE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  const KB1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], KB2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  function header(b, i) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
    const v = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3;
    if (v === 1 || layer !== 1 || !br || br === 15 || sr === 3) return null;
    const rate = RATE[v][sr], kb = (v === 3 ? KB1 : KB2)[br], mono = (b[i + 3] >> 6) === 3;
    return { v, rate, mono, size: Math.floor((v === 3 ? 144 : 72) * kb * 1000 / rate) + ((b[i + 2] >> 1) & 1), dur: (v === 3 ? 1152 : 576) / rate, side: v === 3 ? (mono ? 17 : 32) : (mono ? 9 : 17) };
  }
  class Mp3 {
    constructor() { this.buf = new Uint8Array(1 << 20); this.len = 0; this.pos = -1; this.at = []; this.t = []; this.time = 0; this.done = false; this.first = null; }
    push(chunk) {
      if (this.len + chunk.length > this.buf.length) { const n = new Uint8Array(Math.max(this.buf.length * 2, this.len + chunk.length)); n.set(this.buf.subarray(0, this.len)); this.buf = n; }
      this.buf.set(chunk, this.len); this.len += chunk.length; this.scan();
    }
    finish() { this.done = true; this.scan(); }
    scan() {
      const b = this.buf;
      if (this.pos < 0) { if (this.len < 10) return; this.pos = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) : 0; }
      while (this.pos + 4 <= this.len) {
        const h = header(b, this.pos);
        if (!h) { this.pos++; continue; }
        if (this.pos + h.size + (this.done ? 0 : 4) > this.len) return;
        if (this.pos + h.size + 4 <= this.len && !header(b, this.pos + h.size)) { this.pos++; continue; }
        const tag = this.pos + 4 + h.side, name = String.fromCharCode(b[tag], b[tag + 1], b[tag + 2], b[tag + 3]);
        if (!this.first) { this.first = h; this.head = b.slice(this.pos, this.pos + 4); if (name === 'Xing' || name === 'Info') { this.pos += h.size; continue; } }
        this.at.push(this.pos); this.t.push(this.time); this.time += h.dur; this.pos += h.size;
      }
    }
    index(sec) { let lo = 0, hi = this.t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.t[m] < sec) lo = m + 1; else hi = m; } return lo; }
    clip(from, to) { // a playable piece from..to seconds; to may be Infinity
      const i = this.index(from), j = Math.max(i + 1, to === Infinity ? this.at.length : this.index(to));
      const start = this.at[i], end = j < this.at.length ? this.at[j] : this.pos;
      return new Blob([this.lead(j - i, end - start), this.buf.slice(start, end)], { type: 'audio/mpeg' });
    }
    lead(frames, bytes) { // a small info frame, so players know the exact length of the piece
      const h = Uint8Array.from(this.head); h[1] |= 1; h[2] = (h[2] & 0x0d) | 0x90; // no checksum, a mid bitrate, no padding
      const info = header(h, 0), f = new Uint8Array(info.size), d = new DataView(f.buffer), o = 4 + info.side; f.set(h);
      [0x58, 0x69, 0x6e, 0x67].forEach((c, k) => f[o + k] = c); d.setUint32(o + 4, 3); d.setUint32(o + 8, frames); d.setUint32(o + 12, bytes + info.size);
      return f;
    }
  }
  root.Mp3 = Mp3; if (typeof module !== 'undefined') module.exports = Mp3;
})(typeof window === 'undefined' ? globalThis : window);
