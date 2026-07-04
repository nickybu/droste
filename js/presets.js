// Presets: built-ins + user presets in localStorage, with JSON export/import.

const STORE_KEY = 'droste.presets.v1';

// The flagship preset. Escher's "Print Gallery" infinite-zoom technique:
// a Droste loop rendered through the de Smit–Lenstra conformal map
// w = z^alpha with alpha = (2*pi*i + log s) / (2*pi*i), which turns a plain
// scale-by-s repetition into the continuous spiral zoom Escher drew by hand.
// twist = 1 is exactly that alpha; scale ~2.7 keeps the spiral readable.
export const BUILTINS = {
  'Escher ∞ zoom': {
    zoomBeats: 8, zoomDir: 'in', scale: 2.72, twist: 0.9, rotateBeats: 0.002,
    style: 'frames', complexity: 4.5, branches: 1, kaleido: 0, lineWidth: 0.16,
    warp: 0,
    hue: 0.07, hueSpread: 0.12, hueCycle: 0.004, saturation: 0.55, contrast: 1.1,
    pulse: 0.3, flash: 0.06, pulseDecay: 6, audioReact: 0.5,
    trails: 0.2, fbZoom: 0.004, fbRotate: 0, glow: 0.45, grain: 0.08,
    vignette: 0.45,
  },
  'Clean tunnel': {
    zoomBeats: 4, zoomDir: 'in', scale: 2.0, twist: 0, rotateBeats: 0.004,
    style: 'rings', complexity: 3, branches: 4, kaleido: 0, lineWidth: 0.12,
    warp: 0,
    hue: 0.55, hueSpread: 0.3, hueCycle: 0.01, saturation: 0.9, contrast: 1.1,
    pulse: 0.45, flash: 0.12, pulseDecay: 8, audioReact: 0.6,
    trails: 0.3, fbZoom: 0.01, fbRotate: 0, glow: 0.5, grain: 0.04,
    vignette: 0.35,
  },
  'Acid kaleidoscope': {
    zoomBeats: 8, zoomDir: 'out', scale: 3.5, twist: 0.35, rotateBeats: -0.01,
    style: 'kaleido bloom', complexity: 6, branches: 5, kaleido: 8,
    lineWidth: 0.2, warp: 0.45,
    hue: 0.85, hueSpread: 0.6, hueCycle: 0.06, saturation: 1.2, contrast: 1.2,
    pulse: 0.5, flash: 0.15, pulseDecay: 7, audioReact: 0.7,
    trails: 0.55, fbZoom: -0.012, fbRotate: 0.008, glow: 0.6, grain: 0.06,
    vignette: 0.25,
  },
  'Strobe weave': {
    zoomBeats: 2, zoomDir: 'in', scale: 4.5, twist: -0.5, rotateBeats: 0.02,
    style: 'weave', complexity: 7, branches: 6, kaleido: 0, lineWidth: 0.1,
    warp: 0.12,
    hue: 0.0, hueSpread: 0.05, hueCycle: 0.002, saturation: 0.15, contrast: 1.5,
    pulse: 0.7, flash: 0.5, pulseDecay: 12, audioReact: 0.8,
    trails: 0.12, fbZoom: 0, fbRotate: 0, glow: 0.3, grain: 0.15,
    vignette: 0.5,
  },
};

export class Presets {
  constructor(params) {
    this.params = params;
    this.user = this._load();
  }

  names() {
    return [...Object.keys(BUILTINS), ...Object.keys(this.user)];
  }

  isBuiltin(name) { return name in BUILTINS; }

  load(name) {
    const p = BUILTINS[name] || this.user[name];
    if (p) this.params.apply(p, 'preset');
    return !!p;
  }

  save(name) {
    this.user[name] = this.params.snapshot();
    this._store();
  }

  delete(name) {
    if (this.isBuiltin(name)) return false;
    delete this.user[name];
    this._store();
    return true;
  }

  exportJSON(name) {
    const p = BUILTINS[name] || this.user[name];
    return JSON.stringify({ name, params: p ?? this.params.snapshot() }, null, 2);
  }

  importJSON(text) {
    const obj = JSON.parse(text);
    if (!obj || typeof obj.params !== 'object') throw new Error('bad preset');
    const name = String(obj.name || 'imported');
    this.user[name] = obj.params;
    this._store();
    return name;
  }

  _load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch { return {}; }
  }
  _store() { localStorage.setItem(STORE_KEY, JSON.stringify(this.user)); }
}
