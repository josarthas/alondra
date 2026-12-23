'use strict';
// Qué decide la biblioteca con las masas y los radios de una pareja, y cómo mezcla los datos que llegan en marcha.
const assert = require('node:assert/strict');
const A = require('../alondra.js');
const { aspectos, fisica, escenas } = A.partes;
const cerca = (v, e, t) => assert.ok(Math.abs(v - e) <= t, `Se esperaba ${e}, se obtuvo ${v}`);

const algol = { masa_msol: 3.17, masa2_msol: 0.7, radio_rsol: 2.73, radio2_rsol: 3.48, teff_k: 13000, teff2_k: 4500, periodo_orbital_d: 2.867328 };
const doble = cambios => ({ tipo: 'doble', datos: { ...algol, ...cambios } });
const aspecto = cambios => aspectos.de(doble(cambios));
const claves = o => A.describir(o).avisos.map(a => a.clave);

// Las masas deciden: con los mismos radios, una compañera más pesada tiene un lóbulo mayor y deja de perder gas.
assert.equal(aspectos.subtipo(doble()), 'transferencia');
assert.equal(aspectos.subtipo(doble({ masa2_msol: 2.8 })), 'separada');
assert.equal(aspectos.subtipo(doble({ radio_rsol: 9, radio2_rsol: 5 })), 'contacto');
assert.equal(aspecto({ masa2_msol: 2.8 }).chorro, 0);
// El gas choca con Algol A. Con cinco veces más masa pasa de largo y forma un disco.
assert.equal(aspecto().disco, 0);
assert.ok(aspecto({ masa_msol: 16 }).disco > 0.3);
// Da igual cuál de las dos llene su lóbulo: la escena es la misma, vista al revés.
const reves = { masa_msol: 0.7, masa2_msol: 3.17, radio_rsol: 3.48, radio2_rsol: 2.73, teff_k: 4500, teff2_k: 13000 };
assert.equal(aspectos.subtipo(doble(reves)), 'transferencia');
assert.deepEqual({ ...aspecto(reves), invertida: false }, aspecto());
assert.equal(aspecto(reves).invertida, true);
// El chorro crece desde cero al llenarse el lóbulo: no aparece de golpe.
const lobulo2 = fisica.orbita(algol).lobulo2_rsol;
assert.ok(aspecto({ radio2_rsol: 0.9501 * lobulo2 }).chorro < 0.01);
assert.equal(aspecto({ radio2_rsol: 1.05 * lobulo2 }).chorro, 0.8);
// Más radio, más fundidas.
const junta = r => aspectos.de(doble({ masa2_msol: 3.17, radio_rsol: r, radio2_rsol: r })).lleno;
assert.ok(junta(6) < junta(6.4) && junta(6.4) < junta(6.8) && junta(20) === 0.9);
assert.ok(claves(doble()).includes('mareas'));
assert.ok(claves({ ...doble({ radio_rsol: null }), subtipo: 'contacto' }).includes('contacto-supuesto'));

// Ninguna cifra extrema rompe la ficha ni manda un número inválido al sombreador.
const finitos = new Proxy({}, { get: (_, n) => (u, ...v) => { for (const x of v.flat()) if (typeof x === 'number' || x instanceof Float32Array) for (const y of [x].flat()) for (const z of typeof y === 'number' ? [y] : y) assert.ok(Number.isFinite(Math.fround(z)), n); } });
let dibujadas = 0;
for (const a of [1e-300, 1e-8, 0.1, 1, 60, 1e8, 1e18, 1e308]) for (const b of [1e-300, 1e-8, 0.1, 1, 60, 1e8, 1e308]) for (const c of [1e-300, 1e-3, 10, 1e250]) for (const radio of [undefined, 1e-9, 1, 1e12]) {
  for (const subtipo of [undefined, 'contacto', 'transferencia', 'separada']) {
    const o = { ...doble({ masa_msol: a, masa2_msol: b, periodo_orbital_d: c, radio_rsol: radio, radio2_rsol: radio }), subtipo };
    A.describir(o);
    if (A.faltan(o).length) continue;
    dibujadas++;
    escenas.pintar(finitos, {}, o, 3, escenas.colores(o, fisica.colorTemperatura));
  }
}
assert.ok(dibujadas > 500);
assert.equal(fisica.orbita({ masa_msol: 1, masa2_msol: 1, separacion_rsol: 1e-250 }), null);
assert.equal(fisica.roche(1e308, 1e308).m1, 0.5);
{ const o = { tipo: 'doble', datos: { masa_msol: 1e49, masa2_msol: 1e49, separacion_rsol: 1 } }; escenas.pintar(finitos, {}, o, 3, escenas.colores(o, fisica.colorTemperatura)); }
// Un aspecto a mano manda en los colores.
assert.deepEqual(escenas.colores({ tipo: 'nova', datos: { masa_msol: 1, masa2_msol: 1, periodo_orbital_d: 1 }, aspecto: { fijo: true, motor: 'binaria', teffA: 4000, teffB: 9000 } }, fisica.colorTemperatura).b, fisica.colorTemperatura(9000));
// Con un aspecto a mano de pareja también se exigen las masas.
assert.deepEqual(A.faltan({ tipo: 'nova', datos: { masa_msol: 1, periodo_orbital_d: 1 }, aspecto: { fijo: true, motor: 'binaria' } }), ['masa2_msol']);
// Invertidas, cada color sigue a su estrella; el que falta no se toma de la otra.
const pierde = { masa_msol: 1.5, masa2_msol: 2, periodo_orbital_d: 1, radio_rsol: 2.2, radio2_rsol: undefined };
const colorDe = datos => { const o = { tipo: 'doble', datos: { ...pierde, ...datos } }; return [escenas.colores(o, fisica.colorTemperatura), aspectos.de(o)]; };
{ const [t, a] = colorDe({ teff2_k: 12000 }); assert.deepEqual([t.a, t.b], [a.a, fisica.colorTemperatura(12000)]); }
{ const [t, a] = colorDe({ teff_k: 4500 }); assert.deepEqual([t.a, t.b], [fisica.colorTemperatura(4500), a.b]); }

// Periodo y separación son intercambiables.
const conDistancia = { ...algol, periodo_orbital_d: undefined, separacion_rsol: fisica.orbita(algol).separacion_rsol };
assert.deepEqual(A.faltan({ tipo: 'doble', datos: conDistancia }), []);
cerca(A.describir({ tipo: 'doble', datos: conDistancia }).calculados.periodo_orbital_d, algol.periodo_orbital_d, 1e-9);
assert.equal(aspectos.subtipo({ tipo: 'doble', datos: conDistancia }), 'transferencia');
assert.deepEqual(A.faltan({ tipo: 'doble', datos: { masa_msol: 1, masa2_msol: 1 } }), ['periodo_orbital_d']);

// La superficie de una estrella pequeña es casi una esfera; la que llena su lóbulo llega a L1.
const r = fisica.roche(1, 1);
for (const [radio, redonda] of [[0.1, true], [0.3, false]]) {
  const p = fisica.superficie(1, 1, radio), hacia = fisica.alcance(r, p, -1, 0), polo = fisica.alcance(r, p, 0, 0);
  assert.ok(hacia > polo);
  assert.equal(hacia / polo < 1.01, redonda);
}
cerca(fisica.alcance(r, fisica.superficie(1, 1, 0.5), -1, 0), 0.5, 0.01);

// En una estrella que gira, más masa la hace más redonda.
const gira = masa => aspectos.de({ tipo: 'extrema', datos: { masa_msol: masa, radio_rsol: 9.16, velocidad_giro_kms: 300, teff_k: 15000 } }).forma[0];
assert.ok(gira(6) > 1.3 && gira(12) < gira(6) && gira(12) > 1);

// Las órbitas cortas van más rápido en pantalla, y el factor que se anuncia es el que se dibuja.
for (const dias of [0.2, 3, 400]) {
  const o = doble({ periodo_orbital_d: dias }), { segundos, factor } = A.describir(o).ritmo;
  assert.equal(segundos, escenas.vuelta(aspectos.de(o)));
  cerca(segundos * factor, dias * 86400, 1e-6 * dias * 86400);
}
assert.ok(aspecto({ periodo_orbital_d: 0.2 }).vuelta < aspecto({ periodo_orbital_d: 400 }).vuelta);

// Mezcla de datos: null quita, lo incomprensible se ignora y el original no cambia.
const base = aspectos.normalizar({ tipo: 'estrella', id: '1', datos: { teff_k: 4000, logg_cgs: 2, radio_rsol: 10 } });
const copia = structuredClone(base);
assert.deepEqual(aspectos.fundir(base, { teff_k: '8000', logg_cgs: 'x', radio_rsol: null, masa_msol: undefined, source_id: 12n }).datos, { teff_k: 8000, logg_cgs: 2, source_id: '12' });
assert.deepEqual(base, copia);
const medio = aspectos.intermedio(base, { ...base, datos: { teff_k: 16000, logg_cgs: 4, masa_msol: 3 } }, 0.5).datos;
cerca(medio.teff_k, 8000, 1e-9);
assert.deepEqual([medio.logg_cgs, medio.masa_msol, 'radio_rsol' in medio], [3, 3, false]);
{ // De periodo a separación no hay salto.
  const de = doble(), a = { ...de, datos: { ...conDistancia, separacion_rsol: 40 } }, s = t => fisica.orbita(aspectos.intermedio(de, a, t).datos).separacion_rsol;
  cerca(s(0), conDistancia.separacion_rsol, 1e-9);
  assert.ok(s(0.5) > 20 && s(0.5) < 27);
}
const perdido = aspectos.normalizar({ tipo: 'estrella', id: 9123456789012345679, datos: base.datos });
assert.ok(claves(aspectos.fundir(perdido, { teff_k: 5000 })).includes('id-impreciso'));

// El límite conserva los primeros cuerpos y la ficha cuenta qué se omitió.
const cuerpos = Array.from({ length: 72 }, (_, i) => ({ id: `astro-${i + 1}`, masa_msol: 1, x_ua: i }));
const porId = Object.fromEntries(cuerpos.map(({ id, ...datos }) => [id, datos]));
const omitidos = (cuerpos, idioma) => A.describir({ tipo: 'sistema', cuerpos }, { idioma }).avisos.find(a => a.clave === 'cuerpos-omitidos');
for (const entrada of [cuerpos.slice(0, 66), JSON.stringify(cuerpos.slice(0, 66))]) {
  const a = omitidos(entrada, 'es');
  assert.equal(a?.clase, 'supuesto');
  assert.match(a.texto, /\b2\b.*astro-65.*astro-66/);
  assert.doesNotMatch(a.texto, /astro-64|…/);
}
for (const entrada of [porId, JSON.stringify(porId)]) {
  const a = omitidos(entrada, 'en');
  assert.equal(a?.clase, 'supuesto');
  assert.match(a.texto, /omitted.*\b8\b.*astro-65.*…/i);
  assert.doesNotMatch(a.texto, /astro-72/);
}
assert.equal(omitidos(cuerpos.slice(0, 64)), undefined);

// Un púlsar con periodo y frenado dado en frecuencia calcula lo mismo que con todo en periodo.
const p = fisica.derivar({ periodo_s: 0.0334, frecuencia_derivada: -3.77e-10 }, 'pulsar'), f = fisica.derivar({ periodo_s: 0.0334, periodo_derivada: 3.77e-10 * 0.0334 ** 2 }, 'pulsar');
for (const k of ['campo_g', 'edad_anios', 'frenado_erg_s']) cerca(p[k] / f[k], 1, 1e-12);

// La ficha dice qué datos se usaron: también los que solo se leen al construir la escena.
{
  const recibidos = (tipo, datos, subtipo) => A.describir({ tipo, subtipo, datos }).recibidos;
  const galaxia = { radio_kpc: 15, rotacion_kms: 220, bulbo: 0.2, elipticidad: 0.4, barra_kpc: 4 };
  assert.deepEqual(recibidos('galaxia', galaxia, 'eliptica'), ['radio_kpc', 'rotacion_kms', 'elipticidad']);
  assert.deepEqual(recibidos('galaxia', galaxia, 'barrada'), ['radio_kpc', 'rotacion_kms', 'bulbo', 'barra_kpc']);
  assert.deepEqual(recibidos('cumulo', { masa_msol: 6e5, radio_pc: 3.1, estrellas: 3e5 }, 'globular'), ['masa_msol', 'radio_pc', 'estrellas']);
  // En una pulsante, teff_min_k y teff_max_k solo cuentan si el dibujo usa motor cuerpo en modo 1.
  const pulso = { periodo_pulso_d: 4, teff_min_k: 4000, teff_max_k: 7000 };
  assert.deepEqual(A.describir({ tipo: 'pulsante', datos: pulso }).recibidos, ['periodo_pulso_d', 'teff_min_k', 'teff_max_k']);
  assert.deepEqual(A.describir({ tipo: 'pulsante', datos: pulso, aspecto: { fijo: true, motor: 'cuerpo', modo: 1 } }).recibidos, ['periodo_pulso_d', 'teff_min_k', 'teff_max_k']);
  assert.deepEqual(A.describir({ tipo: 'pulsante', datos: pulso, aspecto: { fijo: true, motor: 'cuerpo', modo: 2 } }).recibidos, ['periodo_pulso_d']);
  // Los que alimentan un cálculo también se usaron, aunque no cambien la imagen.
  assert.ok(recibidos('agujero', { masa_msol: 10, periodo_orbital_d: 185, distancia_pc: 480 }).includes('distancia_pc'));
  // La separación manda sobre el pericentro: el que llegó no se presenta como usado.
  const choque = A.describir({ tipo: 'colision', datos: { masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 15, radio2_kpc: 15, separacion_kpc: 24, velocidad_radial_kms: -300, pericentro_kpc: 9 } });
  assert.ok(!choque.recibidos.includes('pericentro_kpc') && choque.calculados.pericentro_kpc < 1e-9);
  // Medido en Chrome: todo dato que cambia la imagen de un ejemplo real figura en su ficha.
  const sinEfecto = require('../sitio/sin-efecto.json');
  for (const o of require('../ejemplos/reales.json').objetos) {
    const d = A.describir(o);
    for (const k of Object.keys(o.datos)) assert.ok(sinEfecto[o.id]?.includes(k) || d.recibidos.includes(k), `${o.id}: falta ${k}`);
  }
}

// Los errores dicen cómo arreglarlos.
(async () => {
  const lienzo = { getContext: () => null, ownerDocument: { defaultView: {} }, addEventListener() {}, removeEventListener() {} };
  const fallo = async o => (await A.crear(lienzo, o).catch(e => e));
  const sinDatos = await fallo({ tipo: 'estrella', datos: { teff_k: 5000 } });
  assert.deepEqual(sinDatos.faltan, ['logg_cgs', 'radio_rsol']);
  assert.match(sinDatos.message, /logg_cgs \(o masa_msol\), radio_rsol \(o luminosidad_lsol\)/);
  const sinTipo = await fallo({ tipo: 'cometa', datos: {} });
  assert.equal(sinTipo.codigo, 'tipo');
  assert.match(sinTipo.message, /"cometa".*estrella, pulsar/);
  await assert.rejects(A.crear(lienzo, { tipo: 'cometa' }, { idioma: 'en' }), { codigo: 'tipo', message: /^Unknown type of object: "cometa"\. Use one of:/ });
  assert.equal((await fallo({ datos: {} })).codigo, 'tipo');
  assert.equal((await fallo(null)).codigo, 'tipo');
  console.log('Pruebas de parejas, datos en marcha y errores aprobadas.');
})().catch(e => { console.error(e); process.exitCode = 1; });
