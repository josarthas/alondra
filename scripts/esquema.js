'use strict';
// Genera esquema/objeto.schema.json a partir de campos.json y de los requisitos de cada tipo.
// Con --comprobar no escribe y falla si el archivo no corresponde.
const fs = require('node:fs'), path = require('node:path');
const CARPETA = path.join(__dirname, '..', 'esquema');
const { campos } = require('../esquema/campos.json');
const { LIMITES } = require('../src/limites.js');
const aspectos = require('../src/aspectos.js'), simulacion = require('../src/simulacion.js');
const REQUISITOS = { ...aspectos.REQUISITOS, ...simulacion.REQUISITOS }, SUBTIPOS = { ...aspectos.SUBTIPOS, ...simulacion.SUBTIPOS };

const decimal = { anyOf: [{ type: 'number' }, { type: 'string', pattern: '^\\s*[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?0*\\d{1,2})?\\s*$' }] };
const numero = { anyOf: [...decimal.anyOf, { const: '' }, { type: 'null' }] };
const positivo = { anyOf: [{ type: 'number', exclusiveMinimum: 0 }, { type: 'string', pattern: '^\\s*\\+?(?=[\\d.]*[1-9])(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?0*\\d{1,2})?\\s*$' }] };
// Un número fuera de estos límites cuenta como si faltara. En un texto no se puede comprobar.
const menorDe = l => l.minimo < 0 ? l.minimo : l.menor || l.minimo;
const entre = (k, ref) => { const l = LIMITES.get(k); return { $ref: `#/$defs/${ref}`, minimum: menorDe(l), maximum: l.maximo }; };
const exige = (k, ref = 'positivo') => ({ required: [k], properties: { [k]: entre(k, ref) } });
const reglaDatos = grupos => ({ properties: { datos: { allOf: grupos.map(g => g.length > 1 ? { anyOf: g.map(k => exige(k)) } : exige(g[0])) } } });
const caso = (tipo, grupos, subtipo) => ({
  if: { required: subtipo ? ['tipo', 'subtipo'] : ['tipo'], properties: { tipo: { const: tipo }, ...(subtipo && { subtipo: { const: subtipo } }) } },
  then: { ...(subtipo && { required: ['datos'] }), ...reglaDatos(grupos) }
});
const ORBITA = REQUISITOS.doble;

// Los cuerpos de un sistema. Como en la biblioteca, un campo dentro de «datos» manda sobre el mismo campo fuera.
const regla = ref => ({ $ref: `#/$defs/${ref}` });
const efectivo = (k, valor) => ({ anyOf: [
  { required: ['datos'], properties: { datos: { type: 'object', required: [k], properties: { [k]: valor } } } },
  { required: [k], properties: { [k]: valor }, not: { required: ['datos'], properties: { datos: { type: 'object', required: [k] } } } }
] });
const algunoDe = (claves, ref) => ({ anyOf: claves.map(k => efectivo(k, entre(k, ref))) });
const conMasa = algunoDe(['masa_msol', 'masa_mjup', 'masa_mtierra'], 'positivo');
const conMovimiento = { anyOf: [algunoDe(['semieje_ua', 'periodo_d'], 'positivo'), algunoDe(['x_ua', 'y_ua', 'z_ua', 'vx_kms', 'vy_kms', 'vz_kms'], 'decimal')] };
// Un agujero negro siempre necesita masa, para su horizonte.
const agujero = { if: efectivo('tipo', { type: 'string', pattern: '^\\s*agujero\\s*$' }), then: regla('conMasa') };
const CUERPOS = {
  description: 'Lista de cuerpos, objeto { id: cuerpo } o JSON en texto. En una lista, el primero necesita masa y los demás una órbita o una posición; '
    + 'en un objeto, el primero que se escribe es el principal; aquí solo se comprueba que alguno tenga masa y cada uno masa, órbita o posición. Sin calcularlo no se comprueba que dos cuerpos '
    + 'empiecen en el mismo punto, a quién rodean ni la excentricidad; tampoco el contenido de un JSON en texto.',
  anyOf: [
    { type: 'array', minItems: 1, prefixItems: [{ type: 'object', allOf: [regla('conMasa')] }], items: { type: 'object', allOf: [regla('conMovimiento'), regla('agujero')] } },
    { type: 'object', minProperties: 1, not: { additionalProperties: { not: regla('conMasa') } },
      additionalProperties: { type: 'object', anyOf: [regla('conMasa'), regla('conMovimiento')], allOf: [regla('agujero')] } },
    { type: 'string' }
  ]
};

const esquema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Objeto de Alondra',
  description: 'Lo que recibe crear(). La unidad va en el nombre de cada campo. Generado por scripts/esquema.js.',
  type: 'object',
  required: ['tipo'],
  properties: {
    tipo: { enum: ['estrella', ...Object.keys(REQUISITOS)] },
    id: { type: ['string', 'null'], description: 'Fija los detalles al azar. Siempre texto: un identificador de Gaia no cabe en un número de JavaScript.' },
    subtipo: { type: ['string', 'null'] },
    datos: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(campos).map(([k, c]) => [k, c.valor === 'numero'
        ? { $ref: '#/$defs/numero', description: `${c.es} (${c.unidad}). Admite de ${menorDe(LIMITES.get(k))} a ${LIMITES.get(k).maximo}; fuera de ahí cuenta como si faltara.` }
        : { type: ['string', 'null'], description: c.es }]))
    },
    aspecto: { type: ['object', 'string', 'null'], description: 'Ajustes a mano. Pueden cambiar entre versiones.' },
    // Fuera de un sistema, la biblioteca ignora «cuerpos», sea lo que sea.
    cuerpos: { description: 'Solo en «sistema»: lista de cuerpos, objeto { id: cuerpo } o JSON en texto.' },
    relatividad: { type: 'boolean', description: 'Solo en «sistema»: con false, sin la corrección de la relatividad general.' }
  },
  allOf: [
    caso('estrella', [['teff_k'], ['radio_rsol', 'luminosidad_lsol']]),
    { if: { properties: { tipo: { const: 'estrella' } } }, then: { properties: { datos: { anyOf: [exige('logg_cgs', 'decimal'), exige('masa_msol')] } } } },
    ...Object.entries(REQUISITOS).filter(([tipo, g]) => g.length && tipo !== 'sistema').map(([tipo, g]) => caso(tipo, g)),
    // Un sistema lleva sus datos en los cuerpos: «datos» solo hace falta para el cinturón.
    { if: { required: ['tipo'], properties: { tipo: { const: 'sistema' } } }, then: { required: ['cuerpos'], properties: { cuerpos: CUERPOS } }, else: { if: { properties: { tipo: { enum: Object.keys(REQUISITOS).filter(k => !REQUISITOS[k].length) } } }, else: { required: ['datos'] } } },
    caso('nova', ORBITA, 'transferencia'),
    caso('fusion', [['masa_msol'], ['masa2_msol']], 'agujeros'),
    // Sin subtipo, una masa final positiva deduce «agujeros» y exige ambas masas.
    { if: { required: ['tipo', 'datos'], properties: { tipo: { const: 'fusion' }, subtipo: { type: 'null' }, datos: { type: 'object', ...exige('masa_final_msol') } } },
      then: reglaDatos([['masa_msol'], ['masa2_msol']]) },
    ...Object.entries(SUBTIPOS).map(([tipo, lista]) => ({
      if: { properties: { tipo: { const: tipo } } }, then: { properties: { subtipo: { enum: [...lista, null] } } }
    }))
  ],
  $defs: { numero, decimal, positivo, conMasa, conMovimiento, agujero }
};
const ruta = path.join(CARPETA, 'objeto.schema.json'), texto = JSON.stringify(esquema, null, 1) + '\n';
if (process.argv.includes('--comprobar')) {
  if (!fs.existsSync(ruta) || fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n') !== texto) throw new Error('objeto.schema.json no corresponde: ejecuta node scripts/esquema.js');
} else fs.writeFileSync(ruta, texto);
console.log(`Esquema: ${Object.keys(campos).length} campos.`);
