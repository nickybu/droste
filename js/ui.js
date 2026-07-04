// Control panel: auto-generated from the param registry. Every row gets a
// MIDI-learn chip ("M"): click, wiggle a knob, done. Click again to cancel,
// double-click a mapped chip to clear it.

import { PARAM_DEFS } from './params.js';

export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function buildPanel(params, midi) {
  const panel = document.getElementById('panel');
  panel.innerHTML = '';
  const groups = new Map();
  const rows = new Map(); // id -> {input, valueEl, chip}

  for (const def of PARAM_DEFS) {
    if (!groups.has(def.group)) {
      const g = document.createElement('div');
      g.className = 'pgroup';
      g.innerHTML = `<h3>${def.group}</h3>`;
      panel.appendChild(g);
      groups.set(def.group, g);
    }
    const row = document.createElement('div');
    row.className = `param ${def.impact}`;
    if (def.tip) row.title = def.tip;

    const label = document.createElement('label');
    label.textContent = def.label;
    row.appendChild(label);

    let input;
    if (def.type === 'range') {
      input = document.createElement('input');
      input.type = 'range';
      input.min = def.min; input.max = def.max; input.step = def.step;
      input.value = params.get(def.id);
      input.addEventListener('input', () => params.set(def.id, parseFloat(input.value), 'ui'));
    } else {
      input = document.createElement('select');
      for (const opt of def.options) {
        const o = document.createElement('option');
        o.value = String(opt); o.textContent = String(opt);
        input.appendChild(o);
      }
      input.value = String(params.get(def.id));
      input.addEventListener('change', () => {
        const raw = def.options.find(o => String(o) === input.value);
        params.set(def.id, raw, 'ui');
      });
    }
    row.appendChild(input);

    const val = document.createElement('span');
    val.className = 'pval';
    row.appendChild(val);

    const chip = document.createElement('button');
    chip.className = 'learn-chip';
    chip.textContent = 'M';
    chip.title = 'MIDI learn — click, then move a control. Double-click to unmap.';
    chip.addEventListener('click', () => {
      const learning = midi.learn(def.id);
      refreshChips();
      if (learning) toast(`Move a MIDI control to map “${def.label}”…`);
    });
    chip.addEventListener('dblclick', () => { midi.clear(def.id); refreshChips(); });
    row.appendChild(chip);

    groups.get(def.group).appendChild(row);
    rows.set(def.id, { def, input, val, chip });
    renderValue(def.id);
  }

  function renderValue(id) {
    const r = rows.get(id);
    if (!r) return;
    const v = params.get(id);
    if (r.def.type === 'range') {
      r.input.value = v;
      r.val.textContent = r.def.step >= 1 ? String(v) : Number(v).toFixed(2);
    } else {
      r.input.value = String(v);
      r.val.textContent = '';
    }
  }

  function refreshChips() {
    for (const [id, r] of rows) {
      const key = midi.keyFor(id);
      r.chip.classList.toggle('mapped', !!key);
      r.chip.classList.toggle('learning', midi.learnTarget === id);
      r.chip.textContent = key ? key.split(':')[2] : 'M';
    }
    const tapChip = document.getElementById('tap-learn');
    tapChip.classList.toggle('mapped', !!midi.keyFor('__tap'));
    tapChip.classList.toggle('learning', midi.learnTarget === '__tap');
  }

  params.onChange((id, _v, source) => {
    if (source !== 'ui') renderValue(id);
    else renderValue(id); // still refresh the numeric readout
  });

  midi.onMapped = (targetId, key) => {
    refreshChips();
    toast(key ? `Mapped ${targetId} → ${key}` : `Unmapped ${targetId}`);
  };

  refreshChips();
  return { refreshChips, renderValue };
}
