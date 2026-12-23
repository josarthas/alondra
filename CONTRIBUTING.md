# Colaborar

*English: issues and pull requests in English are welcome. Code and data names are in Spanish.*

Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md). Un fallo de seguridad se avisa en privado: ver [SECURITY.md](SECURITY.md).

## Preparar

Hace falta Node 22 o posterior (la biblioteca ya armada funciona desde Node 18). Para las pruebas opcionales: Chrome (`test:navegador` y `test:paquete`), conexión (`test:paquete`) y Python 3 (`fixtures`, solo biblioteca estándar). Sin Chrome, `npm run test:paquete -- --sin-navegador` prueba todo menos el HTML. No hace falta `npm install`: ni la biblioteca ni sus herramientas tienen dependencias.

```text
npm run construir        arma alondra.js, .mjs, .d.mts y esquema/objeto.schema.json
npm test                 pruebas sin navegador ni red
npm run test:navegador   dibuja todos los tipos en Chrome
npm run test:paquete     empaqueta e instala en proyectos nuevos; baja TypeScript a una carpeta temporal
npm run sitio            arma la página en _sitio/
python scripts/fixtures.py --comprobar
python scripts/fixtures_simulacion.py --comprobar
```

Si Chrome no está en su lugar habitual, indica la ruta en la variable `CHROME`.

## Dónde está cada cosa

| Ruta | Contenido |
|---|---|
| `src/entrada.js` | API pública: `crear`, `describir`, `faltan`, `simular` |
| `src/aspectos.js` | Lectura de los datos y decisiones de aspecto |
| `src/limites.js` | Valores que admite cada dato |
| `src/fisica.js` | Cálculos puros de estrellas y binarias, sin navegador |
| `src/textos.js` | Avisos y errores en español e inglés |
| `src/estrella.js`, `compactos.js`, `escenas.js`, `universo.js` | Los tres motores de dibujo; `escenas.js` añade escenas al de `compactos.js` |
| `src/programas.js` | Compilación de los sombreadores, común a los tres motores |
| `src/memoria.js` | Cálculos caros que se recuerdan solo mientras dura una llamada a `describir` |
| `src/control.js` | Puntero, teclado, visibilidad y calidad |
| `src/glsl-*.js` | Sombreadores |
| `src/lienzo.js`, `azar.js`, `puntos.js` | Contexto WebGL, números al azar reproducibles y puntos de luz |
| `src/gravedad.js` | Integrador de N cuerpos, órbitas y unidades de las simulaciones |
| `src/simulacion.js` | Lo común a las simulaciones: tipos, requisitos, avisos y lo que se enseña |
| `src/cuerpos.js`, `sistema.js`, `cumulo.js` | Cuerpos de un sistema, el sistema y los cúmulos |
| `src/galaxias.js` | Fachada de `galaxia.js`, `colision.js` y `disrupcion.js`, un módulo por modelo |
| `fixtures/` | Casos de la física, calculados aparte en Python |

`alondra.js`, `alondra.mjs` y `alondra.d.mts` son generados: se versionan, pero no se editan.

## Reglas

- Sin dependencias en tiempo de ejecución.
- Ningún dato, fuente ni enlace inventado. Un ejemplo real lleva la fuente de cada valor.
- Todo lo que se suponga o se invente en una imagen lleva su aviso en `textos.js`, en los dos idiomas.
- Un cambio en la física necesita su caso en `fixtures/`, calculado sin copiar el código de JavaScript.
- Un cambio en un sombreador se revisa comparando capturas de antes y después (adjúntalas en el PR).
- Un dato nuevo se añade en `esquema/campos.json`, con unidad, en `src/limites.js` y en `alondra.d.ts`.
- El cambio se anota en `CHANGELOG.md`.

Mejorar lo que ya se dibuja tiene prioridad sobre añadir tipos de objetos.

Al colaborar aceptas que tu aporte se distribuya con la licencia MIT del proyecto.
