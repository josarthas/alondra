# API

API identifiers, field names, and string option values are in Spanish. Pass `idioma: 'en'` to receive notices and error messages in English.

| Spanish | Meaning | Spanish | Meaning |
|---|---|---|---|
| `crear` | create scene | `tipo` | object type |
| `describir` | describe object and notices | `datos` | input data fields |
| `faltan` | missing required fields | `subtipo` | object subtype |
| `frase` | notice text for a key | `aspecto` | manual appearance overrides |
| `cambiar` | switch to another object | `calidad` | rendering quality |
| `actualizar` | update some data fields | `fisica` | physics |
| `girar` | rotate camera | `vista` | star view mode |
| `acercar` | multiply zoom | `curvatura` | black hole light bending |
| `restablecer` | reset orientation and zoom | `movimiento` | animation on start |
| `pausar` | pause or resume | `inclinacion` | star tilt in radians |
| `ajustar` | set quality | `encuadre` | viewport framing region |
| `ver` | set star view mode | `gestos` | pointer, wheel, and keyboard input |
| `curvar` | toggle light bending | `tacto` | canvas `touch-action` |
| `encuadrar` | set framing region | `avisos` | generated notices |
| `imagen` | render to new canvas | `clave` | notice key |
| `capturar` | pass frame to callback | `clase` | notice or pace kind |
| `congelar` | freeze loop during capture | `texto` | notice message |
| `destruir` | destroy scene | `recibidos` | input fields used |
| `lienzo` | HTML canvas | `calculados` | derived values |
| `objeto` | object descriptor | `ritmo` | animation pace vs. real time |
| `simular` | headless simulation | `simulacion` | live simulation state |
| `correr` | set simulation speed | `ir` | jump to simulation time |
| `seguir` | follow a body in a system | `avanzar` | step headless simulation |
| `reiniciar` | reset headless simulation | `energia` | total energy |
| `giro` | angular momentum | `cuerpos` | bodies in a system |
| `alrededor` | orbited body (or `'a+b'`) | `relatividad` | 1PN relativity toggle |
| `unidades` | length and time units | `tiempo` | current simulation time |
| `limites` | simulation time bounds | `eventos` | collision events (`choque`, `queda`, `absorbido`) |
| `puntos` | light points (`cantidad`, `datos`) | `velocidad` | playback speed multiplier |
| `seguido` | followed body ID | `regreso` | returning gas share (`disrupcion`) |
| `motivo` | WebGL failure reason | | |

## Terms worth knowing

| Term | What it means here |
|---|---|
| Scene | An object drawn on a canvas, with its controls. `crear` returns it |
| Notice | A note saying what was computed, assumed, made up, or invalid |
| Shader | A program that draws on the graphics card. Preparing it takes a moment the first time |
| WebGL context | A canvas's access to the graphics card. The browser limits how many exist and may take them away |
| Pericenter | The point of an orbit closest to the central body |
| Roche lobe | The region where each star of a pair rules by gravity. If a star fills it, its gas flows to the other |
| 1PN | The first correction of general relativity to Newton's gravity |

## The object

```js
const objeto = {
  tipo: 'doble',
  id: 'algol',
  subtipo: 'transferencia',
  datos: { masa_msol: 3.17, masa2_msol: 0.7, periodo_orbital_d: 2.867328 }
};
```

Here `'doble'` means binary star, `'transferencia'` means gas transfer, `masa_msol` and `masa2_msol` are the masses in solar masses, and `periodo_orbital_d` is the orbital period in days.

- **`tipo`**: one of `Alondra.TIPOS` (supported types).
- **`datos`**: numbers, or strings containing numbers, as returned by an SQL database. Names, units, and typical ranges are in `esquema/campos.json`, and there is a JSON Schema in `esquema/objeto.schema.json`. An empty value or anything that is not a decimal number is ignored.
- **`id`**: keeps random details consistent for that object.
- **`subtipo`**: if omitted, it is inferred from `datos`. Specify it when numbers are not enough, for example in a nebula with two lobes. Accepted values are in `Alondra.SUBTIPOS` (supported subtypes).
- **`aspecto`**: manual adjustments. Its fields may change between versions.
- **`cuerpos`**, **`relatividad`**: for `sistema` only, outside `datos`. See [simulations](#simulations).

| Type | Subtypes |
|---|---|
| `agujero` (black hole) | `activo` (active), `inactivo` (inactive) |
| `doble` (binary star) | `separada` (detached), `transferencia` (gas transfer), `contacto` (contact) |
| `nova` | `transferencia` (requires the data for `doble`), `capa` (shell) |
| `supernova` | `explosion` (explosion), `anillos` (rings), `resto` (remnant) |
| `extrema` (gas-shedding or fast-spinning star) | `achatada` (oblate), `capa` (shell), `lobulos` (lobes), `espiral` (spiral) |
| `planetaria` (planetary nebula) | `anillo` (ring), `lobulos` (lobes) |
| `fusion` (merger) | `agujeros` (black holes; requires `masa_msol` and `masa2_msol`, companion mass), `neutrones` (neutron stars), `estrellas` (stars), `estallido` (burst) |
| `cumulo` (star cluster) | `abierto` (open), `globular` (deduced from the mass) |
| `galaxia` (galaxy) | `espiral` (spiral), `barrada` (barred), `lenticular`, `eliptica` (elliptical), `irregular`, `anular` (ring) |

**Accepted values.** Each field has a minimum and a maximum, much wider than anything observed; they are in the description of each field in `esquema/objeto.schema.json`. For example, a mass goes from 1e-20 to 1e16 solar masses, and a speed cannot exceed that of light. A value outside them, or a negative one where that is impossible, counts as missing: if the field was required, it appears in `faltan`, `crear` rejects with `datos`, and `actualizar` returns `false`; if it was optional, the usual assumed value is used. Either way, `describir` adds the notice `fuera-de-rango` (out of range) with the field name. The `rango` interval in `esquema/campos.json` is something else: the usual one, for a slider on a page. It is not validated.

In `pulsante`, if `radio_min_rsol` is greater than `radio_max_rsol`, they are sorted; the pulsation amplitude is capped at 60%.

**Units.** Field names put the unit at the end: `_k` kelvin; `_msol`, `_rsol`, and `_lsol`, multiples of the Sun's mass, radius, and luminosity; `_s` seconds; `_d` days; `_kms` km/s; `_g` gauss; `_ua` astronomical units; `_pc` parsecs; `_kpc` kiloparsecs; `_ma` million years; `_gr` degrees; `_mjup`, `_rjup`, `_mtierra` and `_rtierra`, multiples of Jupiter's and Earth's mass and radius.

**Identifiers.** `id`, `source_id`, `hip`, `hd`, `tic`, and any name ending in `_id` are preserved as strings, digit by digit. Pass them as a string or `BigInt`: a Gaia identifier has up to 19 digits, and a `Number` only holds about 15 exact digits. If it arrives as a `Number` and has already lost precision, it cannot be repaired: `describir` adds the notice `id-impreciso` (imprecise ID).

## `crear(lienzo, objeto, opciones)`

Returns a promise with the scene.

A canvas has a single scene. When the new one is drawn, the previous one is destroyed; if the new one fails because of its type, its data or its shaders, the previous one stays. Only if WebGL fails at the last moment, while replacing it, does none remain. Of several requested at once, the last one remains: the others end up destroyed, or their promise rejects with `destruida`.

| Option | Default | What it does |
|---|---|---|
| `idioma` | `'es'` | Notices and errors in `'es'` (Spanish) or `'en'` (English). Fixed when the scene is created |
| `vista` | `'activa'` | Stars only: `'activa'` (dramatized), `'natural'` (natural), or `'disco'` (disk only) |
| `curvatura` | `true` | Black holes only: with `false`, schematic without light bending |
| `calidad` | `'auto'` | `'auto'` (automatic) adapts to the device; `'baja'` (low), `'media'` (medium), and `'alta'` (high) are fixed |
| `movimiento` | system setting | With `false`, starts paused. If the system asks for reduced motion it also starts paused, even with `true`: only `scene.pausar(false)` starts it |
| `inclinacion` | `0.2` | Stars only, in radians |
| `encuadre` | whole canvas | Region `{ x, y, lado }` (`lado`: side length) in CSS pixels |
| `gestos` | `true` | With `'girar'` (rotate), only rotates, without zoom; with `false`, ignores pointer, wheel, and keyboard input |
| `tacto` | the CSS value, or `'pan-y'` | Canvas `touch-action`; `'none'` to rotate with a finger in any direction |

## The scene

| Method | What it does |
|---|---|
| `cambiar(objeto)` | Draws another object of any type. The promise gives `true` once it is in place, `false` if a later `cambiar` replaced it, and rejects on failure: see [errors](#errors). With the same `tipo` and `id`, it keeps the viewpoint |
| `actualizar(cambios, { duracion })` | Changes only the data it receives (`cambios`: changes, `duracion`: duration). See [changing data](#changing-data) |
| `girar(x, y)` | Rotates, in radians |
| `acercar(factor)` | Multiplies the zoom, between 0.5 and 4 (more in [simulations](#simulations)), and returns it |
| `restablecer()` | Resets to the initial orientation and zoom |
| `pausar(si)` | Pauses or resumes (`si`: boolean) |
| `ajustar(calidad)` | Changes the quality |
| `ver(vista)`, `curvar(si)`, `encuadrar(zona)` | Change those options (`zona`: region) |
| `imagen(ancho, alto, fondo)` | New canvas with the image (`ancho`: width, `alto`: height, `fondo`: background), or `null` if the device does not support that size or the canvas has not been measured yet. Independent of the on-screen size and works while hidden once measured |
| `capturar(ancho, alto, zona, copiar)` | Passes the frame to `copiar(lienzo)` (`copiar`: copy callback) for manual composition |
| `congelar(si)` | Freezes the image while composing, without touching the pause state. Data that arrives meanwhile shows once released |
| `describir()` | Like `Alondra.describir`, with the current object and options |
| `destruir()` | Releases everything |

`datos` holds the current data: `scene.datos.teff_k = 9000` is the same as `actualizar({ teff_k: 9000 })`.

Read-only: `objeto` (a frozen copy of the current descriptor; it can be passed to `cambiar`), `vista`, `curvatura`, `calidad`, `ampliacion` (zoom), `enPausa` (paused).

**Controls.** Dragging or the arrow keys rotate. Pinching, Ctrl with the wheel, or the `+` and `−` keys zoom; `0` resets. The wheel alone is not used, so it does not trap page scrolling.

**Performance.** The scene pauses when not in view. With `'auto'`, it lowers resolution if the device cannot keep up and restores it later.

### Errors

The promise rejects with an error carrying `codigo` (code): `lienzo` (canvas), `tipo` (type), `datos` (data, with the `faltan` list; the message adds which other field would do), `webgl`, or `destruida` (destroyed). When `codigo` is `'webgl'`, it also carries `motivo` (reason): `'contexto'` (no context or lost), `'precision'` (no high precision in fragment shaders), or `'sombreador'` (shader failed to compile or link, or drawing resources could not be created). If `cambiar` fails during validation or shader preparation, the previous object stays; if starting the new scene fails (`webgl`), `objeto` may become `null` (nothing remains drawn).

**WebGL loss.** The canvas emits `alondra:perdida` (lost) when WebGL is lost. While the context remains lost, `cambiar` rejects with `webgl`. Once the context recovers, `cambiar` is available again. The canvas emits `alondra:lista` (ready) after drawing the first frame with the recovered context.

**Accessibility.** Put `role="img"` and an `aria-label` describing the object on the canvas, and provide a pause button and zoom buttons.

## Changing data

`scene.actualizar(cambios, { duracion = 250 })` merges the changes into the current data and returns at once:

- **`true`**: accepted. The image reaches them in `duracion` milliseconds; with `0`, or a negative or infinite value, immediately. `objeto` and `describir()` already give the new values, unless another shader is needed. If the image is paused, it also jumps.
- **`false`**: it could not be drawn with them. The previous data and image stay. Also in a running system, if the change puts one body exactly on top of another.
- `null` removes a field, and so does a value that is not accepted. Non-numeric text, `NaN`, or `undefined` is ignored: the last good value holds.
- Call it as often as needed, for example on every slider movement. Each call starts from what is visible at that moment.
- It does not move the viewpoint or the rotation, and does not reshuffle a star's active regions.
- If WebGL was lost, the data is kept and shown on recovery.
- If the new data needs another shader (in `nova` and `extrema`), it is prepared separately and the change is abrupt. Until then, `objeto` is still the previous one. If the page was hidden, the latest data shows on return. While `cambiar` is loading another object, incoming data applies to the new one; if it requires another shader, `cambiar()` waits for it, and if that `cambiar` rejects, the data is discarded with it.
- To change `tipo`, `id`, or `subtipo`, use `cambiar`. If you set `subtipo`, the data no longer changes it: omit it so that a pair moves by itself from detached to gas transfer or contact.

The library makes no requests. Your page receives the data, through `fetch`, `EventSource`, or `WebSocket`, and passes it on.

## Physics

`partes.fisica` consists of pure functions that draw nothing. Those for a pair:

| Function | Result |
|---|---|
| `orbita(datos)` | Orbit: separation, period, speeds, Roche lobes, and how much each star fills its own (`llenado`). Needs both masses and the period or the separation |
| `roche(m1, m2)` | Potential, L1 point, and its levels at L1 (`potencial1`) and at the outer point L2 (`potencial2`). Accurate up to mass ratios of about 10¹² |
| `superficie(m1, m2, radio)` | Surface potential of star 2 if it has that mean radius. For star 1, swap the masses |
| `acercamiento(m1, m2)` | Closest approach of the gas to the star receiving it |
| `contacto(m1, m2, radio, radio2)` | How much they overlap, from 0 to 1 |
| `separacion(masa, dias)`, `periodoOrbital(masa, radios)` | Kepler's third law, both ways |
| `achatamiento(masa, radio, velocidad)` | Equatorial over polar radius of a rotating star |

Except in `orbita`, `separacion`, and `periodoOrbital`, distances are in separations; in `achatamiento`, in solar radii.

**What the mass changes in the image:**

| Type | Effect |
|---|---|
| `doble`, `nova` with gas transfer | The shape of both stars, their size relative to the orbit, the center of rotation, the gas stream, the disk, and the change to transfer or contact |
| `extrema`, oblate | With `radio_rsol` and `velocidad_giro_kms` (equatorial speed), more mass makes it rounder |
| `estrella` | Without `logg_cgs`, the gravity: granule size and whether it has a corona |
| `agujero`, `cuasar` | Disk brightness, relative to the maximum that mass allows. Light bends the same with any mass, because the image is measured in horizon radii: what grows is `horizonte_km` |
| `fusion` | Two black holes: sizes and orbit. Two stars: the orbit, without deforming them |
| The rest | Nothing in the image; some figures in `describir()` |

**Approximations.** Circular orbit, synchronized rotation, and nearly all the mass of each star at its center (Roche model). The gas path ignores pressure. A pair is not simulated in time: each image is the equilibrium shape for that data. For orbits that evolve, use the `sistema` type.

## Simulations

Five types evolve in time instead of repeating a shape: `sistema`, `cumulo`, `galaxia`, `colision` and `disrupcion`. They share the scene API, with a few extra methods.

| Type | What it computes | Minimum data |
|---|---|---|
| `sistema` | Stars, planets, moons and black holes, all against all, with the general relativity correction (1PN) for each pair. Bodies that touch merge | `cuerpos` |
| `cumulo` | Stars follow the Plummer model. In an `abierto` (open) cluster they all attract each other (up to 900 points); in a `globular` one they move in the mean potential (up to 9,000). Without `subtipo`, it is `globular` above 30,000 M☉ or above 20,000 `estrellas` | `masa_msol` and `radio_pc` (half-mass radius) |
| `galaxia` | Disk, bulge, arms or bar on a fixed rotation curve from `rotacion_kms` (`masa_msol` only derives it when missing) | `radio_kpc` or `escala_kpc`, and `rotacion_kms` or `masa_msol` |
| `colision` | Two galaxies with Hernquist halos, slowed by dynamical friction; they merge unless they escape. Their stars follow the gravity of both centers | `masa_msol`, `masa2_msol`, `radio_kpc` or `escala_kpc`, plus either `pericentro_kpc` or `separacion_kpc` (takes precedence if both are given). With `separacion_kpc`, `velocidad_radial_kms` (negative when approaching) and `velocidad_tangencial_kms` are optional: if omitted, they default to `0` |
| `disrupcion` | A star passing by a black hole: the tide pulls it apart and part of the gas comes back | `masa_msol` of the hole and `masa2_msol` of the star |

**The bodies of a system** go in `cuerpos`, outside `datos`: a list, an object `{ id: body }`, or either one as JSON text, just as it comes from a database. Up to 64; extras are dropped and `describir()` adds the notice `cuerpos-omitidos`. The first one is the main body: it needs a mass, and those without `alrededor` orbit it. In an object `{ id: body }` the order of its keys counts, and JavaScript puts whole-number keys such as `'10'` first: if the ids look like that, use a list.

```js
const objeto = {
  tipo: 'sistema',
  id: 'kepler-16',
  cuerpos: [
    { id: 'a', masa_msol: 0.69, teff_k: 4450 },
    { id: 'b', alrededor: 'a', masa_msol: 0.2, periodo_d: 41.08, excentricidad: 0.16 },
    { id: 'planeta', alrededor: 'a+b', masa_mjup: 0.33, periodo_d: 228.8 }
  ]
};
```

- Mass: `masa_msol`, `masa_mjup` or `masa_mtierra`. Radius: `radio_rsol`, `radio_rjup`, `radio_rtierra` or `radio_km`. A body with no given radius counts as a point for collisions, though its drawn size is estimated from its mass. A black hole's radius is its horizon. Two bodies collide when their separation reaches the sum of their radii. With relativity enabled, if either body is a black hole, the model uses the greater of that sum and 4GM(1 + ν)/c², where M = m₁ + m₂ and ν = m₁m₂/M². This threshold ranges from about 4GM/c² for very unequal masses to 5GM/c² for equal masses. Collisions are resolved in order. If a black hole is involved, the remnant is a black hole with the horizon of the total mass. Running backwards does not undo mergers.
- Orbit: `semieje_ua` or `periodo_d`, plus `excentricidad`, `inclinacion_gr`, `nodo_gr`, `periastro_gr` and `anomalia_gr` when known. `alrededor` says what it orbits; `'a+b'` is the center of mass of several. Without it, the first body.
- Instead of the orbit, the position `x_ua`, `y_ua`, `z_ua` and velocity `vx_kms`, `vy_kms`, `vz_kms` relative to the center of mass.
- `tipo`: `'estrella'`, `'planeta'`, `'luna'` or `'agujero'`. Without it, the mass decides.
- `relatividad: false`, next to `cuerpos`, turns off the relativistic correction. It is the two-body correction applied to each pair: it turns the orbit of Mercury, or that of a binary of compact stars, even when there are heavier bodies. It leaves out the three-body terms: it is exact for an isolated pair and good when the others are far away, such as planets with their moons or a binary with a distant third star; with three close bodies of similar mass those terms are of the same order and are left out.
- `faltan()` names the body: `cuerpos.tierra.semieje_ua`.

**Scene.** On top of the usual:

| Method | What it does |
|---|---|
| `correr(veces)` | Speed, in times the simulation's own pace. `0` stops it; a negative number runs it backwards (without undoing mergers). It returns to `1` when you change to another object |
| `ir(momento)` | Jumps to that moment, clamped to `limites`, in the simulation's units. Returns `true` if reached and `false` if it stopped short, drawing wherever it stopped. With no number, back to the start |
| `seguir(id)` | Centers the view on a body of a system; `null`, on the whole system. `false` if it does not exist |
| `simulacion` | Read-only: `unidades` (`{ longitud, tiempo }`), `tiempo`, `limites` (`[start, end]` or `null`), `ritmo`, `eventos`, `cuerpos` (each with `id`, `nombre`, `tipo`, `masa_msol`, `posicion`, `velocidad_kms`, `orbita`), `puntos` (`{ cantidad, datos }` or `null`), `velocidad` and `seguido`; in a disrupted star, also `regreso`, the share of gas already back |

- Units: days and AU in `sistema`; million years (`'ma'`) and pc in `cumulo`; million years and kpc in `galaxia` and `colision`; days and solar radii in `disrupcion`.
- A collision has a start and an end (`limites`): at the end it pauses for a few seconds and starts over. A system or a galaxy goes on forever.
- `acercar` allows more zoom than in the other types: in a system, up to 400 times.
- `actualizar` changes the data without stopping time: bodies respond to the new gravity from where they are. For one body: `actualizar({ cuerpos: { sol: { masa_msol: 2 } } })`; `{ luna: null }` removes it and a new `id` adds one. If an update exceeds 64 bodies, `describir()` includes the `cuerpos-omitidos` notice. Each body stops being counted when removed with `null` or when sent again and it fits. With another `alrededor`, or an orbit where there was a position, the body moves to the orbit its data describe, and its moons go with it. In a collision, another mass recomputes the encounter and keeps the moment.
- With a still image (`movimiento: false`), it shows a moment with something to see. In a collision with `pericentro_kpc`, time 0 is the first passage: it shows `tiempo_ma` (or 220 Ma if omitted). With `separacion_kpc` (which takes precedence if both are given), time 0 is the given separation: `tiempo_ma` counts from there and, if omitted, the still image stays at 0. In both cases, `tiempo_ma` is clamped to the encounter bounds (`limites`).
- When two bodies collide, the canvas fires a `CustomEvent` `alondra:suceso` with `detail: { tipo: 'choque', tiempo, queda, absorbido }` (`queda` and `absorbido` are the `id` strings of both bodies).

**Without a browser.** `Alondra.simular(objeto, { idioma })` is synchronous (simulated types only; it throws an error with `codigo` `'tipo'` or `'datos'` if the type or data are missing or invalid; in TypeScript, `ObjetoSimulado` checks the shape of the object and missing data is reported by `faltan()` or by the error from `simular`) and gives the same physics with no drawing, for a server, a test or another graphics engine: `avanzar(dt)` (in its type's units; returns `true` if it covered the whole interval and `false` if it stopped earlier), `reiniciar()`, `actualizar(cambios)`, `energia()`, `giro()` (angular momentum; both include the relativistic correction, and with it an isolated pair conserves them except for terms in 1/c⁴; they return `null` where they do not apply: `galaxia`, `colision` and `disrupcion`) and the same fields as `simulacion` except `velocidad` and `seguido`. `puntos.datos` is a `Float32Array` with x, y, z and brightness for each drawn star. It updates on every step until the simulation is reset or rebuilt. Read `puntos` again after either operation. Use `.slice()` to keep a copy.

**Approximations.**
- The bodies of a system are drawn much larger than to scale, and if some orbits are much larger than others, distances are compressed in the image (`aspecto.distancias` sets the exponent). The positions in `simulacion` are not compressed.
- The stars of a cluster, a galaxy or a collision are an invented sample that respects the size and rotation (and mass, in clusters and collisions) in the data. In a collision they have no mass of their own and move in the halos' potential. In a galaxy they follow a fixed rotation curve from `rotacion_kms`, not a potential: `masa_msol` only derives that speed when missing.
- Dynamical friction uses Chandrasekhar's formula with an approximate Coulomb logarithm. The first Milky Way–Andromeda passage comes within 3% of the van der Marel et al. (2012) model; the merger time can be off by 50%. `describir()` reports `calculados.fusion_ma` only if the centers stay within 12% of the sum of the visible radii for at least 1100 Ma, and never before the first passage.
- In a disrupted star, the shape of the disk the returning gas makes is illustrative; the gas orbits are not. If the star passes within two horizon radii (4GM/c², the limit for a parabolic orbit around a non-spinning hole), the hole captures it and no gas returns (notice `tragada`); that plunge is drawn approximately.
- `penetracion` is the tidal radius divided by the closest distance. Below 1 the star is not fully disrupted; this model does not cover that case, treats it as 1 and says so (`penetracion-minima`).
- In a collision, `excentricidad` is not that of a conic, because the halos are extended: it sets the pericenter speed, from circular (0) to escape (1).

## `describir(objeto, { idioma, vista, curvatura })`

Does not need a browser.

| Field | Contents |
|---|---|
| `tipo`, `subtipo` | The subtype, even if it was inferred |
| `faltan` | Data fields missing to draw it |
| `recibidos` | Data fields used as received. The library does not know whether they are measurements or models: your source says that |
| `calculados` | Derived values, with the unit in the field name |
| `avisos` | `{ clave, clase, texto }`; `clase` is `calculado` (computed), `supuesto` (assumed), `ilustrativo` (illustrative) or, when a value arrived damaged, `advertencia` (warning) |
| `ritmo` | `{ clase, segundos, factor }`. `factor` is real seconds per second of the image (`segundos` is the period in seconds); mergers (`fusion`) do not have it. In simulations, `clase` is `'simulacion'` and `factor` applies at speed `1`. With `correr()`, the effective factor is `factor * simulacion.velocidad`. `null` if there is no pace to compare |

## React

In `StrictMode`, React can run, clean up, and rerun the effect while `crear()` is still pending. If the component unmounts during creation, the example destroys the scene as soon as it is ready. If the scene is already ready, the example destroys it on unmount. It only reports errors while the effect is active and skips `error.codigo === 'destruida'`.

```jsx
import { useEffect, useRef } from 'react';
import { crear } from 'alondra';

export function SkyObject({ objeto, label }) {
  const canvas = useRef(null);

  useEffect(() => {
    let active = true, scene = null;
    crear(canvas.current, objeto, { idioma: 'en' }).then(s => {
      if (!active) { s.destruir(); return; }
      scene = s;
    }).catch(error => {
      if (active && error.codigo !== 'destruida') console.warn(error.message);
    });
    return () => {
      active = false;
      scene?.destruir();
    };
  }, [objeto]);

  return <canvas ref={canvas} role="img" aria-label={label} style={{ width: '100%', height: 400, background: '#000' }} />;
}
```

Pass a stable `objeto` so the scene is not recreated on every render; when only the data changes, use `scene.actualizar()` or `scene.cambiar()`.

## Multiple scenes and performance

- **WebGL limit.** Browsers limit how many WebGL contexts can stay open at once on a page. Past that limit, the oldest one is lost (`alondra:perdida`) or the new one fails with `codigo: 'webgl'` and `motivo: 'contexto'`.
- **Reuse one canvas.** When the page shows one object at a time, call `scene.cambiar(otherObject)` on a single `<canvas>`: it shares the WebGL context and already compiled shaders.
- **Galleries and cards.** For many previews, render them with `scene.imagen(width, height, background)` from a single canvas (even while hidden, once measured) and open the interactive scene only for the selected item.
- **Quality and motion.** When several scenes are visible at once, use `calidad: 'baja'` or `'media'`, or `movimiento: false` on secondary ones. Off-screen scenes pause automatically, but keep their WebGL context until `scene.destruir()` is called.

## Subtle limits

- **Fixed language.** `idioma` is set in `crear()` and cannot be changed later on that scene. To switch languages, call `crear()` again (or call `Alondra.describir(scene.objeto, { idioma })`).
- **`puntos` can be `null`.** A system only has light points if it includes an asteroid belt.
- **Live `puntos.datos`.** The simulation's internal `Float32Array` changes on every step until the simulation is reset or rebuilt. Read `puntos` again after either operation. Treat the array as read-only and copy it with `.slice()` to keep a snapshot.
- **Zero-size canvas.** A `<canvas>` with zero CSS height (or width) does not draw, and `imagen()` and `capturar()` fail until it is measured at least once with a non-zero size.
- **`energia()` and `giro()`.** Only apply to `sistema` and `cumulo`; in `galaxia`, `colision`, and `disrupcion` they return `null`.

## Other exports

- `faltan(objeto)`: missing data fields; `['tipo']` if the type does not exist.
- `simular(objeto, { idioma })`: a simulation's physics, without drawing it. See [simulations](#simulations).
- `frase(clave, idioma)`: text of a notice, or `''` if the key does not exist.
- `TIPOS` (types), `SUBTIPOS` (subtypes), `VERSION` (version).
- `partes` (parts): the modules separately. `partes.fisica` (`fisica`: physics) consists of pure functions. They may change between versions.
