'use strict';
// Arma la librería a partir de src/, sin dependencias: node scripts/construir.js
// Con --comprobar no escribe nada y falla si lo generado no corresponde a las fuentes.
const fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '..'), SRC = path.join(RAIZ, 'src');
const leer = ruta => fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');

// Orden de carga: cada archivo después de los que necesita.
const orden = [];
(function seguir(nombre) {
  if (orden.includes(nombre)) return;
  for (const [, otro] of leer(path.join(SRC, nombre)).matchAll(/require\('\.\/([\w.-]+)'\)/g)) seguir(otro);
  orden.push(nombre);
})('entrada.js');

const { version } = JSON.parse(leer(path.join(RAIZ, 'package.json')));
const entrada = require(path.join(SRC, 'entrada.js'));
if (entrada.VERSION !== version) throw new Error(`package.json dice ${version} y entrada.js, ${entrada.VERSION}`);
// Sin sangría ni comentarios de línea completa, también dentro de los sombreadores: pesa menos y sigue siendo legible.
// Los comentarios de bloque se quedan, porque uno es la licencia de hash33.
const aligerar = texto => texto.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('//')).join('\n');
const cuerpo = orden.map(n => `piezas['./${n}'] = (function (module, require) {\n${aligerar(leer(path.join(SRC, n)))}\nreturn module.exports;\n})({ exports: {} }, pedir);\n`).join('\n');
const titular = leer(path.join(RAIZ, 'LICENSE')).match(/^Copyright .*$/m)[0];
const aviso = `/*! Alondra ${version}. ${titular}. Licencia MIT.\n   Incluye hash33, (c) 2014 David Hoskins, también MIT: su aviso está más abajo.\n   Archivo generado por scripts/construir.js: los cambios van en src/. */\n`;
const nucleo = `(function () {\n'use strict';\nconst piezas = {};\nconst pedir = nombre => piezas[nombre];\n\n${cuerpo}\nreturn piezas['./entrada.js'];\n})()`;
const salidas = {
  'alondra.js': `${aviso}var Alondra = ${nucleo};\nif (typeof module === 'object' && module && module.exports) module.exports = Alondra;\n`,
  'alondra.mjs': `${aviso}const Alondra = ${nucleo};\nexport default Alondra;\nexport const { ${Object.keys(entrada).join(', ')} } = Alondra;\n`,
  // Los mismos tipos para el módulo, que además tiene exportación por defecto.
  'alondra.d.mts': leer(path.join(RAIZ, 'alondra.d.ts')).replace(/\nexport as namespace Alondra;\n$/,
    `\ndeclare const Alondra: {\n${Object.keys(entrada).map(k => `  ${k}: typeof ${k};\n`).join('')}};\nexport default Alondra;\n`)
};
for (const [nombre, texto] of Object.entries(salidas)) {
  const ruta = path.join(RAIZ, nombre);
  if (process.argv.includes('--comprobar')) {
    if (!fs.existsSync(ruta) || leer(ruta) !== texto) throw new Error(`${nombre} no corresponde a las fuentes: ejecuta node scripts/construir.js`);
  } else fs.writeFileSync(ruta, texto);
  console.log(nombre, `${Math.round(Buffer.byteLength(texto) / 1024)} KB, ${Math.round(require('node:zlib').gzipSync(texto).length / 1024)} KB comprimido`);
}
