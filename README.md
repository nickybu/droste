# DROSTE — beat-synced generative visuals

**▶ Play it live: [nickybu.blog/droste](https://nickybu.blog/droste)**

A zero-dependency, browser-based VJ tool. A WebGL2 shader renders endlessly
self-similar patterns through the **Droste / Escher infinite-zoom map**, locked
to a beat clock that you can type, tap, or let the microphone detect. Every
creative parameter is a slider that can be **MIDI-learned** in two clicks.

## Run it locally

Needs to be served over HTTP (mic + MIDI require a secure context, and ES
modules don't load from `file://`):

```sh
git clone https://github.com/nickybu/droste && cd droste
python3 -m http.server 8000
# open http://localhost:8000 in Chrome (Web MIDI needs Chrome/Edge)
```

## Beat sync

- **BPM box** — type a tempo.
- **TAP** — tap tempo (button, `T` key, or MIDI-learn it via the little `M`
  next to the button). Every tap also re-anchors the downbeat.
- **SYNC** — restart the beat phase right now (`S` key).
- **MIC** — analyses the microphone: low-band onsets continuously pull the
  clock's *phase* onto the music, the meter shows kick energy, and the
  estimated BPM (with confidence) is displayed. Tick **auto BPM** to let a
  confident estimate steer the tempo too. Mic energy also drives the
  `audio react` amount of pulse/flash directly.

## MIDI mapping

Click the `M` chip next to any parameter, wiggle a knob/fader on your
controller, done — the chip shows the CC number. Double-click a chip to unmap.
Buttons/pads (notes) work too, and the TAP button itself is mappable.
Mappings persist in `localStorage`.

## The Escher preset

`Escher ∞ zoom` is built on the conformal map that de Smit & Lenstra
reverse-engineered from Escher's *Print Gallery*
([Notices of the AMS, 2003](https://pub.math.leidenuniv.nl/~smitbde/papers/2003-de_smit-lenstra-escher.pdf)):
a picture that repeats itself when scaled by *s* is viewed through

```
w = z^α,   α = (2πi + t·log s) / (2πi)
```

The `escher twist` slider is *t*: at `0` you get a straight infinite zoom, at
`1` the exact Print-Gallery spiral where one full turn around the center climbs
exactly one zoom level. Fractional twists are blended across the branch cut so
there's no visible seam. `loop scale` is *s*, the size ratio between nested
copies.

## Parameters

Orange-labelled params are the **strong/strange** ones (structure, twist,
warp, kaleidoscope, feedback) — the `RND` button (`R` key) randomizes exactly
those. The rest are **subtle** shapers (hue drift, line width, glow, grain…)
meant for slow knob rides.

| Group | Highlights |
|---|---|
| Motion | zoom beats (cycle length in beats), loop scale, **escher twist**, direction, spin |
| Pattern | 4 styles (frames / rings / kaleido bloom / weave), complexity, branches, kaleido fold, warp |
| Color | hue, spread per depth, cycle speed, saturation, contrast |
| Beat FX | pulse (zoom bump), flash (strobe), decay, audio react |
| Feedback | trails, feedback zoom/rotate (echo tunnels & smears), glow, grain, vignette |

## Presets

Built-ins: `Escher ∞ zoom`, `Clean tunnel`, `Acid kaleidoscope`,
`Strobe weave`. `SAVE` stores your current state under a name
(`localStorage`), `EXP`/`IMP` move presets around as JSON via the clipboard.

## Keys

`T` tap · `S` resync · `F` fullscreen · `H` hide UI · `R` randomize strong params
