'use strict';
// Cúmulos de estrellas: abiertos, con todas contra todas, o globulares, en el potencial de Plummer.
const { UNIDADES, TAU, cruz } = require('./gravedad.js');
const { positivo, T_SOL } = require('./fisica.js');
const { acotar, azar, color, crearPuntos, pintarPunto } = require('./puntos.js');

const CLASES = ['abierto', 'globular'];
const MAX_PASOS = 400;              // pasos por llamada a avanzar; lo que no cabe se deja
const MAX_DIRECTAS = 900, DIBUJADAS = 9000, MITAD = 1.3047660265;      // Radio con la mitad de la masa, en radios de Plummer.
function clase(o) {
  if (CLASES.includes(o.subtipo)) return o.subtipo;
  return o.datos.masa_msol > 3e4 || o.datos.estrellas > 2e4 ? 'globular' : 'abierto';
}
// Masas con la función de Kroupa (2001), de 0.1 masas solares al tope.
function masaEstelar(u, tope) {
  const A = (0.1 ** -0.3 - 0.5 ** -0.3) / 0.3, B = tope > 0.5 ? 0.5 * (0.5 ** -1.3 - tope ** -1.3) / 1.3 : 0, w = u * (A + B);
  return w < A ? (0.1 ** -0.3 - 0.3 * w) ** (-1 / 0.3) : (0.5 ** -1.3 - 2.6 * (w - A)) ** (-1 / 1.3);
}
function cumulo(o) {
  const U = UNIDADES.cumulo, G = U.G;
  let n, x, v, m, a, puntos, paso, suave2, resto, tiempo = 0, escala, directo, M;
  function medir() {
    M = o.datos.masa_msol;
    escala = Math.sqrt(a ** 3 / (G * M));
    paso = (directo ? 0.016 : 0.05) * escala;
  }
  function comenzar() {
    const dado = azar(o.id ?? 'cumulo'), d = o.datos;
    directo = clase(o) === 'abierto';
    a = d.radio_pc / MITAD;
    n = Math.round(acotar(d.estrellas || d.masa_msol / 0.6, 12, directo ? MAX_DIRECTAS : DIBUJADAS));
    x = new Float64Array(3 * n); v = new Float64Array(3 * n); m = new Float64Array(n);
    puntos = crearPuntos(n);
    tiempo = resto = 0;
    medir();
    // Vida de una estrella según su masa: las mayores ya son gigantes o se apagaron.
    const edad = positivo(d.edad_anios) ? d.edad_anios / 1e6 : directo ? 100 : 12000, tope = acotar((10000 / edad) ** 0.4, 0.75, 40);
    let suma = 0;
    for (let i = 0; i < n; i++) suma += m[i] = masaEstelar(dado(), tope);
    for (let i = 0; i < n; i++) {
      // Posición y velocidad en equilibrio (Aarseth, Hénon y Wielen 1974).
      let r, q, g;
      do r = 1 / Math.sqrt((dado() * 0.999 + 1e-9) ** (-2 / 3) - 1); while (r > 9);
      do { q = dado(); g = 0.1 * dado(); } while (g > q * q * (1 - q * q) ** 3.5);
      for (const [w, largo] of [[x, r * a], [v, q * Math.SQRT2 * (1 + r * r) ** -0.25 * a / escala]]) {
        const c = 2 * dado() - 1, s = Math.sqrt(1 - c * c), f = TAU * dado();
        w.set([largo * s * Math.cos(f), largo * s * Math.sin(f), largo * c], 3 * i);
      }
      const masa = m[i], gigante = masa > 0.9 * tope, calida = !directo && dado() < 0.25;
      const t = gigante && (!directo || edad > 300) ? (calida ? 9500 : 4300 + 500 * dado()) : T_SOL * masa ** 0.54;
      const luz = Math.log10(gigante ? Math.max(40, tope ** 3.5 * 1.6) : masa ** 3.5);
      pintarPunto(puntos, i, 0, color(t), acotar(directo ? 1.5 + 1.5 * (luz + 1) : 1 + 0.75 * (luz + 1.2), 1.1, directo ? 9 : 3.2));
      puntos.x[4 * i + 3] = acotar(0.45 + 0.25 * (luz + 1.5), 0.25, 1.4);
      m[i] *= M / suma;
    }
    for (const w of [x, v]) for (let k = 0; k < 3; k++) {
      let c = 0;
      for (let i = 0; i < n; i++) c += m[i] * w[3 * i + k];
      for (let i = 0; i < n; i++) w[3 * i + k] -= c / M;
    }
    // Los encuentros muy cercanos se suavizan para poder seguirlos con un paso fijo.
    suave2 = directo ? (0.06 * a) ** 2 : 0;
    copiar();
  }
  function copiar() {
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) puntos.x[4 * i + k] = x[3 * i + k] + resto * v[3 * i + k];
    puntos.version++;
  }
  function empujar(h) {
    if (!directo) {
      for (let i = 0; i < 3 * n; i += 3) {
        const q = x[i] * x[i] + x[i + 1] * x[i + 1] + x[i + 2] * x[i + 2] + a * a, g = -h * G * M / (q * Math.sqrt(q));
        v[i] += g * x[i]; v[i + 1] += g * x[i + 1]; v[i + 2] += g * x[i + 2];
      }
      return;
    }
    const f = h * G;
    for (let i = 0; i < n; i++) {
      const p = 3 * i, px = x[p], py = x[p + 1], pz = x[p + 2], mi = f * m[i];
      let ax = 0, ay = 0, az = 0;
      for (let j = i + 1, q = 3 * j; j < n; j++, q += 3) {
        const dx = x[q] - px, dy = x[q + 1] - py, dz = x[q + 2] - pz, r2 = dx * dx + dy * dy + dz * dz + suave2;
        const g = 1 / (r2 * Math.sqrt(r2)), gj = g * f * m[j], gi = g * mi;
        ax += gj * dx; ay += gj * dy; az += gj * dz;
        v[q] -= gi * dx; v[q + 1] -= gi * dy; v[q + 2] -= gi * dz;
      }
      v[p] += ax; v[p + 1] += ay; v[p + 2] += az;
    }
  }
  // Salto de rana con paso fijo, hasta «pasos» o hasta la hora «hasta». Devuelve los pasos dados.
  function saltar(h, pasos, hasta) {
    if (!pasos) return 0;
    empujar(h / 2);
    for (let hechos = 1; ; hechos++) {
      for (let k = 0; k < 3 * n; k++) x[k] += h * v[k];
      if (hechos === pasos || Date.now() > hasta) { empujar(h / 2); return hechos; }
      empujar(h);
    }
  }
  function energia() {
    let E = 0;
    for (let i = 0; i < n; i++) {
      const p = 3 * i;
      E += 0.5 * m[i] * (v[p] ** 2 + v[p + 1] ** 2 + v[p + 2] ** 2);
      if (!directo) { E -= G * M * m[i] / Math.sqrt(x[p] ** 2 + x[p + 1] ** 2 + x[p + 2] ** 2 + a * a); continue; }
      for (let j = i + 1; j < n; j++) E -= G * m[i] * m[j] / Math.sqrt((x[p] - x[3 * j]) ** 2 + (x[p + 1] - x[3 * j + 1]) ** 2 + (x[p + 2] - x[3 * j + 2]) ** 2 + suave2);
    }
    return E;
  }
  comenzar();
  return {
    U, comenzar, energia, cuerpos: [], eventos: [],
    get tiempo() { return tiempo; },
    get puntos() { return puntos; },
    get ritmo() { return escala / 2.2; },
    get alcance() { return (directo ? 3.2 : 3.4) * a; },
    giro() {
      const L = [0, 0, 0];
      for (let i = 0; i < n; i++) cruz(x.subarray(3 * i, 3 * i + 3), v.subarray(3 * i, 3 * i + 3)).forEach((c, k) => { L[k] += m[i] * c; });
      return L;
    },
    // limite: milisegundos de trabajo por llamada (un cuadro de la animación).
    avanzar(dt, limite) {
      // Más de lo que cabe en una llamada se recorta antes de sumar: un salto enorme borraría el reloj por redondeo.
      dt = acotar(dt, -(MAX_PASOS + 1) * paso, (MAX_PASOS + 1) * paso);
      tiempo += dt;
      resto += dt;
      const s = Math.sign(resto), hechos = saltar(s * paso, Math.min(MAX_PASOS, Math.floor(Math.abs(resto) / paso)), limite ? Date.now() + limite : Infinity);
      resto -= s * hechos * paso;
      // Lo que no cabe en un cuadro se deja: la simulación va más despacio.
      const sobra = s * Math.floor(Math.abs(resto) / paso) * paso;
      tiempo -= sobra;
      resto -= sobra;
      copiar();
    },
    // Con otra masa, las mismas estrellas se atraen más o menos; con otro tamaño o número, se forma de nuevo.
    cambiar(nuevo) {
      const antes = o, t = tiempo;
      o = nuevo;
      if (clase(antes) === clase(o) && ['radio_pc', 'estrellas', 'edad_anios'].every(k => o.datos[k] === antes.datos[k])) {
        if (resto && o.datos.masa_msol !== M) {
          saltar(resto, 1, Infinity);
          resto = 0;
          copiar();
        }
        for (let i = 0; i < n; i++) m[i] *= o.datos.masa_msol / M;
        medir();
        return true;
      }
      comenzar();
      tiempo = t;
      return true;
    }
  };
}

function calcular(o, poner) {
  const d = o.datos, U = UNIDADES.cumulo, a = d.radio_pc / MITAD, g = U.G * d.masa_msol;
  poner('dispersion_kms', Math.sqrt(g * Math.PI / (32 * a)) / U.kms, true);
  poner('cruce_ma', Math.sqrt(a ** 3 / g) * (32 / (3 * Math.PI)) ** 1.5, true);
}
function avisos(o) {
  const r = [clase(o) === 'abierto' ? 'sim-cumulo' : 'sim-globular', 'cumulo-muestra'];
  if (!positivo(o.datos.edad_anios)) r.push('edad-supuesta');
  return r;
}
// Unidades de la simulación por segundo real.
const ritmo = o => Math.sqrt((o.datos.radio_pc / MITAD) ** 3 / (UNIDADES.cumulo.G * o.datos.masa_msol)) / 2.2 * UNIDADES.cumulo.s;

module.exports = { cumulo, clase, calcular, avisos, ritmo, CLASES };
