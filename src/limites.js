'use strict';
// Qué cantidades admite cada dato. Fuera de ellas no hay astro que las tenga y las cuentas se desbordan:
// el dato se toma como si faltara. No es el intervalo usual, que está en esquema/campos.json y es más estrecho.
// Por unidad, la que lleva el nombre: la menor y la mayor cantidad, y qué datos la usan. El cero siempre se admite.
const POR_UNIDAD = {
  msol: [1e-20, 1e16, 'masa masa2 masa_total masa_final'], mjup: [1e-17, 1e19, 'masa'], mtierra: [1e-14, 1e21, 'masa'],
  rsol: [1e-9, 1e7, 'radio radio2 radio_min radio_max radio_previo separacion'], rjup: [1e-8, 1e8, 'radio'], rtierra: [1e-7, 1e9, 'radio'],
  km: [1e-3, 1e13, 'radio'], cm: [1, 1e30, 'anillo'], ua: [1e-8, 1e7, 'disco semieje cinturon_min cinturon_max'],
  pc: [1e-6, 1e11, 'radio distancia'], kpc: [1e-3, 1e5, 'radio radio2 escala escala2 barra pericentro separacion'],
  k: [0.01, 1e9, 'teff teff2 teff_min teff_max teff_minima'], lsol: [1e-15, 1e20, 'luminosidad'],
  erg_s: [1, 1e65, 'pico'], erg: [1, 1e65, 'energia_min'], g: [1e-9, 1e20, 'campo campo_max'],
  s: [1e-5, 1e12, 'periodo'], d: [1e-6, 1e15, 'periodo_orbital periodo_pulso periodo'], anios: [1e-6, 1e12, 'edad'], hz: [1e-12, 1e5, 'frecuencia'],
  kms: [1e-6, 299792.458, 'velocidad velocidad_max velocidad_giro rotacion rotacion2 velocidad_tangencial'],
  arcmin: [1e-9, 21600, 'radio'], uas: [1e-6, 1e12, 'anillo'], mas: [1e-9, 1e9, 'diametro paralaje'], pct: [1e-12, 1e6, 'expansion']
};
// Los que pueden ser negativos o no llevan unidad: [mínimo, máximo] y, si importa, la menor cantidad distinta de cero.
const PROPIOS = {
  logg_cgs: [-10, 20], excentricidad: [-100, 100], corrimiento: [-0.99, 1e5], espin_min: [0, 1], achatamiento: [0, 10], planeta_radios: [0, 1e4],
  penetracion: [0, 1e6], estrellas: [0, 1e13], brazos: [0, 100], bulbo: [0, 1], elipticidad: [0, 1], paso_gr: [0, 90],
  periodo_derivada: [-1, 1, 1e-40], frecuencia_derivada: [-1e5, 1e5, 1e-40], tiempo_ma: [-1e6, 1e6], velocidad_radial_kms: [-299792.458, 299792.458]
};
for (const k of ['inclinacion', 'inclinacion2', 'nodo', 'periastro', 'periastro2', 'anomalia']) PROPIOS[k + '_gr'] = [-1e6, 1e6];
for (const k of ['x', 'y', 'z']) {
  PROPIOS[k + '_ua'] = [-1e10, 1e10];
  PROPIOS[`v${k}_kms`] = [-299792.458, 299792.458];
}

const LIMITES = new Map(Object.entries(PROPIOS).map(([k, [minimo, maximo, menor = 0]]) => [k, { minimo, maximo, menor }]));
for (const [unidad, [menor, maximo, datos]] of Object.entries(POR_UNIDAD)) {
  for (const k of datos.split(' ')) LIMITES.set(`${k}_${unidad}`, { minimo: 0, maximo, menor });
}
// Los datos que la biblioteca no conoce se admiten como vengan.
function admite(clave, valor) {
  const l = LIMITES.get(clave);
  return !l || !valor || (valor >= l.minimo && valor <= l.maximo && Math.abs(valor) >= l.menor);
}
module.exports = { LIMITES, admite };
