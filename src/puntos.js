'use strict';
// Piezas comunes: acotar y mezclar, azar repetible, colores y las listas de puntos de las simulaciones.
const { colorTemperatura } = require('./fisica.js');

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const suave = (a, b, x) => { const t = acotar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Números que salen siempre iguales para el mismo objeto (mulberry32).
function azar(texto) {
  let h = 2166136261;
  for (const c of String(texto)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = h + 0x6D2B79F5 | 0;
    let t = Math.imul(h ^ h >>> 15, 1 | h);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const campana = dado => Math.sqrt(-2 * Math.log(1 - dado())) * Math.cos(2 * Math.PI * dado());

const colores = [];
function color(t) {
  const i = Math.round(24 * Math.log2(acotar(t, 1500, 40000) / 1500));
  return colores[i] || (colores[i] = colorTemperatura(1500 * 2 ** (i / 24)));
}

// x: posición y brillo. tinte: color y tamaño. capa: 0, punto de luz; 1, luz difusa; 2, polvo.
// El tamaño va en píxeles para los puntos, y en unidades de la simulación para lo difuso y el polvo.
const crearPuntos = n => ({ n, x: new Float32Array(4 * n), tinte: new Float32Array(4 * n), capa: new Float32Array(n), version: 0, estilo: 0 });
function pintarPunto(p, i, capa, rgb, talla) {
  p.tinte.set(rgb, 4 * i);
  p.tinte[4 * i + 3] = talla;
  p.capa[i] = capa;
}

module.exports = { acotar, mezclar, suave, azar, campana, color, crearPuntos, pintarPunto };
