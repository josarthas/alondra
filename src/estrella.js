'use strict';
const contexto = require('./lienzo.js');
const { lanzar, esperar, enlazado } = require('./programas.js');
const { crearControl, diametro, idDe, vigilarPreparacion, vigilante } = require('./control.js');

const {
  positivo, completar, granulos, atmosfera, colorTemperatura, tablaPlanck,
  MUESTRAS, LOG_T_MIN, RANGO_LOG_T, FACTOR_T_CENTRO
} = require('./fisica.js');
const { suave } = require('./puntos.js');

// Se supone una fluctuación máxima local de aproximadamente 3.5 % en T.
const CONTRASTE_GRANULOS = 0.035;
const CELDA_MIN_PX = 7;
const BORDE_INMERSIVO = 2.3;
const PIXELES_MAX = 2.4e6;
const LADO_CAPTURA = 900;   // lado mínimo, en píxeles, con el que se calculan las celdas de una captura
const TAU = 2 * Math.PI;
const VISTAS = ['activa', 'natural', 'disco'];
// Regiones activas inventadas: longitud, latitud, orientación del arco, periodo (s) y desfase.
// Las que tienen periodo lanzan una erupción por ciclo; las demás mantienen arcos estables.
const REGIONES = [
  [1.30, 0.42, 0.5, 21, 0.36], [-1.42, -0.30, -0.4, 25, 0.30], [-0.45, 0.30, 0.9, 19, 0.70],
  [0.40, -0.36, 0.3, 0, 0.5], [2.60, 0.25, -0.7, 23, 0.75], [-2.45, 0.38, 0.6, 20, 0.1],
  [1.95, -0.55, 0.9, 27, 0.05], [-1.80, 0.75, -0.3, 24, 0.55]
];
// Cuatro tamaños inventados. Como en el Sol, los pequeños son los más frecuentes; las
// proporciones exactas, alturas (en radios) y duraciones (en segundos) son dramatización.
const ERUPCIONES = [
  { nombre: 'pequeña', frecuencia: 0.54, altura: 0.14, duracion: 4.5, fuerza: 1.5 },
  { nombre: 'mediana', frecuencia: 0.27, altura: 0.28, duracion: 7, fuerza: 1.7 },
  { nombre: 'grande', frecuencia: 0.13, altura: 0.48, duracion: 10, fuerza: 1.9 },
  { nombre: 'enorme', frecuencia: 0.06, altura: 0.74, duracion: 14, fuerza: 2.1 }
];

// Erupción de una región en un momento dado, o null si está tranquila. Es reproducible:
// el tamaño y el momento de cada ciclo salen de un azar fijo por estrella.
function erupcion(region, tiempo, semilla = 0) {
  const periodo = REGIONES[region][3];
  if (!periodo) return null;
  const ciclo = tiempo / periodo + REGIONES[region][4] + 7 * semilla;
  const n = Math.floor(ciclo);
  const azar = k => {
    const x = Math.sin(12.9898 * n + 78.233 * region + 37.719 * semilla + 4.137 * k) * 43758.5453;
    return x - Math.floor(x);
  };
  let resto = azar(0);
  const tamano = ERUPCIONES.findIndex((e, i) => i === ERUPCIONES.length - 1 || (resto -= e.frecuencia) < 0);
  const { nombre, altura, duracion, fuerza } = ERUPCIONES[tamano];
  const avance = ((ciclo - n) * periodo - azar(1) * (periodo - duracion)) / duracion;
  if (avance <= 0 || avance >= 1) return null;
  return {
    ciclo: n, tamano, nombre, avance,
    altura: altura * (0.3 + 0.7 * Math.sqrt(avance)) * (0.9 + 0.2 * azar(2)),
    fuerza: fuerza * suave(0, 0.14, avance) * (1 - suave(0.6, 1, avance)),
    giro: 1.6 * (azar(3) - 0.5)
  };
}

let tabla;

const VERTICE = `
  attribute vec2 aPosicion;
  void main() {
    gl_Position = vec4(aPosicion, 0.0, 1.0);
  }
`;

const FRAGMENTO = require('./glsl-estrella.js')({ REGIONES, LOG_T_MIN, RANGO_LOG_T, MUESTRAS, CONTRASTE_GRANULOS });

const programas = new WeakMap();

function compilar(gl, sincrono) {
  const [programa] = lanzar(gl, [{ vertice: VERTICE, fragmento: FRAGMENTO }], { sincrono }) || [];
  return programa ? { programa, listo: false } : null;
}

function terminado(gl, entrada) {
  return entrada.listo || (entrada.listo = enlazado(gl, entrada.programa));
}

function preparar(canvas) {
  try {
    const gl = contexto(canvas);
    if (!gl || gl.isContextLost()) return Promise.resolve(false);
    const anterior = programas.get(gl);
    if (anterior) { if (anterior.esperas) anterior.esperas++; return anterior.tarea; }
    const entrada = compilar(gl, false);
    if (!entrada) return Promise.resolve(false);
    // Cuántas escenas esperan a que compile. Al terminar, la primera lo toma.
    entrada.esperas = 1;
    programas.set(gl, entrada);
    entrada.dejarDeVigilar = vigilarPreparacion(canvas, () => programas.delete(gl));
    const vigente = () => programas.get(gl) === entrada;
    entrada.tarea = esperar(gl, [entrada.programa], vigente, () => entrada.listo).then(estado => {
      entrada.esperas = 0;
      // Sin aviso del navegador se pregunta ya, aunque espere: si no enlazó, la escena anterior debe seguir.
      if (estado !== false && terminado(gl, entrada)) return true;
      if (vigente()) {
        entrada.dejarDeVigilar();
        programas.delete(gl);
        try { gl.deleteProgram(entrada.programa); } catch { /* El contexto pudo perderse. */ }
      }
      return false;
    });
    return entrada.tarea;
  } catch {
    return Promise.resolve(false);
  }
}

// Borra el programa que se preparó y ninguna escena usa.
function olvidar(canvas) {
  const gl = contexto(canvas), entrada = gl && programas.get(gl);
  if (!entrada || entrada.tomado) return;
  programas.delete(gl);
  entrada.dejarDeVigilar();
  gl.deleteProgram(entrada.programa);
}

function prepararWebGL(gl) {
  if (gl.isContextLost()) return null;
  const pendiente = programas.get(gl);
  const entrada = pendiente && !pendiente.tomado ? pendiente : compilar(gl, true);
  if (!entrada) return null;
  entrada.dejarDeVigilar?.();
  entrada.tomado = true;
  const { programa } = entrada;
  let quad;
  let planck;
  let listo = false;
  function liberar() {
    if (planck) gl.deleteTexture(planck);
    if (quad) gl.deleteBuffer(quad);
    if (programas.get(gl) === entrada) programas.delete(gl);
    gl.deleteProgram(entrada.programa);
  }

  try {
    if (!terminado(gl, entrada)) return null;
    quad = gl.createBuffer();
    planck = gl.createTexture();
    if (!quad || !planck) return null;
    gl.useProgram(programa);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posicion = gl.getAttribLocation(programa, 'aPosicion');
    gl.enableVertexAttribArray(posicion);
    gl.vertexAttribPointer(posicion, 2, gl.FLOAT, false, 0, 0);

    const { pixeles, rango } = (tabla ||= tablaPlanck());
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, planck);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MUESTRAS, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixeles);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const uniformes = {};
    for (const nombre of [
      'Centro', 'Radio', 'Borde', 'LogTeff', 'LuzCentro', 'ColorCentro', 'Celdas', 'Contraste', 'Fase', 'Exterior', 'Activa', 'Tiempo', 'Tinte',
      'Region', 'Arco', 'Orientacion'
    ]) {
      uniformes[nombre] = gl.getUniformLocation(programa, `u${nombre}`);
    }
    gl.uniform1f(gl.getUniformLocation(programa, 'uRangoLuz'), rango);
    gl.uniform1i(gl.getUniformLocation(programa, 'uPlanck'), 0);
    listo = gl.getError() === gl.NO_ERROR && !gl.isContextLost();
    return listo ? { uniformes, liberar } : null;
  } finally {
    if (!listo) liberar();
  }
}

function producto([x, y, z, w], [a, b, c, d]) {
  return [
    w * a + x * d + y * c - z * b,
    w * b - x * c + y * d + z * a,
    w * c + x * b - y * a + z * d,
    w * d - x * a - y * b - z * c
  ];
}

function matriz([x, y, z, w]) {
  const factor = 2 / (x * x + y * y + z * z + w * w);
  return [
    1 - factor * (y * y + z * z), factor * (x * y + z * w), factor * (x * z - y * w),
    factor * (x * y - z * w), 1 - factor * (x * x + z * z), factor * (y * z + x * w),
    factor * (x * z + y * w), factor * (y * z - x * w), 1 - factor * (x * x + y * y)
  ];
}

function crear(canvas, datos, opciones = {}) {
  let desmontar;
  try {
    let estrella = completar(datos);
    if (!estrella.ok || !canvas || typeof canvas.getContext !== 'function') return null;
    const doc = canvas.ownerDocument;
    const vista = doc && doc.defaultView;
    const gl = contexto(canvas);
    if (!gl || !vista) return null;
    let recursos = prepararWebGL(gl);
    if (!recursos) return null;
    desmontar = () => recursos.liberar();

    const ajustes = opciones || {};
    let id = idDe(datos);
    let ladoTextura = 0;
    let fase = 0;
    let contraste = 0;
    let tiempo = 0;
    let tinte;
    let entorno = null;
    let celdasFisicas = 0;
    let celdasDibujadas = 0;
    let estadoTextura;
    let logTeff;
    let semilla = 0;
    let luzCentro;
    let colorCentro;
    let vistaActual = VISTAS.includes(ajustes.vista) ? ajustes.vista : 'activa';
    const regiones = new Float32Array(4 * REGIONES.length);
    const arcos = new Float32Array(4 * REGIONES.length);
    const inclinacion = Number.isFinite(ajustes.inclinacion) ? ajustes.inclinacion % TAU : 0.2;
    // El cuaternión transforma de la vista a la superficie de la estrella.
    const orientacionInicial = [-Math.sin(inclinacion / 2), 0, 0, Math.cos(inclinacion / 2)];
    let orientacion = orientacionInicial;
    let recuperacion;

    function actualizarEscala(enmarcado = Boolean(control.marco)) {
      const visible = contraste > 0;
      const limite = diametro(enmarcado) * ladoTextura / CELDA_MIN_PX;
      const ampliada = visible && limite > 0 && celdasFisicas > limite;
      celdasDibujadas = ampliada ? limite : celdasFisicas;
      estadoTextura = {
        visible, ampliada, factor: ampliada ? Math.min(Number.MAX_VALUE, celdasFisicas / limite) : 1
      };
    }

    // La semilla reparte las regiones activas: se conserva mientras solo cambian los datos del mismo objeto.
    function actualizarEstrella(diferente) {
      logTeff = Math.log(estrella.teff_k);
      // Semilla reproducible para variar el dibujo con los datos físicos.
      if (diferente) semilla = Math.abs(13.7 * logTeff + 3.1 * estrella.logg_cgs +
        0.71 * Math.log(estrella.radio_rsol) - 121.89143763703274) % 1;
      const { pixeles, rango } = (tabla ||= tablaPlanck());
      const logCentro = logTeff + Math.log(FACTOR_T_CENTRO);
      const indice = (MUESTRAS - 1) * Math.max(0, Math.min(1, (logCentro - LOG_T_MIN) / RANGO_LOG_T));
      const primero = Math.floor(indice);
      const segundo = Math.min(primero + 1, MUESTRAS - 1);
      const fraccionCentro = indice - primero;
      const interpolar = (a, b) => a + (b - a) * fraccionCentro;
      const pico = i => 256 * pixeles[4 * (MUESTRAS + i)] + pixeles[4 * (MUESTRAS + i) + 1];
      luzCentro = interpolar(pico(primero), pico(segundo)) * rango / 65535;
      colorCentro = [0, 1, 2].map(canal =>
        interpolar(pixeles[4 * primero + canal], pixeles[4 * segundo + canal]) / 255);
      // Vista activa: el color de la estrella, algo más cálido para que se distingan los detalles.
      const brasa = colorTemperatura(Math.max(1500, 0.66 * estrella.teff_k));
      const azul = colorCentro.map(canal => canal ** 2.2);
      const calor = Math.min(1, Math.max(0, (estrella.teff_k - 7000) / 3000));
      tinte = brasa.map((canal, i) => canal + (azul[i] - canal) * calor);
      const fraccion = Math.min(1, Math.max(0, (7800 - estrella.teff_k) / (7800 - 6800)));
      contraste = CONTRASTE_GRANULOS * fraccion ** 2 * (3 - 2 * fraccion);
      entorno = atmosfera(estrella);
      celdasFisicas = Math.min(Number.MAX_VALUE, granulos(estrella));
      actualizarEscala();
    }

    function actualizarRegiones() {
      REGIONES.forEach(([longitud, latitud, sesgo, periodo, desfase], i) => {
        // Cada estrella empieza mostrando otra cara, en otro momento y con otro reparto.
        const l = longitud + TAU * semilla + (semilla && 0.9 * Math.sin(TAU * (semilla * 5 + i * 0.37)));
        const b = semilla && Math.sin(TAU * (semilla * 3 + i * 0.29)) < 0 ? -latitud : latitud;
        const [sl, cl, sb, cb] = [Math.sin(l), Math.cos(l), Math.sin(b), Math.cos(b)];
        let altura = 0.15 + 0.015 * Math.sin(0.5 * tiempo + TAU * desfase);
        let fuerza = 0.55 + 0.15 * Math.sin(0.8 * tiempo + TAU * desfase);
        let giro = sesgo;
        if (periodo) {
          const activa = erupcion(i, tiempo, semilla);
          altura = activa ? activa.altura : 0.1;
          fuerza = activa ? activa.fuerza : 0;
          if (activa) giro += activa.giro;
          // Al natural todas son menores: las mayores se reducen al tamaño mediano.
          if (activa && vistaActual !== 'activa' && activa.tamano > 1) altura *= ERUPCIONES[1].altura / ERUPCIONES[activa.tamano].altura;
        } else if (vistaActual !== 'activa') {
          fuerza = 0;
        }
        regiones.set([cb * sl, sb, cb * cl, fuerza], 4 * i);
        // Tangente: mezcla de las direcciones este y norte.
        const [e, n] = [Math.cos(giro), Math.sin(giro)];
        arcos.set([e * cl - n * sb * sl, n * cb, -e * sl - n * sb * cl, altura], 4 * i);
      });
    }

    // La escena se abre con una erupción visible cerca del borde; también la ve quien la tiene en pausa.
    function momentoInicial() {
      let mejor = 0;
      let nota = -1;
      const giro = matriz(orientacionInicial);
      for (let t = 0; t < 240; t += 1.5) {
        tiempo = t;
        actualizarRegiones();
        let suma = 0;
        REGIONES.forEach((region, i) => {
          if (!region[3]) return;
          const [x, y, z, fuerza] = regiones.subarray(4 * i, 4 * i + 4);
          const fondo = giro[6] * x + giro[7] * y + giro[8] * z;
          suma += fuerza * Math.min(0.5, arcos[4 * i + 3]) * Math.exp(-((fondo - 0.1) ** 2) / 0.12);
        });
        if (suma > nota) { nota = suma; mejor = t; }
      }
      return mejor;
    }

    function pintar(x, y, lado, enmarcado) {
      const { uniformes: u } = recursos;
      gl.uniform2f(u.Centro, x, y);
      gl.uniform1f(u.Radio, diametro(enmarcado) * lado / 2);
      gl.uniform1f(u.Borde, enmarcado ? BORDE_INMERSIVO : 1 / diametro(false));
      gl.uniform1f(u.LogTeff, logTeff);
      gl.uniform1f(u.LuzCentro, luzCentro);
      gl.uniform3fv(u.ColorCentro, colorCentro);
      gl.uniform1f(u.Celdas, contraste > 0 ? celdasDibujadas : 0);
      gl.uniform1f(u.Contraste, contraste);
      gl.uniform2f(u.Fase, Math.cos(fase), Math.sin(fase));
      gl.uniform3f(u.Exterior, vistaActual === 'disco' ? 0 : 1,
        vistaActual !== 'disco' && entorno === 'corona' ? 1 : 0,
        vistaActual !== 'disco' && entorno === 'envoltura' ? 1 : 0);
      gl.uniform3f(u.Activa, vistaActual === 'activa' ? 1 : 0, entorno === 'ninguna' ? 0 : 1,
        Math.min(22, Math.max(13, 0.28 * celdasDibujadas)));
      gl.uniform1f(u.Tiempo, tiempo);
      gl.uniform3fv(u.Tinte, tinte);
      actualizarRegiones();
      gl.uniform4fv(u.Region, regiones);
      gl.uniform4fv(u.Arco, arcos);
      gl.uniformMatrix3fv(u.Orientacion, false, matriz(orientacion));
    }

    function avanzar(dt) {
      const giro = dt * 0.09 / 2;
      orientacion = producto([0, -Math.sin(giro), 0, Math.cos(giro)], orientacion);
      fase = (fase + dt * 0.13) % TAU;
      tiempo += dt;
    }

    function girar(dyaw, dpitch) {
      const yaw = (dyaw % TAU) / 2;
      const pitch = (dpitch % TAU) / 2;
      const horizontal = [0, -Math.sin(yaw), 0, Math.cos(yaw)];
      const vertical = [-Math.sin(pitch), 0, 0, Math.cos(pitch)];
      orientacion = producto(orientacion, producto(horizontal, vertical));
    }

    const control = crearControl(canvas, gl, ajustes, {
      pixeles: PIXELES_MAX, densidad: 1.5, minimos: [0.5, 0.33], franja: 6e5,
      inicial: () => 1, listo: () => Boolean(recursos),
      animar: () => contraste > 0 || vistaActual === 'activa' || (vistaActual === 'natural' && entorno !== 'ninguna'),
      medir(lado) { ladoTextura = lado; actualizarEscala(); },
      avanzar, pintar, girar,
      camara: () => ({ orientacion, tiempo, fase, semilla }),
      restablecer() { orientacion = orientacionInicial; },
      prepararCaptura(lado, enmarcado) {
        const anterior = ladoTextura;
        ladoTextura = Math.max(lado, LADO_CAPTURA);
        actualizarEscala(enmarcado);
        return () => { ladoTextura = anterior; actualizarEscala(); };
      },
      perder() { programas.delete(gl); recursos = null; },
      async recuperar(vigente) {
        const tarea = preparar(canvas);
        recuperacion = programas.get(gl);
        if (!await tarea || !vigente()) return false;
        try { recursos = prepararWebGL(gl); } catch { recursos = null; }
        if (recursos) recuperacion = null;
        return Boolean(recursos);
      },
      liberar() {
        if (recursos) recursos.liberar();
        // Salvo que otra escena los espere.
        if (recuperacion?.esperas < 2 && programas.get(gl) === recuperacion) olvidar(canvas);
        recursos = null;
      }
    });
    desmontar = control.api.destruir;
    actualizarEstrella(true);
    const camara = ajustes.estado?.camara;
    if (camara) ({ orientacion, tiempo, fase, semilla } = camara);
    else tiempo = momentoInicial();
    control.iniciar();

    return Object.defineProperties(control.api, Object.getOwnPropertyDescriptors({
      // Otros datos de la misma estrella, sin volver a medir el lienzo ni mover el punto de vista.
      actualizar(nuevosDatos) {
        const nueva = completar(nuevosDatos);
        if (control.destruido || !recursos || gl.isContextLost() || !nueva.ok) return false;
        estrella = nueva;
        actualizarEstrella(false);
        control.invalidar();
        return true;
      },
      cambiar(nuevosDatos, mismo = false) {
        if (control.destruido || !recursos || gl.isContextLost()) return false;
        const nueva = completar(nuevosDatos);
        if (!nueva.ok) return false;
        const nuevoId = idDe(nuevosDatos);
        const diferente = !mismo && (!nuevoId || nuevoId !== id);
        id = nuevoId;
        estrella = nueva;
        actualizarEstrella(diferente);
        if (diferente) {
          tiempo = momentoInicial();
          fase = 0;
        }
        control.reiniciar(diferente);
        return true;
      },
      ver(nombre) {
        if (control.destruido || !VISTAS.includes(nombre)) return false;
        vistaActual = nombre;
        control.invalidar();
        return true;
      },
      get vista() { return vistaActual; },
      get atmosfera() { return entorno; },
      get textura() { return { ...estadoTextura }; }
    }));
  } catch {
    if (desmontar) desmontar();
    return null;
  }
}

const api = { completar, colorTemperatura, granulos, atmosfera, crear, preparar, olvidar, vigilante, erupcion, ERUPCIONES };
module.exports = api;
