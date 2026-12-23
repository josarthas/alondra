'use strict';
// Lo común a todas las simulaciones: qué tipos hay, qué les falta, qué se dice de ellas y cómo se enseñan.
// Nada de esto toca el navegador. Cada simulación recibe un objeto con datos y avanza en sus propias unidades.
const { UNIDADES, RAD } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { notasDe, anotar } = require('./aspectos.js');
const { leerCuerpos, fundirCuerpos, masaDe, radioDe, faltanCuerpos } = require('./cuerpos.js');
const sistemas = require('./sistema.js'), cumulos = require('./cumulo.js'), galaxias = require('./galaxias.js');

const TIPOS = { sistema: sistemas.sistema, cumulo: cumulos.cumulo, galaxia: galaxias.galaxia, colision: galaxias.colision, disrupcion: galaxias.disrupcion };
const REQUISITOS = {
  sistema: [['cuerpos']], cumulo: [['masa_msol'], ['radio_pc']], galaxia: [['radio_kpc', 'escala_kpc'], ['rotacion_kms', 'masa_msol']],
  colision: [['masa_msol'], ['masa2_msol'], ['radio_kpc', 'escala_kpc'], ['pericentro_kpc', 'separacion_kpc']],
  disrupcion: [['masa_msol'], ['masa2_msol']]
};
const SUBTIPOS = { cumulo: cumulos.CLASES, galaxia: galaxias.FORMAS };
const esSimulado = o => Object.hasOwn(TIPOS, o?.tipo);

// El objeto con sus cuerpos leídos.
function completar(o) {
  if (o.tipo !== 'sistema') return o;
  // Un objeto ya leído trae anotado lo que perdieron sus cuerpos.
  const { impreciso, fuera } = notasDe(o), perdido = { impreciso, fuera: [...fuera] };
  return anotar({ ...o, cuerpos: leerCuerpos(o.cuerpos, perdido) }, perdido);
}
function faltan(o) {
  if (!esSimulado(o)) return ['tipo'];
  if (o.tipo === 'sistema') return faltanCuerpos(o.cuerpos);
  const separadas = o.tipo === 'colision' && positivo(o.datos.separacion_kpc);
  const falta = REQUISITOS[o.tipo].filter(g => !(separadas && g[0] === 'pericentro_kpc') && !g.some(k => positivo(o.datos[k]))).map(g => g[0]);
  // Con masas tan distintas, la energía que separa a una porción de gas de otra se pierde en el redondeo.
  if (o.tipo === 'disrupcion' && !falta.length && o.datos.masa_msol / o.datos.masa2_msol > 1e30) falta.push('masa2_msol');
  return falta;
}
const subtipo = o => o.tipo === 'cumulo' ? cumulos.clase(o) : o.tipo === 'galaxia' ? galaxias.forma(o) : null;

// Lo que se puede decir de la simulación antes de echarla a andar.
function calcular(o) {
  const d = o.datos, r = {}, poner = (k, v, prevalece = false) => { if (Number.isFinite(v) && (prevalece || !positivo(d[k]))) r[k] = v; };
  if (o.tipo === 'cumulo') cumulos.calcular(o, poner);
  else if (o.tipo !== 'sistema') galaxias.calcular(o, poner);
  return r;
}
function avisos(o) {
  if (o.tipo === 'sistema') return sistemas.avisos(o);
  if (o.tipo === 'cumulo') return cumulos.avisos(o);
  return galaxias.avisos(o);
}

// Ritmo con el que se ve: unidades de la simulación y segundos reales por cada segundo. null si cambia sobre la marcha.
function ritmo(o) {
  if (o.tipo === 'disrupcion') return null;
  if (o.tipo === 'sistema') return sistemas.ritmo(o);
  if (o.tipo === 'cumulo') return cumulos.ritmo(o);
  return galaxias.ritmo(o) * UNIDADES.galaxia.s;
}
const iniciar = o => TIPOS[o.tipo](o);
// Lo que se enseña de una simulación en marcha, en unidades dichas y sin dejar tocar lo de dentro.
function exponer(sim, extra = {}) {
  const { U } = sim;
  const orbitas = () => sim.orbitas ? sim.orbitas() : [];
  // Con defineProperties, no con «...»: el operador lee los getters una vez y los deja fijos.
  const vista = Object.defineProperties({}, Object.getOwnPropertyDescriptors(extra || {}));
  if (sim.U === UNIDADES.marea) Object.defineProperty(vista, 'regreso', { enumerable: true, get: () => sim.caido });
  return Object.freeze(Object.defineProperties(vista, Object.getOwnPropertyDescriptors({
    unidades: { longitud: U.longitud, tiempo: U.tiempo },
    get tiempo() { return sim.tiempo; },
    get limites() { return sim.limites ? [...sim.limites] : null; },
    get ritmo() { return sim.ritmo; },
    get eventos() { return sim.eventos.map(e => ({ ...e })); },
    // Velocidades en km/s. La órbita es la que seguiría si solo actuara lo que rodea.
    get cuerpos() {
      const r = orbitas();
      return sim.cuerpos.map((c, i) => ({
        id: c.id, nombre: c.nombre ?? null, tipo: c.tipo ?? null, masa_msol: c.masa, posicion: [...c.x], velocidad_kms: c.v ? c.v.map(v => v / U.kms) : null,
        orbita: r[i] ? { semieje: r[i].a, excentricidad: r[i].e, inclinacion_gr: r[i].i / RAD, periodo: r[i].periodo } : null
      }));
    },
    // Puntos de luz como x, y, z y brillo, seguidos. Es la lista viva: conviene leerla, no guardarla.
    get puntos() { return sim.puntos ? { cantidad: sim.puntos.n, datos: sim.puntos.x } : null; }
  })));
}
module.exports = {
  iniciar, completar, faltan, subtipo, fundirCuerpos, calcular, avisos, exponer, ritmo, compresion: sistemas.compresion, esSimulado,
  leerCuerpos, masaDe, radioDe, REQUISITOS, SUBTIPOS, TIPOS: Object.keys(TIPOS)
};
