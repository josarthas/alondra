'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { partes } = require('../alondra.js');
const ruta = require.resolve('../src/fisica.js');

const aislado = { module: { exports: {} } };
vm.runInNewContext(fs.readFileSync(ruta, 'utf8'), aislado, { filename: ruta });
const fisica = aislado.module.exports;
assert.equal(vm.runInNewContext('typeof window + typeof document + typeof require', aislado), 'undefinedundefinedundefined');
const completa = fisica.completar({ teff_k: 6020, radio_rsol: 1.15, masa_msol: 1.2 });
assert.equal(completa.ok, true);
assert.equal(fisica.atmosfera(completa), 'corona');
assert.ok(fisica.granulos(completa) > 0);
assert.equal(Math.max(...fisica.colorTemperatura(completa.teff_k)), 1);
const tabla = fisica.tablaPlanck();
assert.equal(tabla.pixeles.length, 8 * fisica.MUESTRAS);
tabla.pixeles[3] = 0;
assert.equal(fisica.tablaPlanck().pixeles[3], 255);
assert.equal(fisica.derivar({ frecuencia_hz: 16 }).periodo_s, 0.0625);
assert.equal(fisica.giro(16).factor, 1);
assert.equal(fisica.separacion(1, fisica.ANIO_S / 86400), fisica.RSOL_POR_UA);
assert.ok(fisica.lobulo(1, 1) > 0.37 && fisica.lobulo(1, 1) < 0.39);
const roche = fisica.roche(0.81, 0.55);
const trayectoria = Array.from(fisica.caida(roche, 0.3));
assert.equal(trayectoria.length, 24);
assert.ok(trayectoria.every(Number.isFinite));
assert.deepEqual(Array.from(fisica.caida(roche, 0.3, 2)), [...trayectoria.slice(0, 2), ...trayectoria.slice(-2)]);

const iguales = fisica.roche(1, 1);
const enL2 = fisica.alcance(iguales, iguales.potencial2, 1, 0);
assert.ok(Math.abs(enL2 - 0.69840614) < 1e-6, `alcance en L2: ${enL2}`);
assert.equal(fisica.alcance(iguales, iguales.potencial2 - 1e-6, 1, 0), 1);

// Raíces y volúmenes de referencia por bisección con 45 cifras decimales.
for (const [razon, l1, p1, p2, radio, potencial, hacia, volumen] of [
  [1e6, 0.9930814499360787, 1.5002146717360105, 1.5002140050666717, 0.0034587750324606426, 1.500291751427504, 0.003653961115764319, 1.1929507449096998e-7],
  [1e12, 0.9999306654741015, 1.5000000216320768, 1.5000000216314102, 3.4667262449245007e-5, 1.5000000293094833, 3.6631933444207626e-5, 1.2018740015672218e-13]
]) {
  const cerca = (v, e, t, nombre) => assert.ok(Math.abs(v - e) <= t, `${nombre} (${razon}:1): ${v} frente a ${e}`);
  const r = fisica.roche(razon, 1), inverso = fisica.roche(1, razon);
  cerca(r.l1, l1, 5e-15, 'L1');
  cerca(inverso.l1, -l1, 5e-15, 'L1 con las masas invertidas');
  cerca(r.potencial1, p1, 7e-16, 'potencial en L1');
  cerca(r.potencial2, p2, 7e-16, 'potencial en L2');
  assert.ok(r.potencial1 > r.potencial2);
  cerca(fisica.superficieEn(r, radio), potencial, 1e-15, 'potencial de la superficie');
  cerca(fisica.alcance(r, potencial, -1, 0), hacia, 2e-12, 'alcance hacia L1');
  cerca(fisica.radioCubico(r, potencial), radio ** 3, 3e-8 * radio ** 3, 'volumen de la superficie');
  cerca(fisica.radioCubico(fisica.espejo(inverso), p1), volumen, 5e-8 * volumen, 'volumen del lóbulo menor');
  const [inicio, z, fin, zFin] = fisica.caida(inverso, radio / 2, 2), centro = -razon / (razon + 1);
  cerca(inicio, centro + radio, 5e-15, 'salida del gas dentro del lóbulo receptor');
  assert.equal(z, 0);
  assert.ok(Math.hypot(fin - centro, zFin) <= radio / 2, 'el gas alcanza el radio pedido');
}

for (const [pieza, nombres] of Object.entries({
  estrella: ['completar', 'granulos', 'atmosfera', 'colorTemperatura'],
  compactos: ['derivar', 'giro', 'RADIO_NEUTRONES_KM', 'RADIO_SOL_KM', 'UA_KM', 'PC_AL', 'PC_KM'],
  escenas: ['roche', 'caida', 'separacion'],
  aspectos: ['lobulo']
})) {
  for (const nombre of nombres) assert.equal(partes[pieza][nombre], partes.fisica[nombre], nombre);
}

// Valores de la fórmula anterior para cuatro entradas inventadas.
const motor = fs.readFileSync(require.resolve('../src/estrella.js'), 'utf8');
const expresion = motor.match(/function actualizarEstrella\(diferente\) \{\s*logTeff = [^;]+;\s*\/\/[^\n]+\s*if \(diferente\) semilla = ([^;]+);/)[1];
for (const [teff_k, logg_cgs, radio_rsol, esperada] of [
  [3100, 3.6, 0.72, 0.8282192750995181],
  [6020, 4.32, 1.15, 0.8287361168029079],
  [17300, 2.8, 7.2, 0.8810862840993217],
  [4900, -0.2, 750, 0.40241602824374034]
]) {
  const semilla = vm.runInNewContext(expresion, { estrella: { teff_k, logg_cgs, radio_rsol }, logTeff: Math.log(teff_k) });
  assert.ok(Math.abs(semilla - esperada) < 1e-9, `Se esperaba ${esperada}, se obtuvo ${semilla}`);
}

console.log('Pruebas de física aislada, exportaciones y semilla aprobadas.');
