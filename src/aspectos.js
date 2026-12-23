'use strict';
// Aspecto de cada objeto a partir de su tipo y sus datos: basta una fila de la base para dibujarlo.
// Los ajustes opcionales vienen en la propia fila (campo «aspecto»). Aquí no hay nombres de objetos.
// Lo que los datos no dicen se anota en «supuestos», para que la ficha lo cuente.
const { positivo, T_SOL, INERCIA, lobulo, dibujables, orbita, acercamiento, contacto, achatamiento } = require('./fisica.js');
const { admite } = require('./limites.js');
const { acotar, mezclar } = require('./puntos.js');

const LED = 3.2e4;            // L☉ por M☉: luminosidad de Eddington

// Número estable entre 0 y 1 para variar lo ilustrativo sin que cambie entre visitas.
function azar(id, n) {
  let h = 2166136261 ^ n;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const IDENTIFICADOR = /^(?:id|.*_id|gaia.*|hip|hd|tic|tyc|tmass|kic|designacion|id_.*)$/i;
const UNIDAD = /_(?:k|msol|mjup|rsol|rjup|lsol|s|d|anios|kms|km|cm|g|cgs|ua|pc|kpc|ma|gr|mtierra|rtierra|mas|uas|arcmin|hz|erg|erg_s|pct)$/i;
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const ENTERO_LARGO = /^[+-]?\d{16,}$/;
// Lo que se perdió al leer cada objeto: si su id llegó sin precisión y qué datos estaban fuera de rango.
const NADA = { impreciso: false, fuera: [] }, notas = new WeakMap();
const notasDe = o => notas.get(o) || NADA;
function anotar(o, { impreciso, fuera }) {
  if (impreciso || fuera.length) notas.set(o, { impreciso, fuera });
  else notas.delete(o);
  return o;
}
// Un número, o un texto con uno, que ningún astro puede tener.
const fueraDeRango = (clave, valor) => (typeof valor === 'number' || typeof valor === 'bigint' || (typeof valor === 'string' && DECIMAL.test(valor.trim())))
  && Number.isFinite(Number(valor)) && !admite(clave, Number(valor));

function normalizar(objeto) {
  const o = objeto && typeof objeto === 'object' ? objeto : {};
  let idImpreciso = notasDe(o).impreciso;
  function idEnTexto(valor) {
    if (typeof valor === 'string') return valor.trim() ? valor : undefined;
    if (typeof valor === 'bigint') return String(valor);
    if (!Number.isFinite(valor)) return undefined;
    if (Number.isInteger(valor) && !Number.isSafeInteger(valor)) idImpreciso = true;
    return String(valor);
  }

  const entradas = [];
  const datos = o.datos && typeof o.datos === 'object' ? o.datos : {};
  const fuera = new Set(notasDe(o).fuera);
  for (const [clave, valor] of Object.entries(datos)) {
    if (fueraDeRango(clave, valor)) {
      fuera.add(clave);
      continue;
    }
    if (IDENTIFICADOR.test(clave)) {
      const id = idEnTexto(valor);
      if (id !== undefined) entradas.push([clave, id]);
    } else if (typeof valor === 'bigint') {
      // Un entero exacto: con unidad es una cantidad; sin ella, podría ser un identificador.
      if (!UNIDAD.test(clave)) entradas.push([clave, String(valor)]);
      else if (Number.isFinite(Number(valor))) entradas.push([clave, Number(valor)]);
    } else if (Number.isFinite(valor)) {
      entradas.push([clave, valor]);
    } else if (typeof valor === 'string') {
      const texto = valor.trim();
      if (!texto) continue;
      if (clave === 'clase') {
        entradas.push([clave, valor]);
      } else if (DECIMAL.test(texto)) {
        const numero = Number(texto);
        if (!UNIDAD.test(clave) && ENTERO_LARGO.test(texto) &&
            (!Number.isFinite(numero) || BigInt(numero) !== BigInt(texto))) {
          entradas.push([clave, valor]);
        } else if (Number.isFinite(numero)) {
          entradas.push([clave, numero]);
        }
      }
    }
  }
  const r = { ...o, datos: Object.fromEntries(entradas), fuentes: o.fuentes || {} };
  if (Object.hasOwn(o, 'id')) {
    const id = idEnTexto(o.id);
    if (id === undefined) delete r.id;
    else r.id = id;
  }
  if (typeof o.aspecto === 'string') {
    try { r.aspecto = JSON.parse(o.aspecto); } catch { delete r.aspecto; }
  }
  return anotar(r, { impreciso: idImpreciso, fuera: [...fuera] });
}

// Copia del objeto con los datos que llegan encima de los suyos. null quita un dato, y uno fuera de rango también;
// lo que no se entiende se ignora.
function fundir(o, cambios) {
  const nuevos = normalizar({ datos: cambios }), datos = { ...o.datos, ...nuevos.datos };
  const [antes, ahora] = [notasDe(o), notasDe(nuevos)];
  for (const [k, v] of Object.entries(cambios)) if (v === null || ahora.fuera.includes(k)) delete datos[k];
  const siguen = antes.fuera.filter(k => !Object.hasOwn(datos, k) && cambios[k] !== null && !ahora.fuera.includes(k));
  return anotar({ ...o, datos }, { impreciso: antes.impreciso || ahora.impreciso, fuera: [...siguen, ...ahora.fuera] });
}
// Estado intermedio entre dos juegos de datos, de 0 a 1. Las cantidades positivas cambian en proporción.
function intermedio(a, b, t) {
  const datos = { ...b.datos };
  for (const [k, v] of Object.entries(datos)) {
    const u = a.datos[k];
    if (typeof v !== 'number' || typeof u !== 'number' || u === v) continue;
    datos[k] = u > 0 && v > 0 && k !== 'logg_cgs' ? u * (v / u) ** t : u + (v - u) * t;
  }
  // Si una fila trae el periodo y la otra la separación, se pasa de una órbita a la otra por su tamaño.
  if (positivo(a.datos.periodo_orbital_d) !== positivo(datos.periodo_orbital_d)) {
    const [una, otra] = [orbita(a.datos), orbita(b.datos)];
    if (una && otra) {
      delete datos.periodo_orbital_d;
      datos.separacion_rsol = una.separacion_rsol * (otra.separacion_rsol / una.separacion_rsol) ** t;
    }
  }
  return { ...b, datos };
}

// Datos sin los que no se dibuja cada tipo. Dentro de cada grupo basta uno.
const ORBITA = [['masa_msol'], ['masa2_msol'], ['periodo_orbital_d', 'separacion_rsol']];
const REQUISITOS = {
  pulsar: [['periodo_s', 'frecuencia_hz']], magnetar: [['periodo_s', 'frecuencia_hz']],
  agujero: [['masa_msol']], cuasar: [['masa_msol']], enana: [['teff_k']], marron: [['teff_k', 'teff_min_k']],
  joven: [['disco_ua']], pulsante: [['periodo_pulso_d']], doble: ORBITA,
  nova: [], supernova: [], extrema: [], planetaria: [], fusion: []
};
const SUBTIPOS = {
  doble: ['separada', 'transferencia', 'contacto'], nova: ['transferencia', 'capa'],
  supernova: ['explosion', 'anillos', 'resto'], extrema: ['achatada', 'capa', 'lobulos', 'espiral'],
  planetaria: ['anillo', 'lobulos'], agujero: ['activo', 'inactivo'],
  fusion: ['agujeros', 'neutrones', 'estrellas', 'estallido']
};
function faltan(o) {
  const grupos = o && Object.hasOwn(REQUISITOS, o.tipo) ? REQUISITOS[o.tipo] : null;
  if (!grupos) return ['tipo'];
  const d = o.datos || {};
  const sin = lista => lista.filter(g => !g.some(k => positivo(d[k]))).map(g => g[0]);
  const falta = sin(grupos);
  if (o.tipo === 'fusion' && subtipo(o) === 'agujeros') for (const k of ['masa_msol', 'masa2_msol']) if (!positivo(d[k])) falta.push(k);
  // Un aspecto a mano puede pedir el dibujo de una pareja en un tipo que no exige sus datos.
  const pareja = o.tipo === 'doble' || (o.aspecto && o.aspecto.motor === 'binaria') || (o.tipo === 'nova' && subtipo(o) === 'transferencia');
  if (pareja && o.tipo !== 'doble') falta.push(...sin(ORBITA));
  // Cifras tan grandes o pequeñas que la órbita no se puede calcular.
  if (pareja && !falta.length && !orbita(d)) falta.push('periodo_orbital_d');
  return falta;
}

// Desde aquí se considera que una estrella llena su lóbulo: deja margen al error de las mediciones.
const LLENA = 0.95;
const giroRapido = d => achatamiento(d.masa_msol, d.radio_rsol, d.velocidad_giro_kms) || 0;

// La base puede dar el subtipo. Si no, se deduce de los datos que trae.
function subtipo(o) {
  const d = o.datos || {}, validos = SUBTIPOS[o.tipo];
  if (!validos) return null;
  if (validos.includes(o.subtipo)) return o.subtipo;
  switch (o.tipo) {
    case 'doble': {
      const r = orbita(d) || {}, llena1 = r.llenado > LLENA, llena2 = r.llenado2 > LLENA;
      return llena1 && llena2 ? 'contacto' : llena1 || llena2 ? 'transferencia' : 'separada';
    }
    case 'nova': return orbita(d) ? 'transferencia' : 'capa';
    case 'supernova': return positivo(d.anillo_cm) ? 'anillos' : positivo(d.radio_previo_rsol) || positivo(d.pico_erg_s) ? 'explosion' : 'resto';
    case 'extrema': return d.achatamiento > 1 || giroRapido(d) > 1 ? 'achatada' : 'capa';
    case 'planetaria': return 'anillo';
    case 'agujero': return ['luminosidad_lsol', 'pico_erg_s', 'anillo_uas', 'espin_min'].some(k => positivo(d[k])) ? 'activo' : 'inactivo';
    default: // fusion
      if (positivo(d.masa_final_msol)) return 'agujeros';
      if (positivo(d.energia_min_erg)) return 'estallido';
      if (positivo(d.masa_total_msol) ? d.masa_total_msol < 4 : positivo(d.masa_msol) && positivo(d.masa2_msol) && d.masa_msol < 3 && d.masa2_msol < 3 && positivo(d.velocidad_kms) && d.velocidad_kms > 20000) return 'neutrones';
      return d.masa_msol > 5 && d.masa2_msol > 5 && positivo(d.corrimiento) ? 'agujeros' : 'estrellas';
  }
}

// Tono de una enana marrón según su temperatura. Los colores son ilustrativos.
const MARRONES = [[250, [0.40, 0.30, 0.42]], [700, [0.62, 0.28, 0.34]], [1300, [1, 0.42, 0.16]], [2400, [1, 0.56, 0.26]]];
function marron(t) {
  let i = 1;
  while (i < MARRONES.length - 1 && t > MARRONES[i][0]) i++;
  const [[t0, a], [t1, b]] = [MARRONES[i - 1], MARRONES[i]];
  return mezclar(a, b, acotar((t - t0) / (t1 - t0), 0, 1));
}

// Ordena los radios de una pulsante cuando vienen ambos; si falta uno, conserva el comportamiento actual.
function radiosPulso(d) {
  if (!d || !positivo(d.radio_max_rsol) || !positivo(d.radio_min_rsol)) return null;
  return d.radio_min_rsol <= d.radio_max_rsol
    ? [d.radio_min_rsol, d.radio_max_rsol]
    : [d.radio_max_rsol, d.radio_min_rsol];
}

const FABRICAS = {
  enana(o, d, di) {
    const campo = Math.max(d.campo_g || 0, d.campo_max_g || 0);
    const lineas = campo > 1e5 ? acotar((Math.log10(campo) - 5) / 3.6, 0.15, 1.2) : 0;
    const r = { a: [0.7, 0.8, 1], b: [0.3, 0.5, 1], rugosidad: d.teff_k < 12000 ? 0.18 : 0.12, lineas, eje: lineas ? 0.2 + 0.6 * azar(o.id, 1) : 0.1, distancia: lineas ? 8.5 : 5.4, alto: 0.18 };
    if (lineas) di('campo-inclinado');
    if (positivo(d.planeta_radios)) Object.assign(r, { b: [0.62, 0.36, 0.2], planeta: 20, orbita: 14, inicio: 1.6, distancia: 60, alto: 0.366 });
    return r;
  },
  pulsar(o, d, di) {
    const p = positivo(d.periodo_s) ? d.periodo_s : 1 / d.frecuencia_hz;
    const pp = positivo(d.periodo_derivada) ? d.periodo_derivada : d.frecuencia_derivada < 0 ? -d.frecuencia_derivada * p * p : 0;
    // Cuanta más energía pierde al frenarse, más se nota la nube que lo rodea.
    // Potencia que pierde al frenarse: 4π² I Ṗ / P³.
    const potencia = pp ? 4 * INERCIA * Math.PI ** 2 * pp / p ** 3 : 0;
    const nebulosa = potencia > 1e36 ? acotar(0.1 + 0.3 * (Math.log10(potencia) - 36), 0, 1) : 0;
    const joven = acotar((Math.log10(potencia || 1e31) - 31) / 7, 0, 1);
    di('haces');
    if (!pp) di('sin-frenado');
    return { a: mezclar([1, 0.86, 0.66], [0.62, 0.82, 1], joven), b: mezclar([0.95, 0.5, 0.25], [0.2, 0.42, 1], joven), haces: 0.95, lineas: 0.8 - 0.45 * nebulosa, nebulosa, eje: 0.35 + 0.6 * azar(o.id, 1) };
  },
  magnetar(o, d, di) {
    const fuerte = positivo(d.campo_g) ? acotar((Math.log10(d.campo_g) - 13.5) / 2, 0, 1) : 0.5;
    const t = azar(o.id, 2);
    di('magnetar');
    return { a: mezclar([1, 0.5, 0.72], [0.5, 0.95, 0.9], t), b: mezclar([0.55, 0.16, 0.95], [0.12, 0.4, 0.95], t), haces: 0.25, lineas: 1.2 + 0.35 * fuerte, grietas: 1 + 0.6 * fuerte, torsion: 0.5 + 0.6 * fuerte, rafagas: 10 - 3 * fuerte, eje: 0.4 + 0.4 * azar(o.id, 1) };
  },
  // El disco empieza en la última órbita estable de un agujero sin rotación: 3 veces el radio del horizonte.
  agujero(o, d, di) {
    const estelar = d.masa_msol < 1000;
    if (subtipo(o) === 'inactivo') {
      di('sin-disco');
      return { a: [1, 0.86, 0.66], b: [1, 0.7, 0.4], companera: positivo(d.periodo_orbital_d) ? 0.05 : 0, distancia: 15, alto: 0.06 };
    }
    const tasa = positivo(d.luminosidad_lsol) ? acotar((Math.log10(d.luminosidad_lsol / (LED * d.masa_msol)) + 4) / 4, 0, 1) : 0.4;
    di('disco');
    return { a: estelar ? [0.75, 0.87, 1] : [1, 0.76, 0.42], b: estelar ? [0.35, 0.5, 1] : [1, 0.3, 0.06], disco: [3, 8 + 2 * tasa, 2.2 + 2 * tasa, 0.4 + 0.5 * tasa], resplandor: 0.4 + 0.4 * tasa, distancia: 17, alto: 0.2 + 0.35 * azar(o.id, 1) };
  },
  cuasar(o, d, di) {
    const tasa = positivo(d.luminosidad_lsol) ? acotar((Math.log10(d.luminosidad_lsol / (LED * d.masa_msol)) + 2) / 2, 0, 1) : 0.8;
    di('cuasar');
    return { a: [1, 0.87, 0.7], b: [1, 0.4, 0.16], disco: [3, 13, 4 + 2.5 * tasa, 0.9], viento: 0.4, resplandor: 0.8 + 0.6 * tasa, distancia: 25, alto: 0.2 + 0.25 * azar(o.id, 1) };
  },
  supernova(o, d, di) {
    const s = subtipo(o);
    di('gas');
    if (s === 'explosion') return { modo: 2, a: [1, 0.5, 0.14], b: [0.85, 0.1, 0.05], c: [1, 0.86, 0.62], ciclo: 16, inicio: 6.5, distancia: 4.1, alto: 0.2 };
    if (s === 'anillos') return { modo: 1, a: [1, 0.72, 0.5], b: [1, 0.3, 0.26], c: [0.5, 0.3, 1], punto: 0, distancia: 7.2, alto: 0.72 };
    const v = d.velocidad_kms || d.velocidad_max_kms || 2500, rapida = acotar((v - 1000) / 4000, 0, 1), t = azar(o.id, 1);
    return /^Ia/.test(d.clase || '')
      ? { modo: 0, a: [1, 0.22, 0.1], b: [1, 0.8, 0.3], c: [0.2, 0.45, 1], forma: [8, 0.6 + 1.8 * rapida, 0, 0], gas: [0.7, 5.5 + 2 * t, 8, 0.3], distancia: 2.9, alto: 0.2 }
      : { modo: 0, a: [1, 0.40, 0.16], b: [0.66, 0.86, 0.72], c: [0.22, 0.42, 1], forma: [34, 0.4 + 1.2 * rapida, 0, 0], gas: [0.70 + 0.06 * t, 8 + 2 * t, 9, 0.6], distancia: 2.9, alto: 0.2 };
  },
  marron(o, d, di) {
    const t = d.teff_k || (positivo(d.teff_max_k) ? (d.teff_min_k + d.teff_max_k) / 2 : d.teff_min_k), a = marron(t);
    di('nubes');
    return { motor: 'cuerpo', modo: 0, a, b: a.map((c, i) => c * [0.4, 0.3, 0.5][i]), c: a, forma: [1.03, 10 + 12 * azar(o.id, 1), acotar(0.35 + 0.0007 * t, 0.5, 1.4), acotar(t / 13000, 0.03, 0.15)], distancia: 5.4, alto: 0.18 };
  },
  pulsante(o, d, di) {
    const par = radiosPulso(d);
    const radio = (par ? par[1] : d.radio_max_rsol) || d.radio_rsol || 0, gigante = radio ? acotar((Math.log10(radio) - 1.7) / 0.8, 0, 1) : 0.3;
    const min = positivo(d.teff_min_k), max = positivo(d.teff_max_k);
    const t = d.teff_k || (min === max ? 0 : max ? d.teff_max_k / 1.06 : d.teff_min_k / 0.88);
    if (!t && !min && !max) di('sin-temperatura');
    if (!par) di('pulso');
    return { motor: 'cuerpo', modo: 1, a: [1, 0.88, 0.62], b: [1, 0.6, 0.28], c: [1, 0.9, 0.7], teffA: t * 1.06, teffB: t * 0.88, forma: [1, 6.5 - 4.3 * gigante, 0.8 + 0.45 * gigante, 0.5 - 0.08 * gigante], pulso: 0.06, brillo: 0.22 + 0.2 * gigante, vuelta: acotar(8 * (d.periodo_pulso_d / 10) ** 0.2, 3, 20), distancia: 6.2, alto: 0.15 };
  },
  extrema(o, d, di) {
    const s = subtipo(o), t = d.teff_k || 0;
    if (s === 'achatada') {
      const razon = d.achatamiento > 1 ? d.achatamiento : giroRapido(d);
      di(razon === d.achatamiento ? null : razon ? 'achatamiento-calculado' : 'achatamiento');
      if (!t) di('sin-temperatura');
      return { motor: 'cuerpo', modo: 2, a: [0.72, 0.84, 1], b: [0.60, 0.72, 1], c: [0.62, 0.30, 0.42], forma: [acotar(razon || 1.2, 1, 1.5), 0, 0, 0.5], distancia: 6.6, alto: 0.22 };
    }
    di('nube');
    if (s === 'lobulos') return { motor: 'gas', modo: 2, a: [1, 0.78, 0.52], b: [0.62, 0.22, 0.14], c: [0.95, 0.72, 0.75], forma: [0, 0, 0, 0], gas: [5.5, 2.4, 3.4, 0], punto: 2, distancia: 4.1, alto: 0.42 };
    if (s === 'espiral') return { motor: 'gas', modo: 4, a: [1, 0.78, 0.42], b: [0.88, 0.22, 0.06], c: [1, 0.92, 0.82], forma: [4.2, 0, 0, 0], gas: [0, 0, 3.4, 0], punto: 1.2, distancia: 4.4, alto: 1.1 };
    return { motor: 'gas', modo: 3, a: [1, 0.52, 0.24], b: [0.55, 0.12, 0.16], c: [0.86, 0.92, 1], forma: [0.3 + 0.15 * azar(o.id, 1), 0.1, 5, 2], gas: [8 + 5 * azar(o.id, 2), 4.5, 1, 0], punto: 1.6, distancia: 4, alto: 0.2 };
  },
  nova(o, d, di) {
    if (subtipo(o) === 'transferencia') return { ...dos(o, d, di), nova: true, inicio: 2 };
    di('nube');
    return { motor: 'gas', modo: 3, a: [1, 0.45, 0.35], b: [0.75, 0.16, 0.14], c: [1, 0.86, 0.66], forma: [0.72, 0.085, 9, 0.9], gas: [6.5 + 2 * azar(o.id, 1), 6, 1, 0], punto: 0.8, distancia: 4, alto: 0.2 };
  },
  doble: dos,
  planetaria(o, d, di) {
    di('nebulosa');
    if (subtipo(o) === 'lobulos') return { motor: 'gas', modo: 2, a: [1, 0.80, 0.52], b: [0.95, 0.25, 0.16], c: [0.6, 0.75, 1], forma: [1, 0, 0, 0], gas: [5, 2.6, 2.2, 0], punto: 0.4, distancia: 4.2, alto: 0.2 };
    // Cuanto más caliente la estrella, más azul verdoso brilla el gas del centro.
    const t = d.teff_k || d.teff_minima_k || 60000, calor = acotar((t - 40000) / 80000, 0, 1);
    return { motor: 'gas', modo: 1, a: mezclar([1, 0.5, 0.25], [0.5, 0.86, 0.42], calor), b: [1, 0.26, 0.13], c: mezclar([0.5, 0.35, 0.3], [0.06, 0.38, 0.78], calor), forma: [0.75 + 0.35 * azar(o.id, 1), 0.9, 1, 0], gas: [5 + 2 * azar(o.id, 2), 3.4, 0.8, 0.2], punto: 0.5, distancia: 4.4, alto: 1.1 };
  },
  joven(o, d, di) {
    di('anillos');
    const r = 0.2 + 0.15 * azar(o.id, 1);
    return { motor: 'gas', modo: 0, a: [1, 0.63, 0.26], b: [0.78, 0.2, 0.05], c: [1, 0.84, 0.6], forma: [0.5, 0.02, 0.5, 0.04], gas: [0, 0, 4.8, 0], huecos: [0, r, r + 0.35, 0], punto: 0.9, distancia: 4, alto: 0.6 + 0.5 * azar(o.id, 2) };
  },
  fusion(o, d, di) {
    const s = subtipo(o);
    if (s === 'agujeros') {
      di('onda');
      if (!positivo(d.masa_final_msol)) di('masa-final');
      // Con más masa caben menos vueltas en la parte de la señal que se oye.
      const total = (d.masa_msol + d.masa2_msol) * (1 + (d.corrimiento || 0));
      return { motor: 'fusion', modo: 1, a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], horizonte: 0.18, separacion: 1.35, vueltas: acotar(Math.round(5 * (71 / total) ** 0.4), 3, 8), onda: {}, inicio: 2, distancia: 5, alto: 0.35 };
    }
    di('fusion');
    if (s === 'neutrones') return { motor: 'fusion', modo: 0, a: [0.75, 0.86, 1], b: [0.95, 0.17, 0.07], c: [0.35, 0.60, 1], radios: [0.11, 0.10], separacion: 0.95, vueltas: 7, forma: [2.6, 0.9, 1.05, 1], gas: [1, 0.8, 0.5, 0.05], onda: { tono: 1, real: true }, inicio: 2, distancia: 5, alto: 0.4 };
    if (s === 'estallido') return { motor: 'fusion', modo: 3, a: [0.70, 0.82, 1], b: [1, 0.48, 0.2], c: [0.5, 0.65, 1], radios: [0.42, 0], separacion: 0, vueltas: 0, forma: [2.2, 0.5, 1.1, 0.55], gas: [0.6, 0.6, 2.4, 0.055], inicio: 5, distancia: 5.6, alto: 0.25 };
    const q = positivo(d.masa_msol) && positivo(d.masa2_msol) ? Math.cbrt(Math.min(d.masa_msol, d.masa2_msol) / Math.max(d.masa_msol, d.masa2_msol)) : 0.55;
    return { motor: 'fusion', modo: 2, a: [1, 0.66, 0.30], b: [0.95, 0.22, 0.06], c: [1, 0.5, 0.2], radios: [0.40, 0.40 * q], separacion: 0.72, vueltas: 4, forma: [1.7, 0.4, 1.15, 1.1], gas: [0.3, 2.4, 0, 0.1], inicio: 2, distancia: 5, alto: 0.4 };
  }
};

// Dos estrellas en órbita. La 1 es la principal y la 2, su compañera.
function dos(o, d, di) {
  const s = subtipo(o), orb = orbita(d), unidad = orb.separacion_rsol;
  // Relaciones aproximadas de las estrellas normales, solo para lo que falta.
  const color = m => acotar(T_SOL * m ** 0.54, 2600, 45000), tamano = m => m ** 0.8;
  // En la escena el gas siempre va de la segunda a la primera: si la que llena su lóbulo es la principal, se invierten.
  const invertida = s === 'transferencia' && orb.llenado > LLENA && !(orb.llenado2 > LLENA);
  const orden = ([a, b]) => invertida ? [b, a] : [a, b];
  const M = orden([d.masa_msol, d.masa2_msol]), R = orden([d.radio_rsol, d.radio2_rsol]).map(r => positivo(r) ? Math.min(1, r / unidad) : 0);
  const T = orden([d.teff_k, d.teff2_k]), [llena] = orden([orb.llenado2 || 0, orb.llenado || 0]);
  const comun = { motor: 'binaria', a: [1, 0.9, 0.75], b: [1, 0.9, 0.75], c: [1, 0.5, 0.25], invertida, distancia: 3.7, alto: 0.35,
    // En pantalla las órbitas cortas van más rápido que las largas, pero con una diferencia que se puede ver.
    vuelta: acotar(14 * (orb.periodo_orbital_d / 3) ** 0.2, 5, 40) };
  // Calor que cada estrella recibe de la otra, comparado con el suyo.
  const refleja = (t, t2, r, r2) => acotar(0.6 * (t / t2) ** 4 * (r / (1 - Math.min(0.6, r2))) ** 2, 0, 0.9);
  di('mareas');
  if (s === 'transferencia') {
    const [m1, m2] = dibujables(...M), radio2 = lobulo(m1, m2);
    // Entre el 95 y el 99 % del lóbulo, el gas empieza a salir poco a poco. Sin radio, se supone lleno.
    const abre = llena > LLENA ? acotar((llena - LLENA) / 0.04, 0, 1) : 1;
    // Si la que recibe el gas tiene un radio publicado se respeta; si no, se toma por compacta.
    const compacta = R[0] < 0.01;
    if (!R[0]) di('compacta-supuesta');
    else if (compacta) di('compacta-ampliada');
    if (!T[1]) di('companera-sin-temperatura');
    if (!compacta && !T[0]) di('temperatura-por-masa');
    const teffB = compacta ? T[0] : T[0] || color(M[0]), radio = compacta ? 0.01 : R[0];
    // El gas forma un disco si no choca antes con la estrella.
    const disco = acotar((acercamiento(...M) / radio - 1) / 0.25, 0, 1);
    return { ...comun, modo: 1, a: [1, 0.52, 0.22], b: [0.68, 0.82, 1], teffA: T[1], teffB, rugosidad: 0.8, radio, radio2: radio2 * (LLENA + (1.01 - LLENA) * abre),
      disco: disco ? 0.8 * lobulo(m2, m1) : 0, brilloDisco: disco * abre, resplandor: compacta ? 0.7 : 0.4, chorro: 0.8 * abre,
      refleja: compacta || !T[1] ? 0.3 : refleja(teffB, T[1], radio, radio2), refleja2: 0 };
  }
  const teffA = T[1] || color(M[1]), teffB = T[0] || color(M[0]);
  if (!T[0] || !T[1]) di('temperatura-por-masa');
  const base = { ...comun, teffA, teffB, rugosidad: 0.4, resplandor: 0.35 };
  if (s === 'contacto') {
    const medidos = R[0] && R[1];
    if (!medidos) di('contacto-supuesto');
    return { ...base, modo: 0, lleno: medidos ? Math.min(0.9, contacto(...M, ...R)) : 0.3 };
  }
  di('separadas');
  if (!R[0] || !R[1]) di('radio-por-masa');
  const [r1, r2] = R.map((r, i) => r || Math.min(1, tamano(M[i]) / unidad));
  if (Math.min(r1, r2) < 0.02) di('estrellas-ampliadas');
  return { ...base, modo: 1, chorro: 0, radio: Math.max(r1, 0.02), radio2: Math.max(r2, 0.02), refleja: refleja(teffB, teffA, r1, r2), refleja2: refleja(teffA, teffB, r2, r1) };
}

const guardados = new WeakMap();
const VECTORES = { a: 3, b: 3, c: 3, radios: 2, forma: 4, gas: 4, huecos: 4 };
const formasDe = (o, motor) => !motor && (o.tipo === 'agujero' || o.tipo === 'cuasar') ? { ...VECTORES, disco: 4 } : VECTORES;
function vector(v, n) {
  if (!(Array.isArray(v) || ArrayBuffer.isView(v)) || v.length !== n) return false;
  for (let i = 0; i < n; i++) if (!Object.hasOwn(v, i) || !Number.isFinite(v[i])) return false;
  return true;
}
// Un ajuste a mano que no tiene la forma del valor que reemplaza rompería el dibujo: se ignora.
const sirve = (v, base, n) => v !== null && v !== undefined && (n ? vector(v, n)
  : typeof base === 'number' ? Number.isFinite(v) : true);

// Aspecto completo, o null si faltan datos o el tipo no existe.
// automatico: nadie lo ajustó a mano. supuestos: claves de los avisos, con sus frases en textos.js.
function de(o) {
  if (!o || typeof o !== 'object') return null;
  if (!guardados.has(o)) {
    let r = null;
    if (!faltan(o).length) {
      const propio = o.aspecto && typeof o.aspecto === 'object' ? o.aspecto : null;
      // Uso interno: un aspecto completo, que se dibuja tal cual. Lo que no trae queda apagado.
      if (propio && propio.fijo) r = { ...propio, automatico: false, supuestos: [] };
      else {
        const supuestos = [];
        const base = FABRICAS[o.tipo](o, o.datos, t => { if (t && !supuestos.includes(t)) supuestos.push(t); });
        const formas = formasDe(o, propio?.motor ?? base.motor);
        const ajustes = Object.fromEntries(Object.entries(propio || {}).filter(([k, v]) => sirve(v, base[k], Object.hasOwn(formas, k) && formas[k])));
        r = { ...base, ...ajustes, automatico: true, supuestos };
      }
    }
    guardados.set(o, r);
  }
  return guardados.get(o);
}

const api = { de, faltan, normalizar, notasDe, anotar, fundir, intermedio, subtipo, lobulo, radiosPulso, REQUISITOS, SUBTIPOS };
module.exports = api;
