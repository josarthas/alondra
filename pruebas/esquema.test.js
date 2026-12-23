'use strict';
// El esquema y la biblioteca aceptan y rechazan lo mismo. Lo justo de JSON Schema para comprobarlo, sin dependencias.
const assert = require('node:assert/strict');
const esquema = require('../esquema/objeto.schema.json'), { campos } = require('../esquema/campos.json');
const reales = require('../ejemplos/reales.json'), A = require('../alondra.js');

const tipoDe = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
function vale(e, v) {
  if (e.$ref && !vale(esquema.$defs[e.$ref.split('/').pop()], v)) return false;
  if (e.type && ![].concat(e.type).includes(tipoDe(v))) return false;
  if ('const' in e && v !== e.const) return false;
  if (e.enum && !e.enum.includes(v)) return false;
  if (e.pattern && typeof v === 'string' && !new RegExp(e.pattern).test(v)) return false;
  if (typeof v === 'number' && (v < e.minimum || v > e.maximum)) return false;
  if ('exclusiveMinimum' in e && typeof v === 'number' && v <= e.exclusiveMinimum) return false;
  if (tipoDe(v) === 'object') {
    if ((e.required || []).some(k => !Object.hasOwn(v, k))) return false;
    for (const [k, hijo] of Object.entries(e.properties || {})) if (Object.hasOwn(v, k) && !vale(hijo, v[k])) return false;
    if (Object.keys(v).length < (e.minProperties ?? 0)) return false;
    if (e.additionalProperties && Object.entries(v).some(([k, x]) => !Object.hasOwn(e.properties || {}, k) && !vale(e.additionalProperties, x))) return false;
  }
  if (tipoDe(v) === 'array') {
    const previos = e.prefixItems || [];
    if (v.length < (e.minItems ?? 0) || previos.some((x, i) => i < v.length && !vale(x, v[i]))) return false;
    if (e.items && v.slice(previos.length).some(x => !vale(e.items, x))) return false;
  }
  if (e.not && vale(e.not, v)) return false;
  if (e.allOf && !e.allOf.every(x => vale(x, v))) return false;
  if (e.anyOf && !e.anyOf.some(x => vale(x, v))) return false;
  if (e.if) { const rama = vale(e.if, v) ? e.then : e.else; if (rama && !vale(rama, v)) return false; }
  return true;
}
const coincide = (o, esperado) => {
  assert.equal(A.faltan(o).length === 0, esperado, 'faltan: ' + JSON.stringify(o));
  assert.equal(vale(esquema, o), esperado, 'esquema: ' + JSON.stringify(o));
};

for (const { nombre, fuentes, nota, ...objeto } of reales.objetos) {
  const { tipo, datos } = objeto;
  coincide(objeto, true);
  for (const k of Object.keys(datos)) assert.ok(campos[k] && campos[k].tipos.includes(tipo), `${k} no figura en campos.json para ${tipo}`);
}
const estrella = datos => ({ tipo: 'estrella', datos: { teff_k: 5772, radio_rsol: 1, logg_cgs: 4.4, ...datos } });
for (const v of ['5772', ' 5.7e3 ', '+5772', 0.5, '0.5', '.5']) coincide(estrella({ teff_k: v }), true);
for (const v of ['0', '0.0', '0e5', 0, -3, '-3', null, '', 'x', '0x10']) coincide(estrella({ teff_k: v }), false);
for (const v of [0, '0', -0.4, '-0.4']) coincide(estrella({ logg_cgs: v }), true);
for (const v of [null, '', 'x']) coincide(estrella({ logg_cgs: v }), false);
coincide(estrella({ masa_msol: '', luminosidad_lsol: '' }), true);
coincide(estrella({ logg_cgs: '', masa_msol: 1 }), true);
coincide(estrella({ radio_rsol: '', luminosidad_lsol: 1 }), true);
// Los límites son los mismos en los dos, y un texto con un exponente enorme no vale en ninguno.
for (const v of [1e300, 1e-300, '1e309', '1e-400', 1e10]) coincide(estrella({ teff_k: v }), false);
for (const v of [1e9, 0.01]) coincide(estrella({ teff_k: v }), true);
coincide(estrella({ logg_cgs: 1e3 }), false);
coincide({ tipo: 'galaxia', datos: { escala_kpc: 1e40, radio_kpc: 10, rotacion_kms: 200 } }, true);
coincide({ tipo: 'galaxia', datos: { escala_kpc: 1e40, rotacion_kms: 200 } }, false);
coincide({ tipo: 'agujero', id: null, subtipo: null, aspecto: null, datos: { masa_msol: 10 } }, true);
coincide({ tipo: 'cometa', datos: {} }, false);
coincide({ tipo: 'fusion', subtipo: 'agujeros', datos: {} }, false);
coincide({ tipo: 'fusion', subtipo: 'agujeros' }, false);
coincide({ tipo: 'fusion', subtipo: 'agujeros', datos: { masa_msol: 32, masa2_msol: 30 } }, true);
// Sin subtipo, masa_final_msol deduce «agujeros» y exige ambas masas; con otro subtipo explícito, no.
coincide({ tipo: 'fusion', datos: { masa_final_msol: 62 } }, false);
coincide({ tipo: 'fusion', subtipo: null, datos: { masa_final_msol: 62 } }, false);
coincide({ tipo: 'fusion', datos: { masa_final_msol: '62', masa_msol: 36 } }, false);
coincide({ tipo: 'fusion', datos: { masa_final_msol: 62, masa_msol: 36, masa2_msol: 29 } }, true);
coincide({ tipo: 'fusion', datos: { masa_final_msol: 0 } }, true);
coincide({ tipo: 'fusion', datos: { masa_final_msol: 1e30 } }, true);
for (const subtipo of ['neutrones', 'estrellas', 'estallido']) {
  coincide({ tipo: 'fusion', subtipo, datos: { masa_final_msol: 62 } }, true);
}
coincide({ tipo: 'nova', subtipo: 'transferencia' }, false);
coincide({ tipo: 'nova', subtipo: 'transferencia', datos: { masa_msol: 1, masa2_msol: 0.5, periodo_orbital_d: 1 } }, true);
coincide({ tipo: 'nova', datos: {} }, true);
for (const tipo of ['nova', 'supernova', 'extrema', 'planetaria', 'fusion']) coincide({ tipo }, true);
coincide({ tipo: 'estrella' }, false);
coincide({ tipo: 'sistema', datos: {} }, false);
coincide({ tipo: 'estrella', cuerpos: [{ masa_msol: 1 }] }, false);
// Un sistema no necesita «datos»; sus cuerpos, sí lo que pide la biblioteca.
const sistema = cuerpos => ({ tipo: 'sistema', cuerpos });
for (const c of [[{ masa_msol: 1 }], [{ masa_msol: '1' }, { masa_mtierra: 1, semieje_ua: 1 }], [{ datos: { masa_msol: '1' } }, { datos: { periodo_d: '365' } }],
  [{ masa_msol: 1 }, { x_ua: '1' }], [{ masa_msol: 1 }, { tipo: 'agujero', masa_msol: 5, x_ua: 3, vy_kms: 0.5 }], { sol: { masa_msol: 1 } }, '[{"masa_msol":1}]']) coincide(sistema(c), true);
for (const c of [[], {}, [{}], [{ masa_msol: 0 }], [{ semieje_ua: 1 }], [{ masa_msol: 1 }, { masa_mtierra: 1 }], [{ masa_msol: 1 }, { datos: { masa_mtierra: 1 } }],
  [{ masa_msol: 1 }, { masa_mtierra: 1, semieje_ua: 0 }], [{ masa_msol: 1 }, { tipo: 'agujero', x_ua: 1 }], { sol: {} }, { sol: { tipo: 'agujero', x_ua: 1 } }]) coincide(sistema(c), false);
for (const c of [[{ masa_msol: 1e300 }], [{ masa_msol: 1 }, { semieje_ua: 1e300 }], [{ masa_msol: 1 }, { x_ua: 1e300 }]]) coincide(sistema(c), false);
coincide({ ...sistema([{ masa_msol: 1 }]), datos: { cinturon_min_ua: 1, cinturon_max_ua: 2 } }, true);
// Un campo dentro de «datos» manda sobre el de fuera, también el tipo.
coincide(sistema([{ masa_msol: 1, datos: { masa_msol: 0 } }]), false);
coincide(sistema([{ masa_msol: 0, datos: { masa_msol: '2' } }]), true);
coincide(sistema([{ masa_msol: 1 }, { tipo: 'agujero', datos: { tipo: 'planeta' }, x_ua: 1 }]), true);
coincide(sistema([{ masa_msol: 1 }, { tipo: 'planeta', datos: { tipo: ' agujero ' }, x_ua: 1 }]), false);
coincide(sistema([{ masa_msol: 1 }, { semieje_ua: 1, datos: { semieje_ua: null } }]), false);
// En un objeto, alguno necesita masa.
coincide(sistema({ sol: { x_ua: 1 } }), false);
coincide(sistema({ sol: { masa_msol: 1 }, tierra: { masa_mtierra: 1, semieje_ua: 1 } }), true);
// Los cuerpos solo cuentan en un sistema.
for (const c of [[{}], null, 17, false]) coincide({ tipo: 'galaxia', datos: { escala_kpc: 3, rotacion_kms: 200 }, cuerpos: c }, true);
for (const c of [null, 17, false]) coincide(sistema(c), false);
// Lo que necesita calcularse no está en el esquema: dos cuerpos que empiezan en el mismo punto,
// o un objeto sin orden en el que ninguno puede ir después de los demás.
assert.deepEqual(A.faltan(sistema({ a: { masa_msol: 1 }, b: { masa_msol: 2 } })), ['cuerpos.b.semieje_ua']);
assert.equal(vale(esquema, sistema({ a: { masa_msol: 1 }, b: { masa_msol: 2 } })), true);
assert.deepEqual(A.faltan(sistema([{ masa_msol: 1 }, { vx_kms: 0.5 }])), ['cuerpos.c2.x_ua']);
assert.equal(vale(esquema, sistema([{ masa_msol: 1 }, { vx_kms: 0.5 }])), true);
// Más estricto que la biblioteca solo en lo que esta descarta: filas que no son objetos.
assert.deepEqual(A.faltan(sistema([null, { masa_msol: 1 }])), []);
assert.equal(vale(esquema, sistema([null, { masa_msol: 1 }])), false);
coincide({ tipo: 'galaxia', datos: { escala_kpc: 3, rotacion_kms: '200' } }, true);
coincide({ tipo: 'galaxia', datos: { rotacion_kms: 200 } }, false);
coincide({ tipo: 'colision', datos: { masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 10 } }, false);
// Los tipos de TypeScript anuncian los mismos datos numéricos que el esquema: ninguno de más ni de menos.
const tipos = require('node:fs').readFileSync(require('node:path').join(__dirname, '../alondra.d.ts'), 'utf8');
assert.deepEqual([...new Set([...tipos.matchAll(/^ +(\w+)\?: NumeroDato;/gm)].map(m => m[1]))].sort(),
  Object.keys(campos).filter(k => campos[k].valor === 'numero').sort());
console.log(`Pruebas del esquema aprobadas. ${reales.objetos.length} objetos reales.`);
