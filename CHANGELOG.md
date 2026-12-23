# Cambios

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [versionado semántico](https://semver.org/lang/es/). Antes de la 1.0, un cambio de segunda cifra puede romper compatibilidad.

## 0.5.0 · Primera versión pública

- 20 tipos de objetos en 3D a partir de sus datos: estrellas, parejas, agujeros negros, púlsares, nebulosas, supernovas y más.
- Simulación en cinco de ellos: `sistema`, `cumulo`, `galaxia`, `colision` y `disrupcion`, con relatividad 1PN y choques en los sistemas. `Alondra.simular` da la misma física sin navegador.
- Datos en vivo con `escena.actualizar`: la imagen y la simulación responden sin volver a empezar.
- `Alondra.describir` dice qué se calculó, qué se supuso, qué es ilustrativo y qué datos llegaron mal, en español e inglés.
- 36 objetos reales con la fuente de cada valor, esquema JSON con unidades, referencia de la API en español e inglés, y casos de la física calculados aparte en Python.
- CommonJS, ESM, HTML sin servidor y tipos de TypeScript. Sin dependencias.

### Aproximaciones que conviene saber

- Los momentos de fusión de dos galaxias son aproximados y pueden errar en un 50 %. El primer paso es más fiable.
- Las estrellas de cúmulos, galaxias y choques son una muestra inventada; una galaxia sola gira con una curva de giro fija, no en un potencial. En los sistemas, los tamaños se agrandan y las distancias pueden comprimirse en la imagen.
- Los agujeros negros se calculan sin rotación.
