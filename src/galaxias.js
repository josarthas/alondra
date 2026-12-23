'use strict';
// Galaxias enteras, encuentros entre dos galaxias y estrellas deshechas por un agujero negro: un módulo por modelo.
const galaxia = require('./galaxia.js'), colision = require('./colision.js'), disrupcion = require('./disrupcion.js');
const MODELOS = { galaxia, colision, disrupcion };

// Como antes de separar los modelos: el ritmo de todo lo que no es un choque es el giro de una galaxia,
// y los números y avisos de lo que no es galaxia ni choque, los de una disrupción.
const ritmo = o => o.tipo === 'colision' ? colision.ritmo(o) : galaxia.ritmo(o);
const modelo = o => Object.hasOwn(MODELOS, o.tipo) ? MODELOS[o.tipo] : disrupcion;
const calcular = (o, poner) => modelo(o).calcular(o, poner);
const avisos = o => modelo(o).avisos(o);

module.exports = {
  galaxia: galaxia.galaxia, colision: colision.colision, disrupcion: disrupcion.disrupcion, forma: galaxia.forma, calcular, avisos, ritmo,
  POR_ESCALA: galaxia.POR_ESCALA, radioVisible: galaxia.radioVisible, curvaGiro: galaxia.curvaGiro, FORMAS: galaxia.FORMAS,
  halo: colision.halo, encuentro: colision.encuentro, medidasMarea: disrupcion.medidasMarea
};
