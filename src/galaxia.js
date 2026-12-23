'use strict';
// Una galaxia entera como un solo objeto: disco, bulbo, brazos de densidad y barra, con su curva de giro.
// Las piezas del disco también las usa colision.js.
const { UNIDADES, TAU, RAD, cruz } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { acotar, suave, azar, campana, color, crearPuntos, pintarPunto } = require('./puntos.js');

const FORMAS = ['espiral', 'barrada', 'lenticular', 'eliptica', 'irregular', 'anular'];
const ROSA = [1, 0.28, 0.42], POLVO = [0, 0, 0];
// Fracción del radio que encierra una parte u de un disco exponencial cortado en 1. k: cuántas escalas caben.
function radioDisco(u, k) {
  const total = 1 - (1 + k) * Math.exp(-k);
  let s = 0.5;
  for (let i = 0; i < 9; i++) {
    const e = Math.exp(-k * s);
    s = acotar(s - (1 - (1 + k * s) * e - u * total) / (k * k * s * e + 1e-9), 1e-4, 1);
  }
  return s;
}
// Dos direcciones perpendiculares de un plano orientado al azar.
function planoAlAzar(u, w) {
  const c = 2 * u - 1, s = Math.sqrt(1 - c * c), f = TAU * w, e1 = [Math.sin(f), -Math.cos(f), 0];
  return [e1, cruz([s * Math.cos(f), s * Math.sin(f), c], e1)];
}

// Velocidad de giro a cada distancia del centro: crece deprisa y luego se mantiene (Lang et al. 2020).
const NUCLEO = 0.07;                       // radio donde deja de crecer, en radios de la galaxia
const curvaGiro = (v0, r0, r) => v0 * 2 / Math.PI * Math.atan(r / r0);
const BARRA_IRREGULAR = 0.25, CORROTACION_BARRA = 1.2;
const vuelta = (R, v, r = 0.5 * R) => TAU * r / curvaGiro(v, NUCLEO * R, r);
function forma(o) {
  if (FORMAS.includes(o.subtipo)) return o.subtipo;
  const d = o.datos;
  return positivo(d.barra_kpc) ? 'barrada' : positivo(d.elipticidad) && !positivo(d.brazos) ? 'eliptica' : d.brazos === 0 ? 'lenticular' : 'espiral';
}
// La velocidad tope. Sin ella, la que corresponde a la masa encerrada en el radio visible.
// Radio visible del disco. Si solo llega la escala del disco exponencial, se toma 3.5 veces: ahí la luz baja a un 14 %
// de la que hay en el centro, cerca de donde los catálogos miden el borde óptico.
const POR_ESCALA = 3.5;
const radioVisible = (d, n = '') => positivo(d[`radio${n}_kpc`]) ? d[`radio${n}_kpc`] : POR_ESCALA * d[`escala${n}_kpc`];
function rapidezGiro(d) {
  const U = UNIDADES.galaxia;
  return positivo(d.rotacion_kms) ? d.rotacion_kms : Math.sqrt(U.G * d.masa_msol / radioVisible(d)) / U.kms;
}
const VIEJA = 0, JOVEN = 1, NACIMIENTO = 2, GAS = 3, BULBO = 4;
function galaxia(o) {
  const U = UNIDADES.galaxia, N = 32000, puntos = crearPuntos(N), dado = azar(o.id ?? 'galaxia');
  const sorteo = Float32Array.from({ length: 6 * N }, dado), gauss = Float32Array.from({ length: 2 * N }, () => campana(dado));
  const a = new Float32Array(N), fase = new Float64Array(N), omega = new Float32Array(N), z = new Float32Array(N);
  const papel = new Uint8Array(N), luz = new Float32Array(N), ejes = new Float32Array(6 * N);
  const manchas = Array.from({ length: 16 }, () => {
    const t = TAU * dado(), r = 0.1 + 0.75 * dado();
    return [r * Math.cos(t), r * Math.sin(t), 0.05 + 0.16 * dado() ** 2];
  });
  let tiempo, patron, tipo, R, brazos, tangente, barra, corte, giroPatron, K, periodo, plana;

  function comenzar() {
    tiempo = patron = 0;
    for (let i = 0; i < N; i++) fase[i] = TAU * sorteo[6 * i];
    preparar();
  }
  function preparar() {
    const d = o.datos;
    tipo = forma(o);
    R = radioVisible(d);
    const v0 = rapidezGiro(d) * U.kms, vel = r => curvaGiro(v0, NUCLEO * R, r);
    const disco = tipo !== 'eliptica', conBrazos = tipo === 'espiral' || tipo === 'barrada';
    brazos = conBrazos ? acotar(Math.round(d.brazos || 2), 1, 6) : 2;
    tangente = Math.tan(acotar(d.paso_gr || 15, 4, 50) * RAD);
    barra = tipo === 'barrada' ? Math.min(d.barra_kpc || 0.3 * R, 0.7 * R) : tipo === 'irregular' ? BARRA_IRREGULAR * R : 0;
    corte = barra || 0.16 * R;
    K = conBrazos ? 0.72 : 0;
    plana = 1 - acotar(d.elipticidad || 0, 0, 0.8);
    // El dibujo de los brazos gira todo a la vez; las estrellas lo alcanzan por dentro y se quedan atrás por fuera.
    const corrotacion = barra ? CORROTACION_BARRA * barra : 0.62 * R;
    giroPatron = disco ? vel(corrotacion) / corrotacion : 0;
    periodo = vuelta(R, v0);
    const bulbo = !disco ? 1 : acotar(Number.isFinite(d.bulbo) ? d.bulbo : tipo === 'lenticular' ? 0.35 : tipo === 'irregular' ? 0.02 : 0.14, 0, 0.8);
    const gas = conBrazos || tipo === 'irregular' || tipo === 'anular';
    for (let i = 0; i < N; i++) {
      const [, tema, u, u3, u4, k] = sorteo.subarray(6 * i, 6 * i + 6), [g1, g2] = [gauss[2 * i], gauss[2 * i + 1]];
      let r, b, capa = i % 2;
      if (tema < bulbo) {
        b = BULBO;
        // Perfil de Hernquist: la mitad de la luz, dentro de una fracción del disco.
        const c = (disco ? 0.035 + 0.05 * bulbo : 0.2) * R, q = Math.sqrt(u * 0.93);
        r = Math.min(disco ? 0.5 * R : R, c * q / (1 - q));
        const [e1, e2] = planoAlAzar(u3, u4);
        ejes.set(e1, 6 * i);
        ejes.set(e2, 6 * i + 3);
      } else {
        const resto = (tema - bulbo) / (1 - bulbo);
        b = !gas || resto < 0.42 || resto > 0.95 ? VIEJA : resto < 0.72 ? JOVEN : resto < 0.76 ? NACIMIENTO : GAS;
        if (tipo === 'anular' && resto > 0.12) r = R * Math.abs(0.86 + 0.055 * g1 * (b === VIEJA ? 2 : 1));
        else {
          r = R * radioDisco(u, b === VIEJA ? 3.7 : 2.6) * (1 + 0.05 * g1);
          if (b !== VIEJA && r < 0.8 * corte) b = VIEJA;
        }
      }
      papel[i] = b;
      a[i] = r = Math.max(0.002 * R, r);
      // Las irregulares giran casi como un disco rígido, así que sus manchas de estrellas jóvenes conservan la forma.
      omega[i] = tipo === 'irregular' ? giroPatron : vel(r) / r;
      z[i] = b === BULBO ? 0 : R * g2 * (b === VIEJA ? 0.016 : 0.006);
      let rgb, talla, brillo;
      if (b === GAS) [capa, rgb, talla, brillo] = [2, POLVO, R * (0.01 + 0.04 * k ** 3), 0.5];
      else if (b === NACIMIENTO) [rgb, talla, brillo] = [k < 0.75 ? ROSA : color(22000), capa ? R * (0.012 + 0.014 * k) : 2.1, 1];
      else if (b === JOVEN) [rgb, talla, brillo] = [color(8200 + 14000 * k * k), capa ? R * (0.026 + 0.04 * k) : 0.9 + 1.1 * k ** 6, capa ? 0.13 / (0.4 + k) : 0.34 + 0.6 * k ** 6];
      else {
        // Estrellas viejas: más amarillas hacia el centro.
        rgb = color((b === BULBO ? 4100 : 4400 + 1600 * Math.min(1, r / R)) + 500 * k);
        // Donde hay pocas, cada mancha difusa cubre más y brilla menos: la luz queda continua.
        const ancho = b === BULBO ? 0.02 + 0.22 * r / R : 0.035 + 0.1 * r / R;
        [talla, brillo] = capa ? [R * ancho, 3.2e-4 / ancho ** 2 * (disco ? 1 : 1.5 * (1 - r / R) ** 0.5)] : [0.8 + 0.8 * k ** 8, (0.26 + 0.3 * k ** 8) * (disco ? 1 : 1 - 0.8 * r / R)];
      }
      if (tipo === 'irregular' && b !== BULBO) {
        const t = TAU * sorteo[6 * i], px = r * Math.cos(t) / R, py = r * Math.sin(t) / R;
        const cerca = manchas.reduce((s, [x, y, w]) => s + Math.exp(-((px - x) ** 2 + (py - y) ** 2) / (w * w)), 0);
        brillo *= b === VIEJA ? 0.45 + 0.5 * cerca : Math.min(2.2, 0.12 + 1.6 * cerca);
      }
      luz[i] = brillo;
      pintarPunto(puntos, i, capa, rgb, talla);
    }
    puntos.estilo++;
    colocar();
  }
  function colocar() {
    const { x } = puntos, cp = Math.cos(patron), sp = Math.sin(patron), eps = K * tangente / brazos, achata = tipo === 'eliptica' ? plana : 0.75;
    for (let i = 0; i < N; i++) {
      const j = 4 * i, r0 = a[i], b = papel[i];
      if (b === BULBO) {
        const c = r0 * Math.cos(fase[i]), s = r0 * Math.sin(fase[i]), e = 6 * i;
        x[j] = c * ejes[e] + s * ejes[e + 3];
        x[j + 1] = c * ejes[e + 1] + s * ejes[e + 4];
        x[j + 2] = (c * ejes[e + 2] + s * ejes[e + 5]) * achata;
        x[j + 3] = luz[i];
        continue;
      }
      const t = fase[i] - patron;
      let r = r0, brillo = luz[i];
      if (K) {
        // Órbitas casi circulares, desfasadas según la distancia: donde se juntan aparece el brazo (Kalnajs 1973).
        const chi = brazos * (t + Math.log(r0 / corte) / tangente), dentro = suave(0.85 * corte, 1.25 * corte, r0);
        r = r0 * (1 - eps * dentro * Math.sin(chi)) + (b === GAS ? 0.5 : 1) * 0.013 * R * gauss[2 * i];
        // El polvo va en el borde por donde entra el gas; las estrellas que nacen brillan un poco después.
        if (b !== VIEJA) {
          const c = 0.5 + 0.5 * Math.cos(chi - (b === GAS ? -0.75 : b === NACIMIENTO ? 0.35 : 0.2));
          brillo *= b === JOVEN ? 0.22 + 1.3 * dentro * c ** 3 : b === NACIMIENTO ? 1.6 * dentro * c ** 9 : 0.1 + 1.6 * dentro * c ** 6;
        }
      }
      const u = r * Math.cos(t), v = r * Math.sin(t) * (barra ? 0.36 + 0.64 * suave(0.8 * barra, 1.3 * barra, r0) : 1);
      x[j] = u * cp - v * sp;
      x[j + 1] = u * sp + v * cp;
      x[j + 2] = z[i];
      x[j + 3] = brillo;
    }
    puntos.version++;
  }
  comenzar();
  return {
    U, comenzar, puntos, cuerpos: [], eventos: [],
    get tiempo() { return tiempo; },
    get ritmo() { return periodo / 45; },
    get alcance() { return 1.1 * R; },
    avanzar(dt) {
      tiempo += dt;
      patron = (patron + giroPatron * dt) % TAU;
      for (let i = 0; i < N; i++) fase[i] += omega[i] * dt;
      colocar();
    },
    cambiar(nuevo) { o = nuevo; preparar(); return true; }
  };
}

function calcular(o, poner) {
  const d = o.datos, U = UNIDADES.galaxia;
  const v = rapidezGiro(d);
  poner('rotacion_kms', v);
  const R = radioVisible(d);
  poner('radio_kpc', R);
  if (positivo(d.rotacion_kms)) poner('masa_msol', (v * U.kms) ** 2 * R / U.G, true);
  poner('vuelta_ma', vuelta(R, v * U.kms, forma(o) === 'irregular' ? CORROTACION_BARRA * (BARRA_IRREGULAR * R) : 0.5 * R), true);
}
function avisos(o) {
  const d = o.datos;
  const f = forma(o), conBrazos = f === 'espiral' || f === 'barrada', conGas = conBrazos || f === 'irregular' || f === 'anular';
  const completos = positivo(d.brazos) && positivo(d.paso_gr) && (f !== 'barrada' || positivo(d.barra_kpc));
  return ['sim-galaxia', ...(conGas ? ['galaxia-polvo'] : []), ...(positivo(d.rotacion_kms) ? [] : ['rotacion-por-masa']),
    ...(conBrazos ? [completos ? 'brazos' : 'brazos-supuestos'] : []), ...(positivo(d.radio_kpc) ? [] : ['radio-por-escala'])];
}
// Millones de años que pasan por segundo de imagen.
function ritmo(o) {
  const d = o.datos;
  return vuelta(radioVisible(d), rapidezGiro(d) * UNIDADES.galaxia.kms) / 45;
}

module.exports = { galaxia, forma, calcular, avisos, ritmo, FORMAS, POR_ESCALA, POLVO, radioVisible, curvaGiro, radioDisco, planoAlAzar };
