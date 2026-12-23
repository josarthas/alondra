# Alondra

A JavaScript library that draws stars, black holes, pulsars, nebulae, and other celestial objects in 3D from their data, and simulates planetary systems, clusters, galaxies, and galaxy collisions. Plain WebGL, no dependencies, works offline. About 89 KB compressed.

![Black hole, pulsar, spiral galaxy, pair of stars, galaxy collision, solar system, supernova remnant and planetary nebula](https://raw.githubusercontent.com/josarthas/alondra/main/docs/portada.jpg)

Eight real objects drawn by the library from their data. They are recreations, not photographs. **[Try it on the demo page](https://josarthas.github.io/alondra/)**: 36 real objects with data you can change.

Version 0.5.0. [Español](README.md)

## Install

Pick one:

- **A single file.** Download [`alondra.js`](alondra.js) and place it next to your page. No server or connection needed.
- **npm.** `npm install alondra`, then `import { crear } from 'alondra'` or `const { crear } = require('alondra')`. Do not mix both in one application: you would load the library twice.
- **CDN.** Nothing to download, needs a connection:

```html
<script src="https://cdn.jsdelivr.net/npm/alondra@0.5.0/alondra.js"></script>
<!-- or -->
<script src="https://unpkg.com/alondra@0.5.0/alondra.js"></script>
```

TypeScript definitions are included.

## First example

Save it as `.html` next to `alondra.js` and open it with a double-click:

```html
<canvas id="sky" role="img" aria-label="Pulsar spinning 30 times per second" style="width:100%;height:400px;background:#000"></canvas>
<button id="pause">Pause</button>
<script src="alondra.js"></script>
<script>
  Alondra.crear(document.getElementById('sky'), {
    tipo: 'pulsar',
    datos: { periodo_s: 0.033, periodo_derivada: 4.2e-13 }
  }, { idioma: 'en' }).then(scene => {
    const pause = document.getElementById('pause');
    const label = () => { pause.textContent = scene.enPausa ? 'Resume' : 'Pause'; };
    pause.onclick = () => { scene.pausar(!scene.enPausa); label(); };
    label();
  }).catch(error => {
    // error.codigo: 'webgl' (with error.motivo), 'datos' (with error.faltan), others in docs/API.en.md.
    console.warn(error.message);
  });
</script>
```

- The names in the code are in Spanish: `crear` is create, `tipo` type, `datos` data, `idioma` language, `periodo_s` spin period in seconds, and `periodo_derivada` how fast that period grows. The [API](docs/API.en.md) translates them all.
- `idioma: 'en'` gives notices and errors in English.
- The canvas needs a CSS width and height, and an `aria-label` that says what it shows.
- `crear` returns a promise with the **scene**: the drawn object and its controls. Drag to rotate it.
- When you no longer need it, `scene.destruir()` frees the canvas.

In the API: [React](docs/API.en.md#react) and [several scenes on one page](docs/API.en.md#multiple-scenes-and-performance).

## What it draws

| Type | Meaning | Required data |
|---|---|---|
| `estrella` | star | `teff_k`; `radio_rsol` or `luminosidad_lsol`; `logg_cgs` or `masa_msol` |
| `pulsar`, `magnetar` | pulsar, magnetar | `periodo_s` or `frecuencia_hz` |
| `agujero`, `cuasar` | black hole, quasar | `masa_msol` |
| `enana` | white dwarf | `teff_k` |
| `marron` | brown dwarf | `teff_k` or `teff_min_k` |
| `joven` | forming star | `disco_ua` (disk, AU) |
| `pulsante` | pulsating star | `periodo_pulso_d` |
| `doble` | binary star | `masa_msol`, `masa2_msol`; `periodo_orbital_d` or `separacion_rsol` (separation) |
| `nova` | nova | none; with `transferencia` (gas transfer), same as `doble` |
| `supernova`, `extrema`, `planetaria` | supernova, gas-shedding or fast-spinning star, planetary nebula | none |
| `fusion` | merger | none; with `agujeros` (black holes), `masa_msol` and `masa2_msol` |
| `sistema` | system of bodies (simulated) | `cuerpos` (bodies, outside `datos`): stars, planets or black holes with mass and orbit |
| `cumulo` | star cluster (simulated) | `masa_msol`, `radio_pc` |
| `galaxia` | galaxy (simulated) | `radio_kpc` or `escala_kpc` (disk scale length); `rotacion_kms` or `masa_msol` |
| `colision` | galaxy collision (simulated) | both masses, a radius, and `pericentro_kpc` or `separacion_kpc` (separation; velocities optional, `0` if omitted) |
| `disrupcion` | tidal disruption (simulated) | `masa_msol` of the hole, `masa2_msol` of the star |

Units are in the suffix: `_k` kelvin; `_msol`, `_rsol`, `_lsol` solar mass, radius, and luminosity; `_s` seconds; `_d` days; `_pc`/`_kpc` pc/kpc; `_kms` km/s (`teff_k`: effective temperature, `logg_cgs`: log surface gravity, `periodo_pulso_d`: pulsation period, `periodo_orbital_d`: orbital period, `masa2_msol`: companion mass, `rotacion_kms`: rotation speed, `pericentro_kpc`: pericenter).

Other fields change the appearance: 72 in total, with their units, in [`esquema/campos.json`](esquema/campos.json).

## Changing data

`actualizar` (update) takes only what changed. The image moves from one value to the next without stopping or losing the viewpoint:

```js
const scene = await Alondra.crear(canvas, object);

// From a slider…
slider.oninput = () => scene.actualizar({ masa2_msol: slider.value });
// …from a server that reports database changes…
new EventSource('/objects/algol').onmessage = e => scene.actualizar(JSON.parse(e.data));
// …or by assigning the value.
scene.datos.teff_k = 9000;
```

If the new data cannot be drawn, because a field is missing or its value is impossible, it returns `false` and the last valid image stays. The library does not connect to any database: your page does that.

## Simulations

Five types evolve in time (under gravity, or a fixed rotation curve for galaxies). Time runs, stops or goes backwards, and the data changes without stopping the simulation:

```js
const scene = await Alondra.crear(canvas, {
  tipo: 'sistema',
  cuerpos: [
    { id: 'sol', masa_msol: 1, teff_k: 5772 },
    { id: 'tierra', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 1 } // orbits, Earth masses, semi-major axis (AU)
  ]
});
scene.correr(4);                                          // run 4x faster
scene.actualizar({ cuerpos: { sol: { masa_msol: 2 } } }); // Earth responds from where it is
```

`Alondra.simular(object)` (simulate) gives the same physics without a browser. [Types, units and approximations](docs/API.en.md#simulations).

## Pairs of stars

In a pair, both masses, the radii, and the separation decide the shape of each star, where the gas falls, whether it forms a disk, and when the stars merge. `Alondra.partes.fisica` (physics) offers those calculations separately. [What the mass changes in each type](docs/API.en.md#physics).

## What is data and what is invention

The images are recreations, not photographs. The simulations evolve in time with the simplifications the API lists. `describir` (describe) reports where each value comes from, without drawing anything, and also works outside the browser:

```js
const { recibidos, calculados, avisos } = Alondra.describir(
  { tipo: 'agujero', datos: { masa_msol: 10 } },
  { idioma: 'en' }
);
// recibidos:  ['masa_msol']
// calculados: { horizonte_km: 29.5… }
// avisos:     [{ clave: 'curvatura', clase: 'calculado', texto: '…' }, …]
```

Here `recibidos` are the input fields used, `calculados` are derived values (`horizonte_km`: event horizon radius in km), and `avisos` are notices (`clave`: key, `clase`: kind, `texto`: message). The `clase` of each notice is `calculado` (computed), `supuesto` (assumed), `ilustrativo` (invented), or `advertencia` (invalid data). Display them next to the image.

## More

- [Full API](docs/API.en.md), with a [glossary](docs/API.en.md#terms-worth-knowing)
- [Changelog](CHANGELOG.md), [licenses](LICENCIAS.md), and [how to contribute](https://github.com/josarthas/alondra/blob/main/CONTRIBUTING.md) (in Spanish)
- [Data schema](https://github.com/josarthas/alondra/blob/main/esquema/objeto.schema.json) and [physics test cases](https://github.com/josarthas/alondra/blob/main/fixtures/README.md) (in Spanish)
- [`ejemplos/index.html`](https://github.com/josarthas/alondra/blob/main/ejemplos/index.html): an invented example of each type. [`ejemplos/reales.json`](https://github.com/josarthas/alondra/blob/main/ejemplos/reales.json): 36 real objects with their sources.

## Limits

- Requires WebGL 1 with high-precision shaders.
- Tested in Chrome and Firefox on Windows. Untested in Safari.
- Black holes are computed without spin.
- Function, type, and data names are in Spanish in both languages.

## How it was made

AI agents were used as a working team:

- **Claude** (Anthropic), as coordinator: planning, assigning tasks, programming, sourced research, and integration.
- **Codex** (OpenAI), as programmer and auditor: programming, testing, and reviewing the physics and the API.
- **Gemini** (Google, through Antigravity), as independent reviewer: shaders, controls, documentation, and release preparation.

Codex and Gemini also searched for similar projects. Important changes were reviewed by a different agent from the one that wrote them. That does not replace expert review: if you find an error in the physics or in a source, please [tell us](https://github.com/josarthas/alondra/issues).

[MIT](LICENSE) license.
