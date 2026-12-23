'use strict';
const T_SOL = 5772;
const LOGG_SOL = 4.438;
const GRANULOS_SOL = 1000;
const MUESTRAS = 1024;
const LOG_T_MIN = Math.log(500);
const RANGO_LOG_T = Math.log(200000) - LOG_T_MIN;
const FACTOR_T_CENTRO = (0.75 * (1 + 2 / 3)) ** 0.25;

const RS_SOL_KM = 2.95325;       // 2GM☉/c²
const UA_KM = 149597870.7;
const PC_AL = 3.26156;
const ANIO_S = 31557600;
const RADIO_SOL_KM = 695700;
const PC_KM = 3.0856776e13;
const LUZ_SOL_ERG = 3.828e33;
const GRAVEDAD_SOL = 27.94;      // gravedad del Sol respecto a la de la Tierra
const INERCIA = 1e45;            // g·cm², valor convencional
const RADIO_NEUTRONES_KM = 12;   // supuesto, no medido
const PERIODO_MIN = 1.2;         // s; por debajo, el giro se ralentiza para poder verlo
const ANIO_D = ANIO_S / 86400;
const RSOL_POR_UA = 215.032;      // radios solares por unidad astronómica
const LUZ_KMS = 299792.458;

const positivo = valor => Number.isFinite(valor) && valor > 0;

function completar(datos) {
  const origen = datos || {};
  const teff_k = positivo(origen.teff_k) ? origen.teff_k : null;
  let logg_cgs = Number.isFinite(origen.logg_cgs) ? origen.logg_cgs : null;
  let radio_rsol = positivo(origen.radio_rsol) ? origen.radio_rsol : null;
  const faltan = [];
  const derivados = [];

  if (radio_rsol === null && teff_k !== null && positivo(origen.luminosidad_lsol)) {
    const radio = Math.exp(0.5 * Math.log(origen.luminosidad_lsol) +
      2 * (Math.log(T_SOL) - Math.log(teff_k)));
    if (positivo(radio)) {
      radio_rsol = radio;
      derivados.push('radio_rsol');
    }
  }
  if (logg_cgs === null && radio_rsol !== null && positivo(origen.masa_msol)) {
    logg_cgs = LOGG_SOL + Math.log10(origen.masa_msol) - 2 * Math.log10(radio_rsol);
    derivados.push('logg_cgs');
  }

  if (teff_k === null) faltan.push('teff_k');
  if (logg_cgs === null) faltan.push('logg_cgs');
  if (radio_rsol === null) faltan.push('radio_rsol');
  return { ok: faltan.length === 0, faltan, derivados, teff_k, logg_cgs, radio_rsol };
}

function granulos(completo) {
  if (!completo || !positivo(completo.teff_k) || !positivo(completo.radio_rsol) ||
      !Number.isFinite(completo.logg_cgs)) return 0;
  // H/H☉ = (T/T☉)/(g/g☉). La cantidad de celdas escala como R/H.
  const exponente = Math.log10(GRANULOS_SOL) + (Math.log10(T_SOL) - Math.log10(completo.teff_k)) +
    (completo.logg_cgs - LOGG_SOL) + Math.log10(completo.radio_rsol);
  return 10 ** exponente;
}

// Qué rodea a la estrella. Los límites son aproximados:
// - sin envoltura convectiva (tipo A y más calientes) no se espera corona;
// - las gigantes frías, pasada la línea divisoria de Linsky y Haisch (1979), no muestran
//   corona caliente como la solar, sino una envoltura fría y extensa.
function atmosfera(completo) {
  if (!completo || !completo.ok) return null;
  if (completo.teff_k > 8100) return 'ninguna';
  return completo.logg_cgs < 3.5 && completo.teff_k < 4600 ? 'envoltura' : 'corona';
}

function gauss(lambda, centro, izquierda, derecha) {
  const distancia = (lambda - centro) * (lambda < centro ? izquierda : derecha);
  return Math.exp(-0.5 * distancia * distancia);
}

let espectro;

function integrarPlanck(temperatura) {
  if (!espectro) {
    espectro = [];
    // Ajuste analítico por tramos de Wyman, Sloan y Shirley (2013), CIE 1931 2°.
    for (let lambda = 360; lambda <= 830; lambda += 5) {
      const x = 0.362 * gauss(lambda, 442.0, 0.0624, 0.0374) +
        1.056 * gauss(lambda, 599.8, 0.0264, 0.0323) -
        0.065 * gauss(lambda, 501.1, 0.0490, 0.0382);
      const yAjuste = 0.821 * gauss(lambda, 568.8, 0.0213, 0.0247) +
        0.286 * gauss(lambda, 530.9, 0.0613, 0.0322);
      // El ajuste invierte x e y en el rojo lejano; ahí se conserva la razón de CIE 1931.
      const y = lambda > 680 ? Math.min(yAjuste, x / 2.75) : yAjuste;
      const z = 1.217 * gauss(lambda, 437.0, 0.0845, 0.0278) +
        0.681 * gauss(lambda, 459.0, 0.0385, 0.0725);
      const peso = (lambda === 360 || lambda === 830 ? 0.5 : 1) * (560 / lambda) ** 5;
      espectro.push([1.438776877e7 / lambda, x * peso, y * peso, z * peso]);
    }
  }

  // Se extrae la radiancia común del extremo rojo para evitar subdesbordamiento.
  // Las constantes multiplicativas de Planck se cancelan al exponer el disco.
  const rojo = espectro[espectro.length - 1][0];
  const exponenteRojo = rojo / temperatura;
  const logBase = exponenteRojo > 50 ? -exponenteRojo : -Math.log(Math.expm1(exponenteRojo));
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (const [exponente, x, y, z] of espectro) {
    const a = exponente / temperatura;
    const peso = exponenteRojo > 50
      ? Math.exp(-(exponente - rojo) / temperatura)
      : a > 50 ? Math.exp(-a - logBase) : Math.expm1(exponenteRojo) / Math.expm1(a);
    X += x * peso;
    Y += y * peso;
    Z += z * peso;
  }
  const rgb = [
    Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z),
    Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z),
    Math.max(0, 0.0557 * X - 0.2040 * Y + 1.0570 * Z)
  ];
  const pico = Math.max(...rgb);
  return { rgb: rgb.map(canal => canal / pico), logPico: logBase + Math.log(pico) };
}

function colorTemperatura(temperatura) {
  return positivo(temperatura) ? integrarPlanck(temperatura).rgb : [0, 0, 0];
}

function tablaPlanck() {
  const filas = Array.from({ length: MUESTRAS }, (_, i) =>
    integrarPlanck(Math.exp(LOG_T_MIN + RANGO_LOG_T * i / (MUESTRAS - 1))));
  const minimo = filas[0].logPico;
  const rango = filas[MUESTRAS - 1].logPico - minimo;
  const pixeles = new Uint8Array(MUESTRAS * 2 * 4);
  for (let i = 0; i < MUESTRAS; i++) {
    const { rgb, logPico } = filas[i];
    const intensidad = Math.round(65535 * (logPico - minimo) / rango);
    // Una fila guarda cromaticidad y la otra el logaritmo del pico en 16 bits.
    pixeles.set([...rgb.map(canal => Math.round(255 * canal)), 255], i * 4);
    pixeles.set([intensidad >> 8, intensidad & 255, 0, 255], (MUESTRAS + i) * 4);
  }
  return { pixeles, rango };
}

// Magnitudes calculadas con los datos recibidos. No rellena lo que falta.
// Sin tipo se calcula todo; con tipo, solo lo que tiene sentido en ese objeto.
function derivar(datos, tipo) {
  const d = datos || {};
  const r = {};
  const periodo = positivo(d.periodo_s) ? d.periodo_s : positivo(d.frecuencia_hz) ? 1 / d.frecuencia_hz : null;
  const frenado = positivo(d.periodo_derivada) ? d.periodo_derivada
    : periodo && d.frecuencia_derivada < 0 ? -d.frecuencia_derivada * periodo ** 2 : null;
  if (periodo && !positivo(d.periodo_s)) r.periodo_s = periodo;
  if (periodo && frenado) {
    // Dipolo magnético en el vacío, con radio de 10 km e inercia convencional.
    if (!positivo(d.campo_g)) r.campo_g = 3.2e19 * Math.sqrt(periodo * frenado);
    if (!positivo(d.edad_anios)) r.edad_anios = periodo / (2 * frenado) / ANIO_S;
    r.frenado_erg_s = 4 * Math.PI ** 2 * INERCIA * frenado / periodo ** 3;
  }
  if (!positivo(d.distancia_pc) && positivo(d.paralaje_mas)) r.distancia_pc = 1000 / d.paralaje_mas;
  const parsecs = positivo(d.distancia_pc) ? d.distancia_pc : r.distancia_pc;
  // Tercera ley de Kepler: distancia media entre los centros de las dos estrellas.
  const orb = tipo === 'doble' || tipo === 'nova' ? orbita(d) : null;
  if (orb) {
    if (positivo(d.periodo_orbital_d)) r.separacion_rsol = orb.separacion_rsol;
    else r.periodo_orbital_d = orb.periodo_orbital_d;
    for (const k of ['lobulo_rsol', 'lobulo2_rsol', 'orbital_kms', 'orbital2_kms']) r[k] = orb[k];
  }
  if (tipo === 'extrema' && !positivo(d.achatamiento)) {
    const razon = achatamiento(d.masa_msol, d.radio_rsol, d.velocidad_giro_kms);
    if (razon) r.achatamiento = razon;
  }
  if (positivo(d.diametro_mas) && parsecs && !positivo(d.radio_rsol)) {
    r.radio_rsol = d.diametro_mas / 2 / 206264806 * parsecs * PC_KM / RADIO_SOL_KM;
  }
  const radio = tipo && tipo !== 'enana' ? null : positivo(d.radio_km) ? d.radio_km : positivo(d.radio_rsol) ? RADIO_SOL_KM * d.radio_rsol : null;
  if (radio && !positivo(d.radio_km)) r.radio_km = radio;
  if (positivo(d.masa_msol)) {
    if (radio) r.gravedad_tierras = GRAVEDAD_SOL * d.masa_msol / (radio / RADIO_SOL_KM) ** 2;
    else if (!tipo || tipo === 'agujero' || tipo === 'cuasar') r.horizonte_km = RS_SOL_KM * d.masa_msol;
  }
  if (positivo(d.pico_erg_s)) r.pico_lsol = d.pico_erg_s / LUZ_SOL_ERG;
  if (!positivo(d.radio_pc)) {
    if (positivo(d.radio_arcmin) && parsecs) r.radio_pc = parsecs * Math.tan(d.radio_arcmin * Math.PI / 10800);
    // Radio al que esa velocidad equivale a ese crecimiento anual.
    else if (positivo(d.expansion_pct) && positivo(d.velocidad_kms)) r.radio_pc = d.velocidad_kms * ANIO_S / (d.expansion_pct / 100) / PC_KM;
  }
  return r;
}

// Segundos por vuelta en pantalla. Factor mayor que 1: ralentizado; menor: acelerado.
function giro(periodo) {
  if (!positivo(periodo)) return null;
  if (periodo > 60) return { segundos: 24, factor: 24 / periodo };
  return periodo >= PERIODO_MIN ? { segundos: periodo, factor: 1 } : { segundos: 2.4, factor: 2.4 / periodo };
}

// Se mide desde el cuerpo menor: la fuerza de marea se calcula sin restar dos fuerzas casi iguales.
function distanciaLagrange(mayor, menor, lado) {
  let a = 0, b = Math.cbrt(menor);
  for (let i = 0; i < 55; i++) {
    const d = (a + b) / 2, s = lado * d;
    if (d ** 3 * (1 + mayor * (2 + s) / (1 + s) ** 2) < menor) a = d; else b = d;
  }
  return (a + b) / 2;
}

// Potencial de Roche en el plano de la órbita, con la separación y la masa total como unidades.
function roche(masa1, masa2) {
  const razon = Math.min(masa1, masa2) / Math.max(masa1, masa2), menor = razon / (1 + razon), mayor = 1 - menor;
  const signo = masa1 >= masa2 ? 1 : -1, [m1, m2] = signo > 0 ? [mayor, menor] : [menor, mayor];
  const omega = (x, z = 0) => m1 / Math.hypot(x + m2, z) + m2 / Math.hypot(x - m1, z) + 0.5 * (x * x + z * z);
  const interior = distanciaLagrange(mayor, menor, -1), exterior = distanciaLagrange(mayor, menor, 1);
  const base = mayor + 0.5 * mayor ** 2;
  const nivel = s => base + (menor / Math.abs(s) + s * s * (0.5 + mayor / (1 + s)));
  return { m1, m2, l1: signo * (mayor - interior), omega, potencial1: nivel(-interior), potencial2: nivel(exterior) };
}
const extremoRoche = r => Math.min(r.m1, r.m2) < 1e-4;

// Trayectoria del gas que escapa por L1, calculada en el marco que gira con las estrellas.
// Termina al tocar el radio indicado o, si no lo alcanza, en su punto más cercano a la estrella 1.
function trayecto(r, tope) {
  const partida = Math.min(0.01, 0.5 * Math.min(r.l1 + r.m2, r.m1 - r.l1));
  let x = r.l1 - partida, z = 0, vx = -2 * partida, vz = 0, lejos = Infinity;
  const puntos = [[x, z]];
  for (let i = 0; i < 12000; i++) {
    const h = 0.001, ra = Math.hypot(x + r.m2, z), rb = Math.hypot(x - r.m1, z);
    // La órbita gira en el sentido en que x pasa a −z en la escena.
    const ax = -r.m1 * (x + r.m2) / ra ** 3 - r.m2 * (x - r.m1) / rb ** 3 + x - 2 * vz;
    const az = -r.m1 * z / ra ** 3 - r.m2 * z / rb ** 3 + z + 2 * vx;
    vx += h * ax; vz += h * az; x += h * vx; z += h * vz;
    const distancia = Math.hypot(x + r.m2, z);
    if (distancia > lejos) break;
    lejos = distancia;
    puntos.push([x, z]);
    if (distancia < tope) break;
  }
  return { puntos, minimo: lejos };
}
function caida(r, radioDisco, muestras = 12) {
  const { puntos } = trayecto(r, Math.max(radioDisco, Math.min(0.02, 0.2 * (r.l1 + r.m2))));
  const salida = [];
  for (let i = 0; i < muestras; i++) salida.push(...puntos[Math.round(i * (puntos.length - 1) / (muestras - 1))]);
  return salida;
}

// Lo más cerca que pasa ese gas de la estrella 1. Si ella es más pequeña, el gas no la toca y forma un disco.
const acercamiento = (masa1, masa2) => trayecto(roche(masa1, masa2), 0).minimo;

// Separación entre los centros, en radios solares: tercera ley de Kepler.
const separacion = (masa, dias) => RSOL_POR_UA * Math.cbrt(masa * (dias / ANIO_D) ** 2);
const periodoOrbital = (masa, radios) => ANIO_D * Math.sqrt((radios / RSOL_POR_UA) ** 3 / masa);

// Radio del lóbulo de Roche de la estrella 2, con la separación como unidad (fórmula de Eggleton).
// Más allá de 10 000 a 1 el lóbulo de la menor no se distingue en pantalla: las parejas se dibujan con esa razón.
const dibujables = (m1, m2) => [Math.max(m1, m2 / 1e4), Math.max(m2, m1 / 1e4)];
function lobulo(m1, m2) {
  const q = Math.cbrt(m2 / m1);
  return 0.49 * q * q / (0.6 * q * q + Math.log(1 + q));
}

// Direcciones desde el centro de la estrella 2 para medir volúmenes: coseno con la línea de los centros,
// dirección en el plano de la órbita y peso. El resto del cuerpo es simétrico.
const DIRECCIONES = [];
for (let i = 0; i < 24; i++) {
  const t = Math.PI * (i + 0.5) / 24, mu = Math.cos(t), s = Math.sqrt(1 - mu * mu);
  const peso = Math.cos(Math.PI * i / 24) - Math.cos(Math.PI * (i + 1) / 24);
  for (let j = 0; j < 5; j++) DIRECCIONES.push([mu, s * Math.sin(Math.PI * (j + 0.5) / 10), peso / 10]);
}
// Distancia del centro de la estrella 2 a la superficie de ese potencial, sin pasar del plano de L1.
function alcance(r, potencial, mu, wz) {
  if (extremoRoche(r)) return alcanceExtremo(r, potencial, mu, wz);
  const tope = mu < 0 ? Math.min(1, (r.l1 - r.m1) / mu) : 1;
  let s = r.m2 / potencial;
  for (let i = 0; i < 30 && s < tope; i++) {
    const x = r.m1 + s * mu, z = s * wz, lejos = Math.sqrt(1 + 2 * s * mu + s * s);
    const valor = r.m1 / lejos + r.m2 / s + 0.5 * (x * x + z * z) - potencial;
    const pendiente = -r.m1 * (mu + s) / lejos ** 3 - r.m2 / (s * s) + x * mu + z * wz;
    // Sin pendiente: justo en L2 ya se está en la superficie; con un nivel abierto, no la hay.
    if (pendiente > -1e-6) return Math.abs(valor) < 1e-12 ? Math.min(s, tope) : tope;
    const paso = -valor / pendiente;
    s += paso;
    if (paso < 1e-7) break;
  }
  return Math.min(s, tope);
}

function alcanceExtremo(r, potencial, mu, wz) {
  const l1 = r.m1 - r.l1 || distanciaLagrange(r.m1, r.m2, -1);
  if (mu === -1 && wz === 0 && potencial <= r.potencial1) return l1;
  const tope = Math.min(r.m2 < r.m1 ? 1.1 * l1 : 1, mu < 0 ? -l1 / mu : 1);
  const plano = mu * mu + wz * wz, base = r.m1 + 0.5 * r.m1 ** 2, nivel = potencial - base;
  const distancia2 = s => 2 * s * mu + s * s;
  const pendiente = s => {
    const lejos = Math.sqrt(1 + distancia2(s));
    return r.m1 * (mu - (mu + s) / lejos ** 3) + s * plano - r.m2 / s ** 2;
  };
  // La superficie se encuentra antes del mínimo del potencial en el rayo.
  let a = 0, b = tope;
  if (pendiente(b) > 0) {
    for (let i = 0; i < 45; i++) {
      const s = (a + b) / 2;
      if (pendiente(s) < 0) a = s; else b = s;
    }
  }
  a = 0;
  for (let i = 0; i < 50; i++) {
    const s = (a + b) / 2, d2 = distancia2(s), lejos = Math.sqrt(1 + d2);
    // Se resta el nivel en el centro antes de sumar los términos pequeños.
    const otro = r.m1 * (s * mu * d2 * (lejos + 2) / (1 + lejos) - s * s) / (lejos * (1 + lejos));
    if (r.m2 / s + otro + 0.5 * s * s * plano > nivel) a = s; else b = s;
  }
  return (a + b) / 2;
}
const radioCubico = (r, potencial) => DIRECCIONES.reduce((v, [mu, wz, peso]) => v + peso * alcance(r, potencial, mu, wz) ** 3, 0);
const espejo = r => ({ ...r, m1: r.m2, m2: r.m1, l1: -r.l1, omega: (x, z) => r.omega(-x, z) });

// Potencial de Roche en la superficie de la estrella 2 cuando su volumen es el de una esfera de ese radio.
// Así la gravedad de la otra le da forma: casi redonda si es pequeña, como gota si llena su lóbulo.
function superficieEn(r, radio) {
  if (radioCubico(r, r.potencial1) <= radio ** 3) return r.potencial1;
  if (extremoRoche(r)) {
    let a = r.potencial1, b = a + r.m2 / radio;
    for (let i = 0; i < 50; i++) {
      const p = (a + b) / 2;
      if (radioCubico(r, p) > radio ** 3) a = p; else b = p;
    }
    return (a + b) / 2;
  }
  let otro = r.m1 + 0.5 * r.m1 ** 2, p = r.m2 / radio + otro;
  for (let i = 0; i < 12; i++) {
    otro = p - r.m2 / Math.cbrt(radioCubico(r, p));
    const nuevo = Math.max(r.potencial1, r.m2 / radio + otro);
    if (Math.abs(nuevo - p) < 1e-6 * p) return nuevo;
    p = nuevo;
  }
  return p;
}
const superficie = (masa1, masa2, radio) => superficieEn(roche(masa1, masa2), radio);

// Cuánto llena una pareja en contacto el espacio entre el lóbulo interior (0) y el exterior (1), según sus radios.
function contacto(masa1, masa2, radio, radio2) {
  const r = roche(masa1, masa2), e = espejo(r), pedido = radio ** 3 + radio2 ** 3;
  const sobra = f => { const p = r.potencial1 - f * (r.potencial1 - r.potencial2); return radioCubico(r, p) + radioCubico(e, p) - pedido; };
  if (sobra(0) >= 0) return 0;
  if (sobra(1) <= 0) return 1;
  let a = 0, b = 1;
  for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (sobra(c) < 0) a = c; else b = c; }
  return (a + b) / 2;
}

// Razón entre el radio ecuatorial y el polar de una estrella que gira, con casi toda la masa en el centro.
function achatamiento(masa, radio, velocidad) {
  if (![masa, radio, velocidad].every(positivo)) return null;
  return Math.min(1.5, 1 + (velocidad / LUZ_KMS) ** 2 * radio * RADIO_SOL_KM / (RS_SOL_KM * masa));
}

// Órbita circular de dos estrellas con sus masas y el periodo o la separación; null si faltan datos.
// «llenado» es el radio de cada una entre el de su lóbulo: con 1, empieza a perder gas.
function orbita(datos) {
  const d = datos || {};
  if (!positivo(d.masa_msol) || !positivo(d.masa2_msol)) return null;
  const total = d.masa_msol + d.masa2_msol;
  const a = positivo(d.periodo_orbital_d) ? separacion(total, d.periodo_orbital_d) : d.separacion_rsol;
  if (!positivo(a)) return null;
  const dias = positivo(d.periodo_orbital_d) ? d.periodo_orbital_d : periodoOrbital(total, a);
  const relativa = 2 * Math.PI * a * RADIO_SOL_KM / (dias * 86400);
  const r = {
    separacion_rsol: a, periodo_orbital_d: dias,
    lobulo_rsol: a * lobulo(d.masa2_msol, d.masa_msol), lobulo2_rsol: a * lobulo(d.masa_msol, d.masa2_msol),
    orbital_kms: relativa * d.masa2_msol / total, orbital2_kms: relativa * d.masa_msol / total
  };
  if (positivo(d.radio_rsol)) r.llenado = d.radio_rsol / r.lobulo_rsol;
  if (positivo(d.radio2_rsol)) r.llenado2 = d.radio2_rsol / r.lobulo2_rsol;
  // Cifras que la tarjeta gráfica no puede representar.
  return Object.values(r).every(v => v > 1e-30 && v < 1e30) ? r : null;
}

module.exports = {
  positivo, completar, granulos, atmosfera, integrarPlanck, colorTemperatura, tablaPlanck,
  derivar, giro, roche, caida, acercamiento, separacion, periodoOrbital, lobulo, dibujables, orbita,
  superficie, superficieEn, contacto, alcance, radioCubico, espejo, achatamiento,
  T_SOL, LOGG_SOL, GRANULOS_SOL, MUESTRAS, LOG_T_MIN, RANGO_LOG_T, FACTOR_T_CENTRO,
  RS_SOL_KM, UA_KM, PC_AL, ANIO_S, RADIO_SOL_KM, PC_KM, LUZ_SOL_ERG, GRAVEDAD_SOL,
  INERCIA, RADIO_NEUTRONES_KM, PERIODO_MIN, RSOL_POR_UA
};
