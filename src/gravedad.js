'use strict';
// Gravedad de muchos cuerpos, sin nada del navegador. Cada juego de unidades trae su constante G.
const GM_SOL = 1.32712440018e11;          // km³/s²
const { UA_KM: UA, PC_KM: PC, RADIO_SOL_KM: RSOL } = require('./fisica.js');
const C = 299792.458, DIA = 86400, MA = 31557600e6;
const TAU = 2 * Math.PI, RAD = Math.PI / 180;
const unidades = (longitud, tiempo, km, s) => ({
  longitud, tiempo, km, s,
  G: GM_SOL * s * s / km ** 3,            // por masa solar
  c: C * s / km, kms: s / km              // kms: una velocidad de 1 km/s en estas unidades
});
const UNIDADES = {
  sistema: unidades('ua', 'd', UA, DIA), cumulo: unidades('pc', 'ma', PC, MA),
  galaxia: unidades('kpc', 'ma', 1000 * PC, MA), marea: unidades('rsol', 'd', RSOL, DIA)
};

// sinh x − x sin perder cifras cerca de cero.
function sinhMenos(x) {
  if (Math.abs(x) > 0.5) return Math.sinh(x) - x;
  const x2 = x * x;
  let t = x * x2 / 6, s = t;
  for (let n = 4; Math.abs(t) > 1e-17 * Math.abs(s); n += 2) { t *= x2 / (n * (n + 1)); s += t; }
  return s;
}
// Anomalía excéntrica (e < 1) o hiperbólica (e > 1) para una anomalía media.
function anomalia(M, e) {
  if (e > 1) {
    // e·sinh H − H = (e − 1)·sinh H + (sinh H − H): así no se pierden cifras con e cerca de 1 y H cerca de cero.
    // La raíz queda entre 0 y asinh(|M| / (e − 1)); Newton, y bisección si se sale.
    const m = Math.abs(M), d = e - 1;
    if (!m) return 0;
    const f = H => d * Math.sinh(H) + sinhMenos(H) - m, df = H => d * Math.cosh(H) + 2 * Math.sinh(H / 2) ** 2;
    // asinh(x) ≈ ln(2x) cuando x no cabe en un número.
    const asinhDe = (num, den) => Number.isFinite(num / den) ? Math.asinh(num / den) : Math.LN2 + Math.log(num) - Math.log(den);
    let a = 0, b = Math.min(asinhDe(m, d), Math.cbrt(6) * Math.cbrt(m) + Math.asinh(m)), H = Math.min(asinhDe(m, e), b);
    for (let i = 0; i < 200; i++) {
      const v = f(H);
      if (v > 0) b = H; else a = H;
      let nueva = H - v / df(H);
      if (!(nueva > a && nueva < b)) nueva = (a + b) / 2;
      if (Math.abs(nueva - H) <= 1e-15 * Math.abs(nueva) || b - a <= 1e-15 * b) { H = nueva; break; }
      H = nueva;
    }
    // Con la raíz al borde de lo que cabe en un número, se queda el extremo que no desborda.
    if (!Number.isFinite(Math.sinh(H))) H = a;
    return Math.sign(M) * H;
  }
  M = Math.atan2(Math.sin(M), Math.cos(M));
  let a = -Math.PI, b = Math.PI, E = e < 0.8 ? M : Math.sign(M || 1) * Math.PI;
  for (let i = 0; i < 80; i++) {
    const f = E - e * Math.sin(E) - M;
    if (f > 0) b = E; else a = E;
    let nueva = E - f / (1 - e * Math.cos(E));
    if (!(nueva >= a && nueva <= b)) nueva = (a + b) / 2;
    if (Math.abs(nueva - E) < 1e-15 * (1 + Math.abs(E))) return nueva;
    E = nueva;
  }
  return E;
}
// Posición y velocidad relativas. Ángulos en radianes; a es negativo en las órbitas abiertas.
// Ejes del plano de la órbita: P hacia el periastro y Q a 90° en el sentido del movimiento.
function ejes(i, nodo, periastro) {
  const [co, so, cn, sn, ci, si] = [Math.cos(periastro), Math.sin(periastro), Math.cos(nodo), Math.sin(nodo), Math.cos(i), Math.sin(i)];
  return [[co * cn - so * sn * ci, co * sn + so * cn * ci, so * si], [-so * cn - co * sn * ci, -so * sn + co * cn * ci, co * si]];
}
function deElementos(mu, { a, e = 0, i = 0, nodo = 0, periastro = 0, media = 0 }) {
  const E = anomalia(media, e), n = Math.sqrt(mu / Math.abs(a) ** 3);
  let x, y, vx, vy;
  if (e > 1) {
    const ch = Math.cosh(E), sh = Math.sinh(E), b = -a * Math.sqrt(e * e - 1), E1 = n / (e * ch - 1);
    [x, y, vx, vy] = [-a * (e - ch), b * sh, a * sh * E1, b * ch * E1];
  } else {
    const c = Math.cos(E), s = Math.sin(E), b = a * Math.sqrt((1 - e) * (1 + e)), E1 = n / (1 - e * c);
    [x, y, vx, vy] = [a * (c - e), b * s, -a * s * E1, b * c * E1];
  }
  const [P, Q] = ejes(i, nodo, periastro);
  return { x: P.map((p, k) => p * x + Q[k] * y), v: P.map((p, k) => p * vx + Q[k] * vy) };
}
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vuelta = a => (a % TAU + TAU) % TAU;
// La órbita que seguiría un cuerpo si solo actuara la masa que rodea.
function aElementos(mu, x, v) {
  const r = Math.hypot(...x), h = cruz(x, v), H = Math.hypot(...h), v2 = punto(v, v), rv = punto(x, v);
  const exc = x.map((p, k) => ((v2 - mu / r) * p - rv * v[k]) / mu), e = Math.hypot(...exc), a = 1 / (2 / r - v2 / mu);
  if (!(H > 0) || !Number.isFinite(a)) return null;
  // Con atan2 y no con acos, que cerca de 0° y 180° convierte un error de 1e-16 en uno de 1e-8.
  const N = Math.hypot(h[0], h[1]), i = Math.atan2(N, h[2]);
  const nodoDefinido = N > 1e-12 * H, nodo = nodoDefinido ? Math.atan2(h[0], -h[1]) : 0;
  // Ejes del plano: hacia el nodo y 90° después.
  const u = [Math.cos(nodo), Math.sin(nodo), 0], w = cruz(h.map(c => c / H), u);
  const periastro = e > 1e-10 ? Math.atan2(punto(exc, w), punto(exc, u)) : 0;
  const f = Math.atan2(punto(x, w), punto(x, u)) - periastro;
  let media;
  if (e < 1) {
    const E = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(f), e + Math.cos(f));
    media = vuelta(E - e * Math.sin(E));
  } else {
    const E = Math.asinh(rv / (e * Math.sqrt(mu * Math.abs(a))));
    media = e * Math.sinh(E) - E;
  }
  return { a, e, i, nodo: vuelta(nodo), periastro: vuelta(periastro), media, nodoDefinido };
}

// Muchos cuerpos que se atraen entre sí. Integra por extrapolación (Gragg–Bulirsch–Stoer), con el paso
// que pida la precisión: los acercamientos se siguen de cerca y los tramos tranquilos, a zancadas.
const SERIE = [2, 4, 6, 8, 10, 12, 14, 16];
class Cuerpos {
  constructor(G, c, { precision = 1e-11, relatividad = true } = {}) {
    Object.assign(this, { G, c, precision, relatividad, tiempo: 0, n: 0, m: [], r: [], eventos: [], paso: 0, evaluaciones: 0 });
    this.y = new Float64Array(0);
  }
  poner(m, r, x, v) {
    const n = this.n, y = new Float64Array(6 * (n + 1));
    for (let k = 0; k < 3 * n; k++) { y[k] = this.y[k]; y[3 * (n + 1) + k] = this.y[3 * n + k]; }
    for (let k = 0; k < 3; k++) { y[3 * n + k] = x[k]; y[3 * (n + 1) + 3 * n + k] = v[k]; }
    this.m.push(m);
    this.r.push(r);
    this.n = n + 1;
    this.memoria(y);
  }
  quitar(i) {
    const n = this.n, y = new Float64Array(6 * (n - 1));
    for (let j = 0, k = 0; j < n; j++) if (j !== i) {
      for (let d = 0; d < 3; d++) {
        y[3 * k + d] = this.y[3 * j + d]; y[3 * (n - 1) + 3 * k + d] = this.y[3 * n + 3 * j + d];
      }
      k++;
    }
    this.m.splice(i, 1);
    this.r.splice(i, 1);
    this.n = n - 1;
    this.memoria(y);
  }
  // previo: el estado al empezar el paso que se revisa en busca de contactos.
  memoria(y, previo = y.slice()) {
    this.y = y;
    const nuevo = () => new Float64Array(y.length);
    Object.assign(this, { f0: nuevo(), f: nuevo(), a: nuevo(), b: nuevo(), tabla: SERIE.map(nuevo), previo });
    this.paso = 0;
  }
  x(i) { return [0, 1, 2].map(k => this.y[3 * i + k]); }
  v(i) { return [0, 1, 2].map(k => this.y[3 * (this.n + i) + k]); }
  fijar(i, x, v) {
    for (let k = 0; k < 3; k++) { this.y[3 * i + k] = x[k]; this.y[3 * (this.n + i) + k] = v[k]; }
    this.paso = 0;
  }
  // Centro de masas de los cuerpos indicados (todos, si no se dicen).
  centro(lista = this.m.map((_, i) => i)) {
    let M = 0;
    const x = [0, 0, 0], v = [0, 0, 0];
    for (const i of lista) {
      M += this.m[i];
      for (let k = 0; k < 3; k++) { x[k] += this.m[i] * this.y[3 * i + k]; v[k] += this.m[i] * this.y[3 * (this.n + i) + k]; }
    }
    // Sin masa, el punto medio: así dos piedras que chocan no dan NaN.
    if (!(M > 0)) return { masa: 0, x: lista.length ? [0, 1, 2].map(k => lista.reduce((t, i) => t + this.y[3 * i + k], 0) / lista.length) : [0, 0, 0],
      v: lista.length ? [0, 1, 2].map(k => lista.reduce((t, i) => t + this.y[3 * (this.n + i) + k], 0) / lista.length) : [0, 0, 0] };
    return { masa: M, x: x.map(c => c / M), v: v.map(c => c / M) };
  }
  centrar() {
    const { x, v } = this.centro();
    for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) { this.y[3 * i + k] -= x[k]; this.y[3 * (this.n + i) + k] -= v[k]; }
  }
  derivar(y, f) {
    const { n, m, G } = this, p = 3 * n;
    this.evaluaciones++;
    for (let k = 0; k < p; k++) { f[k] = y[p + k]; f[p + k] = 0; }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = y[3 * j] - y[3 * i], dy = y[3 * j + 1] - y[3 * i + 1], dz = y[3 * j + 2] - y[3 * i + 2];
        const r2 = dx * dx + dy * dy + dz * dz, g = G / (r2 * Math.sqrt(r2)), gi = g * m[j], gj = g * m[i];
        const a = p + 3 * i, b = p + 3 * j;
        f[a] += gi * dx; f[a + 1] += gi * dy; f[a + 2] += gi * dz;
        f[b] -= gj * dx; f[b + 1] -= gj * dy; f[b + 2] -= gj * dz;
      }
    }
    if (this.relatividad) this.corregir(y, f);
  }
  // Primera corrección de la relatividad general (1PN) en cada par: hace girar las órbitas. Es la fórmula de dos cuerpos
  // en coordenadas armónicas, repartida según las masas para no mover el centro de masas. Omite los términos de tres
  // cuerpos de Einstein, Infeld y Hoffmann, del orden de la gravedad de un tercero en la escala de c².
  corregir(y, f) {
    const { n, m, G } = this, p = 3 * n, c2 = this.c * this.c;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const M = m[i] + m[j];
      if (!(M > 0)) continue;
      const mu = G * M, nu = m[i] * m[j] / (M * M), a = 3 * i, b = 3 * j;
      const x = y[a] - y[b], Y = y[a + 1] - y[b + 1], z = y[a + 2] - y[b + 2];
      const u = y[p + a] - y[p + b], v = y[p + a + 1] - y[p + b + 1], w = y[p + a + 2] - y[p + b + 2];
      const r = Math.sqrt(x * x + Y * Y + z * z), v2 = u * u + v * v + w * w, rr = (x * u + Y * v + z * w) / r;
      const q = mu / (c2 * r * r);
      const A = q * ((4 + 2 * nu) * mu / r - (1 + 3 * nu) * v2 + 1.5 * nu * rr * rr) / r, B = q * (4 - 2 * nu) * rr;
      const fi = m[j] / M, fj = m[i] / M, dx = A * x + B * u, dy = A * Y + B * v, dz = A * z + B * w;
      f[p + a] += dx * fi; f[p + a + 1] += dy * fi; f[p + a + 2] += dz * fi;
      f[p + b] -= dx * fj; f[p + b + 1] -= dy * fj; f[p + b + 2] -= dz * fj;
    }
  }
  // Tiempo característico: lo que tardaría el par más rápido en recorrer la distancia que lo separa.
  escala() {
    const { n, m, y, G } = this, p = 3 * n;
    let menor = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let r2 = 0, v2 = 0;
      for (let k = 0; k < 3; k++) { r2 += (y[3 * j + k] - y[3 * i + k]) ** 2; v2 += (y[p + 3 * j + k] - y[p + 3 * i + k]) ** 2; }
      const mu = G * (m[i] + m[j]);
      if (v2 > 0 && r2 > 0) menor = Math.min(menor, r2 / v2);
      if (mu > 0) menor = Math.min(menor, Math.sqrt(r2) ** 3 / mu);
    }
    return Math.sqrt(menor);
  }
  // Un intento de paso h. El error se mide contra la separación y la rapidez del par más cercano. Devuelve el error relativo a la precisión pedida y deja el resultado en this.a.
  intentar(h, { talla, rapidez }) {
    const { y, f0, f, tabla } = this, n = y.length, p = n / 2;
    let { a, b } = this, anterior = Infinity;
    for (let j = 0; j < SERIE.length; j++) {
      const pasos = SERIE[j], s = h / pasos;
      for (let k = 0; k < n; k++) { a[k] = y[k]; b[k] = y[k] + s * f0[k]; }
      for (let q = 1; q < pasos; q++) {
        this.derivar(b, f);
        for (let k = 0; k < n; k++) { const t = a[k] + 2 * s * f[k]; a[k] = b[k]; b[k] = t; }
      }
      this.derivar(b, f);
      const fila = tabla[j];
      for (let k = 0; k < n; k++) fila[k] = 0.5 * (a[k] + b[k] + s * f[k]);
      // Extrapolación a paso cero; en fila 0 queda siempre el mejor valor.
      let error = 0;
      for (let q = j - 1; q >= 0; q--) {
        const razon = 1 / ((SERIE[j] / SERIE[q]) ** 2 - 1), alta = tabla[q + 1], baja = tabla[q];
        for (let k = 0; k < n; k++) baja[k] = alta[k] + (alta[k] - baja[k]) * razon;
      }
      if (j > 2) {
        for (let i = 0; i < this.n; i++) for (const d of [3 * i, p + 3 * i]) {
          const e = Math.hypot(tabla[0][d] - tabla[1][d], tabla[0][d + 1] - tabla[1][d + 1], tabla[0][d + 2] - tabla[1][d + 2]);
          const escala = d < p ? talla : rapidez;
          error = Math.max(error, e / (escala * this.precision));
        }
        if (error <= 1) return { error, orden: 2 * j + 1 };
        if (!(error < 1e4 * anterior) || !Number.isFinite(error)) return { error: Infinity, orden: 3 };
        anterior = error;
      }
    }
    return { error: anterior, orden: 2 * SERIE.length - 1 };
  }
  // tope: evaluaciones de la fuerza; hasta: hora (Date.now) en que se deja de trabajar. Sin llegar al final, devuelve false.
  avanzar(dt, tope = Infinity, hasta = Infinity) {
    const fin = this.tiempo + dt, sentido = Math.sign(dt), desde = this.evaluaciones, inicio = this.tiempo;
    if (!dt || !this.n) return true;
    while (sentido * (fin - this.tiempo) > 1e-13 * Math.abs(dt)) {
      // Una alta o un cambio puede dejar cuerpos tocándose antes de calcular la fuerza.
      if (!this.paso) this.unirContactos(this.tocando());
      // Uno solo, también si los demás se le unieron en este avance: sigue en línea recta.
      if (this.n === 1) {
        for (let k = 0; k < 3; k++) this.y[k] += (fin - this.tiempo) * this.y[3 + k];
        break;
      }
      if (this.evaluaciones - desde > tope) return false;
      // Al menos un paso por llamada: si no, un cuadro que ya empezó tarde no avanzaría nunca.
      if (this.tiempo !== inicio && Date.now() > hasta) return false;
      const natural = this.escala();
      if (!(natural > 0)) return false;
      // El error se compara con el tamaño del par más cercano: así cuentan también las lunas.
      const cercano = this.parCercano();
      let h = Math.min(this.paso || 0.5 * natural, 4 * natural);
      const resto = Math.abs(fin - this.tiempo), cabe = h >= resto;
      if (cabe) h = resto;
      if (this.tiempo + sentido * h === this.tiempo) return false;
      this.derivar(this.y, this.f0);
      const { error, orden } = this.intentar(sentido * h, cercano);
      if (!(error <= 1)) {
        this.paso = h * (Number.isFinite(error) ? Math.max(0.1, 0.8 * error ** (-1 / orden)) : 0.25);
        if (this.paso < 1e-14 * natural) return false;
        continue;
      }
      this.previo.set(this.y);
      const contacto = this.buscarContacto(sentido * h, this.tabla[0]);
      if (contacto) {
        // El cúbico localiza el contacto. Solo cerca de un choque se acorta el paso para afinarlo.
        if (h > Math.cbrt(this.precision) * natural && h / 2 >= Number.EPSILON * Math.abs(this.tiempo)) {
          this.paso = h / 2;
          continue;
        }
        const tramo = sentido * h * contacto.t;
        if (contacto.t === 1) this.y.set(this.tabla[0]);
        else if (tramo) {
          if (!(this.intentar(tramo, cercano).error <= 1)) {
            this.paso = h / 2;
            continue;
          }
          this.y.set(this.tabla[0]);
        }
        this.tiempo = cabe && contacto.t === 1 ? fin : this.tiempo + tramo;
        const pares = this.tocando(this.precision) || [];
        pares.push(contacto.par);
        pares.sort(([i, j], [k, l]) => i - k || j - l);
        this.unirContactos(pares);
        continue;
      }
      this.y.set(this.tabla[0]);
      this.tiempo = cabe ? fin : this.tiempo + sentido * h;
      const crece = Math.min(2.5, 0.85 * Math.max(error, 1e-8) ** (-1 / orden));
      this.paso = cabe && this.paso ? Math.max(this.paso, h * crece) : h * crece;
    }
    this.tiempo = fin;
    return true;
  }
  // Separación y rapidez del par más cercano.
  parCercano() {
    const { n, y } = this, p = 3 * n;
    let talla = Infinity, rapidez = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const r = Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
      if (r > 0) talla = Math.min(talla, r);
      const v = Math.hypot(y[p + 3 * j] - y[p + 3 * i], y[p + 3 * j + 1] - y[p + 3 * i + 1], y[p + 3 * j + 2] - y[p + 3 * i + 2]) +
        (r > 0 ? Math.sqrt(this.G * (this.m[i] + this.m[j]) / talla) : 0);
      // Un par sin masa y en reposo no aporta una escala de rapidez.
      if (v > 0) rapidez = Math.min(rapidez, v);
    }
    return { talla: Number.isFinite(talla) ? talla : 1, rapidez: Number.isFinite(rapidez) ? rapidez : 1 };
  }
  distanciaContacto(i, j) {
    const suma = this.r[i] + this.r[j];
    if (!this.relatividad) return suma;
    const factor = 2 * this.G / this.c ** 2;
    const a = factor * this.m[i], b = factor * this.m[j];
    // El radio inicial del horizonte está redondeado.
    if ((a > 0 && Math.abs(this.r[i] - a) <= 1e-7 * a) ||
        (b > 0 && Math.abs(this.r[j] - b) <= 1e-7 * b)) {
      const total = this.m[i] + this.m[j], nu = (this.m[i] / total) * (this.m[j] / total);
      return Math.max(suma, 2 * (a + b) * (1 + nu));
    }
    return suma;
  }
  buscarContacto(h, final) {
    let primero;
    for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) {
      const suma = this.distanciaContacto(i, j);
      if (!(suma > 0)) continue;
      const t = this.primerContacto(i, j, h, suma, final);
      if (t !== null && (!primero || t < primero.t)) primero = { t, par: [i, j] };
    }
    return primero;
  }
  tocando(margen = 8 * Number.EPSILON) {
    const { y } = this;
    let pares;
    for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) {
      const suma = this.distanciaContacto(i, j);
      if (!(suma > 0)) continue;
      const distancia = Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
      // Los cruces simultáneos pueden diferir dentro de la precisión con que se integran.
      if (distancia <= suma * (1 + margen)) (pares ||= []).push([i, j]);
    }
    return pares;
  }
  // Se respetan los contactos simultáneos aunque al unirse dos cambie su posición.
  unirContactos(pares) {
    while (pares?.length) {
      for (let k = 0; k < pares.length; k++) {
        const [i, j] = pares[k];
        if (i === j) continue;
        const [g, p] = this.m[i] >= this.m[j] ? [i, j] : [j, i], { masa, x, v } = this.centro([i, j]);
        this.eventos.push({ tipo: 'choque', tiempo: this.tiempo, queda: g, absorbido: p });
        this.m[g] = masa;
        this.r[g] = Math.cbrt(this.r[g] ** 3 + this.r[p] ** 3);
        this.fijar(g, x, v);
        this.alUnir?.(g, p);
        this.quitar(p);
        const indice = i => { const j = i === p ? g : i; return j > p ? j - 1 : j; };
        for (let l = k + 1; l < pares.length; l++) pares[l] = pares[l].map(indice);
      }
      // Un remanente puede tocar a otro cuerpo en este mismo instante.
      pares = this.tocando();
    }
  }
  // Descarte rápido, sin crear nada: a mitad del paso están más lejos de lo que da tiempo a acercarse en medio paso.
  // Sobre la misma curva de Hermite que primerContacto.
  lejos(i, j, h, suma, y) {
    const { previo, n } = this, p = 3 * n;
    let medio = 0, rapidez = 0;
    for (let k = 0; k < 3; k++) {
      const a = previo[3 * j + k] - previo[3 * i + k], b = y[3 * j + k] - y[3 * i + k];
      const u = h * (previo[p + 3 * j + k] - previo[p + 3 * i + k]), w = h * (y[p + 3 * j + k] - y[p + 3 * i + k]);
      const c2 = 3 * (b - a) - 2 * u - w, c3 = 2 * (a - b) + u + w, r = a + 0.5 * (u + 0.5 * (c2 + 0.5 * c3));
      medio += r * r;
      rapidez += (Math.abs(u) + 2 * Math.abs(c2) + 3 * Math.abs(c3)) ** 2;
    }
    return Math.sqrt(medio) - Math.sqrt(rapidez) / 2 > suma;
  }
  // Primer momento del último paso, como fracción de 0 a 1, en que dos cuerpos están a menos de «suma», o null.
  // La separación sigue la curva de Hermite de posiciones y velocidades, un cúbico en cada eje, y su cuadrado D es un
  // polinomio de grado 6. Entre dos raíces de D′ la distancia solo crece o solo decrece: basta mirar sus extremos y,
  // en el primer tramo que baja de «suma», buscar el cruce. No depende de muestras ni de cómo se dividió el avance.
  primerContacto(i, j, h, suma, y = this.y) {
    if (this.lejos(i, j, h, suma, y)) return null;
    const { previo, n } = this, p = 3 * n, ejes = [];
    for (let k = 0; k < 3; k++) {
      const a = previo[3 * j + k] - previo[3 * i + k], b = y[3 * j + k] - y[3 * i + k];
      const u = h * (previo[p + 3 * j + k] - previo[p + 3 * i + k]), w = h * (y[p + 3 * j + k] - y[p + 3 * i + k]);
      const c2 = 3 * (b - a) - 2 * u - w, c3 = 2 * (a - b) + u + w;
      ejes.push([a, u, c2, c3]);
    }
    const r = t => ejes.map(([a, u, c2, c3]) => a + t * (u + t * (c2 + t * c3)));
    // Más cerca que el redondeo de las coordenadas ya es tocarse: por debajo de eso, la distancia no se distingue de cero.
    const ruido = 8 * Number.EPSILON * Math.max(...ejes.flat().map(Math.abs));
    const D = t => r(t).reduce((s, v) => s + v * v, 0), limite = (suma + ruido) ** 2;
    // D′ = 2 Σ r·r′, evaluada así para no perder cifras; sus derivadas, con los coeficientes de D.
    const D1 = t => 2 * ejes.reduce((s, [a, u, c2, c3]) => s + (a + t * (u + t * (c2 + t * c3))) * (u + t * (2 * c2 + 3 * t * c3)), 0);
    let coef = [0, 0, 0, 0, 0, 0, 0];
    for (const c of ejes) for (let q = 0; q < 4; q++) for (let s = 0; s < 4; s++) coef[q + s] += c[q] * c[s];
    const derivadas = [];
    for (let k = 1; k <= 6; k++) { coef = coef.slice(1).map((c, q) => c * (q + 1)); derivadas.push(coef); }
    const horner = c => t => c.reduceRight((s, v) => s * t + v, 0);
    const funciones = [D, D1, ...derivadas.slice(1).map(horner)];
    // Raíces de la derivada k en (a, b), de menor a mayor.
    const biseccion = (f, lo, hi) => {
      let flo = f(lo);
      for (let q = 0; q < 200; q++) {
        const m = (lo + hi) / 2;
        if (m <= lo || m >= hi) break;
        const fm = f(m);
        if (fm === 0) return [m, m];
        if (Math.sign(fm) === Math.sign(flo)) { lo = m; flo = fm; } else hi = m;
      }
      return [lo, hi];
    };
    const raices = (k, a, b) => {
      if (k >= funciones.length) return [];
      const f = funciones[k], puntos = [a, ...raices(k + 1, a, b), b], lista = [];
      for (let q = 0; q + 1 < puntos.length; q++) {
        const lo = puntos[q], hi = puntos[q + 1], flo = f(lo), fhi = f(hi);
        if (flo === 0 && q) lista.push(lo);
        else if (Math.sign(flo) * Math.sign(fhi) < 0) lista.push(...biseccion(f, lo, hi));
      }
      return lista;
    };
    // Tramos monótonos de D. En el primero cuyo extremo baja de «suma», el cruce.
    const puntos = [0, ...raices(1, 0, 1).filter(t => t > 0 && t < 1), 1];
    if (D(0) < limite) return 0;
    for (let q = 0; q + 1 < puntos.length; q++) {
      const lo = puntos[q], hi = puntos[q + 1];
      if (!(D(hi) < limite)) continue;
      const [, t] = biseccion(t => D(t) - limite, lo, hi);
      return t;
    }
    return null;
  }
  // Lo que la corrección relativista añade a la energía y al giro, par por par: con ella, los de dos cuerpos solos se
  // conservan salvo términos en 1/c⁴ (Blanchet, Living Reviews in Relativity). Con más cuerpos falta, como en
  // «corregir», lo que aportan de tres en tres.
  correccion() {
    const { n, m, G } = this, c2 = this.c * this.c, L = [0, 0, 0];
    let E = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const M = m[i] + m[j], reducida = m[i] * m[j] / M;
      if (!(reducida > 0)) continue;
      const [xi, xj, vi, vj] = [this.x(i), this.x(j), this.v(i), this.v(j)], x = xi.map((p, k) => p - xj[k]), v = vi.map((p, k) => p - vj[k]);
      const nu = reducida / M, r = Math.hypot(...x), v2 = punto(v, v), rr = punto(x, v) / r, g = G * M / r;
      E += reducida / c2 * (0.375 * (1 - 3 * nu) * v2 * v2 + 0.5 * g * ((3 + nu) * v2 + nu * rr * rr + g));
      const f = reducida / c2 * (0.5 * (1 - 3 * nu) * v2 + (3 + nu) * g);
      cruz(x, v).forEach((c, k) => { L[k] += f * c; });
    }
    return { E, L };
  }
  energia() {
    const { n, m, y, G } = this, p = 3 * n;
    let E = this.relatividad ? this.correccion().E : 0;
    for (let i = 0; i < n; i++) {
      E += 0.5 * m[i] * (y[p + 3 * i] ** 2 + y[p + 3 * i + 1] ** 2 + y[p + 3 * i + 2] ** 2);
      for (let j = i + 1; j < n; j++) E -= G * m[i] * m[j] / Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
    }
    return E;
  }
  giro() {
    const L = this.relatividad ? this.correccion().L : [0, 0, 0];
    for (let i = 0; i < this.n; i++) cruz(this.x(i), this.v(i)).forEach((c, k) => { L[k] += this.m[i] * c; });
    return L;
  }
}

// Halo de Hernquist (1990): una masa total M con la mitad dentro de 2.41 a.
const hernquist = {
  masa: (M, a, r) => M * (r / (r + a)) ** 2,
  circular: (G, M, a, r) => Math.sqrt(G * M * r) / (r + a),
  escape: (G, M, a, r) => Math.sqrt(2 * G * M / (r + a)),
  densidad: (M, a, r) => M * a / (TAU * r * (r + a) ** 3),
  // Velocidad media de sus estrellas en una dirección. Lejos del centro la fórmula exacta pierde cifras: se usa su serie.
  dispersion(G, M, a, r) {
    const q = r / a, s = q + 1;
    const f = q > 60 ? 1 / (5 * q) * (1 - 7 / (6 * q))
      : 12 * q * s ** 3 * Math.log(s / q) - q / s * (25 + q * (52 + q * (42 + 12 * q)));
    return Math.sqrt(Math.max(0, G * M / (12 * a) * (q > 60 ? 12 * f : f)));
  }
};
function erf(x) {
  // Serie cerca de cero y fracción continua lejos.
  if (x < 2.5) {
    let t = x, s = x;
    for (let n = 1; n < 60; n++) { t *= -x * x / n; s += t / (2 * n + 1); if (Math.abs(t) < 1e-17) break; }
    return 2 / Math.sqrt(Math.PI) * s;
  }
  let f = 0;
  for (let n = 40; n > 0; n--) f = n / 2 / (x + f);
  return 1 - Math.exp(-x * x) / (Math.sqrt(Math.PI) * (x + f));
}
// Frenado de una masa m que cruza un halo (fórmula de Chandrasekhar).
function friccion(G, M, a, m, r, v, coulomb) {
  if (!(v > 0)) return 0;
  const X = v / (Math.SQRT2 * hernquist.dispersion(G, M, a, r));
  const f = X < 1e-3 ? 4 * X ** 3 / (3 * Math.sqrt(Math.PI)) : erf(X) - 2 * X * Math.exp(-X * X) / Math.sqrt(Math.PI);
  return 4 * Math.PI * G * G * m * hernquist.densidad(M, a, r) * coulomb * f / (v * v);
}

module.exports = { UNIDADES, TAU, RAD, C, UA, PC, RSOL, DIA, MA, GM_SOL, anomalia, ejes, deElementos, aElementos, punto, cruz, Cuerpos, hernquist, erf, friccion };
