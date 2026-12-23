'use strict';
// Los cuerpos de un sistema: cómo se leen de los datos, qué les falta y dónde empiezan.
const { UNIDADES, TAU, RAD, UA, RSOL, deElementos, Cuerpos } = require('./gravedad.js');
const { positivo, RS_SOL_KM } = require('./fisica.js');
const { normalizar, notasDe } = require('./aspectos.js');

const MTIERRA = 3.0034896e-6, MJUP = 9.545942e-4;         // en masas solares
const MAX_CUERPOS = 64;
const omitidos = new WeakMap();
const omitidosDe = lista => omitidos.get(lista);
function conOmitidos(lista, ids) {
  if (ids?.length) omitidos.set(lista, ids);
  return lista;
}
const primero = (d, opciones) => { for (const [k, f] of opciones) if (positivo(d[k])) return d[k] * f; return 0; };
const ESTADO = ['x_ua', 'y_ua', 'z_ua', 'vx_kms', 'vy_kms', 'vz_kms'];
const ORBITALES = ['semieje_ua', 'periodo_d', 'excentricidad', 'inclinacion_gr', 'nodo_gr', 'periastro_gr', 'anomalia_gr'];
const GRUPOS = [['masa_msol', 'masa_mjup', 'masa_mtierra'], ['radio_rsol', 'radio_rjup', 'radio_rtierra', 'radio_km'], ['semieje_ua', 'periodo_d']];
const textoDe = v => typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' || typeof v === 'bigint' ? String(v) : undefined;
const deJson = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };

// Acepta una lista, un objeto { id: datos } o cualquiera de los dos escrito como JSON.
// En «perdido» anota lo que no se pudo conservar, como en los demás datos.
function leerCuerpos(valor, perdido = { impreciso: false, fuera: [] }) {
  valor = deJson(valor);
  if (!valor || typeof valor !== 'object') return [];
  const filas = Array.isArray(valor) ? valor : Object.entries(valor).map(([id, v]) => v && typeof v === 'object' ? { ...v, id } : null);
  const vistos = new Set(), lista = [];
  const ids = [];
  for (const fila of filas) {
    if (!fila || typeof fila !== 'object') continue;
    if (lista.length === MAX_CUERPOS) {
      const datos = fila.datos, id = datos && typeof datos === 'object' && Object.hasOwn(datos, 'id') ? datos.id : fila.id;
      ids.push(textoDe(id) ?? `c${MAX_CUERPOS + ids.length + 1}`);
      continue;
    }
    const plana = { ...fila, ...(fila.datos && typeof fila.datos === 'object' ? fila.datos : null) };
    const leida = normalizar({ datos: plana }), c = leida.datos, { impreciso, fuera } = notasDe(leida);
    for (const k of ['id', 'nombre', 'tipo', 'alrededor']) delete c[k];
    let id = textoDe(plana.id) ?? `c${lista.length + 1}`;
    while (vistos.has(id)) id += '_';
    vistos.add(id);
    perdido.impreciso ||= impreciso;
    perdido.fuera.push(...fuera.map(k => `cuerpos.${id}.${k}`));
    const nombre = plana.nombre && typeof plana.nombre === 'object' ? plana.nombre : textoDe(plana.nombre);
    const tipo = textoDe(plana.tipo), alrededor = textoDe(plana.alrededor);
    lista.push({ ...c, id, ...(nombre && { nombre }), ...(tipo && { tipo }), ...(alrededor && { alrededor }) });
  }
  return conOmitidos(lista, ids.length ? ids : omitidosDe(valor));
}
const masaDe = c => primero(c, [['masa_msol', 1], ['masa_mjup', MJUP], ['masa_mtierra', MTIERRA]]);
const esAgujero = c => c.tipo === 'agujero';
const radioDe = c => esAgujero(c) ? RS_SOL_KM * masaDe(c) / UA
  : primero(c, [['radio_rsol', RSOL / UA], ['radio_rjup', 69911 / UA], ['radio_rtierra', 6371.0084 / UA], ['radio_km', 1 / UA]]);
const conOrbita = c => positivo(c.semieje_ua) || positivo(c.periodo_d);
const conEstado = c => ESTADO.some(k => Number.isFinite(c[k]));
// Los ids que nombra «alrededor»: «sol», o «a+b» para el centro de masas de varios. Dentro de una simulación puede ser
// ya una lista de ids, cuando uno fue absorbido por otro: así un id con «+» no se confunde con varios.
const nombrados = alrededor => Array.isArray(alrededor) ? alrededor : [...new Set(alrededor.split('+').map(s => s.trim()))];
// «alrededor» con otros ids. Si ninguno cambia, tal como estaba.
function cambiarIds(alrededor, otro) {
  const ids = nombrados(alrededor), nuevos = ids.map(otro);
  return nuevos.every((id, i) => id === ids[i]) ? alrededor : [...new Set(nuevos)];
}
// A quién rodea, en índices. Sin decirlo, al primer cuerpo.
const centroDe = (c, lista) => (c.alrededor ? nombrados(c.alrededor) : [lista[0].id]).map(id => lista.findIndex(o => o.id === id));
// En qué orden se colocan: nadie antes que aquello que rodea.
function ordenar(lista) {
  const orden = [], puestos = new Set();
  for (let avance = true; avance;) {
    avance = false;
    lista.forEach((c, i) => {
      if (puestos.has(i) || (i && conOrbita(c) && !centroDe(c, lista).every(j => puestos.has(j)))) return;
      puestos.add(i);
      orden.push(i);
      avance = true;
    });
  }
  return orden;
}
// Posición y velocidad de un cuerpo según sus datos, con los que ya están puestos en «s».
function situar(s, c, i, indices) {
  const U = UNIDADES.sistema;
  if (i && conOrbita(c)) {
    const centro = s.centro(indices.length ? indices : [0]), mu = U.G * (centro.masa + masaDe(c)), q = deElementos(mu, orbitaDe(c, mu, i));
    return [q.x.map((p, k) => p + centro.x[k]), q.v.map((p, k) => p + centro.v[k])];
  }
  return [ESTADO.slice(0, 3).map(k => c[k] || 0), ESTADO.slice(3).map(k => (c[k] || 0) * U.kms)];
}
// Pone en «s» los cuerpos de la lista, cada uno después de aquello que rodea. Devuelve el orden.
function poblar(s, cuerpos) {
  const orden = ordenar(cuerpos), sitio = new Map();
  for (const i of orden) {
    const c = cuerpos[i], [x, v] = situar(s, c, i, i && conOrbita(c) ? centroDe(c, cuerpos).map(j => sitio.get(j)) : []);
    sitio.set(i, s.n);
    s.poner(masaDe(c), radioDe(c), x, v);
  }
  return orden;
}
// Parejas de «s», por índice, que ocupan el mismo punto: entre ellas la fuerza no está definida.
function encimados(s) {
  const parejas = [];
  // Iguales salvo el redondeo: una billonésima del tamaño del sistema, o unas pocas cifras de lo lejos que esté del origen.
  let tamano = 0;
  for (let k = 0; k < s.n; k++) tamano = Math.max(tamano, Math.hypot(...s.x(k).map((p, q) => p - s.x(0)[q])));
  // Eje por eje: lo lejos que esté del origen en un eje no cambia lo que se distingue en otro.
  const igual = (p, q) => Math.abs(p - q) <= Math.max(1e-12 * tamano, 16 * Number.EPSILON * Math.max(Math.abs(p), Math.abs(q)), 1e-300);
  for (let k = 1; k < s.n; k++) {
    const x = s.x(k);
    for (let j = 0; j < k; j++) {
      if (s.x(j).every((p, q) => igual(p, x[q]))) parejas.push([j, k]);
    }
  }
  return parejas;
}
// Dos cuerpos que, ya resueltas sus órbitas, empiezan en el mismo punto: se pide otro dato al que llega después.
function coinciden(lista) {
  const U = UNIDADES.sistema, s = new Cuerpos(U.G, U.c, { relatividad: false }), orden = poblar(s, lista);
  // Un aviso por cuerpo, aunque coincida con varios.
  return [...new Set(encimados(s).map(([j, k]) => {
    const i = Math.max(orden[j], orden[k]), c = lista[i];
    return `cuerpos.${c.id}.${i && conOrbita(c) ? 'anomalia_gr' : 'x_ua'}`;
  }))];
}
function faltanCuerpos(lista) {
  if (!lista.length) return ['cuerpos'];
  const falta = [], orden = ordenar(lista);
  lista.forEach((c, i) => {
    const pedir = k => falta.push(`cuerpos.${c.id}.${k}`);
    if (!masaDe(c) && (!i || esAgujero(c))) pedir('masa_msol');
    if (i && !conOrbita(c) && !conEstado(c)) pedir('semieje_ua');
    else if (!orden.includes(i)) pedir('alrededor');
    if (c.excentricidad >= 1 || c.excentricidad < 0) pedir('excentricidad');
    // Lo que rodea tiene que tener masa: si no, no hay órbita.
    if (i && conOrbita(c) && orden.includes(i) && !centroDe(c, lista).some(j => masaDe(lista[j]))) pedir('alrededor');
    // Dos cuerpos con la misma órbita alrededor del mismo centro empiezan en el mismo punto.
    // El centro, con el implícito escrito, y el semieje, también si se dio el periodo (depende de las masas).
    const huella = o => {
      if (!conOrbita(o) || !Number.isFinite(o.anomalia_gr)) return null;
      const centro = centroDe(o, lista), mu = UNIDADES.sistema.G * (centro.reduce((t, j) => t + (j >= 0 ? masaDe(lista[j]) : 0), 0) + masaDe(o));
      return [[...new Set(centro)].sort((a, b) => a - b).join('+'), orbitaDe(o, mu, 0).a, ...ORBITALES.slice(2).map(k => o[k] || 0)].join('|');
    };
    if (i && huella(c) && lista.some((o, j) => j && j < i && huella(o) === huella(c))) pedir('anomalia_gr');
    // Dos cuerpos en el mismo punto no tienen fuerza definida.
    const mismoPunto = o => ESTADO.slice(0, 3).every(k => (o[k] || 0) === (c[k] || 0));
    if (i && !conOrbita(c) && conEstado(c) && lista.some((o, j) => j < i && !(j && conOrbita(o)) && mismoPunto(o))) pedir('x_ua');
  });
  // Lo mismo, mezclando órbitas y posiciones: se comprueba dónde quedan de verdad.
  return falta.length ? falta : coinciden(lista);
}
const orbitaDe = (c, mu, i) => ({
  a: positivo(c.semieje_ua) ? c.semieje_ua : Math.cbrt(mu * (c.periodo_d / TAU) ** 2),
  e: c.excentricidad || 0, i: (c.inclinacion_gr || 0) * RAD, nodo: (c.nodo_gr || 0) * RAD, periastro: (c.periastro_gr || 0) * RAD,
  media: (Number.isFinite(c.anomalia_gr) ? c.anomalia_gr : 137.508 * i) * RAD
});

// Cambios sobre los cuerpos: { jupiter: { masa_msol: 0.01 } } con null para quitar uno, o una lista entera nueva.
// Los que quedan igual conservan su objeto, para saber después cuáles cambiaron.
const iguales = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(q => a[q] === b[q]); };
// «perdido» trae lo que se anotó al leer la lista y sale con lo que vale para la nueva.
function fundirCuerpos(lista, cambios, perdido = { impreciso: false, fuera: [] }) {
  cambios = deJson(cambios);
  if (!cambios || typeof cambios !== 'object') return lista;
  if (Array.isArray(cambios)) perdido.fuera = perdido.fuera.filter(k => !k.startsWith('cuerpos.'));
  const r = new Map(lista.map(c => [c.id, c]));
  if (Array.isArray(cambios)) {
    const leidos = leerCuerpos(cambios, perdido);
    return conOmitidos(leidos.map(c => r.has(c.id) && iguales(r.get(c.id), c) ? r.get(c.id) : c), omitidosDe(leidos));
  }
  // Se recuerdan los ids para actualizar el aviso cuando se retiren o logren entrar.
  const anteriores = omitidosDe(lista) || [], pendientes = new Set(anteriores), nuevos = [];
  for (const [id, cambio] of Object.entries(cambios)) {
    if (cambio === null) {
      perdido.fuera = perdido.fuera.filter(k => !k.startsWith(`cuerpos.${id}.`));
      r.delete(id);
      pendientes.delete(id);
      continue;
    }
    if (typeof cambio !== 'object') continue;
    if (!r.has(id)) {
      if (r.size === MAX_CUERPOS) {
        if (!pendientes.has(id)) nuevos.push(id);
        continue;
      }
      pendientes.delete(id);
    }
    const viejo = r.get(id) || { id }, ahora = { impreciso: false, fuera: [] };
    const plana = { ...cambio, ...(cambio.datos && typeof cambio.datos === 'object' ? cambio.datos : null), id };
    const [nuevo] = leerCuerpos([{ datos: plana }], ahora), junto = { ...viejo, ...nuevo };
    const rechazados = ahora.fuera.map(k => k.slice(`cuerpos.${id}.`.length)), llega = k => Object.hasOwn(nuevo, k) || rechazados.includes(k);
    // Una unidad nueva reemplaza a la anterior: no pueden quedar dos masas distintas.
    for (const grupo of GRUPOS) if (grupo.some(llega)) for (const k of grupo) if (!llega(k)) delete junto[k];
    // null quita un dato, y uno fuera de rango también.
    const quitados = [...Object.keys(plana).filter(k => plana[k] === null), ...rechazados];
    for (const k of quitados) delete junto[k];
    const vistos = [...Object.keys(nuevo), ...quitados].map(k => `cuerpos.${id}.${k}`);
    perdido.fuera = [...perdido.fuera.filter(k => !vistos.includes(k)), ...ahora.fuera];
    perdido.impreciso ||= ahora.impreciso;
    r.set(id, iguales(viejo, junto) ? viejo : junto);
  }
  return conOmitidos([...r.values()], [...anteriores.filter(id => pendientes.has(id)), ...nuevos]);
}

module.exports = {
  MAX_CUERPOS, ESTADO, ORBITALES, primero, leerCuerpos, fundirCuerpos, masaDe, radioDe, conOrbita, centroDe, cambiarIds, ordenar, encimados, situar, poblar,
  faltanCuerpos, orbitaDe, omitidosDe, conOmitidos
};
