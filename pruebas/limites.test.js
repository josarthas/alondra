'use strict';
// Ningún número que la biblioteca acepte produce NaN ni infinito, solo o combinado con otros extremos.
const assert = require('node:assert/strict');
const A = require('../alondra.js'), { LIMITES } = require('../src/limites.js'), { campos } = require('../esquema/campos.json');
const { escenas, fisica, simulacion } = A.partes;

// Cada dato numérico tiene límites, y son más amplios que su intervalo usual.
const numericos = Object.keys(campos).filter(k => campos[k].valor === 'numero');
for (const k of numericos) {
  const l = LIMITES.get(k);
  assert.ok(l, `${k} no tiene límites`);
  assert.ok(l.minimo <= campos[k].rango[0] && l.menor <= Math.abs(campos[k].rango[0] || 1) && l.maximo >= campos[k].rango[1], `${k}: el intervalo usual no cabe en sus límites`);
}

const mostrar = o => JSON.stringify(o);
// simple: además tiene que caber en los números de 32 bits de la tarjeta gráfica.
function finito(valor, o, donde, simple = false) {
  if (typeof valor === 'number') assert.ok(Number.isFinite(simple ? Math.fround(valor) : valor), `${donde} = ${valor} en ${mostrar(o)}`);
  else if (ArrayBuffer.isView(valor)) { const i = valor.findIndex(v => !Number.isFinite(v)); assert.ok(i < 0, `${donde}[${i}] = ${valor[i]} en ${mostrar(o)}`); }
  else if (valor && typeof valor === 'object') for (const [k, v] of Object.entries(valor)) finito(v, o, `${donde}.${k}`, simple);
}
// Un WebGL de mentira que solo revisa lo que recibe.
let actual;
const gl = new Proxy({}, { get: (_, n) => (u, ...v) => finito(v, actual, String(n), true) });
let revisados = 0;
function revisar(o) {
  actual = o;
  const d = A.describir(o);
  finito(d.calculados, o, 'calculados');
  if (d.ritmo) finito(d.ritmo, o, 'ritmo');
  if (d.faltan.length) return;
  revisados++;
  if (!simulacion.esSimulado(o)) {
    const leido = A.partes.aspectos.normalizar(o);
    finito(A.partes.aspectos.de(leido), o, 'aspecto');
    if (o.tipo !== 'estrella' && escenas.usa(leido)) for (const t of [0, 7.3]) escenas.pintar(gl, {}, leido, t, escenas.colores(leido, fisica.colorTemperatura));
    return;
  }
  const s = A.simular(o), leido = simulacion.completar(A.partes.aspectos.normalizar(o)), interna = simulacion.iniciar(leido);
  finito(interna.alcance, o, 'alcance', true);
  if (o.tipo === 'sistema') finito(simulacion.compresion(interna), o, 'compresion');
  finito(s.ritmo, o, 'ritmo');
  finito(s.limites, o, 'limites');
  for (const dt of [0, s.ritmo / 30]) {
    s.avanzar(dt);
    finito(s.tiempo, o, 'tiempo');
    finito(s.puntos?.datos, o, 'puntos');
    finito(s.cuerpos.map(c => [c.posicion, c.velocidad_kms]), o, 'cuerpos');
  }
  finito([s.energia(), s.giro()].filter(v => v !== null), o, 'energia y giro');
}

const NORMALES = {
  estrella: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 }, pulsar: { periodo_s: 0.033, periodo_derivada: 4e-13 }, magnetar: { periodo_s: 5 }, agujero: { masa_msol: 10 },
  cuasar: { masa_msol: 1e9 }, enana: { teff_k: 12000 }, marron: { teff_k: 1000 }, joven: { disco_ua: 100 }, pulsante: { periodo_pulso_d: 5 },
  doble: { masa_msol: 3, masa2_msol: 1, periodo_orbital_d: 3, radio_rsol: 2, radio2_rsol: 1 }, nova: {}, supernova: {}, extrema: {}, planetaria: {}, fusion: { masa_msol: 30, masa2_msol: 20 },
  cumulo: { masa_msol: 800, radio_pc: 2 }, galaxia: { radio_kpc: 15, rotacion_kms: 200 }, colision: { masa_msol: 1e11, masa2_msol: 5e10, radio_kpc: 12, pericentro_kpc: 10 },
  disrupcion: { masa_msol: 1e6, masa2_msol: 1 }
};
const extremos = k => { const l = LIMITES.get(k); return [l.minimo, l.menor, l.maximo]; };
const invalidos = [-2, -1e308, 1e308, 1e-308];
// Generador repetible.
let semilla = 7;
const dado = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647, uno = lista => lista[Math.floor(dado() * lista.length)];
const VECES = Number(process.env.VECES) || 4;   // Más, para una búsqueda a fondo.
for (const [tipo, datos] of Object.entries(NORMALES)) {
  const propios = numericos.filter(k => campos[k].tipos.includes(tipo));
  const subtipos = [undefined, ...(A.SUBTIPOS[tipo] || [])];
  // Cada dato solo, y luego varios a la vez.
  for (const k of propios) for (const v of [...extremos(k), ...invalidos]) revisar({ tipo, id: 'x', datos: { ...datos, [k]: v } });
  for (let i = 0; i < VECES * propios.length; i++) {
    const varios = Object.fromEntries(propios.filter(() => dado() < 0.6).map(k => [k, uno([...extremos(k), ...campos[k].rango])]));
    revisar({ tipo, id: 'x', subtipo: uno(subtipos), datos: { ...datos, ...varios } });
  }
}
// Los cuerpos de un sistema, con sus propios datos y en tríos.
const DE_CUERPO = [...LIMITES.keys()].filter(k => /^(?:masa_m|radio_(?:r|km)|semieje|periodo_d|excentricidad|(?:inclinacion|nodo|periastro|anomalia)_gr|v?[xyz]_)/.test(k));
const base = [{ id: 'a', masa_msol: 1 }, { id: 'b', masa_mtierra: 1, semieje_ua: 1 }, { id: 'c', alrededor: 'b', masa_msol: 1e-8, semieje_ua: 0.002 }];
const sistema = (i, extra) => ({ tipo: 'sistema', id: 'x', cuerpos: base.map((c, j) => j === i ? { ...c, ...extra } : c) });
for (const k of DE_CUERPO) for (const v of [...extremos(k), ...invalidos]) for (const i of [0, 1, 2]) revisar(sistema(i, { [k]: v }));
for (let i = 0; i < 25 * VECES; i++) revisar(sistema(Math.floor(3 * dado()), Object.fromEntries(DE_CUERPO.filter(() => dado() < 0.3).map(k => [k, uno(extremos(k))]))));

// Un dato fuera de rango cuenta como si faltara, y se dice cuál.
const aviso = (o, idioma) => A.describir(o, { idioma }).avisos.find(a => a.clave === 'fuera-de-rango');
const barrada = { tipo: 'galaxia', subtipo: 'barrada', datos: { radio_kpc: 15, rotacion_kms: 200, barra_kpc: -2 } };
assert.deepEqual(A.faltan(barrada), []);
assert.match(aviso(barrada).texto, /barra_kpc\.$/);
assert.match(aviso(barrada, 'en').texto, /missing: barra_kpc\.$/);
assert.equal(aviso(barrada).clase, 'advertencia');
assert.equal(aviso({ ...barrada, datos: { ...barrada.datos, barra_kpc: 3 } }), undefined);
// Una columna que la biblioteca no usa se admite como venga.
assert.equal(aviso({ tipo: 'agujero', datos: { masa_msol: 10, velocidad_propia_kms: -1e300 } }), undefined);
for (const v of [-1, 1e308, '1e40', 10n ** 40n]) assert.deepEqual(A.faltan({ tipo: 'agujero', datos: { masa_msol: v } }), ['masa_msol'], String(v));
assert.match(aviso({ tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, p: { semieje_ua: 1, radio_km: -4 } } }).texto, /cuerpos\.p\.radio_km\.$/);
assert.throws(() => A.simular({ tipo: 'cumulo', datos: { masa_msol: 800, radio_pc: 1e308 } }), e => e.codigo === 'datos' && e.faltan[0] === 'radio_pc' && /faltaran: radio_pc$/.test(e.message));
{
  // En marcha: lo que hace falta se rechaza y sigue lo anterior; lo optativo vuelve a su valor supuesto.
  const s = A.simular({ tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, p: { semieje_ua: 1, masa_mjup: 1 } } });
  assert.equal(s.actualizar({ cuerpos: { sol: { masa_msol: -1 } } }), false);
  assert.equal(s.actualizar({ cuerpos: { sol: { masa_mjup: 1e300 } } }), false, 'otra unidad, también fuera de rango');
  assert.equal(s.cuerpos[0].masa_msol, 1);
  const { fundirCuerpos, leerCuerpos } = simulacion, perdido = { impreciso: false, fuera: [] };
  const lista = leerCuerpos([{ id: 'a', masa_msol: 1, radio_km: -1 }, { id: 'b', x_ua: 1, radio_km: -1 }], perdido);
  assert.deepEqual(perdido.fuera, ['cuerpos.a.radio_km', 'cuerpos.b.radio_km']);
  fundirCuerpos(lista, { a: { radio_km: 7e5 }, b: null }, perdido);
  assert.deepEqual(perdido.fuera, [], 'lo corregido y lo quitado dejan de avisarse');
}
console.log(`Límites aprobados: ${revisados} objetos extremos.`);
