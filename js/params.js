// Parameter registry: single source of truth for every mappable control.
// UI sliders, MIDI mapping, presets and shader uniforms are all generated
// from these definitions.
//
// impact: 'subtle'  -> gentle, texture-level changes
//         'strong'  -> big, structural / strange changes (highlighted in UI,
//                      targeted by the randomize button)

export const PARAM_DEFS = [
  // ---- Motion ------------------------------------------------------------
  { id: 'zoomBeats',   label: 'zoom beats',   group: 'Motion', type: 'select',
    options: [1, 2, 4, 8, 16, 32], def: 8, impact: 'strong',
    tip: 'Beats per full zoom cycle (one self-similar loop)' },
  { id: 'zoomDir',     label: 'direction',    group: 'Motion', type: 'select',
    options: ['in', 'out'], def: 'in', impact: 'strong' },
  { id: 'scale',       label: 'loop scale',   group: 'Motion', type: 'range',
    min: 1.4, max: 8, step: 0.01, def: 3.0, impact: 'strong',
    tip: 'Droste scale factor between nested copies' },
  { id: 'twist',       label: 'escher twist', group: 'Motion', type: 'range',
    min: -1, max: 1, step: 0.001, def: 0, impact: 'strong',
    tip: 'Conformal spiral twist (de Smit–Lenstra map). 0 = straight zoom' },
  { id: 'rotateBeats', label: 'spin',         group: 'Motion', type: 'range',
    min: -0.1, max: 0.1, step: 0.0005, def: 0, impact: 'subtle',
    tip: 'Whole-canvas rotation, turns per beat' },

  // ---- Pattern -----------------------------------------------------------
  { id: 'style',       label: 'style',        group: 'Pattern', type: 'select',
    options: ['frames', 'rings', 'kaleido bloom', 'weave'], def: 'frames',
    impact: 'strong' },
  { id: 'complexity',  label: 'complexity',   group: 'Pattern', type: 'range',
    min: 1, max: 10, step: 0.01, def: 4, impact: 'subtle' },
  { id: 'branches',    label: 'branches',     group: 'Pattern', type: 'range',
    min: 1, max: 8, step: 1, def: 3, impact: 'strong',
    tip: 'Angular repetitions of the pattern' },
  { id: 'kaleido',     label: 'kaleido',      group: 'Pattern', type: 'range',
    min: 0, max: 12, step: 1, def: 0, impact: 'strong',
    tip: 'Mirror-fold segments (0 = off)' },
  { id: 'lineWidth',   label: 'line width',   group: 'Pattern', type: 'range',
    min: 0.02, max: 0.5, step: 0.001, def: 0.14, impact: 'subtle' },
  { id: 'warp',        label: 'warp',         group: 'Pattern', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0, impact: 'strong',
    tip: 'Melts the pattern with domain-warped noise' },

  // ---- Color -------------------------------------------------------------
  { id: 'hue',         label: 'hue',          group: 'Color', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.08, impact: 'subtle' },
  { id: 'hueSpread',   label: 'hue spread',   group: 'Color', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.25, impact: 'subtle',
    tip: 'Hue shift per nesting depth' },
  { id: 'hueCycle',    label: 'hue cycle',    group: 'Color', type: 'range',
    min: 0, max: 0.5, step: 0.001, def: 0.02, impact: 'subtle',
    tip: 'Hue rotation per beat' },
  { id: 'saturation',  label: 'saturation',   group: 'Color', type: 'range',
    min: 0, max: 1.5, step: 0.001, def: 0.9, impact: 'subtle' },
  { id: 'contrast',    label: 'contrast',     group: 'Color', type: 'range',
    min: 0.5, max: 2, step: 0.001, def: 1.0, impact: 'subtle' },

  // ---- Beat FX -----------------------------------------------------------
  { id: 'pulse',       label: 'pulse',        group: 'Beat FX', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.35, impact: 'strong',
    tip: 'Zoom-bump on every beat' },
  { id: 'flash',       label: 'flash',        group: 'Beat FX', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.1, impact: 'strong',
    tip: 'Brightness strobe on the beat' },
  { id: 'pulseDecay',  label: 'pulse decay',  group: 'Beat FX', type: 'range',
    min: 2, max: 20, step: 0.1, def: 7, impact: 'subtle' },
  { id: 'audioReact',  label: 'audio react',  group: 'Beat FX', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.5, impact: 'subtle',
    tip: 'How much live mic energy drives pulse/flash' },

  // ---- Feedback ----------------------------------------------------------
  { id: 'trails',      label: 'trails',       group: 'Feedback', type: 'range',
    min: 0, max: 0.97, step: 0.001, def: 0.25, impact: 'strong',
    tip: 'Previous-frame feedback amount' },
  { id: 'fbZoom',      label: 'fb zoom',      group: 'Feedback', type: 'range',
    min: -0.05, max: 0.05, step: 0.0005, def: 0.008, impact: 'strong',
    tip: 'Feedback re-zoom: tunnels and echoes' },
  { id: 'fbRotate',    label: 'fb rotate',    group: 'Feedback', type: 'range',
    min: -0.05, max: 0.05, step: 0.0005, def: 0, impact: 'strong',
    tip: 'Feedback rotation: strange smears' },
  { id: 'glow',        label: 'glow',         group: 'Feedback', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.35, impact: 'subtle' },
  { id: 'grain',       label: 'grain',        group: 'Feedback', type: 'range',
    min: 0, max: 0.3, step: 0.001, def: 0.05, impact: 'subtle' },
  { id: 'vignette',    label: 'vignette',     group: 'Feedback', type: 'range',
    min: 0, max: 1, step: 0.001, def: 0.3, impact: 'subtle' },
];

export class Params {
  constructor() {
    this.defs = new Map(PARAM_DEFS.map(d => [d.id, d]));
    this.values = {};
    this.listeners = new Set();
    for (const d of PARAM_DEFS) this.values[d.id] = d.def;
  }

  get(id) { return this.values[id]; }

  set(id, value, source = 'code') {
    const def = this.defs.get(id);
    if (!def) return;
    if (def.type === 'range') {
      value = Math.min(def.max, Math.max(def.min, Number(value)));
      if (def.step >= 1) value = Math.round(value);
    } else if (def.type === 'select') {
      if (!def.options.includes(value)) return;
    }
    if (this.values[id] === value) return;
    this.values[id] = value;
    for (const fn of this.listeners) fn(id, value, source);
  }

  // Map a 0..1 normalized value (e.g. MIDI CC / 127) onto a param.
  setNormalized(id, n, source = 'midi') {
    const def = this.defs.get(id);
    if (!def) return;
    n = Math.min(1, Math.max(0, n));
    if (def.type === 'range') {
      this.set(id, def.min + n * (def.max - def.min), source);
    } else if (def.type === 'select') {
      const i = Math.min(def.options.length - 1, Math.floor(n * def.options.length));
      this.set(id, def.options[i], source);
    }
  }

  onChange(fn) { this.listeners.add(fn); }

  snapshot() { return { ...this.values }; }

  apply(snapshot, source = 'preset') {
    for (const [id, v] of Object.entries(snapshot)) this.set(id, v, source);
  }

  randomizeStrong() {
    for (const d of PARAM_DEFS) {
      if (d.impact !== 'strong') continue;
      if (d.type === 'range') {
        this.set(d.id, d.min + Math.random() * (d.max - d.min), 'random');
      } else {
        this.set(d.id, d.options[Math.floor(Math.random() * d.options.length)], 'random');
      }
    }
    // keep it watchable: never randomize into extreme feedback white-out
    if (this.get('trails') > 0.9) this.set('trails', 0.85, 'random');
  }
}
