'use strict';
// Un ejemplo de cada tipo. Son objetos inventados: ninguno es una medición real.
// Salvo la figura en ocho, que es una solución matemática exacta, no un sistema observado.
(function () {
  const o = (es, en, tipo, datos, extra) => ({ nombre: { es, en }, tipo, datos, ...extra });
  // La solución en ocho de Chenciner y Montgomery (2000), con G = 1 llevada a masas solares, ua y km/s.
  function ocho() {
    const x = [0.97000436, -0.24308753], v = [0.93240737, 0.86473146], kms = Math.sqrt(887.1278675091463);
    const c = (id, p, w) => ({ id, masa_msol: 1, radio_rsol: 1, teff_k: 5800, x_ua: p[0], y_ua: p[1], z_ua: 0, vx_kms: w[0] * kms, vy_kms: w[1] * kms, vz_kms: 0 });
    return [c('a', x, v.map(z => -z / 2)), c('b', x.map(z => -z), v.map(z => -z / 2)), c('c', [0, 0], v)];
  }
  const EJEMPLOS = [
    o('Estrella amarilla', 'Yellow star', 'estrella', { teff_k: 5700, masa_msol: 1, radio_rsol: 1 }),
    o('Estrella azul', 'Blue star', 'estrella', { teff_k: 15000, masa_msol: 5, radio_rsol: 3 }),
    o('Gigante roja', 'Red giant', 'estrella', { teff_k: 3800, masa_msol: 1.2, radio_rsol: 40 }),
    o('Agujero negro con disco', 'Black hole with a disk', 'agujero', { masa_msol: 10, luminosidad_lsol: 50000 }),
    o('Cuásar', 'Quasar', 'cuasar', { masa_msol: 1e9 }),
    o('Púlsar', 'Pulsar', 'pulsar', { periodo_s: 0.05, periodo_derivada: 1e-13 }),
    o('Magnetar', 'Magnetar', 'magnetar', { periodo_s: 6, campo_g: 3e14 }),
    o('Enana blanca', 'White dwarf', 'enana', { teff_k: 18000, masa_msol: 0.6, radio_km: 8500 }),
    o('Enana marrón', 'Brown dwarf', 'marron', { teff_k: 1100 }),
    o('Estrella en formación', 'Forming star', 'joven', { disco_ua: 120 }),
    o('Estrella pulsante', 'Pulsating star', 'pulsante', { periodo_pulso_d: 12, teff_k: 5600, radio_rsol: 60 }),
    o('Estrella doble', 'Binary star', 'doble', { masa_msol: 1.2, masa2_msol: 0.8, periodo_orbital_d: 1.5 }),
    o('Doble que intercambia gas', 'Gas-exchanging binary', 'doble', { masa_msol: 0.8, masa2_msol: 0.5, periodo_orbital_d: 0.3 }, { subtipo: 'transferencia' }),
    o('Nova', 'Nova', 'nova', {}),
    o('Resto de supernova', 'Supernova remnant', 'supernova', { velocidad_kms: 3000 }),
    o('Explosión de supernova', 'Supernova explosion', 'supernova', {}, { subtipo: 'explosion' }),
    o('Nebulosa planetaria', 'Planetary nebula', 'planetaria', { teff_k: 90000 }),
    o('Estrella que pierde gas', 'Gas-shedding star', 'extrema', {}, { subtipo: 'lobulos' }),
    o('Fusión de agujeros negros', 'Black hole merger', 'fusion', { masa_msol: 30, masa2_msol: 25, masa_final_msol: 52 }),
    o('Fusión de estrellas de neutrones', 'Neutron star merger', 'fusion', { masa_total_msol: 2.8 }, { subtipo: 'neutrones' }),
    o('Tres estrellas en ocho', 'Three stars in a figure eight', 'sistema', {}, { relatividad: false, cuerpos: ocho() }),
    o('Planeta con dos soles', 'Planet with two suns', 'sistema', {}, { cuerpos: [
      { id: 'a', nombre: { es: 'Estrella A', en: 'Star A' }, masa_msol: 0.7, radio_rsol: 0.65, teff_k: 4400 },
      { id: 'b', nombre: { es: 'Estrella B', en: 'Star B' }, alrededor: 'a', masa_msol: 0.2, radio_rsol: 0.23, teff_k: 3300, periodo_d: 41, excentricidad: 0.16 },
      { id: 'p', nombre: { es: 'Planeta', en: 'Planet' }, alrededor: 'a+b', masa_mjup: 0.33, radio_rjup: 0.75, periodo_d: 229, excentricidad: 0.007 }] }),
    o('Cúmulo abierto joven', 'Young open cluster', 'cumulo', { masa_msol: 800, radio_pc: 3, estrellas: 1000, edad_anios: 1e8 }),
    o('Galaxia espiral barrada', 'Barred spiral galaxy', 'galaxia', { escala_kpc: 3, rotacion_kms: 210, brazos: 2, paso_gr: 15, barra_kpc: 4 }),
    o('Galaxia elíptica', 'Elliptical galaxy', 'galaxia', { radio_kpc: 20, masa_msol: 3e11, elipticidad: 0.3 }, { subtipo: 'eliptica' }),
    o('Galaxia irregular', 'Irregular galaxy', 'galaxia', { radio_kpc: 4, rotacion_kms: 60 }, { subtipo: 'irregular' }),
    o('Galaxia de anillo', 'Ring galaxy', 'galaxia', { radio_kpc: 12, rotacion_kms: 220 }, { subtipo: 'anular' }),
    o('Dos espirales que chocan', 'Two colliding spirals', 'colision', { masa_msol: 3e11, masa2_msol: 3e11, escala_kpc: 3, escala2_kpc: 3, rotacion_kms: 200, rotacion2_kms: 200,
      pericentro_kpc: 12, excentricidad: 1, inclinacion_gr: 20, inclinacion2_gr: 70 }),
    o('Galaxia atravesada', 'Galaxy hit head-on', 'colision', { masa_msol: 4e11, masa2_msol: 8e10, radio_kpc: 18, radio2_kpc: 6, rotacion_kms: 230, rotacion2_kms: 120,
      pericentro_kpc: 1, excentricidad: 1, inclinacion_gr: 90, periastro_gr: 0 }),
    o('Estrella destrozada por un agujero negro', 'Star torn apart by a black hole', 'disrupcion', { masa_msol: 1e6, masa2_msol: 1 })
  ].map((e, i) => ({ id: 'ejemplo-' + i, ...e }));
  if (typeof window !== 'undefined') window.EJEMPLOS = EJEMPLOS;
  if (typeof module !== 'undefined') module.exports = EJEMPLOS;
})();
