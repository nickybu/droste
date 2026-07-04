// Web MIDI: learn-mode mapping of CC (and notes, for the tap button) onto
// params. Mappings persist in localStorage keyed by "channel:type:number".

const STORE_KEY = 'droste.midiMap.v1';

export class MidiEngine {
  constructor(params) {
    this.params = params;
    this.access = null;
    this.map = this._load();          // key -> targetId
    this.learnTarget = null;          // param id, or '__tap'
    this.onStatus = null;             // callback(text)
    this.onMapped = null;             // callback(targetId, key|null)
    this.onTap = null;                // callback() for the '__tap' target
    this.available = false;
  }

  async start() {
    if (!navigator.requestMIDIAccess) {
      this.onStatus?.('MIDI: unsupported');
      return;
    }
    try {
      this.access = await navigator.requestMIDIAccess();
    } catch {
      this.onStatus?.('MIDI: denied');
      return;
    }
    this.available = true;
    const attach = () => {
      let n = 0;
      for (const input of this.access.inputs.values()) {
        input.onmidimessage = (e) => this._onMessage(e);
        n++;
      }
      this.onStatus?.(n ? `MIDI: ${n} in` : 'MIDI: no device');
    };
    this.access.onstatechange = attach;
    attach();
  }

  learn(targetId) {
    this.learnTarget = this.learnTarget === targetId ? null : targetId;
    return this.learnTarget;
  }

  clear(targetId) {
    for (const [key, id] of Object.entries(this.map)) {
      if (id === targetId) delete this.map[key];
    }
    this._save();
    this.onMapped?.(targetId, null);
  }

  keyFor(targetId) {
    for (const [key, id] of Object.entries(this.map)) if (id === targetId) return key;
    return null;
  }

  _onMessage(e) {
    const [status, d1, d2] = e.data;
    const type = status & 0xf0;
    const ch = status & 0x0f;
    let key = null, normalized = null, isTrigger = false;

    if (type === 0xb0) {                       // control change
      key = `${ch}:cc:${d1}`;
      normalized = d2 / 127;
      isTrigger = d2 > 0;
    } else if (type === 0x90 && d2 > 0) {      // note on
      key = `${ch}:note:${d1}`;
      normalized = d2 / 127;
      isTrigger = true;
    } else {
      return;
    }

    if (this.learnTarget) {
      // one physical control drives one target
      for (const [k, id] of Object.entries(this.map)) {
        if (id === this.learnTarget || k === key) delete this.map[k];
      }
      this.map[key] = this.learnTarget;
      this._save();
      const t = this.learnTarget;
      this.learnTarget = null;
      this.onMapped?.(t, key);
      return;
    }

    const target = this.map[key];
    if (!target) return;
    if (target === '__tap') {
      if (isTrigger) this.onTap?.();
    } else {
      this.params.setNormalized(target, normalized, 'midi');
    }
  }

  _load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch { return {}; }
  }
  _save() { localStorage.setItem(STORE_KEY, JSON.stringify(this.map)); }
}
