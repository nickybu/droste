// Beat clock: continuous beat phase from BPM + phase anchor, tap tempo,
// and gentle phase/tempo nudging so mic beat-detection can pull it into sync.

export class Clock {
  constructor(bpm = 124) {
    this.bpm = bpm;
    this.anchor = performance.now() / 1000; // time at which beat phase == 0
    this.taps = [];
    this.listeners = new Set();
    this._lastBeatInt = -1;
  }

  now() { return performance.now() / 1000; }

  setBpm(bpm, keepPhase = true) {
    bpm = Math.min(240, Math.max(40, bpm));
    if (keepPhase) {
      // re-anchor so the current beat position is preserved across the change
      const b = this.beatsAt(this.now());
      this.bpm = bpm;
      this.anchor = this.now() - b * (60 / this.bpm);
    } else {
      this.bpm = bpm;
    }
    this.emit('bpm', this.bpm);
  }

  beatsAt(t) { return (t - this.anchor) * (this.bpm / 60); }

  // Continuous beat count since anchor (fractional).
  beats() { return this.beatsAt(this.now()); }

  // 0..1 phase within the current beat.
  beatPhase() { const b = this.beats(); return b - Math.floor(b); }

  // 0..1 phase within a 4-beat bar.
  barPhase() { const b = this.beats() / 4; return b - Math.floor(b); }

  beatIndex() { return Math.floor(this.beats()) % 4; }

  // Seconds since the last beat boundary.
  sinceBeat() { return this.beatPhase() * (60 / this.bpm); }

  resync() {
    this.anchor = this.now();
    this.emit('resync');
  }

  tap() {
    const t = this.now();
    if (this.taps.length && t - this.taps[this.taps.length - 1] > 2.0) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > 8) this.taps.shift();
    if (this.taps.length >= 2) {
      const iv = [];
      for (let i = 1; i < this.taps.length; i++) iv.push(this.taps[i] - this.taps[i - 1]);
      const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
      this.setBpm(60 / mean, false);
    }
    // every tap lands on a beat boundary
    this.anchor = t;
    this.emit('bpm', this.bpm);
  }

  // Pull the clock's phase toward an externally detected beat at time t.
  // strength 0..1 — fraction of the phase error corrected.
  nudgeToBeat(t, strength = 0.15) {
    const b = this.beatsAt(t);
    let err = b - Math.round(b);      // beats, in (-0.5, 0.5]
    const dt = err * (60 / this.bpm); // seconds off
    this.anchor += dt * strength;
  }

  // Ease BPM toward a target (used by mic auto-BPM).
  nudgeBpm(target, strength = 0.1) {
    this.setBpm(this.bpm + (target - this.bpm) * strength);
  }

  // Call once per animation frame; fires 'beat' when a boundary is crossed.
  tick() {
    const i = Math.floor(this.beats());
    if (i !== this._lastBeatInt) {
      this._lastBeatInt = i;
      this.emit('beat', i);
    }
  }

  on(fn) { this.listeners.add(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }
}
