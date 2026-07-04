import { Params } from './params.js';
import { Clock } from './clock.js';
import { AudioEngine } from './audio.js';
import { MidiEngine } from './midi.js';
import { Presets } from './presets.js';
import { Engine } from './engine.js';
import { buildPanel, toast } from './ui.js';

const params = new Params();
const clock = new Clock(124);
const audio = new AudioEngine();
const midi = new MidiEngine(params);
const presets = new Presets(params);
const engine = new Engine(document.getElementById('glcanvas'), params);

// ---------------------------------------------------------------- UI panel
const ui = buildPanel(params, midi);

// ---------------------------------------------------------------- clock UI
const bpmInput = document.getElementById('bpm-input');
const tapBtn = document.getElementById('tap-btn');
const beatDots = document.querySelectorAll('#beat-dots i');

bpmInput.addEventListener('change', () => clock.setBpm(parseFloat(bpmInput.value) || 120));
tapBtn.addEventListener('click', () => clock.tap());
document.getElementById('resync-btn').addEventListener('click', () => clock.resync());

clock.on((type, data) => {
  if (type === 'bpm') bpmInput.value = data.toFixed(1);
  if (type === 'beat') {
    tapBtn.classList.add('flash');
    setTimeout(() => tapBtn.classList.remove('flash'), 90);
  }
});

document.getElementById('tap-learn').addEventListener('click', () => {
  if (midi.learn('__tap')) toast('Hit a MIDI pad/button to map TAP…');
  ui.refreshChips();
});
midi.onTap = () => { clock.tap(); tapBtn.classList.add('flash'); setTimeout(() => tapBtn.classList.remove('flash'), 90); };

// ---------------------------------------------------------------- microphone
const micBtn = document.getElementById('mic-btn');
const micBpmEl = document.getElementById('mic-bpm');
const autoBpmEl = document.getElementById('auto-bpm');
const meterFill = document.getElementById('audio-meter-fill');

micBtn.addEventListener('click', async () => {
  if (audio.running) {
    audio.stop();
    micBtn.classList.remove('active');
    micBpmEl.textContent = '';
    meterFill.style.width = '0%';
    return;
  }
  try {
    await audio.start();
    micBtn.classList.add('active');
    toast('Mic on — beat detection running');
  } catch (e) {
    toast('Mic unavailable: ' + e.message);
  }
});

// detected onsets gently pull the clock's phase onto the music
audio.onOnset = () => {
  clock.nudgeToBeat(clock.now(), 0.12);
  if (autoBpmEl.checked && audio.bpmConfidence > 0.55 && audio.bpmEstimate > 0) {
    clock.nudgeBpm(audio.bpmEstimate, 0.15);
  }
};

// ---------------------------------------------------------------- MIDI
midi.onStatus = (text) => { document.getElementById('midi-status').textContent = text; };
midi.start();

// ---------------------------------------------------------------- presets
const presetSelect = document.getElementById('preset-select');

function refreshPresets(selected) {
  presetSelect.innerHTML = '';
  const blank = document.createElement('option');
  blank.value = ''; blank.textContent = '— preset —';
  presetSelect.appendChild(blank);
  for (const name of presets.names()) {
    const o = document.createElement('option');
    o.value = name;
    o.textContent = presets.isBuiltin(name) ? name : `★ ${name}`;
    presetSelect.appendChild(o);
  }
  presetSelect.value = selected ?? '';
}

presetSelect.addEventListener('change', () => {
  if (presetSelect.value && presets.load(presetSelect.value)) {
    toast(`Preset: ${presetSelect.value}`);
  }
});
document.getElementById('preset-save').addEventListener('click', () => {
  const name = prompt('Preset name:', presetSelect.value && !presets.isBuiltin(presetSelect.value) ? presetSelect.value : 'my preset');
  if (!name) return;
  presets.save(name);
  refreshPresets(name);
  toast(`Saved “${name}”`);
});
document.getElementById('preset-delete').addEventListener('click', () => {
  const name = presetSelect.value;
  if (!name) return;
  if (presets.isBuiltin(name)) { toast('Built-in presets can’t be deleted'); return; }
  presets.delete(name);
  refreshPresets('');
  toast(`Deleted “${name}”`);
});
document.getElementById('preset-export').addEventListener('click', async () => {
  const json = presets.exportJSON(presetSelect.value);
  try {
    await navigator.clipboard.writeText(json);
    toast('Preset JSON copied to clipboard');
  } catch {
    prompt('Copy preset JSON:', json);
  }
});
document.getElementById('preset-import').addEventListener('click', () => {
  const text = prompt('Paste preset JSON:');
  if (!text) return;
  try {
    const name = presets.importJSON(text);
    presets.load(name);
    refreshPresets(name);
    toast(`Imported “${name}”`);
  } catch {
    toast('Invalid preset JSON');
  }
});

refreshPresets('Escher ∞ zoom');
presets.load('Escher ∞ zoom');

// ---------------------------------------------------------------- misc UI
document.getElementById('randomize-btn').addEventListener('click', () => {
  params.randomizeStrong();
  toast('Randomized the strong params');
});
document.getElementById('fullscreen-btn').addEventListener('click', toggleFullscreen);
document.getElementById('panel-btn').addEventListener('click', toggleUI);

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}
function toggleUI() { document.body.classList.toggle('ui-hidden'); }

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  switch (e.key.toLowerCase()) {
    case 't': clock.tap(); tapBtn.classList.add('flash'); setTimeout(() => tapBtn.classList.remove('flash'), 90); break;
    case 'f': toggleFullscreen(); break;
    case 'h': toggleUI(); break;
    case 'r': params.randomizeStrong(); toast('Randomized'); break;
    case 's': clock.resync(); break;
  }
});

// ---------------------------------------------------------------- render loop
let lastBeats = clock.beats();
let lastTime = performance.now() / 1000;

function frame() {
  const t = performance.now() / 1000;
  lastTime = t;

  clock.tick();
  audio.update();

  const beats = clock.beats();
  const dBeats = Math.max(0, Math.min(beats - lastBeats, 1)); // clamp tab-sleep jumps
  lastBeats = beats;

  // envelopes ---------------------------------------------------------------
  const decay = params.get('pulseDecay');
  const since = clock.sinceBeat();
  const beatEnv = Math.exp(-decay * since);
  const react = params.get('audioReact');
  const env = Math.min(1.5, beatEnv + audio.low * react * 0.9);
  const flashEnv = Math.min(1.5, Math.exp(-decay * 2.5 * since) + audio.high * react * 0.5);

  // HUD ----------------------------------------------------------------------
  const bi = ((clock.beatIndex() % 4) + 4) % 4;
  beatDots.forEach((d, i) => d.classList.toggle('on', i === bi));
  if (audio.running) {
    meterFill.style.width = `${Math.min(100, audio.low * 130)}%`;
    micBpmEl.textContent = audio.bpmEstimate
      ? `~${audio.bpmEstimate.toFixed(1)} (${Math.round(audio.bpmConfidence * 100)}%)`
      : 'listening…';
  }

  engine.render(t, dBeats, env, flashEnv);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => engine.resize());
requestAnimationFrame(frame);
