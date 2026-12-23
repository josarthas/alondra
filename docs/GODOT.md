# Datos comunes y notas para Godot

La versión para Godot no está empezada. Este documento reúne lo que ya se puede compartir y lo que cambia al pasar los sombreadores de GLSL ES 1.0 a GDShader. Las notas sobre Godot 4 salen de su documentación y **no se han probado en el motor**.

## Qué se comparte

| Pieza | Archivo | Uso |
|---|---|---|
| Campos, unidades y constantes | `esquema/campos.json` | Leer la misma fila de datos en los dos lados |
| Formato de un objeto | `esquema/objeto.schema.json` | Validar datos antes de usarlos |
| Casos de la física | `fixtures/fisica.json` | Comprobar que otra implementación da lo mismo |
| Casos de la gravedad | `fixtures/simulacion.json` | Kepler, tres cuerpos, precesión relativista, halos de Hernquist, fricción dinámica, marea y Plummer |
| Objetos reales | `ejemplos/reales.json` | Comparar imágenes |

Los casos se calculan en Python a partir de las fórmulas (`scripts/fixtures.py` y `scripts/fixtures_simulacion.py`), sin usar el código de JavaScript: si ambas versiones coinciden con ellos, también coinciden entre sí, con una diferencia de hasta el doble de la tolerancia de cada caso.

## Qué corresponde a qué

| Capa | Aquí | En Godot |
|---|---|---|
| Física | `src/fisica.js`: funciones puras, sin navegador | Script GDScript o C#, comprobado con `fisica.json` |
| Simulaciones | `src/gravedad.js`, `simulacion.js` y `galaxias.js`: sin navegador; `Alondra.simular` da posiciones y brillos | GDScript o C# comprobado con `simulacion.json`, o los puntos de `simular()` llevados a un `MultiMesh` |
| Aspecto | `src/aspectos.js`: de los datos a los parámetros de dibujo, y qué se supuso | Se puede traducir casi línea por línea |
| Uniformes | `pintar` en `src/compactos.js`, `estrella.js` y `escenas.js` | `ShaderMaterial.set_shader_parameter` |
| Sombreadores | `src/glsl-*.js` | `.gdshader` de tipo `canvas_item` en un `ColorRect` |
| Control | `src/control.js` | Entrada y visibilidad propias de Godot |
| Avisos | `src/textos.js` | Las mismas claves y textos |

`src/aspectos.js` decide; los sombreadores solo dibujan. Conviene conservar esa separación: permite probar las decisiones sin tarjeta gráfica.

## Al traducir los sombreadores

**Coordenadas.** Aquí se parte de `gl_FragCoord`, con origen abajo a la izquierda. `FRAGCOORD` en Godot tiene el origen arriba a la izquierda: hay que invertir la vertical con el alto del área. `uMarco` son centro y lado de la escena en píxeles del búfer.

**Precisión.** Todo usa `highp`. `azar` (hash33) depende de las últimas cifras de un `float` de 32 bits: con `mediump` aparecen franjas. Aun con 32 bits, dos tarjetas pueden dar detalles algo distintos. Compara imágenes con tolerancia, no píxel a píxel.

**Tiempo.** `uTiempo` lo lleva el programa y solo avanza si no hay pausa. Es mejor enviar un uniforme propio que usar `TIME`, que sigue corriendo en pausa, cambia con `Engine.time_scale` y vuelve a cero cada hora. Varias animaciones usan `tiempo / ciclo % 1` calculado fuera del sombreador, en doble precisión: en uno, tras horas, perdería suavidad.

**Color.** `salida()` comprime la luz con `1 − exp(−c)`, aplica gamma 1/2.2 y añade un ruido de un nivel de 8 bits para evitar bandas. En un `canvas_item` normal se puede dejar igual. En un sombreador `spatial` depende del renderizador: Forward+ y Mobile esperan luz lineal, y hay que quitar la gamma para no aplicarla dos veces; Compatibility escribe en sRGB. `OUTPUT_IS_SRGB` dice cuál toca. Con HDR 2D también se espera luz lineal.

**Transparencia.** La estrella y las cinco simulaciones (`universo.js`) devuelven alfa premultiplicado, que suma su luz al fondo. En GDShader corresponde a `render_mode blend_premul_alpha`. Los demás objetos son opacos.

**Tabla de Planck.** Es una textura de `MUESTRAS` × 2 en RGBA de 8 bits y se lee con filtro lineal. La primera fila (`v = 0.25`) guarda el color, normalizado a su canal mayor, y depende de ese filtro para interpolar entre muestras. La segunda (`v = 0.75`) guarda el logaritmo de la intensidad en 16 bits (byte alto en rojo y bajo en verde): se muestrea en centros exactos de téxel y se interpola a mano después de decodificar, para que el filtro lineal no mezcle un cambio del byte alto. En Godot: `filter_linear, repeat_disable` y sin `source_color`. También se puede cambiar por una textura de 32 bits y ahorrarse la codificación.

**Matrices.** `uCamara`, `uMagnetico` y `uOrientacion` son `mat3` por columnas: derecha, arriba y hacia el observador. En Godot, `Basis(x, y, z)` también recibe columnas.

**Bucles.** GLSL ES 1.0 obliga a que el número de vueltas sea constante, y por eso salen con `break`. GDShader no tiene ese límite. Los pasos actuales son 170 para el agujero negro, 110 para una fusión y entre 52 y 100 para el gas.

**Arreglos y macros.** `REGIONES`, `N_CHORRO`, `MUESTRAS` y otras constantes se insertan en el texto con plantillas de JavaScript. En GDShader serían `const` o `#define`.

**Bordes.** No se usan `fwidth` ni derivadas: el ancho de un píxel se calcula con la geometría (`pixelEn`). Funciona igual en Godot y conviene mantenerlo.

**Números.** En GDScript, `float` es de 64 bits, pero `Vector3`, `Color` y los uniformes son de 32. `Vector3` solo es de 64 si se recompilan el editor y las plantillas con `precision=double`, y los sombreadores siguen en 32. Los cálculos de `fisica` y `gravedad` deben hacerse con números sueltos o `PackedFloat64Array`, y a `Vector3` se pasa la posición ya restada de la cámara.

**Identificadores.** El de Gaia tiene 19 cifras. Cabe en un `int` de 64 bits de GDScript, pero el lector de JSON de Godot devuelve `float` y lo redondearía: debe viajar como texto, como en el esquema.

## Unidades dentro de cada sombreador

| Motor | Unidad de longitud |
|---|---|
| Agujero negro | radio del horizonte |
| Estrella, enana, púlsar | radio del objeto |
| Estrella doble y nova | separación entre los centros; masa total 1. Cada superficie es un valor del potencial, que da `superficie` |
| Fusión | ver `escenas.js`: depende del subtipo |
| Gas y supernovas | radio de la nube |

## Orden sugerido

1. `fisica` con `fisica.json` como prueba.
2. Lectura de datos y avisos.
3. La estrella en vista `disco`, que es casi toda física.
4. El agujero negro, el más fácil de comparar con una imagen de aquí.
5. Los demás motores.
