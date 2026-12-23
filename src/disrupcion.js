'use strict';
// Una estrella que se acerca demasiado a un agujero negro.
const { UNIDADES, TAU, RSOL, deElementos, aElementos, anomalia, punto, cruz } = require('./gravedad.js');
const { positivo, RS_SOL_KM } = require('./fisica.js');
const { acotar, suave, azar, color, crearPuntos, pintarPunto } = require('./puntos.js');

function medidasMarea(d) {
  const G = UNIDADES.marea.G, M = d.masa_msol, m = d.masa2_msol, R = positivo(d.radio2_rsol) ? d.radio2_rsol : m ** 0.8;
  const marea = R * Math.cbrt(M / m), horizonte = RS_SOL_KM * M / RSOL, mu = G * M;
  // Lo más cerca que pasa: en el radio de marea o, con «penetracion», tantas veces más adentro.
  const cerca = marea / Math.max(1, d.penetracion || 1);
  // Alrededor de un agujero sin giro, una órbita parabólica que baja a dos radios del horizonte (4GM/c²) ya no sale:
  // el agujero la captura con todo su gas.
  // El gas más ligado pierde la energía que hay entre un lado y otro de la estrella al deshacerse.
  return {
    M, m, R, marea, cerca, horizonte, mu, tragada: cerca <= 2 * horizonte,
    regreso: TAU * Math.sqrt((marea * marea / (2 * R)) ** 3 / mu), dinamico: Math.sqrt(marea ** 3 / mu)
  };
}
function disrupcion(o) {
  const N = 7000, puntos = crearPuntos(N), dado = azar(o.id ?? 'disrupcion'), bola = new Float64Array(3 * N);
  for (let i = 0; i < N; i++) {
    let r2, p;
    do { p = [0, 1, 2].map(() => 2 * dado() - 1); r2 = punto(p, p); } while (r2 > 1 || dado() > (1 - r2) ** 1.5);
    bola.set(p, 3 * i);
  }
  const suerte = Float32Array.from({ length: 2 * N }, dado), orbitas = new Float64Array(10 * N);
  const captura = new Float64Array(N);
  let q, tiempo, congela, caido = 0;
  // Órbita parabólica: la estrella llega desde muy lejos (ecuación de Barker). En t = 0 pasa por el pericentro.
  function estrella(t) {
    const B = 1.5 * t * Math.sqrt(q.mu / (2 * q.cerca ** 3)), y = Math.cbrt(Math.abs(B) + Math.sqrt(B * B + 1)), D = Math.sign(B) * (y - 1 / y);
    const f = 2 * Math.atan(D), r = q.cerca * (1 + D * D), s = Math.sqrt(q.mu / (2 * q.cerca));
    return { x: [r * Math.cos(f), r * Math.sin(f), 0], v: [-s * Math.sin(f), s * (1 + Math.cos(f)), 0] };
  }
  function preparar() {
    q = medidasMarea(o.datos);
    // La órbita que se dibuja es la de Newton, que no caería: capturada, se la lleva hasta el horizonte.
    if (q.tragada) q.cerca = Math.min(q.cerca, q.horizonte);
    const cruce = r => { const D = -Math.sqrt(Math.max(0, r / q.cerca - 1)); return Math.sqrt(2 * q.cerca ** 3 / q.mu) * (D + D ** 3 / 3); };
    congela = cruce(q.marea);
    // Tragada: se ve hasta que cruza el horizonte.
    q.cae = q.tragada ? cruce(q.horizonte) : Infinity;
    // Al cruzar el radio de marea, cada porción de gas queda libre y sigue su propia órbita.
    const c = estrella(congela);
    for (let i = 0; i < N; i++) {
      pintarPunto(puntos, i, 0, color(14000), 1.3 + 1.2 * suerte[2 * i] ** 3);
      if (q.tragada) continue;
      // Una porción justo en la parábola no tiene semieje: se toma la hipérbola más próxima.
      const x = c.x.map((p, k) => p + q.R * bola[3 * i + k]), el = aElementos(q.mu, x, c.v) ?? aElementos(q.mu, x.map(p => p * (1 + 1e-9)), c.v), plano = { i: el.i, nodo: el.nodo, periastro: el.periastro };
      const media = el.e < 1 && el.media > Math.PI ? el.media - TAU : el.media;
      const h = cruz(x, c.v), periastro = punto(h, h) / (q.mu * (1 + el.e));
      captura[i] = Infinity;
      if (periastro <= 2 * q.horizonte) {
        // Si la cónica alcanza el horizonte, se corta en la rama de entrada. Si no, en el pericentro.
        const u = Math.sqrt(Math.max(0, q.horizonte - periastro) / (2 * Math.abs(el.a) * el.e));
        const E = el.e < 1 ? 2 * Math.asin(Math.min(1, u)) : 2 * Math.asinh(u);
        captura[i] = el.e < 1 ? el.e * Math.sin(E) - E : E - el.e * Math.sinh(E);
      }
      orbitas.set([el.a, el.e, media, Math.sqrt(q.mu / Math.abs(el.a) ** 3),
        ...deElementos(1, { a: 1, ...plano }).x, ...deElementos(1, { a: 1, ...plano, media: Math.PI / 2 }).x], 10 * i);
    }
    puntos.estilo++;
  }
  function colocar() {
    const p = puntos.x, junta = q.tragada || tiempo <= congela ? estrella(Math.min(tiempo, q.cae)).x : null;
    caido = 0;
    for (let i = 0; i < N; i++) {
      const j = 4 * i;
      if (junta) {
        for (let k = 0; k < 3; k++) p[j + k] = junta[k] + q.R * bola[3 * i + k];
        p[j + 3] = tiempo < q.cae ? 0.25 : 0;
        continue;
      }
      const w = 10 * i, a = orbitas[w], e = orbitas[w + 1], n = orbitas[w + 3], M = orbitas[w + 2] + n * (tiempo - congela);
      if (captura[i] === Infinity && e < 1 && M > TAU) {
        // El gas que regresa choca consigo mismo y forma un disco. Su forma aquí es ilustrativa.
        const r = Math.max(q.horizonte, q.cerca * (0.8 + 2.6 * suerte[2 * i] ** 1.5)), f = TAU * suerte[2 * i + 1] + Math.sqrt(q.mu / r ** 3) * tiempo;
        p[j] = r * Math.cos(f);
        p[j + 1] = r * Math.sin(f);
        p[j + 2] = 0.1 * r * (suerte[2 * i] - 0.5);
        p[j + 3] = 0.6 * suave(0, 3 * q.dinamico, (M - TAU) / n);
        caido++;
        continue;
      }
      const E = anomalia(Math.min(M, captura[i]), e), u = e < 1 ? a * (Math.cos(E) - e) : -a * (e - Math.cosh(E));
      const v = e < 1 ? a * Math.sqrt(1 - e * e) * Math.sin(E) : -a * Math.sqrt(e * e - 1) * Math.sinh(E);
      for (let k = 0; k < 3; k++) p[j + k] = u * orbitas[w + 4 + k] + v * orbitas[w + 7 + k];
      p[j + 3] = M < captura[i] ? 0.16 : 0;
    }
    caido /= N;
    puntos.version++;
  }
  // Tragada: se ve llegar y cruzar el horizonte. Si no, desde antes del paso hasta que regresa el gas.
  const caida = () => Math.sqrt(q.horizonte ** 3 / q.mu);
  const inicio = () => q.tragada ? q.cae - 6 * caida() : congela - 6 * q.dinamico, fin = () => q.tragada ? q.cae + 2 * caida() : 4 * q.regreso;
  function comenzar() { preparar(); tiempo = inicio(); colocar(); }
  comenzar();
  return {
    U: UNIDADES.marea, comenzar, puntos, eventos: [], compresion: 0.45,
    get tiempo() { return tiempo; },
    get limites() { return [inicio(), fin()]; },
    get sugerido() { return q.tragada ? q.cae - caida() : 2.2 * q.regreso; },
    // El paso dura horas y el regreso del gas, semanas: el tiempo corre cada vez más deprisa.
    get ritmo() { return q.tragada ? caida() : (q.dinamico + Math.abs(tiempo)) / 3; },
    // La vista se abre siguiendo a la corriente de gas.
    get alcance() { return Math.max(3 * Math.max(q.marea, q.tragada ? q.horizonte : 0), 1.2 * Math.hypot(...estrella(Math.min(tiempo, q.cae)).x)); },
    // Parte de la estrella que ya volvió al agujero.
    get caido() { return caido; },
    get cuerpos() { return [{ id: 'agujero', tipo: 'agujero', masa: q.M, radio: q.horizonte, x: [0, 0, 0], v: [0, 0, 0], datos: {}, huella: [] }]; },
    avanzar(dt) { tiempo = acotar(tiempo + dt, inicio(), fin()); colocar(); },
    cambiar(nuevo) { o = nuevo; preparar(); tiempo = acotar(tiempo, inicio(), fin()); colocar(); return true; }
  };
}

function calcular(o, poner) {
  const d = o.datos;
  const q = medidasMarea(d);
  poner('radio2_rsol', q.R);
  poner('radio_marea_rsol', q.marea, true);
  poner('horizonte_km', RS_SOL_KM * q.M, true);
  if (!q.tragada) poner('regreso_d', q.regreso, true);
}
function avisos(o) {
  const d = o.datos;
  const radio = positivo(d.radio2_rsol) ? [] : ['radio-por-masa'];
  const minima = positivo(d.penetracion) && d.penetracion < 1 ? ['penetracion-minima'] : [];
  if (medidasMarea(d).tragada) return ['tragada', ...radio, ...minima];
  return ['sim-marea', 'marea-disco', 'tiempo-variable', ...radio, ...(!positivo(d.penetracion) ? ['penetracion-supuesta'] : minima)];
}

module.exports = { disrupcion, medidasMarea, calcular, avisos };
