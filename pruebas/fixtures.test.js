'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Funciones del contrato: cada una necesita al menos un caso.
const { completar, granulos, atmosfera, colorTemperatura, derivar, giro, separacion, roche, lobulo,
  periodoOrbital, orbita, superficie, achatamiento, acercamiento, contacto } = require('../src/fisica.js');
const FUNCIONES = { completar, granulos, atmosfera, colorTemperatura, derivar, giro, separacion, roche, lobulo,
  periodoOrbital, orbita, superficie, achatamiento, acercamiento, contacto };

function comparar(actual, esperado, tolerancia, ruta) {
  if (esperado === null || typeof esperado === 'boolean' || typeof esperado === 'string') {
    assert.equal(actual, esperado, `${ruta}: se esperaba ${String(esperado)}, se obtuvo ${String(actual)}`);
    return;
  }
  if (typeof esperado === 'number') {
    assert.equal(typeof actual, 'number', `${ruta}: se esperaba número, se obtuvo ${typeof actual}`);
    assert.ok(Number.isFinite(actual), `${ruta}: valor no finito (${actual})`);
    const margen = tolerancia.absoluta + tolerancia.relativa * Math.abs(esperado);
    const diferencia = Math.abs(actual - esperado);
    assert.ok(
      diferencia <= margen,
      `${ruta}: se esperaba ${esperado} ± ${margen}, se obtuvo ${actual} (diferencia ${diferencia})`
    );
    return;
  }
  if (Array.isArray(esperado)) {
    assert.ok(Array.isArray(actual), `${ruta}: se esperaba arreglo`);
    assert.equal(actual.length, esperado.length, `${ruta}: longitud esperada ${esperado.length}, obtenida ${actual.length}`);
    for (let i = 0; i < esperado.length; i++) {
      comparar(actual[i], esperado[i], tolerancia, `${ruta}[${i}]`);
    }
    return;
  }
  if (typeof esperado === 'object') {
    assert.ok(actual !== null && typeof actual === 'object' && !Array.isArray(actual), `${ruta}: se esperaba objeto`);
    const claves = Object.keys(esperado);
    if (claves.length === 0) {
      assert.deepEqual(Object.keys(actual), [], `${ruta}: se esperaba objeto vacío`);
      return;
    }
    for (const clave of claves) {
      assert.ok(Object.hasOwn(actual, clave), `${ruta}: falta la clave '${clave}'`);
      comparar(actual[clave], esperado[clave], tolerancia, `${ruta}.${clave}`);
    }
    return;
  }
  assert.fail(`${ruta}: tipo de valor esperado no soportado (${typeof esperado})`);
}

const rutaFixtures = path.join(__dirname, '..', 'fixtures', 'fisica.json');
const documento = JSON.parse(fs.readFileSync(rutaFixtures, 'utf8'));

assert.equal(documento.version, 1, 'La versión de fisica.json debe ser 1');
assert.equal(typeof documento.descripcion, 'string', 'Falta descripcion en fisica.json');
assert.ok(Array.isArray(documento.casos) && documento.casos.length > 0, 'casos debe ser un arreglo no vacío');

const idsVistos = new Set();
const funcionesCubiertas = new Set();

for (const caso of documento.casos) {
  assert.equal(typeof caso.id, 'string', 'Cada caso debe tener id de texto');
  assert.ok(caso.id.length > 0 && !idsVistos.has(caso.id), `id inválido o repetido: ${caso.id}`);
  idsVistos.add(caso.id);

  assert.ok(Object.hasOwn(FUNCIONES, caso.funcion), `${caso.id}: función desconocida '${caso.funcion}'`);
  assert.ok(Array.isArray(caso.entrada), `${caso.id}: entrada debe ser un arreglo de argumentos`);
  assert.ok(caso.clase === 'analitico' || caso.clase === 'numerico', `${caso.id}: clase inválida '${caso.clase}'`);
  assert.equal(typeof caso.nota, 'string', `${caso.id}: falta nota`);
  assert.ok(
    caso.tolerancia &&
      typeof caso.tolerancia.relativa === 'number' && caso.tolerancia.relativa >= 0 &&
      typeof caso.tolerancia.absoluta === 'number' && caso.tolerancia.absoluta >= 0,
    `${caso.id}: tolerancia inválida`
  );

  funcionesCubiertas.add(caso.funcion);
  const obtenido = FUNCIONES[caso.funcion](...caso.entrada);
  comparar(obtenido, caso.esperado, caso.tolerancia, `${caso.id} (${caso.funcion})`);
}

for (const nombre of Object.keys(FUNCIONES)) {
  assert.ok(funcionesCubiertas.has(nombre), `Faltan casos de prueba para la función '${nombre}'`);
}

console.log(`Pruebas de fixtures aprobadas. ${documento.casos.length} casos en ${funcionesCubiertas.size} funciones.`);
