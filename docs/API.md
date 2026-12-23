# API

## Palabras que conviene conocer

| Palabra | Qué significa aquí |
|---|---|
| Escena | Un objeto dibujado en un lienzo, con sus controles. La devuelve `crear` |
| Aviso | Nota que dice qué se calculó, qué se supuso, qué es invención o qué dato llegó mal |
| Sombreador | Programa que dibuja en la tarjeta gráfica. Prepararlo tarda un momento la primera vez |
| Contexto WebGL | El acceso de un lienzo a la tarjeta gráfica. El navegador limita cuántos hay y puede quitarlos |
| Pericentro | El punto de una órbita más cercano al cuerpo central |
| Lóbulo de Roche | La zona donde manda la gravedad de cada estrella de una pareja. Si una la llena, su gas pasa a la otra |
| 1PN | La primera corrección de la relatividad general a la gravedad de Newton |

## El objeto

```js
const objeto = {
  tipo: 'doble',
  id: 'algol',
  subtipo: 'transferencia',
  datos: { masa_msol: 3.17, masa2_msol: 0.7, periodo_orbital_d: 2.867328 }
};
```

- **`tipo`**: uno de `Alondra.TIPOS`.
- **`datos`**: números, o texto con números, como los entrega una base SQL. Los nombres, unidades e intervalos usuales están en `esquema/campos.json`, y hay un JSON Schema en `esquema/objeto.schema.json`. Un dato vacío o que no sea un número decimal se ignora. Uno con un valor que ningún astro puede tener cuenta como si faltara: ver [valores admitidos](#valores-admitidos).
- **`id`**: hace que los detalles al azar sean siempre los mismos para ese objeto.
- **`subtipo`**: si falta, se deduce de los datos. Conviene indicarlo cuando las cifras no bastan, por ejemplo en una nebulosa con dos lóbulos. Los admitidos están en `Alondra.SUBTIPOS`.
- **`aspecto`**: ajustes a mano. Sus campos pueden cambiar entre versiones.
- **`cuerpos`**, **`relatividad`**: solo para `sistema`, fuera de `datos`. Ver [simulaciones](#simulaciones).

| Tipo | Subtipos |
|---|---|
| `agujero` | `activo`, `inactivo` |
| `doble` | `separada`, `transferencia`, `contacto` |
| `nova` | `transferencia` (pide los datos de `doble`), `capa` |
| `supernova` | `explosion`, `anillos`, `resto` |
| `extrema` | `achatada`, `capa`, `lobulos`, `espiral` |
| `planetaria` | `anillo`, `lobulos` |
| `fusion` | `agujeros` (pide `masa_msol` y `masa2_msol`), `neutrones`, `estrellas`, `estallido` |
| `cumulo` | `abierto`, `globular` (se deduce de la masa) |
| `galaxia` | `espiral`, `barrada`, `lenticular`, `eliptica`, `irregular`, `anular` |

**Unidades.** El nombre las lleva al final: `_k` kelvin; `_msol`, `_rsol` y `_lsol`, veces la masa, el radio y la luminosidad del Sol; `_s` segundos; `_d` días; `_kms` km/s; `_g` gauss; `_ua` unidades astronómicas; `_pc` pársecs; `_kpc` kilopársecs; `_ma` millones de años; `_gr` grados; `_mjup`, `_rjup`, `_mtierra` y `_rtierra`, veces la masa y el radio de Júpiter y de la Tierra.

**Identificadores.** `id`, `source_id`, `hip`, `hd`, `tic` y cualquier nombre terminado en `_id` se conservan como texto, cifra por cifra. Pásalos como texto o `BigInt`: un identificador de Gaia tiene hasta 19 cifras y un `Number` solo guarda exactas unas 15. Si llega como `Number` y ya perdió precisión, no se puede reparar: `describir` añade el aviso `id-impreciso`.

### Valores admitidos

Cada dato tiene un mínimo y un máximo mucho más amplios que lo que se observa: están en la descripción de cada campo de `esquema/objeto.schema.json`. Por ejemplo, una masa va de 1e-20 a 1e16 masas solares, y una velocidad no pasa de la de la luz. Fuera de ahí, o si es negativo un dato que no puede serlo, cuenta como si faltara:

- Si hacía falta, sale en `faltan`, `crear` se rechaza con `datos` y `actualizar` devuelve `false`.
- Si era optativo, se usa el valor supuesto de siempre.
- En los dos casos, `describir` añade el aviso `fuera-de-rango` con el nombre del dato.

El intervalo `rango` de `esquema/campos.json` es otra cosa: el usual, para poner una barra en una página. No se valida.

En `pulsante`, si `radio_min_rsol` llega mayor que `radio_max_rsol`, se ordenan; la amplitud del pulso se acota al 60 %.

## `crear(lienzo, objeto, opciones)`

Devuelve una promesa con la escena.

Un lienzo tiene una sola escena. Al dibujarse la nueva se destruye la anterior; si la nueva falla por su tipo, sus datos o sus sombreadores, la anterior sigue. Solo si WebGL falla en el último momento, al reemplazarla, no queda ninguna. De varias pedidas a la vez queda la última: las otras quedan destruidas, o su promesa se rechaza con `destruida`.

| Opción | Por defecto | Qué hace |
|---|---|---|
| `idioma` | `'es'` | Avisos y errores en `'es'` o `'en'`. Queda fijo al crear la escena |
| `vista` | `'activa'` | Solo estrellas: `'activa'` (dramatizada), `'natural'` o `'disco'` |
| `curvatura` | `true` | Solo agujeros negros: con `false`, esquema sin luz curva |
| `calidad` | `'auto'` | `'auto'` se adapta al equipo; `'baja'`, `'media'` y `'alta'` son fijas |
| `movimiento` | según el sistema | Con `false` empieza detenida. Si el sistema pide movimiento reducido, también empieza detenida, aunque se pase `true`: solo `escena.pausar(false)` la pone en marcha |
| `inclinacion` | `0.2` | Solo estrellas, en radianes |
| `encuadre` | todo el lienzo | Zona `{ x, y, lado }` en píxeles CSS |
| `gestos` | `true` | Con `'girar'` solo gira, sin acercar; con `false` no escucha puntero, rueda ni teclado |
| `tacto` | el del CSS, o `'pan-y'` | `touch-action` del lienzo; `'none'` para girar con el dedo en cualquier dirección |

## La escena

| Método | Qué hace |
|---|---|
| `cambiar(objeto)` | Dibuja otro objeto, de cualquier tipo. La promesa da `true` al quedar puesto, `false` si otro cambio lo reemplazó, y se rechaza si falla: ver [errores](#errores). Con el mismo `tipo` e `id` conserva el punto de vista |
| `actualizar(cambios, { duracion })` | Cambia solo los datos que llegan. Ver [datos que cambian](#datos-que-cambian) |
| `girar(x, y)` | Gira, en radianes |
| `acercar(factor)` | Multiplica la ampliación, entre 0.5 y 4 (más en las [simulaciones](#simulaciones)), y la devuelve |
| `restablecer()` | Vuelve a la orientación y la ampliación iniciales |
| `pausar(si)` | Detiene o reanuda |
| `ajustar(calidad)` | Cambia la calidad |
| `ver(vista)`, `curvar(si)`, `encuadrar(zona)` | Cambian esas opciones |
| `imagen(ancho, alto, fondo)` | Lienzo nuevo con la imagen, o `null` si el equipo no admite ese tamaño o el lienzo aún no se midió. No depende del tamaño en pantalla y sirve con el lienzo oculto si ya se midió |
| `capturar(ancho, alto, zona, copiar)` | Entrega el cuadro a `copiar(lienzo)` para componerlo a mano |
| `congelar(si)` | Detiene la imagen mientras se compone, sin tocar la pausa. Los datos que lleguen se ven al soltarla |
| `describir()` | Como `Alondra.describir`, con el objeto y las opciones actuales |
| `destruir()` | Libera todo |

`datos` contiene los datos actuales: `escena.datos.teff_k = 9000` equivale a `actualizar({ teff_k: 9000 })`.

Solo lectura: `objeto` (copia congelada del descriptor actual; se le puede pasar a `cambiar`), `vista`, `curvatura`, `calidad`, `ampliacion`, `enPausa`.

**Controles.** Arrastrar o las flechas giran. Pellizcar, Ctrl con la rueda o las teclas `+` y `−` acercan; `0` restablece. La rueda sola no se usa, para no atrapar el desplazamiento de la página.

**Rendimiento.** La escena se detiene cuando no está a la vista. Con `'auto'` baja la resolución si el equipo no da abasto y la recupera después.

### Errores

La promesa se rechaza con un error que lleva `codigo`: `lienzo`, `tipo`, `datos` (con la lista `faltan`; el mensaje añade qué otro dato sirve), `webgl` o `destruida`. Con `codigo: 'webgl'`, además lleva `motivo`: `'contexto'` (sin contexto o perdido), `'precision'` (sin precisión alta en fragmentos) o `'sombreador'` (no compiló, no enlazó o no se pudieron crear los recursos de dibujo). Si `cambiar` falla en la validación o al preparar el sombreador, sigue el objeto anterior; si falla al iniciar la nueva escena (`webgl`), `objeto` puede quedar en `null` (no quedó nada dibujado).

**Pérdida de WebGL.** El lienzo emite `alondra:perdida` al perder WebGL. Mientras el contexto siga perdido, `cambiar` se rechaza con `webgl`. Una vez recuperado el contexto, `cambiar` vuelve a estar disponible. El lienzo emite `alondra:lista` después de dibujar el primer cuadro con el contexto recuperado.

**Accesibilidad.** Pon en el lienzo `role="img"` y un `aria-label` que describa el objeto, y ofrece un botón de pausa y botones para acercar.

## Datos que cambian

`escena.actualizar(cambios, { duracion = 250 })` mezcla `cambios` con los datos actuales y devuelve enseguida:

- **`true`**: aceptados. La imagen llega a ellos en `duracion` milisegundos; con `0`, o con un valor negativo o infinito, de inmediato. `objeto` y `describir()` ya dan los nuevos, salvo si hace falta otro sombreador. Si la imagen está en pausa, también salta.
- **`false`**: con ellos no se podría dibujar. Siguen los datos y la imagen anteriores. También en un sistema en marcha, si el cambio pone un cuerpo justo encima de otro.
- `null` quita un dato, y un valor [no admitido](#valores-admitidos) también. Un texto que no es número, `NaN` o `undefined` se ignora: vale el último dato bueno.
- Se puede llamar tantas veces como haga falta, por ejemplo con cada movimiento de una barra. Cada llamada parte de lo que se ve en ese momento.
- No mueve el punto de vista ni el giro, y no reparte de nuevo las manchas de una estrella.
- Si WebGL se perdió, los datos se guardan y se ven al volver.
- Si los datos nuevos piden otro sombreador (en `nova` y `extrema`), se prepara aparte y el cambio es de golpe. Hasta entonces, `objeto` sigue siendo el anterior. Si la página estuvo oculta, al volver se ve el último dato. Si está cargando otro objeto con `cambiar`, los datos que lleguen son para el nuevo; si exigen otro sombreador, `cambiar()` espera a que esté listo, y si ese `cambiar` se rechaza, se descartan con él.
- Para cambiar `tipo`, `id` o `subtipo`, usa `cambiar`. Si fijas `subtipo`, los datos ya no lo cambian: omítelo para que una pareja pase sola de separada a transferencia o contacto.

La biblioteca no hace consultas. Tu página recibe los datos, por `fetch`, `EventSource` o `WebSocket`, y se los pasa.

## Física

`partes.fisica` son funciones puras que no dibujan. Las de una pareja:

| Función | Resultado |
|---|---|
| `orbita(datos)` | Separación, periodo, velocidades, lóbulos de Roche y cuánto llena cada estrella el suyo. Pide las dos masas y el periodo o la separación |
| `roche(m1, m2)` | Potencial, punto L1 y sus niveles en L1 (`potencial1`) y en el punto exterior L2 (`potencial2`). Exacto hasta unas 10¹² veces de diferencia de masa |
| `superficie(m1, m2, radio)` | Potencial en la superficie de la estrella 2 si tiene ese radio medio. Para la 1, invierte las masas |
| `acercamiento(m1, m2)` | Lo más cerca que pasa el gas de la estrella que lo recibe |
| `contacto(m1, m2, radio, radio2)` | Cuánto se funden, de 0 a 1 |
| `separacion(masa, dias)`, `periodoOrbital(masa, radios)` | Tercera ley de Kepler, en los dos sentidos |
| `achatamiento(masa, radio, velocidad)` | Radio ecuatorial entre polar de una estrella que gira |

Salvo en `orbita`, `separacion` y `periodoOrbital`, las distancias van en separaciones; en `achatamiento`, en radios solares.

**Qué cambia con la masa en la imagen:**

| Tipo | Efecto |
|---|---|
| `doble`, `nova` con transferencia | La forma de las dos estrellas, su tamaño frente a la órbita, el centro de giro, el chorro de gas, el disco y el paso a transferencia o contacto |
| `extrema` achatada | Con `radio_rsol` y `velocidad_giro_kms`, más masa la hace más redonda |
| `estrella` | Si no das `logg_cgs`, la gravedad: cambia el tamaño de los gránulos y si tiene corona |
| `agujero`, `cuasar` | El brillo del disco, comparado con el máximo que esa masa permite. La luz se curva igual con cualquier masa, porque la imagen se mide en radios del horizonte: lo que crece es `horizonte_km` |
| `fusion` | De dos agujeros: los tamaños y la órbita. De dos estrellas: la órbita, sin deformarlas |
| Los demás | Nada en la imagen; algunas cifras de `describir()` |

**Aproximaciones.** Órbita circular, giro sincronizado y casi toda la masa de cada estrella en su centro (modelo de Roche). La trayectoria del gas no incluye presión. En una pareja no hay simulación en el tiempo: cada imagen es la forma en equilibrio para esos datos. Para órbitas que evolucionan, usa el tipo `sistema`.

## Simulaciones

Cinco tipos evolucionan en el tiempo en lugar de repetir una forma: `sistema`, `cumulo`, `galaxia`, `colision` y `disrupcion`. Comparten la API de la escena, con algunos métodos más.

| Tipo | Qué calcula | Datos mínimos |
|---|---|---|
| `sistema` | Estrellas, planetas, lunas y agujeros negros, todos contra todos, con la corrección de la relatividad general (1PN) en cada par. Los que se tocan se funden | `cuerpos` |
| `cumulo` | Estrellas repartidas según el modelo de Plummer. En un cúmulo `abierto` se atraen todas entre sí (hasta 900 puntos); en uno `globular` se mueven en el potencial medio (hasta 9000). Sin `subtipo`, es `globular` con más de 30 000 M☉ o más de 20 000 `estrellas` | `masa_msol` y `radio_pc` (radio de media masa) |
| `galaxia` | Disco, bulbo, brazos o barra sobre una curva de giro fija según `rotacion_kms` (`masa_msol` solo la deduce cuando falta) | `radio_kpc` o `escala_kpc`, y `rotacion_kms` o `masa_msol` |
| `colision` | Dos galaxias con halos de Hernquist que se frenan por fricción dinámica y, si no escapan, se funden. Sus estrellas siguen la gravedad de los dos centros | `masa_msol`, `masa2_msol`, `radio_kpc` o `escala_kpc`, más `pericentro_kpc` o bien `separacion_kpc` (manda si vienen ambos). Con `separacion_kpc`, `velocidad_radial_kms` (negativa al acercarse) y `velocidad_tangencial_kms` son opcionales: sin ellas valen `0` |
| `disrupcion` | Una estrella que pasa junto a un agujero negro: la marea la deshace y parte del gas vuelve | `masa_msol` del agujero y `masa2_msol` de la estrella |

**Los cuerpos de un sistema** van en `cuerpos`, fuera de `datos`: una lista, un objeto `{ id: cuerpo }` o cualquiera de los dos como texto JSON, tal como sale de una base. Hasta 64; si llegan más, se descartan y `describir()` añade el aviso `cuerpos-omitidos`. El primero es el principal: necesita masa, y los que no dicen `alrededor` giran en torno a él. En un objeto `{ id: cuerpo }` cuenta el orden en que se escriben sus claves, y JavaScript pone antes las que son números enteros, como `'10'`: si los `id` son así, usa una lista.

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

- Masa: `masa_msol`, `masa_mjup` o `masa_mtierra`. Radio: `radio_rsol`, `radio_rjup`, `radio_rtierra` o `radio_km`. Un cuerpo sin radio dado cuenta como un punto para los choques, aunque su tamaño dibujado se estime por la masa. El radio de un agujero negro es su horizonte. Dos cuerpos chocan cuando su separación alcanza la suma de sus radios. Con relatividad activa, si participa un agujero negro, el modelo usa el mayor valor entre esa suma y 4GM(1 + ν)/c², con M = m₁ + m₂ y ν = m₁m₂/M². Ese umbral va de aproximadamente 4GM/c² con masas muy distintas a 5GM/c² con masas iguales. Los choques se resuelven en orden. Si participa un agujero negro, el resultado es un agujero negro con el horizonte de la masa total. Retroceder en el tiempo no deshace fusiones.
- Órbita: `semieje_ua` o `periodo_d`, y si se conocen `excentricidad`, `inclinacion_gr`, `nodo_gr`, `periastro_gr` y `anomalia_gr`. `alrededor` dice qué rodea; `'a+b'` es el centro de masas de varios. Sin él, el primer cuerpo.
- En lugar de la órbita, la posición `x_ua`, `y_ua`, `z_ua` y la velocidad `vx_kms`, `vy_kms`, `vz_kms` respecto del centro de masas.
- `tipo`: `'estrella'`, `'planeta'`, `'luna'` o `'agujero'`. Sin él se decide por la masa.
- `relatividad: false`, junto a `cuerpos`, quita la corrección relativista. Es la de dos cuerpos aplicada a cada par: hace girar la órbita de Mercurio o la de una binaria de estrellas compactas aunque haya cuerpos con más masa. Omite los términos de tres cuerpos: es exacta para un par aislado y buena cuando los demás están lejos, como planetas con sus lunas o una binaria con una tercera estrella lejana; con tres cuerpos de masas parecidas y cercanos entre sí, esos términos son del mismo orden y quedan fuera.
- `faltan()` nombra el cuerpo: `cuerpos.tierra.semieje_ua`.

**Escena.** Además de lo de siempre:

| Método | Qué hace |
|---|---|
| `correr(veces)` | Velocidad, en veces el ritmo propio de la simulación. `0` la detiene; un número negativo la lleva hacia atrás (sin deshacer fusiones). Vuelve a `1` al cambiar a otro objeto |
| `ir(momento)` | Salta a ese momento, acotado a `limites`, en las unidades de la simulación. Da `true` si llegó y `false` si se quedó a medias, dibujando donde quedó. Sin número, vuelve al principio |
| `seguir(id)` | Centra la vista en un cuerpo de un sistema; `null`, en todo el sistema. `false` si no existe |
| `simulacion` | Solo lectura: `unidades` (`{ longitud, tiempo }`), `tiempo`, `limites` (`[inicio, fin]` o `null`), `ritmo`, `eventos`, `cuerpos` (con `id`, `nombre`, `tipo`, `masa_msol`, `posicion`, `velocidad_kms`, `orbita`), `puntos` (`{ cantidad, datos }` o `null`), `velocidad` y `seguido`; en una estrella destrozada, también `regreso`, la parte del gas que ya volvió |

- Unidades: días y ua en `sistema`; millones de años (`'ma'`) y pc en `cumulo`; millones de años y kpc en `galaxia` y `colision`; días y radios solares en `disrupcion`.
- Un choque tiene un principio y un fin (`limites`): al llegar al fin se detiene unos segundos y vuelve a empezar. Un sistema o una galaxia siguen sin fin.
- `acercar` admite más ampliación que en los demás tipos: en un sistema, hasta 400 veces.
- `actualizar` cambia los datos sin parar el tiempo: los cuerpos responden a la nueva gravedad desde donde están. Para un cuerpo: `actualizar({ cuerpos: { sol: { masa_msol: 2 } } })`; `{ luna: null }` lo quita y un `id` nuevo lo añade. Si una actualización rebasa los 64 cuerpos, `describir()` incluye el aviso `cuerpos-omitidos`. Cada cuerpo deja de contarse al retirarlo con `null` o cuando vuelve a enviarse y cabe. Con otro `alrededor`, o una órbita donde había una posición, el cuerpo pasa a la órbita que dicen sus datos y sus lunas lo acompañan. En un choque, otra masa rehace el encuentro y conserva el momento.
- Con la imagen quieta (`movimiento: false`), se muestra un momento con algo que ver. En un choque con `pericentro_kpc`, el tiempo cero es el primer paso: se muestra `tiempo_ma` (o 220 Ma si falta). Con `separacion_kpc` (que manda si vienen ambos), el tiempo cero es la separación dada: `tiempo_ma` cuenta desde ahí y, si falta, la imagen quieta queda en 0. En ambos casos, `tiempo_ma` se acota a los límites del encuentro (`limites`).
- Cuando dos cuerpos chocan, el lienzo emite un `CustomEvent` `alondra:suceso` con `detail: { tipo: 'choque', tiempo, queda, absorbido }` (`queda` y `absorbido` son los `id` de ambos cuerpos).

**Sin navegador.** `Alondra.simular(objeto, { idioma })` es síncrona (solo los tipos simulados; lanza un error con `codigo` `'tipo'` o `'datos'` si el tipo o los datos no bastan; en TypeScript, `ObjetoSimulado` revisa la forma del objeto y los datos que faltan los dice `faltan()` o el error de `simular`) y da la misma física sin dibujar, para un servidor, una prueba u otro motor gráfico: `avanzar(dt)` (en las unidades de su tipo; devuelve `true` si cubrió todo el intervalo y `false` si se detuvo antes), `reiniciar()`, `actualizar(cambios)`, `energia()`, `giro()` (momento angular; los dos incluyen la corrección relativista, y con ella un par aislado los conserva salvo términos en 1/c⁴; dan `null` donde no aplican: `galaxia`, `colision` y `disrupcion`) y los mismos campos de `simulacion` salvo `velocidad` y `seguido`. `puntos.datos` es un `Float32Array` con x, y, z y brillo de cada estrella dibujada. Se actualiza en cada paso hasta que la simulación se reinicia o se rehace. Después, vuelve a leer `puntos`. Usa `.slice()` si necesitas conservar una copia.

**Aproximaciones.**
- Los cuerpos de un sistema se dibujan mucho más grandes que a escala, y si unas órbitas son mucho mayores que otras, las distancias se comprimen en la imagen (`aspecto.distancias` fija el exponente). Las posiciones que da `simulacion` no se comprimen.
- Las estrellas de un cúmulo, una galaxia o un choque son una muestra inventada que respeta el tamaño y el giro (y la masa, en cúmulos y choques) de los datos. En un choque no tienen masa propia y se mueven en el potencial de los halos. En una galaxia siguen una curva de giro fija a partir de `rotacion_kms`, no un potencial: `masa_msol` solo sirve para deducir esa velocidad cuando falta.
- La fricción dinámica usa la fórmula de Chandrasekhar con un logaritmo de Coulomb aproximado. El primer paso de Vía Láctea y Andrómeda sale a 3 % del modelo de van der Marel et al. (2012); el momento de la fusión puede errar en un 50 %. `describir()` solo da `calculados.fusion_ma` si los centros siguen al menos 1100 Ma a menos del 12 % de la suma de los radios visibles, y nunca antes del primer paso.
- En una estrella destrozada, la forma del disco que hace el gas al volver es ilustrativa; las órbitas del gas, no. Si la estrella pasa a menos de dos radios del horizonte (4GM/c², el límite de una órbita parabólica alrededor de un agujero sin giro), el agujero la captura y no regresa gas (aviso `tragada`); esa caída se dibuja de forma aproximada.
- `penetracion` es el radio de marea entre la distancia de paso. Con menos de 1 la estrella no se deshace del todo; este modelo no cubre ese caso, lo calcula como 1 y lo avisa (`penetracion-minima`).
- En un choque, `excentricidad` no es la de una cónica, porque los halos son extensos: dice la velocidad en el pericentro, de la circular (0) a la de escape (1).

## `describir(objeto, { idioma, vista, curvatura })`

No necesita navegador.

| Campo | Contenido |
|---|---|
| `tipo`, `subtipo` | El subtipo, aunque se haya deducido |
| `faltan` | Datos que faltan para dibujarlo |
| `recibidos` | Datos que se usaron tal como llegaron. La biblioteca no sabe si son mediciones o modelos: eso lo dice tu fuente |
| `calculados` | Valores derivados, con la unidad en el nombre |
| `avisos` | `{ clave, clase, texto }`; `clase` es `calculado`, `supuesto`, `ilustrativo` o, si un dato llegó mal, `advertencia` |
| `ritmo` | `{ clase, segundos, factor }`. `factor` son los segundos reales por cada segundo de la imagen; en las fusiones falta. En las simulaciones, `clase` es `'simulacion'` y `factor` corresponde a la velocidad `1`. Con `correr()`, el factor efectivo es `factor * simulacion.velocidad`. `null` si no hay un ritmo que comparar |

## React

En `StrictMode`, React puede ejecutar el efecto, limpiarlo y volverlo a ejecutar mientras `crear()` sigue pendiente. Si el componente se desmonta durante la creación, el ejemplo destruye la escena en cuanto termina de prepararse. Si ya estaba lista, la destruye al desmontar. El ejemplo solo informa errores mientras el efecto sigue activo y omite `error.codigo === 'destruida'`.

```jsx
import { useEffect, useRef } from 'react';
import { crear } from 'alondra';

export function Astro({ objeto, etiqueta }) {
  const lienzo = useRef(null);

  useEffect(() => {
    let activo = true, escena = null;
    crear(lienzo.current, objeto).then(e => {
      if (!activo) { e.destruir(); return; }
      escena = e;
    }).catch(error => {
      if (activo && error.codigo !== 'destruida') console.warn(error.message);
    });
    return () => {
      activo = false;
      escena?.destruir();
    };
  }, [objeto]);

  return <canvas ref={lienzo} role="img" aria-label={etiqueta} style={{ width: '100%', height: 400, background: '#000' }} />;
}
```

Pasa un `objeto` estable para no recrear la escena en cada render; si cambian solo los datos, usa `escena.actualizar()` o `escena.cambiar()`.

## Varias escenas y rendimiento

- **Límite de WebGL.** Los navegadores limitan cuántos contextos WebGL pueden estar abiertos a la vez en una página. Al rebasarlo, se pierde el más antiguo (`alondra:perdida`) o el nuevo falla con `codigo: 'webgl'` y `motivo: 'contexto'`.
- **Reutiliza un lienzo.** Si la página muestra un objeto cada vez, usa `escena.cambiar(otroObjeto)` en un solo `<canvas>`: comparte el contexto WebGL y los sombreadores ya compilados.
- **Galerías y tarjetas.** Para muchas vistas previas, dibújalas con `escena.imagen(ancho, alto, fondo)` desde un único lienzo (incluso oculto, si ya se midió) y abre la escena interactiva solo en el elemento elegido.
- **Calidad y movimiento.** Si conviven varias escenas visibles, usa `calidad: 'baja'` o `'media'`, o `movimiento: false` en las secundarias. Las escenas fuera de la pantalla se pausan solas, pero conservan su contexto WebGL hasta llamar a `escena.destruir()`.

## Límites que conviene conocer

- **Idioma fijo.** `idioma` se fija en `crear()` y no cambia después en esa escena. Para cambiarlo, vuelve a llamar a `crear()` (o usa `Alondra.describir(escena.objeto, { idioma })`).
- **`puntos` puede ser `null`.** Un sistema solo tiene puntos de luz si lleva un cinturón de asteroides.
- **`puntos.datos` es vivo.** El `Float32Array` interno cambia en cada paso hasta que la simulación se reinicia o se rehace. Después, vuelve a leer `puntos`. Trata el arreglo como de solo lectura y cópialo con `.slice()` si necesitas conservar un instante.
- **Lienzo sin tamaño.** Un `<canvas>` sin alto (o sin ancho) en CSS no dibuja, e `imagen()` y `capturar()` fallan hasta que se mida al menos una vez con tamaño mayor que cero.
- **`energia()` y `giro()`.** Solo aplican a `sistema` y `cumulo`; en `galaxia`, `colision` y `disrupcion` devuelven `null`.

## Lo demás

- `faltan(objeto)`: datos que faltan; `['tipo']` si el tipo no existe.
- `simular(objeto, { idioma })`: la física de una simulación, sin dibujarla. Ver [simulaciones](#simulaciones).
- `frase(clave, idioma)`: texto de un aviso, o `''` si la clave no existe.
- `TIPOS`, `SUBTIPOS`, `VERSION`.
- `partes`: los módulos por separado. `partes.fisica` son funciones puras. Pueden cambiar entre versiones.
