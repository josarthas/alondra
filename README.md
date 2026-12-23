# Alondra

Dibuja en 3D estrellas, agujeros negros, púlsares, nebulosas y otros objetos del cielo a partir de sus datos, y simula sistemas planetarios, cúmulos, galaxias y choques de galaxias. Usa WebGL directo, sin dependencias ni conexión. Pesa unos 89 KB comprimida.

![Agujero negro, púlsar, galaxia espiral, pareja de estrellas, choque de galaxias, sistema solar, resto de supernova y nebulosa planetaria](https://raw.githubusercontent.com/josarthas/alondra/main/docs/portada.jpg)

Ocho objetos reales dibujados por la biblioteca a partir de sus datos. Son recreaciones, no fotografías. **[Pruébala en la página de demostración](https://josarthas.github.io/alondra/)**: 36 objetos reales con datos que puedes cambiar.

Versión 0.5.0. Todavía no está publicada en npm. [English](README.en.md)

## Instalar

Elige una:

- **Un archivo.** Descarga [`alondra.js`](alondra.js) y ponlo junto a tu página. No hace falta servidor ni conexión.
- **npm**, cuando se publique: `npm install alondra`, y luego `import { crear } from 'alondra'` o `const { crear } = require('alondra')`. No mezcles las dos formas en una misma aplicación: cargarías la biblioteca dos veces.
- **CDN**, cuando se publique en npm:

```html
<script src="https://cdn.jsdelivr.net/npm/alondra@0.5.0/alondra.js"></script>
<!-- o -->
<script src="https://unpkg.com/alondra@0.5.0/alondra.js"></script>
```

Los tipos de TypeScript vienen incluidos.

## Primer ejemplo

Guárdalo como `.html` junto a `alondra.js` y ábrelo con doble clic:

```html
<canvas id="cielo" role="img" aria-label="Púlsar que gira 30 veces por segundo" style="width:100%;height:400px;background:#000"></canvas>
<button id="pausa">Pausar</button>
<script src="alondra.js"></script>
<script>
  Alondra.crear(document.getElementById('cielo'), {
    tipo: 'pulsar',
    datos: { periodo_s: 0.033, periodo_derivada: 4.2e-13 }
  }).then(escena => {
    const pausa = document.getElementById('pausa');
    const rotular = () => { pausa.textContent = escena.enPausa ? 'Reanudar' : 'Pausar'; };
    pausa.onclick = () => { escena.pausar(!escena.enPausa); rotular(); };
    rotular();
  }).catch(error => {
    // error.codigo: 'webgl' (con error.motivo), 'datos' (con error.faltan) y otros en docs/API.md.
    console.warn(error.message);
  });
</script>
```

- El lienzo necesita ancho y alto por CSS, y un `aria-label` que diga qué se ve.
- `crear` devuelve una promesa con la **escena**: el objeto dibujado y sus controles. Se gira arrastrando.
- Cuando ya no la necesites, `escena.destruir()` libera el lienzo.

En la API: [React](docs/API.md#react) y [varias escenas en una página](docs/API.md#varias-escenas-y-rendimiento).

## Qué dibuja

| Tipo | Datos indispensables |
|---|---|
| `estrella` | `teff_k`; `radio_rsol` o `luminosidad_lsol`; `logg_cgs` o `masa_msol` |
| `pulsar`, `magnetar` | `periodo_s` o `frecuencia_hz` |
| `agujero`, `cuasar` | `masa_msol` |
| `enana` (blanca) | `teff_k` |
| `marron` (enana marrón) | `teff_k` o `teff_min_k` |
| `joven` (en formación) | `disco_ua` |
| `pulsante` | `periodo_pulso_d` |
| `doble` | `masa_msol`, `masa2_msol`; `periodo_orbital_d` o `separacion_rsol` |
| `nova`, `supernova`, `extrema`, `planetaria`, `fusion` | ninguno (salvo `nova`/`transferencia` y `fusion`/`agujeros`) |
| `sistema` (simulado) | `cuerpos` (fuera de `datos`): estrellas, planetas o agujeros con masa y órbita |
| `cumulo` (simulado) | `masa_msol`, `radio_pc` |
| `galaxia` (simulada) | `radio_kpc` o `escala_kpc`; `rotacion_kms` o `masa_msol` |
| `colision` (simulada) | las dos masas, un radio y `pericentro_kpc` o `separacion_kpc` (velocidades opcionales; sin ellas valen `0`) |
| `disrupcion` (simulada) | `masa_msol` del agujero, `masa2_msol` de la estrella |

Los demás campos cambian el aspecto: 72 en total, con su unidad, en [`esquema/campos.json`](esquema/campos.json).

## Datos que cambian

`actualizar` recibe solo lo que cambió. La imagen pasa de un valor a otro sin detenerse ni perder el punto de vista:

```js
const escena = await Alondra.crear(lienzo, objeto);

// Desde una barra…
barra.oninput = () => escena.actualizar({ masa2_msol: barra.value });
// …desde un servidor que avisa cuando cambia la base…
new EventSource('/objetos/algol').onmessage = e => escena.actualizar(JSON.parse(e.data));
// …o asignando el dato.
escena.datos.teff_k = 9000;
```

Si con los datos nuevos no se puede dibujar, porque falta uno o su valor es imposible, devuelve `false` y sigue la última imagen válida. La biblioteca no se conecta a ninguna base: eso lo hace tu página.

## Simulaciones

Cinco tipos evolucionan en el tiempo (por gravedad o por su curva de giro en galaxias). El tiempo corre, se detiene o va hacia atrás, y los datos cambian sin parar la simulación:

```js
const escena = await Alondra.crear(lienzo, {
  tipo: 'sistema',
  cuerpos: [
    { id: 'sol', masa_msol: 1, teff_k: 5772 },
    { id: 'tierra', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 1 }
  ]
});
escena.correr(4);                                         // cuatro veces más rápido
escena.actualizar({ cuerpos: { sol: { masa_msol: 2 } } }); // la Tierra responde desde donde está
```

`Alondra.simular(objeto)` da la misma física sin navegador. [Tipos, unidades y aproximaciones](docs/API.md#simulaciones).

## Parejas de estrellas

En una pareja, las dos masas, los radios y la separación deciden la forma de cada estrella, hacia dónde cae el gas, si forma un disco y cuándo se funden. `Alondra.partes.fisica` ofrece esos cálculos por separado. [Qué cambia con la masa en cada tipo](docs/API.md#física).

## Qué es dato y qué es invención

Las imágenes son recreaciones, no fotografías. Las simulaciones evolucionan en el tiempo con las simplificaciones que dice la API. `describir` dice de dónde sale cada cosa, sin dibujar nada, y sirve también fuera del navegador:

```js
const { recibidos, calculados, avisos } = Alondra.describir({ tipo: 'agujero', datos: { masa_msol: 10 } });
// recibidos:  ['masa_msol']
// calculados: { horizonte_km: 29.5… }
// avisos:     [{ clave: 'curvatura', clase: 'calculado', texto: '…' }, …]
```

La `clase` de cada aviso es `calculado`, `supuesto` (faltaba el dato), `ilustrativo` (inventado) o `advertencia` (dato inválido). Muéstralos junto a la imagen.

## Más

- [API completa](docs/API.md), con un [glosario](docs/API.md#palabras-que-conviene-conocer)
- [Cambios](CHANGELOG.md), [licencias](LICENCIAS.md) y [cómo colaborar](https://github.com/josarthas/alondra/blob/main/CONTRIBUTING.md)
- [Esquema de datos](https://github.com/josarthas/alondra/blob/main/esquema/objeto.schema.json) y [casos de prueba de la física](https://github.com/josarthas/alondra/blob/main/fixtures/README.md)
- [`ejemplos/index.html`](https://github.com/josarthas/alondra/blob/main/ejemplos/index.html): un ejemplo inventado de cada tipo. [`ejemplos/reales.json`](https://github.com/josarthas/alondra/blob/main/ejemplos/reales.json): 36 objetos reales con sus fuentes.

## Límites

- Necesita WebGL 1 con precisión alta en los sombreadores.
- Comprobada en Chrome y Firefox para Windows. Sin probar en Safari.
- Los agujeros negros se calculan sin rotación.
- Los nombres de funciones, tipos y datos están en español en ambos idiomas.

## Cómo se hizo

Se usaron agentes de IA como equipo de trabajo:

- **Claude** (Anthropic), como coordinador: planear, repartir encargos, programar, investigar con fuentes e integrar.
- **Codex** (OpenAI), como programador y auditor: programar, probar y revisar la física y la API.
- **Gemini** (Google, con Antigravity), como revisor independiente: sombreadores, control, documentación y preparación para publicar.

Codex y Gemini también buscaron proyectos similares. Los cambios importantes los revisó un agente distinto del que los programó. Eso no sustituye la revisión de especialistas: si encuentras un error en la física o en una fuente, [avísanos](https://github.com/josarthas/alondra/issues).

Licencia [MIT](LICENSE).
