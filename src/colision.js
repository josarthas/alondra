'use strict';
// Dos galaxias que se encuentran.
const { UNIDADES, TAU, RAD, punto, hernquist, friccion } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { acotar, azar, campana, color, crearPuntos, pintarPunto } = require('./puntos.js');
const { POLVO, radioVisible, radioDisco, planoAlAzar } = require('./galaxia.js');
const { recordado } = require('./memoria.js');

// Cada galaxia es un halo que arrastra consigo miles de estrellas sin masa propia, como en Toomre y Toomre (1972).
// Los halos se atraen, se frenan al atravesarse y, si pierden bastante impulso, acaban en una sola.
const LOTES = 24, JUNTAS = 0.12, DURACION_JUNTAS = 1100;
// Tamaño del halo que da la velocidad de giro pedida a medio disco.
function halo(M, R, v) {
  const U = UNIDADES.galaxia, r = 0.5 * R;
  return positivo(v) ? acotar(Math.sqrt(U.G * M * r) / (v * U.kms) - r, 0.05 * R, 20 * R) : 0.7 * R;
}
// Cuánto frena cada halo al otro, con la fórmula de van der Marel et al. (2012, apéndice A). Su exponente para masas
// iguales es 0.15; con 0.26 salen a la vez su encuentro de la Vía Láctea con Andrómeda y la unión de los Ratones
// (Privon et al. 2013): el primer paso, con un 3 % de error, y la fusión, con un 50 %. Entre 1:1 y 1:10 se interpola.
function coulomb(razon) {
  const t = acotar(-Math.log10(razon), 0, 1), exponente = 0.26 + 0.74 * t, c = 0.17 * (1.22 / 0.17) ** t, piso = 0.02 * (1 - t);
  return (r, a) => Math.max(piso, exponente * Math.log(r / (c * a)));
}
// fijo: para comprobar el cálculo contra casos resueltos por otro camino.
function encuentro(d, fijo) {
  const U = UNIDADES.galaxia, G = U.G, m1 = d.masa_msol, m2 = d.masa2_msol, R1 = radioVisible(d);
  const R2 = positivo(d.radio2_kpc) || positivo(d.escala2_kpc) ? radioVisible(d, 2) : R1 * Math.sqrt(m2 / m1);
  const [a1, a2] = fijo?.a || [halo(m1, R1, d.rotacion_kms), halo(m2, R2, d.rotacion2_kms)];
  const menor = Math.min(m1, m2) / Math.max(m1, m2), logaritmo = coulomb(menor), haciaMayor = acotar(1 + Math.log10(menor), 0, 1);
  // El paso resuelve la vuelta de las estrellas de más adentro.
  const paso = acotar(Math.min(...[[m1, R1, a1], [m2, R2, a2]].map(([m, R, a]) => TAU * 0.08 * R / hernquist.circular(G, m, a, 0.08 * R))) / 36, 0.1, 4);
  const nucleo = fijo ? 0 : 0.01 * (a1 + a2);
  // Lo que un halo de masa M y tamaño a frena a otro de masa m y tamaño b.
  const freno = (M, a, m, b, r, v) => friccion(G, M, a, m, r, v, logaritmo(r, b)) * (m > M ? haciaMayor : 1);
  function acelerar(x, v) {
    const r = Math.hypot(...x) || 1e-9, s = Math.hypot(...v), g = -G * (m1 / (r + a1) ** 2 + m2 / (r + a2) ** 2) / Math.hypot(r, nucleo);
    const f = s > 0 && !fijo ? (freno(m1, a1, m2, a2, r + nucleo, s) + freno(m2, a2, m1, a1, r + nucleo, s)) / s : 0;
    return x.map((p, k) => g * p - f * v[k]);
  }
  function andar([x, v], h) {
    const mas = (p, q, t) => p.map((c, k) => c + t * q[k]);
    const k1 = acelerar(x, v), v2 = mas(v, k1, h / 2), k2 = acelerar(mas(x, v, h / 2), v2);
    const v3 = mas(v, k2, h / 2), k3 = acelerar(mas(x, v2, h / 2), v3), v4 = mas(v, k3, h), k4 = acelerar(mas(x, v3, h), v4);
    return [x.map((p, k) => p + h / 6 * (v[k] + 2 * v2[k] + 2 * v3[k] + v4[k])), v.map((p, k) => p + h / 6 * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]))];
  }
  const separadas = positivo(d.separacion_kpc), antes = [];
  let e;
  if (separadas) e = [[d.separacion_kpc, 0, 0], [(d.velocidad_radial_kms || 0) * U.kms, (d.velocidad_tangencial_kms || 0) * U.kms, 0]];
  else {
    // Con halos extensos no hay cónicas: la excentricidad dice la velocidad en el pericentro entre la circular (0)
    // y la de escape (1), que es la de quien llega desde muy lejos casi en reposo. Más de 1, más deprisa.
    const q = d.pericentro_kpc, exc = Number.isFinite(d.excentricidad) ? Math.max(0, d.excentricidad) : 1;
    const circular = G * q * q / Math.hypot(q, nucleo) * (m1 / (q + a1) ** 2 + m2 / (q + a2) ** 2), escape = 2 * G * (m1 / (q + a1) + m2 / (q + a2));
    e = [[q, 0, 0], [0, Math.sqrt(circular + exc * (escape - circular)), 0]];
    for (let k = 0, p = e, r = q; k < 3000 && r < 2.4 * (R1 + R2); k++) {
      p = andar(p, -paso);
      const nuevo = Math.hypot(...p[0]);
      if (nuevo < r && k > 5) break;
      r = nuevo;
      antes.push(p);
    }
  }
  const camino = antes.reverse(), origen = camino.length;
  camino.push(e);
  // Si vienen de lejos, hay que darles tiempo de llegar.
  const llegan = separadas && d.velocidad_radial_kms < 0 ? d.separacion_kpc / (-d.velocidad_radial_kms * U.kms) : 0, limite = Math.min(9000, (2600 + 2 * llegan) / paso);
  let juntas = 0;
  for (let k = 0; k < limite && juntas < DURACION_JUNTAS; k++) {
    camino.push(e = andar(e, paso));
    const r = Math.hypot(...e[0]);
    juntas = r < JUNTAS * (R1 + R2) ? juntas + paso : 0;
    // Un paso más después del punto más cercano, para que ese mínimo quede dentro del camino.
    if (r > 14 * (R1 + R2) && punto(...e) > 0 && punto(...camino.at(-2)) > 0) break;
  }
  return { m: [m1, m2], a: [a1, a2], R: [R1, R2], paso, camino, origen, coalescida: juntas >= DURACION_JUNTAS };
}
function colision(o) {
  const U = UNIDADES.galaxia, G = U.G, N = 19200, TAM = N / LOTES, puntos = crearPuntos(N), dado = azar(o.id ?? 'colision');
  const sorteo = Float32Array.from({ length: 6 * N }, dado), gauss = Float32Array.from({ length: 4 * N }, () => campana(dado));
  const x = new Float64Array(3 * N), v = new Float64Array(3 * N), luz = new Float32Array(N);
  const lotes = new Int32Array(LOTES);      // En qué paso va cada grupo de estrellas; -1, sin sembrar.
  // «tiempo» es el instante que se ve: todas las estrellas y los centros están en él. «meta», el pedido.
  // Con poco tiempo por cuadro, se trabaja hacia la meta por partes y solo se publica cuando todos llegan.
  let e, tiempo, meta, trabajo = null, centros, ancho, turno = 0;
  function preparar() {
    e = encuentro(o.datos);
    const [m1, m2] = e.m, f1 = m2 / (m1 + m2), f2 = m1 / (m1 + m2);
    // Dónde está cada centro en cada paso, con el centro de masas quieto.
    centros = new Float64Array(6 * e.camino.length);
    e.camino.forEach(([p], k) => { for (let j = 0; j < 3; j++) { centros[6 * k + j] = -f1 * p[j]; centros[6 * k + 3 + j] = f2 * p[j]; } });
    lotes.fill(-1);
    trabajo = null;
  }
  const ultimo = () => e.camino.length - 1, inicio = () => -e.origen * e.paso, fin = () => (ultimo() - e.origen) * e.paso;
  const pasoExacto = (t = tiempo) => t >= fin() ? ultimo() : acotar((t - inicio()) / e.paso, 0, ultimo());
  // Ejes de cada disco: su inclinación respecto de la órbita y el ángulo entre el nodo y el pericentro.
  function base(g) {
    const d = o.datos, i = (d[g ? 'inclinacion2_gr' : 'inclinacion_gr'] || 0) * RAD, n = (g ? Math.PI : 0) - (d[g ? 'periastro2_gr' : 'periastro_gr'] || 0) * RAD;
    const [cn, sn, ci, si] = [Math.cos(n), Math.sin(n), Math.cos(i), Math.sin(i)];
    return [[cn, sn, 0], [-sn * ci, cn * ci, si], [sn * si, -cn * si, ci]];
  }
  function sembrar(b) {
    const [m1, m2] = e.m, [w1, w2] = [Math.sqrt(m1 * e.R[0]), Math.sqrt(m2 * e.R[1])], reparto = acotar(w1 / (w1 + w2), 0.2, 0.8);
    const bases = [base(0), base(1)], [p0, v0] = e.camino[0];
    for (let i = b * TAM; i < (b + 1) * TAM; i++) {
      const [cual, tema, u, u3, u4, k] = sorteo.subarray(6 * i, 6 * i + 6), g = cual < reparto ? 0 : 1, R = e.R[g], [A, B, C] = bases[g];
      const nucleo = tema < 0.13, q = Math.sqrt(u), r = R * (nucleo ? Math.min(0.4, 0.045 * q / (1.03 - q)) : radioDisco(u, 3));
      const vc = hernquist.circular(G, e.m[g], e.a[g], r), f = TAU * u3, cf = Math.cos(f), sf = Math.sin(f), [e1, e2] = nucleo ? planoAlAzar(u4, k) : [A, B];
      const peso = (g ? m1 : -m2) / (m1 + m2), alto = nucleo ? 0 : 0.012 * R * gauss[4 * i], ruido = nucleo ? 0 : 0.04 * vc;
      for (let j = 0; j < 3; j++) {
        x[3 * i + j] = peso * p0[j] + r * (e1[j] * cf + e2[j] * sf) + alto * C[j];
        v[3 * i + j] = peso * v0[j] + vc * (e2[j] * cf - e1[j] * sf) + ruido * gauss[4 * i + j + 1];
      }
      const capa = i % 10 < 3 ? 1 : i % 10 === 3 && !nucleo ? 2 : 0, joven = u4 < 0.2 + 0.55 * r / R;
      const rgb = capa === 2 ? POLVO : color(nucleo ? (g ? 4500 : 4000) : joven ? (g ? 12000 : 8600) : g ? 5600 : 4700);
      const ancho = nucleo ? 0.03 + 0.2 * r / R : 0.06 + 0.1 * r / R, apretada = acotar(1.5 * (R / Math.max(...e.R)) ** 2, 0.08, 1);
      pintarPunto(puntos, i, capa, rgb, capa ? R * (capa === 2 ? 0.02 + 0.05 * k : ancho) : 0.9 + 0.9 * k ** 7);
      luz[i] = capa === 2 ? 0.22 : capa ? 9e-4 / ancho ** 2 : (0.34 + 0.45 * k ** 7) * apretada;
    }
    lotes[b] = 0;
    puntos.estilo++;
  }
  function empujar(i0, i1, k, h) {
    const [m1, m2] = e.m, [a1, a2] = e.a, g1 = h * G * m1, g2 = h * G * m2, [ax, ay, az, bx, by, bz] = centros.subarray(6 * k, 6 * k + 6);
    for (let i = i0; i < i1; i += 3) {
      const px = x[i], py = x[i + 1], pz = x[i + 2];
      let dx = ax - px, dy = ay - py, dz = az - pz, r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, f = g1 / ((r + a1) * (r + a1) * r);
      let vx = f * dx, vy = f * dy, vz = f * dz;
      dx = bx - px; dy = by - py; dz = bz - pz;
      r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
      f = g2 / ((r + a2) * (r + a2) * r);
      vx += f * dx; vy += f * dy; vz += f * dz;
      v[i] += vx; v[i + 1] += vy; v[i + 2] += vz;
    }
  }
  // Lleva un grupo de estrellas hasta un paso. El salto de rana es reversible: hacia atrás recorre el mismo camino.
  function llevar(b, hasta) {
    const s = Math.sign(hasta - lotes[b]), h = s * e.paso, i0 = 3 * b * TAM, i1 = i0 + 3 * TAM;
    if (!s) return;
    let k = lotes[b];
    empujar(i0, i1, k, h / 2);
    while (k !== hasta) {
      for (let i = i0; i < i1; i++) x[i] += h * v[i];
      k += s;
      empujar(i0, i1, k, k === hasta ? h / 2 : h);
    }
    lotes[b] = k;
  }
  // Cada grupo es independiente y avanza por tramos cortos: con poco tiempo, el trabajo sigue en el cuadro siguiente.
  // La imagen y el reloj cambian juntos, cuando todos los grupos llegan al mismo paso. Devuelve si llegaron.
  function seguir(limite) {
    const hasta = limite ? Date.now() + limite : Infinity, p = puntos.x;
    if (!trabajo || !limite) trabajo = pasoExacto(meta);
    const exacto = trabajo, k = Math.floor(exacto), dt = (exacto - k) * e.paso;
    for (let j = 0; j < LOTES; j++) {
      const b = (turno + j) % LOTES;
      if (lotes[b] < 0) sembrar(b);
      while (lotes[b] !== k) {
        llevar(b, lotes[b] + Math.sign(k - lotes[b]) * Math.min(Math.abs(k - lotes[b]), 24));
        if (Date.now() > hasta) { turno = b; return false; }
      }
    }
    for (let i = 0; i < N; i++) {
      for (let q = 0; q < 3; q++) p[4 * i + q] = x[3 * i + q] + dt * v[3 * i + q];
      p[4 * i + 3] = luz[i];
    }
    tiempo = exacto === 0 ? inicio() : exacto === ultimo() ? fin() : inicio() + exacto * e.paso;
    trabajo = null;
    turno = 0;
    puntos.version++;
    // Distancia que abarca casi todas las estrellas, colas incluidas.
    const lejos = [];
    for (let i = 0; i < N; i += 41) lejos.push(Math.hypot(p[4 * i], p[4 * i + 1], p[4 * i + 2]));
    ancho = lejos.sort((a, b) => a - b)[Math.floor(0.95 * lejos.length)];
    return true;
  }
  function centro(g) {
    const k = pasoExacto(), i = Math.floor(k), j = Math.min(i + 1, ultimo());
    return [0, 1, 2].map(q => centros[6 * i + 3 * g + q] * (1 - k + i) + centros[6 * j + 3 * g + q] * (k - i));
  }
  // Punto de vista: el que deja ver más de cara los dos discos sin perder de vista el plano de la órbita.
  function mirador() {
    const normales = [base(0)[2], base(1)[2]];
    let mejor = null;
    for (let alto = 0.25; alto < 1.5; alto += 0.15) for (let giro = 0; giro < TAU; giro += TAU / 24) {
      const ojo = [Math.sin(giro) * Math.cos(alto), -Math.cos(giro) * Math.cos(alto), Math.sin(alto)], [a, b] = normales.map(n => Math.abs(punto(n, ojo)));
      const nota = 1.2 * Math.min(a, b, 0.85) + 0.5 * Math.min(Math.max(a, b), 0.9) + 0.5 * ojo[2];
      if (!mejor || nota > mejor[0] + 1e-9) mejor = [nota, alto, giro];
    }
    return mejor.slice(1);
  }
  function separacion() { const [a, b] = [centro(0), centro(1)]; return Math.hypot(...a.map((c, k) => c - b[k])); }
  function comenzar() { preparar(); tiempo = meta = inicio(); seguir(); }
  comenzar();
  return {
    U, comenzar, puntos, eventos: [],
    get tiempo() { return tiempo; },
    get limites() { return [inicio(), fin()]; },
    // Un momento vistoso, para las imágenes fijas.
    get sugerido() { return acotar(o.datos.tiempo_ma ?? (positivo(o.datos.separacion_kpc) ? inicio() : 220), inicio(), fin()); },
    get ritmo() { return Math.max(18, (fin() - inicio()) / 75); },
    get separacion() { return separacion(); },
    get vista() { return mirador(); },
    get alcance() { const R = Math.max(...e.R); return Math.max(Math.min(1.15 * ancho, 1.1 * separacion() + 4 * R), 1.3 * R); },
    get cuerpos() { return [0, 1].map(g => ({ id: String(g + 1), tipo: 'galaxia', masa: e.m[g], radio: e.R[g], x: centro(g), datos: {}, huella: [] })); },
    // Sin límite, el avance cuenta desde el instante que se ve y termina en esta llamada.
    // Con límite (un cuadro de la animación), se suma a lo pedido aunque aún no se vea.
    avanzar(dt, limite) {
      // Al invertir el sentido, se parte del instante que se ve.
      if (limite && dt * (meta - tiempo) < 0) { meta = tiempo; trabajo = null; }
      meta = acotar((limite ? meta : tiempo) + dt, inicio(), fin());
      return seguir(limite);
    },
    // Se recalcula el encuentro entero con los datos nuevos y se vuelve al mismo instante.
    cambiar(nuevo) { o = nuevo; preparar(); tiempo = meta = acotar(tiempo, inicio(), fin()); seguir(); return true; }
  };
}

const duracion = e => (e.camino.length - 1) * e.paso;
// El encuentro solo para leerlo. Dentro de describir, que pide el ritmo y los números, se calcula una vez.
const encuentroLeido = d => recordado('encuentro', d, () => encuentro(d));

// El dibujo interpola los centros en línea recta. Proyectar el origen da el mínimo del tramo.
function minimoEnTramo(camino, i) {
  const [x, v] = camino[i], [y, w] = camino[i + 1], delta = y.map((p, k) => p - x[k]);
  const largo2 = punto(delta, delta), f = largo2 ? acotar(-punto(x, delta) / largo2, 0, 1) : 0;
  return { k: i + f, r: Math.hypot(...x.map((p, k) => p + f * delta[k])), v: Math.hypot(...v.map((p, k) => p + f * (w[k] - p))) };
}

function primerPaso(camino, origen) {
  if (!camino[origen][1][1]) {
    // En un choque frontal el primer cruce da cero, incluso si el frenado dejó un mínimo antes.
    const cruce = camino.findIndex(([x], i) => i > origen && x[0] <= 0);
    if (cruce > origen) return { ...minimoEnTramo(camino, cruce - 1), r: 0 };
  }
  const radios = camino.map(([x]) => Math.hypot(...x));
  // La cuerda del primer tramo puede acercarse al centro aunque la órbita salga hacia afuera.
  if (punto(...camino[origen]) < 0 && radios[origen] <= radios[origen + 1]) {
    const inicio = minimoEnTramo(camino, origen);
    if (inicio.k > origen) return inicio;
  }
  const k = radios.findIndex((r, i) => i > origen && i < radios.length - 1 && r <= radios[i - 1] && r < radios[i + 1]);
  if (k < 0) return null;
  const a = minimoEnTramo(camino, k - 1), b = minimoEnTramo(camino, k);
  return a.r <= b.r ? a : b;
}

function calcular(o, poner) {
  const d = o.datos, U = UNIDADES.galaxia;
  const { camino, paso, origen, R, coalescida } = encuentroLeido(d), cerca = JUNTAS * (R[0] + R[1]);
  poner('radio_kpc', R[0]);
  poner('radio2_kpc', R[1]);
  // El primer acercamiento y, si llega, el momento en que ya no se separan.
  const separadas = positivo(d.separacion_kpc);
  const minimo = separadas ? primerPaso(camino, origen) : { k: origen, v: Math.hypot(...camino[origen][1]) };
  if (!minimo) return;
  const t = (minimo.k - origen) * paso;
  poner('velocidad_kms', minimo.v / U.kms, true);
  if (separadas) {
    poner('pericentro_kpc', minimo.r, true);
    poner('encuentro_ma', t, true);
  }
  if (coalescida) {
    // La cercanía debe sostenerse y la fusión empieza, como pronto, en el primer paso.
    let j = camino.length - 1;
    while (j > Math.floor(minimo.k) && Math.hypot(...camino[j - 1][0]) < cerca) j--;
    poner('fusion_ma', Math.max(t, (j - origen) * paso), true);
  }
}
function avisos(o) {
  const d = o.datos;
  const radio2 = !positivo(d.radio2_kpc), escala2 = radio2 && positivo(d.escala2_kpc);
  return ['sim-colision', 'galaxia-ilustrativa',
    ...(positivo(d.rotacion_kms) && positivo(d.rotacion2_kms) ? [] : ['halo-supuesto']),
    ...(!positivo(d.radio_kpc) || escala2 ? ['radio-por-escala'] : []),
    ...(radio2 && !escala2 ? ['radio-por-masa'] : [])];
}
// Millones de años que pasan por segundo de imagen.
const ritmo = o => Math.max(18, duracion(encuentroLeido(o.datos)) / 75);

module.exports = { colision, encuentro, halo, calcular, avisos, ritmo };
