// Microphone analysis: smoothed band levels for audio-reactive params, plus
// onset (kick) detection with an adaptive threshold and a BPM estimator
// built from inter-onset intervals.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.freq = null;
    this.running = false;

    // smoothed 0..1 band levels
    this.low = 0; this.mid = 0; this.high = 0;

    this.energyHist = [];      // recent low-band energy, ~0.7 s window
    this.lastOnset = 0;
    this.onsets = [];          // onset timestamps (audio-context seconds)
    this.bpmEstimate = 0;
    this.bpmConfidence = 0;
    this.onOnset = null;       // callback(timeSeconds)
  }

  async start() {
    if (this.running) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.4;
    src.connect(this.analyser);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.stream = stream;
    this.running = true;
  }

  stop() {
    if (!this.running) return;
    this.stream.getTracks().forEach(t => t.stop());
    this.ctx.close();
    this.running = false;
    this.low = this.mid = this.high = 0;
    this.energyHist = [];
    this.onsets = [];
    this.bpmEstimate = 0;
    this.bpmConfidence = 0;
  }

  _band(fromHz, toHz) {
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    const a = Math.max(1, Math.floor(fromHz / binHz));
    const b = Math.min(this.freq.length - 1, Math.ceil(toHz / binHz));
    let sum = 0;
    for (let i = a; i <= b; i++) { const v = this.freq[i] / 255; sum += v * v; }
    return Math.sqrt(sum / (b - a + 1));
  }

  // Call once per animation frame.
  update() {
    if (!this.running) return;
    this.analyser.getByteFrequencyData(this.freq);

    const low = this._band(25, 150);
    const mid = this._band(150, 2000);
    const high = this._band(2000, 10000);
    const k = 0.35; // attack-favoring smoothing
    this.low  += (low  - this.low)  * (low  > this.low  ? 0.6 : k);
    this.mid  += (mid  - this.mid)  * (mid  > this.mid  ? 0.6 : k);
    this.high += (high - this.high) * (high > this.high ? 0.6 : k);

    // ---- onset detection on raw low-band energy -------------------------
    const t = this.ctx.currentTime;
    const e = low * low;
    this.energyHist.push(e);
    if (this.energyHist.length > 43) this.energyHist.shift();
    if (this.energyHist.length < 20) return;

    const mean = this.energyHist.reduce((a, b) => a + b, 0) / this.energyHist.length;
    const varr = this.energyHist.reduce((a, b) => a + (b - mean) ** 2, 0) / this.energyHist.length;
    const std = Math.sqrt(varr);

    const refractory = 0.24; // <=> max 250 BPM double-time guard
    if (e > mean + 1.6 * std && e > 0.008 && t - this.lastOnset > refractory) {
      this.lastOnset = t;
      this.onsets.push(t);
      if (this.onsets.length > 32) this.onsets.shift();
      this._estimateBpm();
      if (this.onOnset) this.onOnset(t);
    }
  }

  _estimateBpm() {
    if (this.onsets.length < 6) return;
    // fold every inter-onset interval into the 70–180 BPM octave
    const folded = [];
    for (let i = 1; i < this.onsets.length; i++) {
      let iv = this.onsets[i] - this.onsets[i - 1];
      if (iv > 2.5) continue; // gap in the music: ignore
      while (iv < 60 / 180) iv *= 2;
      while (iv > 60 / 70) iv /= 2;
      folded.push(iv);
    }
    if (folded.length < 4) return;
    folded.sort((a, b) => a - b);
    const median = folded[Math.floor(folded.length / 2)];
    // confidence: fraction of intervals within 4% of the median
    const near = folded.filter(v => Math.abs(v - median) / median < 0.04).length;
    this.bpmConfidence = near / folded.length;
    if (this.bpmConfidence > 0.4) {
      const bpm = 60 / median;
      this.bpmEstimate = this.bpmEstimate
        ? this.bpmEstimate + (bpm - this.bpmEstimate) * 0.25
        : bpm;
    }
  }
}
