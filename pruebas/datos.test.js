'use strict';

const assert = require('node:assert/strict');
const { describir, frase, partes } = require('../alondra.js');
const { FRASES, claseAviso } = require('../src/textos.js');
const { normalizar } = partes.aspectos;

const identificador = '9123456789012345679';
const idImpreciso = Number(identificador);
assert.notEqual(BigInt(idImpreciso), BigInt(identificador));
const nombres = ['id', 'SOURCE_ID', 'otro_id', 'GaiaDr9', 'HiP', 'HD', 'tic', 'TYC', 'Tmass', 'DESIGNACION'];
const datosIdentificadores = Object.fromEntries(nombres.map(nombre => [nombre, identificador]));
assert.deepEqual(normalizar({ datos: datosIdentificadores }).datos, datosIdentificadores);
assert.deepEqual(normalizar({
  id: BigInt(identificador),
  datos: { source_id: BigInt(identificador), gaia: `  +00${identificador}  `, hip: '00042', hd: 15 }
}), {
  id: identificador,
  datos: { source_id: identificador, gaia: `  +00${identificador}  `, hip: '00042', hd: '15' },
  fuentes: {}
});

const mediciones = Object.freeze({ teff_k: ' 6020 ', luminosidad_lsol: '+2', masa_msol: '1.2' });
const estrella = Object.freeze({ tipo: 'estrella', id: idImpreciso, datos: mediciones });
const segura = normalizar(estrella);
assert.equal(segura.id, String(idImpreciso));
assert.equal(estrella.id, idImpreciso);
assert.deepEqual(estrella.datos, mediciones);
const avisoId = objeto => describir(objeto).avisos.filter(a => a.clave === 'id-impreciso');
assert.equal(avisoId(estrella).length, 1);
assert.equal(avisoId(segura).length, 1);
assert.equal(avisoId({ ...estrella, id: identificador }).length, 0);
const conIdEnDatos = { tipo: 'estrella', datos: { source_id: idImpreciso } };
assert.equal(normalizar(conIdEnDatos).datos.source_id, String(idImpreciso));
assert.equal(avisoId(conIdEnDatos).length, 1);
assert.equal(avisoId({ ...conIdEnDatos, id: idImpreciso }).length, 1);
assert.equal(avisoId({ ...estrella, id: Number.MAX_SAFE_INTEGER }).length, 0);

const unidades = ['k', 'msol', 'mjup', 'rsol', 'rjup', 'lsol', 's', 'd', 'anios', 'kms', 'km', 'cm',
  'g', 'cgs', 'ua', 'pc', 'mas', 'uas', 'arcmin', 'hz', 'erg', 'erg_s', 'pct'];
const magnitudes = Object.fromEntries(unidades.map(unidad => [`valor_${unidad}`, identificador]));
const valores = normalizar({ datos: {
  ...magnitudes, largo: identificador, exacto: '9007199254740992', inexacto: '9007199254740993',
  negativo: '  -9123456789012345679  ', infinito: 'Infinity', nan: 'NaN', hex: '0x10',
  vacio: '', espacio: '   ', tabulacion: '\t\n', HD: ' ', exponente: '1e53', decimal: '-3.5',
  positivo: ' +2 ', clase: 'Ia', desbordado: '9'.repeat(310), clase_id: '007'
} }).datos;
assert.deepEqual(valores, {
  ...Object.fromEntries(unidades.map(unidad => [`valor_${unidad}`, idImpreciso])),
  largo: identificador, exacto: 9007199254740992, inexacto: '9007199254740993',
  negativo: '  -9123456789012345679  ', exponente: 1e53, decimal: -3.5, positivo: 2,
  clase: 'Ia', desbordado: '9'.repeat(310), clase_id: '007'
});
for (const invalido of [null, undefined, 7, 7n, '', false, Symbol('dato'), { datos: null }, { datos: 'texto' }]) {
  assert.deepEqual(normalizar(invalido).datos, {});
}

// Un BigInt nunca se pierde, tenga o no un nombre conocido.
assert.deepEqual(normalizar({ datos: { id_gaia: 9123456789012345679n, catalogo: 9123456789012345679n, teff_k: 5772n } }).datos,
  { id_gaia: identificador, catalogo: identificador, teff_k: 5772 });
assert.equal(avisoId(estrella)[0].clase, 'advertencia');
assert.equal(describir({ tipo: 'pulsar', datos: { periodo_s: 0.5 } }).avisos.find(a => a.clave === 'sin-frenado').clase, 'supuesto');

const ficha = describir({ tipo: 'estrella', datos: { ...mediciones, radio_rsol: '-2', ajeno: 17 } });
assert.deepEqual(ficha.recibidos, ['teff_k', 'luminosidad_lsol', 'masa_msol']);
assert.deepEqual(Object.keys(ficha.calculados), ['radio_rsol', 'logg_cgs']);
assert.deepEqual(ficha.avisos.map(a => [a.clave, a.clase]), [
  ['fuera-de-rango', 'advertencia'], ['estrella-activa', 'ilustrativo'], ['radio-calculado', 'calculado'], ['gravedad-calculada', 'calculado']
]);
assert.deepEqual(describir({ tipo: 'pulsar', datos: { frecuencia_hz: '30' } }).recibidos, ['frecuencia_hz']);
assert.ok(describir({ tipo: 'fusion', datos: { masa_msol: 40, masa2_msol: 32 }, subtipo: 'agujeros' })
  .avisos.some(a => a.clave === 'masa-final' && a.clase === 'supuesto'));
for (const clave of Object.keys(FRASES)) {
  if (clave.startsWith('error-')) assert.equal(claseAviso(clave), null);
  else assert.ok(['calculado', 'supuesto', 'ilustrativo', 'advertencia'].includes(claseAviso(clave)), clave);
}
for (const clave of ['desconocida', 'constructor', '__proto__']) assert.equal(frase(clave, 'en'), '');

// Opciones nulas y tipos que no son texto: siempre el error previsto, nunca un TypeError.
const A = require('../alondra.js');
assert.ok(A.describir(estrella, null).avisos.length);
assert.ok(A.simular({ tipo: 'cumulo', datos: { masa_msol: 800, radio_pc: 2 } }, null).avanzar(1));
const ciclico = {}; ciclico.yo = ciclico;
for (const tipo of [1n, ciclico, null, undefined, 7, Symbol('tipo'), 'cometa']) {
  assert.throws(() => A.simular({ tipo, datos: {} }), e => e.codigo === 'tipo' && /sistema/.test(e.message), typeof tipo);
  assert.deepEqual(A.faltan({ tipo, datos: {} }), ['tipo']);
}
assert.deepEqual(A.partes.simulacion.faltan({ tipo: 'nova', datos: {} }), ['tipo']);
assert.throws(() => A.TIPOS.push('cometa'), TypeError);
assert.throws(() => A.SUBTIPOS.doble.push('triple'), TypeError);
// Un centro repetido es el mismo centro una vez.
const alrededor = quien => A.simular({ tipo: 'sistema', relatividad: false, cuerpos: { a: { masa_msol: 1 }, p: { alrededor: quien, semieje_ua: 1, anomalia_gr: 0 } } }).cuerpos[1].velocidad_kms;
assert.deepEqual(alrededor('a+a'), alrededor('a'));

// 1. Fusión: 'onda' solo en agujeros negros, donde el giro y las vueltas salen de las masas y la onda es ilustrativa.
{
  const claves = o => describir(o).avisos.map(a => a.clave);
  assert.ok(!claves({ tipo: 'fusion', subtipo: 'neutrones', datos: { masa_total_msol: 2.8 } }).includes('onda'));
  assert.ok(!claves({ tipo: 'fusion', subtipo: 'neutrones', datos: { masa_msol: 1.4, masa2_msol: 1.3 } }).includes('onda'));
  const onda = describir({ tipo: 'fusion', subtipo: 'agujeros', datos: { masa_msol: 36, masa2_msol: 29 } }).avisos.find(a => a.clave === 'onda');
  assert.ok(onda && /vueltas/.test(onda.texto) && /ilustrativo/.test(onda.texto));
  assert.match(frase('onda', 'en'), /orbits.*illustrative/);
}

// 2. Binarias con transferencia: temperatura estimada de la receptora no compacta y aviso sin señalar a la compañera al invertir papeles.
{
  const claves = o => describir(o).avisos.map(a => a.clave);
  const sinReceptora = { tipo: 'doble', datos: { masa_msol: 3.17, masa2_msol: 0.7, radio_rsol: 2.73, radio2_rsol: 3.48, periodo_orbital_d: 2.867328, teff2_k: 4500 } };
  assert.ok(claves(sinReceptora).includes('temperatura-por-masa'));
  assert.ok(!claves(sinReceptora).includes('companera-sin-temperatura'));
  const compacta = { tipo: 'doble', subtipo: 'transferencia', datos: { masa_msol: 0.81, masa2_msol: 0.55, periodo_orbital_d: 0.27513, teff2_k: 4500 } };
  assert.ok(!claves(compacta).includes('temperatura-por-masa'));
  const invertida = { tipo: 'doble', datos: { masa_msol: 0.7, masa2_msol: 3.17, radio_rsol: 3.48, radio2_rsol: 2.73, periodo_orbital_d: 2.867328, teff2_k: 13000 } };
  assert.equal(partes.aspectos.de(normalizar(invertida)).invertida, true);
  const aviso = describir(invertida).avisos.find(a => a.clave === 'companera-sin-temperatura');
  assert.ok(aviso && !/compañera/i.test(aviso.texto) && !/companion/i.test(frase('companera-sin-temperatura', 'en')));
  assert.ok(!claves(invertida).includes('temperatura-por-masa'));
}

// 3. Estrella caliente en vista activa: solo el contraste es inventado; no se dibujan regiones activas ni erupciones.
{
  const caliente = { tipo: 'estrella', datos: { teff_k: 20000, logg_cgs: 4, radio_rsol: 4 } };
  const avisoEs = describir(caliente, { idioma: 'es', vista: 'activa' }).avisos.find(a => a.clave === 'estrella-activa-caliente');
  const avisoEn = describir(caliente, { idioma: 'en', vista: 'activa' }).avisos.find(a => a.clave === 'estrella-activa-caliente');
  assert.ok(avisoEs && /contraste es inventado/i.test(avisoEs.texto) && /No se dibujan regiones activas ni erupciones/i.test(avisoEs.texto));
  assert.ok(avisoEn && /contrast is invented/i.test(avisoEn.texto) && /No active regions or eruptions are drawn/i.test(avisoEn.texto));
}

// 4. Púlsar sin derivada: siempre avisa 'haces' porque se dibujan, y añade 'sin-frenado'.
{
  const sinDerivada = describir({ tipo: 'pulsar', datos: { periodo_s: 0.5 } }).avisos.map(a => a.clave);
  assert.ok(sinDerivada.includes('haces') && sinDerivada.includes('sin-frenado'));
  const conDerivada = describir({ tipo: 'pulsar', datos: { periodo_s: 0.5, periodo_derivada: 1e-15 } }).avisos.map(a => a.clave);
  assert.ok(conDerivada.includes('haces') && !conDerivada.includes('sin-frenado'));
}

// 5. Galaxia: sin polvo ni zonas rosadas en elípticas y lenticulares, y rotación estimada cuando falta rotacion_kms.
{
  const claves = o => describir(o).avisos.map(a => a.clave);
  const eliptica = describir({ tipo: 'galaxia', subtipo: 'eliptica', datos: { radio_kpc: 20, masa_msol: 3e11 } });
  const lenticular = describir({ tipo: 'galaxia', subtipo: 'lenticular', datos: { radio_kpc: 12, rotacion_kms: 200 } });
  const espiralMasa = claves({ tipo: 'galaxia', subtipo: 'espiral', datos: { radio_kpc: 12, masa_msol: 1e11 } });
  const espiralGiro = claves({ tipo: 'galaxia', subtipo: 'espiral', datos: { radio_kpc: 12, rotacion_kms: 220 } });
  assert.ok(eliptica.avisos.some(a => a.clave === 'sim-galaxia') && eliptica.avisos.some(a => a.clave === 'rotacion-por-masa'));
  assert.ok(!eliptica.avisos.some(a => a.clave === 'galaxia-polvo'));
  assert.ok(eliptica.avisos.every(a => !/polvo|rosadas|dicen los datos/i.test(a.texto)));
  assert.ok(!lenticular.avisos.some(a => a.clave === 'galaxia-polvo' || a.clave === 'rotacion-por-masa'));
  assert.ok(espiralMasa.includes('galaxia-polvo') && espiralMasa.includes('rotacion-por-masa'));
  assert.ok(espiralGiro.includes('galaxia-polvo') && !espiralGiro.includes('rotacion-por-masa'));
}
console.log('Pruebas de lectura de datos y procedencia aprobadas.');
