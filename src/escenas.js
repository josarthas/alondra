'use strict';
// Escenas de compactos.js para los objetos que no son un solo cuerpo compacto:
// enanas marrones, discos, nebulosas, estrellas que pulsan, dobles, novas y fusiones.
// Aquí están los sombreadores, sus órbitas y cómo se pinta cada una. El aspecto lo da aspectos.js; el control, compactos.js.
const TAU = 2 * Math.PI;
const CICLO_ORBITA = 14;   // s en pantalla por órbita
const CICLO_PULSO = 8;     // s en pantalla por pulsación
const CICLO_FUSION = 18;   // s en pantalla de principio a fin
const CHOQUE = 0.5;        // momento del choque dentro del ciclo
const CICLO_NOVA = 26;
const PULSO_MAX = 0.6;     // tope de amplitud: cubre cambios de hasta 4 a 1 y deja al menos 40 % del radio

const { N_CHORRO, GLSL } = require('./glsl-escenas.js');
const NOMBRES = ['Huecos', 'Roche', 'Acretor', 'Curva', 'Superficies', 'Cuerpos', 'Radios'];

const aspectos = require('./aspectos.js');
const aspectoDe = o => aspectos.de(o);

const { roche, caida, separacion, orbita, superficieEn, dibujables, alcance, radioCubico, espejo } = require('./fisica.js');

const MINIMO = 0.03;       // por debajo de este radio, la estrella 1 se dibuja como un punto redondo
const preparados = new WeakMap();
// Alto del cuello que une a dos estrellas en contacto.
function cuello(r, potencial) {
  let a = 0, b = 0.6;
  for (let i = 0; i < 20; i++) {
    const y = (a + b) / 2;
    if (r.m1 / Math.hypot(r.l1 + r.m2, y) + r.m2 / Math.hypot(r.l1 - r.m1, y) + 0.5 * r.l1 ** 2 > potencial) a = y; else b = y;
  }
  return b;
}
// Forma de las dos estrellas: cada una es una superficie del potencial de Roche, que depende de las dos masas.
function pareja(o, a) {
  let p = preparados.get(o);
  if (!p) {
    const d = o.datos, masas = dibujables(d.masa_msol, d.masa2_msol), r = roche(...(a.invertida ? masas.reverse() : masas));
    const comun = a.modo === 0 ? r.potencial1 - (a.lleno || 0) * (r.potencial1 - r.potencial2) : 0;
    const radio = a.radio || (d.radio_rsol || 0) / orbita(d).separacion_rsol;
    const medir = (r, pedido) => {
      const potencial = comun || (pedido ? superficieEn(r, pedido) : r.potencial1);
      // Extremos opuesto y vecino, para acotar la búsqueda del rayo; y la gravedad en el opuesto, como referencia del brillo.
      const lejos = alcance(r, potencial, 1, 0), cerca = alcance(r, potencial, -1, 0), x = r.m1 + lejos;
      return { potencial, alcance: 1.01 * Math.max(lejos, Math.hypot(cerca, comun ? cuello(r, potencial) : 0)), radio: pedido || Math.cbrt(radioCubico(r, potencial)),
        gravedad: Math.abs((r.omega(x + 1e-4) - r.omega(x - 1e-4)) / 2e-4) };
    };
    const una = comun || radio >= MINIMO ? medir(espejo(r), comun ? 0 : radio) : { potencial: 0, alcance: 0, radio, gravedad: 1 };
    const alcanceChorro = Math.max(radio, (a.disco || 0) * Math.min(1, a.brilloDisco ?? 1));
    p = { r, una, otra: medir(r, comun ? 0 : a.radio2), radio, curva: new Float32Array(a.chorro ? caida(r, alcanceChorro, N_CHORRO) : 2 * N_CHORRO) };
    preparados.set(o, p);
  }
  return p;
}

// Posición y tamaño de los dos cuerpos en un instante del ciclo, de 0 a 1.
// La distancia baja como la cuarta raíz del tiempo que falta: así la reducen las ondas gravitacionales.
function fusion(a, masas, fase) {
  const falta = Math.max(0, 1 - fase / CHOQUE), e = fase > CHOQUE ? (fase - CHOQUE) / (1 - CHOQUE) : 0;
  const [m1, m2, final] = masas, total = m1 + m2;
  const negros = a.modo === 1;
  const r1 = negros ? a.horizonte * m1 / Math.max(m1, m2) : a.radios[0], r2 = negros ? a.horizonte * m2 / Math.max(m1, m2) : a.radios[1];
  const minima = negros ? 1.1 * (r1 + r2) : 0.5 * (r1 + r2);
  const s = a.separacion ? Math.max(minima, a.separacion * falta ** 0.25) : 0;
  const giro = -TAU * a.vueltas * (1 - falta ** 0.625);
  const c = Math.cos(giro), n = Math.sin(giro);
  if (e > 0) {
    const rf = negros ? a.horizonte * final / Math.max(m1, m2) : 0;
    // Los dos horizontes terminan de juntarse justo después del contacto.
    const junta = negros ? Math.max(0, 1 - e / 0.07) : 0;
    if (junta) {
      const g = giro - 10 * e, k = minima * junta * junta, parte = rf / (r1 + r2);
      return { cuerpos: [k * m2 / total * Math.cos(g), k * m2 / total * Math.sin(g), -k * m1 / total * Math.cos(g), -k * m1 / total * Math.sin(g)],
        r1: r1 * (1 + (parte - 1) * (1 - junta)), r2: r2 * (1 + (parte - 1) * (1 - junta)), e, temblor: 0.22 * (1 - junta), giro: g, falta };
    }
    return { cuerpos: [0, 0, 0, 0], r1: rf, r2: 0, e, temblor: negros ? 0.22 * Math.exp(-9 * (e - 0.07)) : 0, giro: giro - 10 * e, falta };
  }
  const d1 = s * m2 / total, d2 = -s * m1 / total;
  return { cuerpos: [d1 * c, d1 * n, d2 * c, d2 * n], r1, r2, e: 0, temblor: 0, giro, falta };
}

const usa = o => Boolean(aspectoDe(o) && aspectoDe(o).motor);
const clave = o => usa(o) ? aspectoDe(o).motor : null;

// Colores calculados con la temperatura cuando el objeto la tiene y es la de su superficie.
function colores(o, colorTemperatura) {
  const a = aspectoDe(o), d = o.datos;
  const r = { a: a.a, b: a.b, c: a.c };
  if (!colorTemperatura) return r;
  const poner = (k, t) => { if (t > 0) r[k] = colorTemperatura(t); };
  if (a.motor === 'binaria') {
    // Si no se ajustó a mano, el aspecto ya dice la temperatura de cada una, o la calla si es supuesta.
    poner('a', a.teffA || !a.automatico && d.teff2_k);
    poner('b', a.teffB || !a.automatico && d.teff_k);
  } else if (a.motor === 'cuerpo' && a.modo === 1) {
    // Entre el máximo y el mínimo de la pulsación; si solo hay una temperatura, alrededor de ella.
    poner('a', d.teff_max_k || a.teffA);
    poner('b', 0.72 * d.teff_min_k || a.teffB);
  } else if (a.motor === 'cuerpo' && a.modo === 2) { poner('a', 1.1 * d.teff_k); poner('b', 0.8 * d.teff_k); }
  else if (o.tipo === 'extrema' && a.modo === 3) poner('c', d.teff_k);
  return r;
}

// Segundos en pantalla por órbita o por pulsación.
const vuelta = a => a.vuelta || (a.motor === 'cuerpo' ? CICLO_PULSO : CICLO_ORBITA);

// fase: vueltas completas. La lleva el motor para que no salte si el periodo cambia en marcha.
function pintar(gl, u, o, tiempo, tintes, curva = true, fase = tiempo / vuelta(aspectoDe(o))) {
  const a = aspectoDe(o), cero = [0, 0, 0, 0];
  gl.uniform1f(u.Distancia, a.distancia);
  gl.uniform3fv(u.TinteA, tintes.a);
  gl.uniform3fv(u.TinteB, tintes.b);
  gl.uniform3fv(u.TinteC, tintes.c);
  gl.uniform4fv(u.Gas, a.gas || cero);
  gl.uniform4fv(u.Forma, a.forma || cero);
  if (a.motor === 'cuerpo') {
    const g = TAU * (tiempo / 40 % 1), s = Math.sin(g), c = Math.cos(g);
    gl.uniformMatrix3fv(u.Magnetico, false, [c, 0, -s, 0, 1, 0, s, 0, c]);
    let radio = 1, calor = 0.5, brillo = 1;
    if (a.modo === 1) {
      const f = TAU * (fase % 1);
      // Los radios vienen ordenados desde aspectos.js; se acota la amplitud para que el disco no casi desaparezca.
      const par = aspectos.radiosPulso(o.datos);
      const cruda = par ? (par[1] - par[0]) / (par[1] + par[0]) : Number.isFinite(a.pulso) ? a.pulso : 0;
      const amplitud = Math.max(0, Math.min(PULSO_MAX, cruda));
      radio = 1 + amplitud * Math.sin(f);
      calor = 0.5 + 0.5 * Math.cos(f + 0.4);
      const cambio = a.brillo || 0;
      brillo = 1 - cambio + 2 * cambio * calor;
    }
    gl.uniform4f(u.Modo, a.modo, radio, calor, brillo);
    return;
  }
  if (a.motor === 'gas') {
    gl.uniform4f(u.Modo, a.modo, a.modo === 4 ? tiempo / CICLO_ORBITA : 0, a.punto || 0, a.chorro || 0);
    gl.uniform4fv(u.Huecos, a.huecos || cero);
    return;
  }
  if (a.motor === 'binaria') {
    const p = pareja(o, a), { una, otra } = p;
    const ciclo = a.nova ? tiempo / CICLO_NOVA % 1 : 0;
    gl.uniform4f(u.Modo, a.modo, TAU * ((fase + (a.invertida ? 0.5 : 0)) % 1), otra.radio, a.refleja2 || 0);
    gl.uniform4f(u.Roche, p.r.m1, p.r.m2, una.gravedad, p.r.l1);
    gl.uniform4f(u.Superficies, una.potencial, otra.potencial, una.alcance, otra.alcance);
    // Giran alrededor del centro de masas: la más pesada se mueve menos. Las ajustadas a mano se centran en la imagen.
    gl.uniform4f(u.Forma, a.automatico ? 0 : 0.5 * (p.r.m1 - p.r.m2), otra.gravedad, 5, a.rugosidad || 0);
    gl.uniform4f(u.Acretor, una.radio, a.disco || 0, a.resplandor || 0, ciclo > 0.3 && ciclo < 0.85 ? (ciclo - 0.3) / 0.55 : 0);
    gl.uniform4f(u.Gas, a.brilloDisco || 0, a.refleja || 0, a.chorro || 0, a.lanza || 0);
    gl.uniform2fv(u.Curva, p.curva);
    return;
  }
  const d = o.datos;
  const m1 = d.masa_msol || 1, m2 = d.masa2_msol || (a.modo === 2 ? 0.3 : 1);
  const f = fusion(a, [m1, m2, d.masa_final_msol || 0.95 * (m1 + m2)], tiempo / CICLO_FUSION % 1);
  // Las ondas crecen al acercarse y se apagan tras el choque.
  const onda = a.modo === 1 ? 0.035 * (f.e ? Math.exp(-10 * f.e) : 0.25 / Math.max(0.25, f.falta ** 0.25)) : 0;
  gl.uniform4f(u.Modo, a.modo, 5 * tiempo, onda, f.giro);
  gl.uniform1f(u.Lente, curva ? 1 : 0);
  gl.uniform4fv(u.Cuerpos, f.cuerpos);
  gl.uniform4f(u.Radios, f.r1, f.r2, f.e, f.temblor);
}

// Cuánto se acelera en pantalla lo que se repite, para poder decirlo en la ficha.
function ritmo(o) {
  const a = usa(o) ? aspectoDe(o) : null;
  if (!a) return null;
  if (a.motor === 'fusion') return { clase: 'fusion', segundos: CICLO_FUSION };
  const segundos = vuelta(a), dias = a.motor === 'binaria' ? orbita(o.datos).periodo_orbital_d : a.modo === 4 ? o.datos.periodo_orbital_d : 0;
  if (dias) return { clase: 'orbita', segundos, factor: dias * 86400 / segundos };
  if (o.datos.periodo_pulso_d) return { clase: 'pulso', segundos, factor: o.datos.periodo_pulso_d * 86400 / segundos };
  return null;
}

// Ritmo de una fusión, para que la onda vaya al compás de la imagen.
const compas = o => clave(o) === 'fusion' ? { vueltas: aspectoDe(o).vueltas, ciclo: CICLO_FUSION, choque: CHOQUE } : null;

const api = { GLSL, NOMBRES, CHOQUE, usa, clave, colores, pintar, ritmo, vuelta, roche, caida, separacion, fusion, compas };
module.exports = api;
