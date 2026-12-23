'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const Alondra = require('../alondra.js');
const { UNIDADES } = require('../src/gravedad.js');

class Destino extends EventTarget {
  escuchas = new Map();
  addEventListener(tipo, fn, opciones) {
    super.addEventListener(tipo, fn, opciones);
    this.escuchas.set(fn, { tipo, opciones });
  }
  removeEventListener(tipo, fn, opciones) {
    super.removeEventListener(tipo, fn, opciones);
    if (this.escuchas.get(fn)?.tipo === tipo) this.escuchas.delete(fn);
  }
  emitir(tipo, datos) {
    const evento = Object.assign(new Event(tipo, { cancelable: true }), datos);
    this.dispatchEvent(evento);
    return evento.defaultPrevented;
  }
}

function entorno() {
  const canvas = new Destino(), doc = new Destino(), vista = new Destino();
  const cuadros = new Map(), atributos = new Map(), estilos = new Map(), capturados = new Set();
  const consultas = new Map(), observadores = new Set();
  const uniformes = new Map(), contextos = [];
  let ahora = 0, siguiente = 0, dibujados = 0, perdidos = false, fallaBuffer = false;
  let foto;

  const gl = {
    get drawingBufferWidth() { return canvas.width; },
    get drawingBufferHeight() { return canvas.height; },
    isContextLost: () => perdidos,
    getParameter: () => [8192, 8192], getError: () => 0, NO_ERROR: 0,
    getExtension: () => null, getShaderPrecisionFormat: () => ({ precision: 23 }),
    createShader: () => ({}), createProgram: () => ({}), createTexture: () => ({}), createFramebuffer: () => ({}),
    FRAMEBUFFER_COMPLETE: 1, checkFramebufferStatus: () => 1,
    createBuffer() { if (fallaBuffer) { fallaBuffer = false; return null; } return {}; },
    getShaderParameter: () => true, getProgramParameter: () => true,
    getAttribLocation: () => 0, getUniformLocation: (_, nombre) => nombre,
    drawArrays() { assert.equal(perdidos, false); dibujados++; }
  };
  for (const nombre of ['shaderSource', 'compileShader', 'deleteShader', 'attachShader', 'detachShader',
    'linkProgram', 'bindAttribLocation', 'deleteProgram', 'useProgram', 'bindBuffer', 'bufferData',
    'enableVertexAttribArray', 'vertexAttribPointer', 'deleteBuffer', 'activeTexture', 'bindTexture',
    'texImage2D', 'texParameteri', 'deleteTexture', 'viewport', 'scissor', 'flush', 'enable', 'disable', 'blendFunc', 'clearColor', 'clear',
    'disableVertexAttribArray', 'bindFramebuffer', 'framebufferTexture2D', 'deleteFramebuffer']) gl[nombre] = () => {};
  for (const nombre of ['uniform1f', 'uniform1i', 'uniform2f', 'uniform3f', 'uniform4f', 'uniform3fv',
    'uniform4fv', 'uniformMatrix3fv']) gl[nombre] = (clave, ...valor) => uniformes.set(clave, structuredClone(valor.at(-1) instanceof Float32Array ?
      [...valor.at(-1)] : valor.length === 1 || nombre === 'uniformMatrix3fv' ? valor.at(-1) : valor));

  canvas.ownerDocument = doc;
  doc.defaultView = vista;
  doc.createElement = () => ({ getContext: () => ({ drawImage() { foto = new Map(uniformes); } }) });
  Object.assign(canvas, {
    clientWidth: 600, clientHeight: 400,
    style: {
      getPropertyValue: k => estilos.get(k) || '', getPropertyPriority: () => '',
      setProperty: (k, v) => estilos.set(k, v), removeProperty: k => estilos.delete(k)
    },
    getContext: (...args) => { contextos.push(args); return gl; },
    getAttribute: k => atributos.get(k) ?? null, hasAttribute: k => atributos.has(k),
    setAttribute: (k, v) => atributos.set(k, v), removeAttribute: k => atributos.delete(k),
    setPointerCapture: id => capturados.add(id), hasPointerCapture: id => capturados.has(id),
    releasePointerCapture: id => capturados.delete(id)
  });
  for (const [nombre, valor] of [['width', 300], ['height', 150]]) Object.defineProperty(canvas, nombre, {
    get: () => Number(atributos.get(nombre) ?? valor), set: n => atributos.set(nombre, String(n))
  });
  const Observador = class {
    observe() { observadores.add(this); }
    disconnect() { observadores.delete(this); }
  };
  Object.assign(vista, {
    Event, IntersectionObserver: Observador,
    CustomEvent: class extends Event { constructor(tipo, { detail }) { super(tipo); this.detail = detail; } },
    ResizeObserver: class extends Observador { constructor(fn) { super(); this.fn = fn; } }, devicePixelRatio: 1,
    requestAnimationFrame: fn => { cuadros.set(++siguiente, fn); return siguiente; },
    cancelAnimationFrame: id => cuadros.delete(id),
    matchMedia(texto) {
      if (!consultas.has(texto)) consultas.set(texto, new Destino());
      return consultas.get(texto);
    }
  });

  function paso(ms = 30, veces = 1) {
    for (let i = 0; i < veces; i++) {
      assert.equal(cuadros.size, 1);
      const [[id, fn]] = cuadros;
      cuadros.delete(id);
      fn(ahora += ms);
    }
  }
  function limpio() {
    for (const destino of [canvas, doc, vista, ...consultas.values()]) assert.equal(destino.escuchas.size, 0);
    assert.equal(observadores.size, 0);
    assert.equal(cuadros.size, 0);
    assert.equal(capturados.size, 0);
  }
  return {
    canvas, vista, consultas, cuadros, uniformes, estilos, contextos, gl, paso, limpio,
    medir() { for (const o of observadores) o.fn?.(); },
    get foto() { return foto; }, get dibujados() { return dibujados; },
    perder() { perdidos = true; assert.equal(canvas.emitir('webglcontextlost'), true); },
    volver(fallar) { perdidos = false; fallaBuffer = fallar; canvas.emitir('webglcontextrestored'); }
  };
}

const sol = { tipo: 'estrella', id: 'sol', datos: { teff_k: 5772, logg_cgs: 4.438, radio_rsol: 1 } };
const agujero = { tipo: 'agujero', id: 'agujero', datos: { masa_msol: 10 } };
const sistema = { tipo: 'sistema', cuerpos: [{ id: 'sol', masa_msol: 1 }, { id: 'tierra', masa_mtierra: 1, semieje_ua: 1 }] };
const casos = [
  [sol, Alondra.partes.estrella, 'uOrientacion', 2.4e6],
  [agujero, Alondra.partes.compactos, 'uCamara', 1.2e6]
];

async function calidad(objeto, tope) {
  const e = entorno();
  const escena = await Alondra.crear(e.canvas, objeto, { gestos: false });
  assert.equal(escena.calidad, 'auto');
  assert.equal(e.canvas.width, 600);
  e.paso();
  e.paso(45, 8);
  assert.equal(e.canvas.width, 450);
  e.paso(30, 199);
  assert.equal(e.canvas.width, 450);
  e.paso();
  assert.equal(e.canvas.width, 600);
  e.paso(45, 8);
  assert.equal(e.canvas.width, 450);
  e.paso(30, 399);
  assert.equal(e.canvas.width, 450);
  e.paso();
  assert.equal(e.canvas.width, 600);
  e.paso(900, 3);
  assert.equal(e.canvas.width, 338);
  assert.equal(await escena.cambiar({ ...objeto, id: 'otro' }), true);
  e.paso();
  assert.equal(e.canvas.width, 600);

  e.vista.devicePixelRatio = 3;
  e.consultas.get('(resolution: 1dppx)').emitir('change');
  for (const [nivel, ancho] of [['baja', 360], ['media', 600], ['alta', 1200]]) {
    assert.equal(escena.ajustar(nivel), true);
    assert.equal(escena.calidad, nivel);
    assert.equal(e.canvas.width, ancho);
    e.paso(900, 15);
    e.paso(30, 210);
    assert.equal(e.canvas.width, ancho);
  }
  e.vista.devicePixelRatio = 1.25;
  e.consultas.get('(resolution: 3dppx)').emitir('change');
  assert.equal(e.canvas.width, 750);
  e.vista.devicePixelRatio = 3;
  e.canvas.clientWidth = e.canvas.clientHeight = 2000;
  e.consultas.get('(resolution: 1.25dppx)').emitir('change');
  assert.equal(e.canvas.width, Math.floor(Math.sqrt(2 * tope)));
  assert.ok(e.canvas.width * e.canvas.height <= tope * 2);
  assert.equal(escena.ajustar('constructor'), false);
  assert.equal(escena.calidad, 'alta');
  escena.destruir();
  e.limpio();
}

async function vista(objeto, motor, matriz) {
  const e = entorno();
  const escena = await Alondra.crear(e.canvas, objeto);
  e.paso(30, 4);
  escena.pausar();
  escena.restablecer();
  e.paso();
  const inicial = e.uniformes.get(matriz);
  const lado = () => e.uniformes.get('uRadio') ?? e.uniformes.get('uMarco')[2];
  const base = lado(), celdas = e.uniformes.get('uCeldas');
  const borde = e.uniformes.get('uBorde');
  const { width, height } = e.canvas;
  assert.ok(escena.imagen(width, height));
  assert.equal(e.foto.get('uRadio') ?? e.foto.get('uMarco')[2], base, 'imagen sin zona conserva la escala de pantalla');
  assert.equal(e.foto.get('uBorde'), borde);
  assert.equal(escena.capturar(width, height, null, () => {
    assert.equal(lado(), base);
    assert.equal(e.uniformes.get('uBorde'), borde);
  }), true);
  assert.equal(escena.acercar(10), 4);
  assert.equal(escena.acercar(0.01), 0.5);
  for (const invalido of [Infinity, NaN, 0, -1, '2']) assert.equal(escena.acercar(invalido), 0.5);
  escena.restablecer();

  const puntero = (tipo, id, x, y = 0) => e.canvas.emitir(tipo, {
    pointerType: 'touch', isPrimary: id === 1, button: 0, pointerId: id, clientX: x, clientY: y
  });
  puntero('pointerdown', 1, 0);
  puntero('pointermove', 1, 108); // Un radio: 0.54 × 400 / 2 en ambos motores.
  puntero('pointerup', 1, 108);
  e.paso();
  const arrastre = e.uniformes.get(matriz);
  escena.restablecer();
  escena.girar(1, 0);
  e.paso();
  assert.deepEqual(e.uniformes.get(matriz), arrastre);
  escena.restablecer();
  puntero('pointerdown', 1, 0);
  puntero('pointerdown', 2, 108);
  puntero('pointermove', 2, 216);
  assert.equal(escena.ampliacion, 2);
  puntero('pointerup', 2, 216);
  puntero('pointermove', 1, 216);
  puntero('pointercancel', 1, 216);
  puntero('pointermove', 1, 400);
  e.paso();
  const pellizco = e.uniformes.get(matriz);
  assert.equal(lado(), 2 * base);
  assert.equal(e.uniformes.get('uCeldas'), celdas);
  escena.restablecer();
  escena.girar(0.25, 0); // Desplazamiento del punto medio: 54 / 216.
  escena.girar(1, 0); // El dedo restante sigue con su propia posición anterior.
  escena.acercar(2);
  e.paso();
  assert.deepEqual(e.uniformes.get(matriz), pellizco);

  assert.equal(e.canvas.emitir('wheel', { deltaY: -100, deltaMode: 0 }), false);
  assert.equal(escena.ampliacion, 2);
  assert.equal(e.canvas.emitir('wheel', { deltaY: -100, deltaMode: 0, ctrlKey: true }), true);
  assert.ok(escena.ampliacion > 2);
  assert.deepEqual([...e.canvas.escuchas.values()].find(l => l.tipo === 'wheel').opciones, { passive: false });
  for (const tecla of ['+', '=', '−', '_', '0']) {
    const previo = escena.ampliacion;
    assert.equal(e.canvas.emitir('keydown', { key: tecla, shiftKey: tecla === '+' || tecla === '_' }), true);
    if (tecla === '0') assert.equal(escena.ampliacion, 1);
    else assert.ok(tecla === '+' || tecla === '=' ? escena.ampliacion > previo : escena.ampliacion < previo);
  }
  e.paso();
  assert.deepEqual(e.uniformes.get(matriz), inicial);

  const zona = { x: 250, y: 190, lado: 200 };
  escena.encuadrar(zona);
  escena.acercar(2);
  escena.girar(0.4, 0.15);
  e.paso();
  const antes = e.uniformes.get(matriz), tiempo = e.uniformes.get('uTiempo'), ampliado = lado();
  const mismos = { ...objeto, datos: { ...objeto.datos, ...(objeto.tipo === 'estrella' ? { teff_k: 5900 } : { masa_msol: 11 }) } };
  assert.equal(await escena.cambiar(mismos), true);
  e.paso();
  assert.deepEqual(e.uniformes.get(matriz), antes);
  assert.equal(e.uniformes.get('uTiempo'), tiempo);
  assert.equal(escena.ampliacion, 2);
  assert.equal(lado(), ampliado);

  const estrella = e.uniformes.has('uRadio');
  const escalaFoto = estrella ? 0.33 : 1;
  const ladoFoto = valores => valores.get('uRadio') ?? valores.get('uMarco')[2];
  assert.equal(escena.capturar(600, 400, zona, () => {
    assert.equal(lado(), zona.lado * escalaFoto);
    if (estrella) assert.equal(e.uniformes.get('uBorde'), 2.3);
  }), true);
  assert.ok(escena.imagen(600, 400));
  assert.equal(ladoFoto(e.foto), 800 * (estrella ? 0.27 : 1));
  assert.equal(e.foto.get('uBorde'), borde);

  escena.ajustar('baja');
  escena.ver('disco');
  escena.curvar(false);
  e.paso();
  const previos = new Map(e.uniformes);
  for (const fallar of [false, true]) {
    const dibujados = e.dibujados, listas = [];
    const avisar = () => listas.push(e.dibujados > dibujados && !e.gl.isContextLost());
    e.canvas.addEventListener('alondra:lista', avisar);
    e.perder();
    e.volver(fallar);
    assert.equal(await motor.preparar(e.canvas, mismos), true);
    await Promise.resolve();
    assert.deepEqual(listas, [], 'aún no se dibuja el primer cuadro');
    if (fallar) assert.equal(await escena.cambiar(mismos), true);
    e.paso();
    assert.deepEqual(listas, [true]);
    e.canvas.removeEventListener('alondra:lista', avisar);
    assert.equal(escena.calidad, 'baja');
    assert.equal(escena.ampliacion, 2);
    assert.equal(escena.enPausa, true);
    assert.equal(escena.vista, 'disco');
    assert.equal(escena.curvatura, false);
    for (const clave of [matriz, 'uTiempo', 'uLente', 'uMarco', 'uCentro', 'uRadio']) {
      assert.deepEqual(e.uniformes.get(clave), previos.get(clave), clave);
    }
  }

  assert.equal(await escena.cambiar({ ...objeto, id: 'nuevo' }), true);
  assert.equal(escena.ampliacion, 1);
  puntero('pointerdown', 1, 0);
  escena.destruir();
  e.limpio();
  const ultimo = e.dibujados;
  await assert.rejects(escena.cambiar(objeto), { codigo: 'destruida' });
  escena.destruir();
  escena.girar(1, 1);
  escena.restablecer();
  escena.pausar();
  escena.congelar();
  escena.curvar();
  assert.equal(escena.ajustar('alta'), false);
  assert.equal(escena.acercar(4), 1);
  assert.equal(escena.encuadrar(zona), false);
  assert.equal(escena.ver('natural'), false);
  assert.equal(escena.imagen(600, 400), null);
  assert.equal(escena.capturar(600, 400, zona, () => assert.fail('captura tras destruir')), false);
  assert.equal(e.dibujados, ultimo);
}

// Una duración que no es positiva y finita aplica los datos de una vez, también al soltar la imagen congelada.
async function duraciones() {
  for (const duracion of [-100, 0, Infinity, -Infinity, NaN]) for (const congelada of [false, true]) {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false }), que = `${duracion} ${congelada}`;
    e.paso(30, 2);
    escena.congelar(congelada);
    assert.equal(escena.actualizar({ teff_k: 9000 }, { duracion }), true);
    escena.congelar(false);
    e.paso(30, 3);
    const llegado = e.uniformes.get('uLogTeff');
    assert.ok(Math.abs(llegado - Math.log(9000)) < 1e-5, `${que}: ${llegado}`);
    e.paso(30, 20);
    assert.equal(e.uniformes.get('uLogTeff'), llegado, que);
    escena.destruir();
    e.limpio();
  }
}
// El sombreador nuevo no enlaza y el navegador no avisa cuándo terminó: la escena anterior sigue.
async function enlaceFallido() {
  for (const nuevo of [agujero, sol, { tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }] }]) {
    const e = entorno(), antes = nuevo === sol ? agujero : sol, escena = await Alondra.crear(e.canvas, antes, { gestos: false }), gl = e.canvas.getContext();
    gl.getProgramParameter = () => false;
    await assert.rejects(Alondra.crear(e.canvas, nuevo, { gestos: false }), { codigo: 'webgl' });
    await assert.rejects(escena.cambiar(nuevo), { codigo: 'webgl' });
    const dibujados = e.dibujados;
    e.paso(30, 2);
    assert.ok(e.dibujados > dibujados, nuevo.tipo);
    assert.equal(escena.objeto.tipo, antes.tipo);
    assert.equal(escena.actualizar({ masa_msol: 5 }), true);
    escena.destruir();
    e.limpio();
  }
}
// Si WebGL falla al abrir una simulación, no queda nada creado y la siguiente se abre.
async function sinRestos() {
  const sistema = { tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }], datos: {} };
  for (const falla of ['enlace', 'createBuffer', 'createTexture']) for (let turno = 1; turno <= (falla === 'createBuffer' ? 5 : 1); turno++) {
    const e = entorno(), gl = e.canvas.getContext(), vivos = new Set();
    let cuenta = 0, roto = true;
    for (const [crea, borra] of [['createProgram', 'deleteProgram'], ['createBuffer', 'deleteBuffer'], ['createTexture', 'deleteTexture']]) {
      gl[crea] = () => { if (roto && crea === falla && ++cuenta === turno) return null; const o = {}; vivos.add(o); return o; };
      gl[borra] = o => { vivos.delete(o); };
    }
    if (falla === 'enlace') gl.getProgramParameter = () => !roto;
    // Directo al motor: sin «preparar», que ya comprueba el enlace antes.
    assert.equal(Alondra.partes.universo.crear(e.canvas, sistema, { gestos: false }), null, falla);
    assert.equal(vivos.size, 0, `${falla} ${turno}: quedan ${vivos.size}`);
    roto = false;
    const escena = Alondra.partes.universo.crear(e.canvas, sistema, { gestos: false });
    assert.ok(escena, falla);
    escena.destruir();
    assert.equal(vivos.size, 0, `${falla}: al destruir quedan ${vivos.size}`);
    e.limpio();
  }
}
// Lo mismo al recuperar WebGL, y con una capa de luz que no se puede crear.
async function sinRestosDespues() {
  const cuenta = e => {
    const gl = e.canvas.getContext(), vivos = new Set();
    for (const [crea, borra] of [['createProgram', 'deleteProgram'], ['createBuffer', 'deleteBuffer'], ['createTexture', 'deleteTexture'], ['createFramebuffer', 'deleteFramebuffer']]) {
      gl[crea] = () => { const o = {}; vivos.add(o); return o; };
      gl[borra] = o => { vivos.delete(o); };
    }
    return { gl, vivos };
  };
  {
    const e = entorno(), { gl, vivos } = cuenta(e), escena = await Alondra.crear(e.canvas, { tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }] }, { gestos: false });
    e.perder();
    vivos.clear();
    const crear = gl.createBuffer;
    let falla = true;
    gl.createBuffer = () => falla ? (falla = false, null) : crear();
    e.volver();
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(falla, false, 'no se intentó recuperar');
    assert.equal(vivos.size, 0, `recuperación fallida: quedan ${vivos.size}`);
    escena.destruir();
  }
  // Destruida, o con otro motor en su lugar, mientras se recuperaba.
  for (const otro of [null, sol]) {
    const e = entorno(), { gl, vivos } = cuenta(e), escena = await Alondra.crear(e.canvas, { tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }] }, { gestos: false });
    gl.getExtension = () => ({ COMPLETION_STATUS_KHR: 9 });
    e.perder();
    vivos.clear();
    e.volver();
    const deUniverso = [...vivos];
    // Los de la simulación siguen compilando mientras tanto.
    gl.getProgramParameter = p => !deUniverso.includes(p);
    assert.ok(deUniverso.length > 1, 'no empezó a recuperar');
    if (otro) assert.equal(await escena.cambiar(otro), true); else escena.destruir();
    assert.ok(deUniverso.every(o => !vivos.has(o)), 'quedan programas de la recuperación');
    if (otro) escena.destruir();
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(vivos.size, 0);
    e.limpio();
  }
  for (const nula of ['createTexture', 'createFramebuffer']) {
    const e = entorno(), { gl, vivos } = cuenta(e), crear = gl[nula];
    let hechas = 0;
    // La primera textura es la vacía, que sí se crea.
    gl[nula] = () => nula === 'createTexture' && !hechas++ ? crear() : null;
    const escena = await Alondra.crear(e.canvas, { tipo: 'galaxia', id: 'g', datos: { escala_kpc: 3, rotacion_kms: 220 } }, { gestos: false });
    e.paso(30, 2);
    const antes = vivos.size;
    e.paso(30, 4);
    assert.equal(vivos.size, antes, `${nula}: crece en cada cuadro`);
    escena.destruir();
    assert.equal(vivos.size, 0, `${nula}: quedan ${vivos.size}`);
    // Si solo falla una vez, un cuadro posterior completa la capa y la dibuja.
    const f = entorno(), g = cuenta(f), hacer = g.gl[nula];
    let turno = 0, capas = 0;
    g.gl[nula] = () => ++turno === (nula === 'createTexture' ? 2 : 1) ? null : hacer();
    g.gl.framebufferTexture2D = () => { capas++; };
    const otra = await Alondra.crear(f.canvas, { tipo: 'galaxia', id: 'g', datos: { escala_kpc: 3, rotacion_kms: 220 } }, { gestos: false });
    f.paso(30, 3);
    assert.equal(capas, 1, `${nula}: la capa de luz no volvió`);
    otra.destruir();
    assert.equal(g.vivos.size, 0);
  }
}
// Mientras una escena recupera WebGL, otra del mismo lienzo espera los mismos programas: destruir la primera no se los quita.
async function recuperacionCompartida() {
  for (const objeto of [sol, agujero, { tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }] }]) {
    const e = entorno(), gl = e.canvas.getContext(), primera = await Alondra.crear(e.canvas, objeto, { gestos: false });
    let compilando = true;
    gl.getExtension = () => ({ COMPLETION_STATUS_KHR: 9 });
    gl.getProgramParameter = (_, k) => k !== 9 || !compilando;
    e.perder();
    e.volver();
    const segunda = Alondra.crear(e.canvas, objeto, { gestos: false });
    await new Promise(r => setTimeout(r, 5));
    primera.destruir();
    compilando = false;
    const escena = await segunda.catch(error => assert.fail(`${objeto.tipo}: ${error.codigo}`));
    e.paso();
    escena.destruir();
    e.limpio();
  }
}
// Los datos que llegan mientras «cambiar» carga son para el objeto nuevo: si se rechaza, se descartan con él.
async function datoPerdido() {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false }), cambio = escena.cambiar(agujero);
  const listas = [], avisar = () => listas.push({ vivo: !e.gl.isContextLost(), cuadros: e.dibujados });
  e.canvas.addEventListener('alondra:lista', avisar);
  assert.equal(escena.actualizar({ masa_msol: 40 }), true);
  e.perder();
  await assert.rejects(cambio, { codigo: 'webgl', motivo: 'contexto' });
  assert.deepEqual(listas, [], 'el rechazo no anuncia la recuperación');
  const antes = e.dibujados;
  e.volver();
  for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(escena.objeto.tipo, 'estrella');
  assert.equal(escena.datos.masa_msol, undefined);
  assert.deepEqual(listas, [], 'aún falta el primer cuadro');
  e.paso();
  assert.deepEqual(listas, [{ vivo: true, cuadros: antes + 1 }]);
  e.canvas.removeEventListener('alondra:lista', avisar);
  escena.destruir();
  e.limpio();
}

async function sucesos(accion) {
  const e = entorno(), objeto = { tipo: 'sistema', relatividad: false, cuerpos: [
    { id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }
  ] };
  const escena = await Alondra.crear(e.canvas, objeto);
  const recibidos = [];
  let cambio;
  const alChocar = ({ detail }) => {
    recibidos.push(detail);
    if (accion === 'destruir') escena.destruir();
    if (accion === 'cambiar') cambio = escena.cambiar(sol);
  };
  e.canvas.addEventListener('alondra:suceso', alChocar);
  escena.correr(1000);
  // Con el reloj quieto, un equipo lento no agota el tiempo de cálculo por cuadro y el choque cae siempre en el segundo.
  const reloj = Date.now, instante = reloj();
  let antes;
  Date.now = () => instante;
  try {
    e.paso();
    antes = e.dibujados;
    e.paso();
  } finally { Date.now = reloj; }
  assert.equal(recibidos.length, 1, 'se emitió el choque');
  assert.deepEqual(recibidos[0], { tipo: 'choque', tiempo: recibidos[0].tiempo, queda: 'a', absorbido: 'b' });
  assert.ok(recibidos[0].tiempo > 0);
  if (accion) assert.equal(e.dibujados, antes, 'el cuadro termina al cambiar o destruir');
  if (cambio) {
    assert.equal(await cambio, true);
    e.paso();
    assert.equal(escena.objeto.id, sol.id);
  } else if (!accion) {
    assert.deepEqual(escena.simulacion.eventos, recibidos);
    e.paso();
    assert.equal(recibidos.length, 1);
  }
  escena.destruir();
  e.canvas.removeEventListener('alondra:suceso', alChocar);
  e.limpio();
}

async function sucesosTrasReemplazar() {
  const e = entorno(), cuerpos = (a, b) => [
    { id: a, masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: b, masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }
  ];
  const escena = await Alondra.crear(e.canvas, { tipo: 'sistema', relatividad: false, cuerpos: cuerpos('a', 'b') }, { movimiento: false });
  const recibidos = [], anotar = ({ detail }) => recibidos.push(detail.absorbido);
  e.canvas.addEventListener('alondra:suceso', anotar);
  assert.equal(escena.ir(30), true);
  assert.deepEqual(recibidos, ['b']);
  assert.equal(escena.actualizar({ cuerpos: { a: { masa_msol: 2 } } }), true);
  assert.equal(escena.ir(31), true);
  assert.deepEqual(recibidos, ['b'], 'una actualización de la misma lista no repite el choque');
  assert.equal(escena.actualizar({ cuerpos: cuerpos('c', 'd') }), true);
  assert.deepEqual(escena.simulacion.eventos, []);
  assert.equal(escena.ir(61), true);
  assert.deepEqual(escena.simulacion.eventos.map(s => s.absorbido), ['d']);
  assert.deepEqual(recibidos, ['b', 'd'], 'se avisa el primer choque de la lista nueva');
  assert.equal(escena.ir(62), true);
  assert.deepEqual(recibidos, ['b', 'd']);
  e.canvas.removeEventListener('alondra:suceso', anotar);
  escena.destruir();
  e.limpio();
}

async function destruirAlRecuperar() {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
  e.paso();
  const antes = e.dibujados, medidas = [];
  function destruir() {
    medidas.push([e.canvas.width, e.dibujados > antes, e.gl.isContextLost()]);
    escena.destruir();
    e.canvas.removeEventListener('alondra:lista', destruir);
  }
  e.canvas.addEventListener('alondra:lista', destruir);
  e.perder();
  e.canvas.clientWidth = 480;
  e.volver();
  assert.equal(await Alondra.partes.estrella.preparar(e.canvas), true);
  await new Promise(resolver => setImmediate(resolver));
  if (e.cuadros.size) e.paso();
  assert.deepEqual(medidas, [[480, true, false]], 'se mide y se dibuja antes de avisar');
  e.limpio();
  assert.equal(escena.imagen(100, 100), null);
}

for (const destruir of [false, true]) {
  test(`la primera captura tras recuperar WebGL avisa una vez${destruir ? ' y el oyente destruye la escena' : ''}`, async () => {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
    const doc = e.canvas.ownerDocument, orden = [];
    e.paso();
    doc.hidden = true;
    doc.emitir('visibilitychange');
    function avisar() {
      orden.push('lista');
      if (destruir) escena.destruir();
    }
    e.canvas.addEventListener('alondra:lista', avisar);
    e.perder();
    e.volver();
    assert.equal(await Alondra.partes.estrella.preparar(e.canvas), true);
    await new Promise(resolver => setImmediate(resolver));
    assert.equal(e.cuadros.size, 0, 'la pestaña oculta no tiene un cuadro programado');
    assert.deepEqual(orden, []);
    const antes = e.dibujados;
    assert.equal(escena.capturar(100, 100, null, () => {
      assert.ok(e.dibujados > antes);
      orden.push('captura');
    }), true);
    assert.deepEqual(orden, ['captura', 'lista']);
    if (destruir) assert.equal(escena.imagen(100, 100), null);
    else {
      assert.ok(escena.imagen(100, 100));
      doc.hidden = false;
      doc.emitir('visibilitychange');
      e.paso();
      assert.deepEqual(orden, ['captura', 'lista']);
      escena.destruir();
    }
    e.canvas.removeEventListener('alondra:lista', avisar);
    e.limpio();
  });
}

for (const congelada of [false, true]) {
  test(`captura antes del primer cuadro tras recuperar WebGL${congelada ? ' con la escena congelada' : ''}`, async () => {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
    try {
      e.paso();
      escena.congelar(congelada);
      e.perder();
      assert.equal(escena.actualizar({ teff_k: 9000 }), true);
      e.volver();
      assert.equal(await Alondra.partes.estrella.preparar(e.canvas), true);
      await new Promise(resolver => setImmediate(resolver));
      assert.equal(e.dibujados, 1, 'aún falta el primer cuadro de la escena');
      assert.ok(escena.imagen(100, 100));
      const esperado = Math.log(congelada ? 5772 : 9000);
      assert.ok(Math.abs(e.foto.get('uLogTeff') - esperado) < 1e-5, `temperatura en imagen(): ${Math.exp(e.foto.get('uLogTeff'))} K`);
      assert.equal(escena.capturar(100, 100, null, () => {
        assert.ok(Math.abs(e.uniformes.get('uLogTeff') - esperado) < 1e-5);
      }), true);
    } finally { escena.destruir(); }
    e.limpio();
  });
}

test('una captura visible conserva el avance de la transición', async () => {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol);
  try {
    e.paso();
    assert.equal(escena.actualizar({ teff_k: 9000 }, { duracion: 1000 }), true);
    e.paso();
    const intermedia = e.uniformes.get('uLogTeff');
    assert.ok(intermedia > Math.log(5772) && intermedia < Math.log(9000));
    assert.ok(escena.imagen(100, 100));
    assert.equal(e.foto.get('uLogTeff'), intermedia);
    e.paso();
    assert.ok(e.uniformes.get('uLogTeff') > intermedia && e.uniformes.get('uLogTeff') < Math.log(9000));
  } finally { escena.destruir(); }
  e.limpio();
});

test('el primer cuadro al volver de una pestaña oculta muestra el último dato', async () => {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol), doc = e.canvas.ownerDocument;
  try {
    e.paso();
    doc.hidden = true;
    doc.emitir('visibilitychange');
    assert.equal(escena.actualizar({ teff_k: 8000 }, { duracion: 1000 }), true);
    assert.equal(escena.actualizar({ teff_k: 9000 }, { duracion: 1000 }), true);
    assert.equal(e.cuadros.size, 0);
    doc.hidden = false;
    doc.emitir('visibilitychange');
    e.paso();
    const temperatura = e.uniformes.get('uLogTeff');
    assert.ok(Math.abs(temperatura - Math.log(9000)) < 1e-5, `temperatura en el primer cuadro: ${Math.exp(temperatura)} K`);
  } finally { escena.destruir(); }
  e.limpio();
});

async function cambioPendiente(falla) {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
  const nuevo = { tipo: 'extrema', datos: { teff_k: 15000 } }, nuevos = [];
  e.gl.createProgram = () => { const p = {}; nuevos.push(p); return p; };
  let compilando = true;
  e.gl.getExtension = () => ({ COMPLETION_STATUS_KHR: 9 });
  e.gl.getProgramParameter = (p, clave) => clave === 9 ? p !== nuevos[1] || !compilando : !falla || p !== nuevos[1];
  const cambio = escena.cambiar(nuevo);
  let resuelto = false;
  const resultado = cambio.then(valor => ({ valor }), error => ({ error })).finally(() => { resuelto = true; });
  assert.equal(escena.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 }), true);
  assert.equal(escena.actualizar({ teff_k: 14000 }), true);
  assert.equal(escena.actualizar({ teff_k: 13000 }), true);
  assert.equal(nuevos.length, 2, 'dos sombreadores, el último recibe los datos más recientes');
  await new Promise(r => setTimeout(r, 15));
  assert.equal(resuelto, false, 'el primer intento no resuelve la promesa original');
  assert.equal(escena.objeto.id, 'sol');
  compilando = false;
  const r = await resultado;
  if (falla) {
    assert.equal(r.error?.codigo, 'webgl');
    assert.equal(r.error?.motivo, 'sombreador');
    assert.equal(escena.objeto.id, 'sol');
    assert.equal(escena.actualizar({ teff_k: 5800 }), true);
    assert.equal(await escena.cambiar(nuevo), true);
  } else {
    assert.equal(r.valor, true);
    assert.ok(e.dibujados > 0, 'la promesa espera a que se dibuje el sombreador nuevo');
    assert.equal(escena.describir().subtipo, 'achatada');
    assert.equal(escena.datos.teff_k, 13000);
  }
  const sustituido = escena.cambiar(agujero);
  const ultimo = escena.cambiar(sol);
  assert.equal(await sustituido, false);
  assert.equal(await ultimo, true);
  const destruido = escena.cambiar(nuevo);
  escena.destruir();
  assert.equal(await destruido, false);
  e.limpio();
}

async function cambioOculto() {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
  e.paso();
  e.canvas.clientWidth = e.canvas.clientHeight = 0;
  e.medir();
  const nuevo = { tipo: 'extrema', datos: { teff_k: 15000 } };
  let resuelto = false;
  const cambio = escena.cambiar(nuevo).then(valor => (resuelto = true, valor));
  assert.equal(escena.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 }), true);
  assert.equal(escena.actualizar({ velocidad_giro_kms: null }), true);
  assert.equal(escena.actualizar({ velocidad_giro_kms: 320 }), true);
  assert.equal(await Alondra.partes.compactos.preparar(e.canvas, { ...nuevo, datos: { teff_k: 15000, masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 320 } }), true);
  // Oculto no hay cuadros: la promesa termina al quedar puesto el objeto, sin esperar a que se vea.
  const dibujados = e.dibujados;
  let plazo;
  try {
    const vencido = new Promise((_, rechazar) => {
      plazo = setTimeout(() => rechazar(new Error('cambioOculto: cambiar() siguió pendiente después de 1000 ms')), 1000);
    });
    assert.equal(await Promise.race([cambio, vencido]), true);
  } finally {
    clearTimeout(plazo);
  }
  assert.equal(resuelto, true);
  assert.equal(e.dibujados, dibujados);
  e.canvas.clientWidth = e.canvas.clientHeight = 300;
  e.medir();
  e.paso();
  assert.ok(e.dibujados > dibujados);
  assert.equal(escena.datos.velocidad_giro_kms, 320);
  escena.destruir();
  e.limpio();
}

// Un sistema por el que pasan muchos cuerpos no guarda el aspecto de los que ya se fueron.
async function cuerposQueRotan() {
  const e = entorno(), Propio = global.Map, aspectos = [];
  global.Map = class extends Propio {
    set(k, v) { if (v?.semilla !== undefined && 'masa' in v && !aspectos.includes(this)) aspectos.push(this); return super.set(k, v); }
  };
  try {
    const cuerpos = i => [{ id: 'sol', masa_msol: 1 }, { id: 'p' + i, semieje_ua: 1, masa_mtierra: 1 }];
    const escena = await Alondra.crear(e.canvas, { tipo: 'sistema', id: 'r', cuerpos: cuerpos(0) }, { movimiento: false });
    e.paso();
    for (let i = 1; i <= 30; i++) { assert.equal(escena.actualizar({ cuerpos: cuerpos(i) }), true); e.paso(); }
    assert.equal(aspectos.length, 1);
    assert.deepEqual([...aspectos[0].keys()].sort(), ['p30', 'sol']);
    escena.destruir();
  } finally { global.Map = Propio; }
  e.limpio();
}

async function buscarMomento() {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sistema, { movimiento: false });
  e.paso();
  assert.equal(escena.seguir('tierra'), true);
  assert.equal(escena.seguir('no-existe'), false);
  assert.equal(escena.simulacion.seguido, 'tierra');
  assert.equal(escena.seguir(null), true);
  const antes = e.uniformes.get('uCuerpo');
  assert.equal(escena.ir(1e8), false);
  assert.ok(escena.simulacion.tiempo > 0 && escena.simulacion.tiempo < 1e8);
  e.paso();
  assert.notDeepEqual(e.uniformes.get('uCuerpo'), antes);
  const medio = e.uniformes.get('uCuerpo'), destino = escena.simulacion.tiempo + 3;
  assert.equal(escena.ir(destino), true);
  assert.equal(escena.simulacion.tiempo, destino);
  e.paso();
  assert.notDeepEqual(e.uniformes.get('uCuerpo'), medio);
  assert.equal(escena.ir(), true);
  assert.equal(escena.simulacion.tiempo, 0);
  assert.equal(await escena.cambiar({ tipo: 'disrupcion', datos: { masa_msol: 1e6, masa2_msol: 1 } }), true);
  assert.equal(escena.ir(1e8), true);
  assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[1]);
  assert.equal(escena.ir(-1e8), true);
  assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0]);
  escena.destruir();
  e.limpio();
}

async function buscarCercaDeCero() {
  const reales = require('../ejemplos/reales.json').objetos;
  const e = entorno(), escena = await Alondra.crear(e.canvas, sistema, { movimiento: false });
  const destino = 1e-3;
  for (const tipo of Alondra.partes.simulacion.TIPOS) {
    const objeto = tipo === 'colision' ? reales.find(o => o.id === 'ratones') : reales.find(o => o.tipo === tipo);
    assert.equal(await escena.cambiar(objeto), true, tipo);
    for (const t of [destino, 0, destino]) {
      const llego = escena.ir(t);
      const tiempo = escena.simulacion.tiempo;
      assert.ok(Math.abs(tiempo - t) < 1e-12, `${tipo}: ${tiempo} para ${t}`);
      assert.equal(llego, true, `${tipo}: ${tiempo} para ${t}`);
    }
  }
  escena.destruir();
  e.limpio();
}

for (const sentido of [1, -1]) {
  test(`invertir una colisión con trabajo pendiente desde el sentido ${sentido}`, async () => {
    const e = entorno(), escena = await Alondra.crear(e.canvas, {
      tipo: 'colision', datos: { masa_msol: 3.3e11, masa2_msol: 3.3e11, escala_kpc: 3.3, pericentro_kpc: 14.8 }
    });
    const [inicio, fin] = escena.simulacion.limites;
    assert.equal(escena.ir((inicio + fin) / 2), true);
    const antes = escena.simulacion.tiempo;
    escena.correr(sentido * 100);
    e.paso();
    const ahora = Date.now;
    let reloj = 0;
    try {
      Date.now = () => (reloj += 1e9);
      e.paso(60);
      assert.equal(escena.simulacion.tiempo, antes, 'el presupuesto dejó el avance a medias');
      escena.correr(-sentido);
      Date.now = () => reloj;
      e.paso(60);
    } finally { Date.now = ahora; }
    assert.ok(sentido * (escena.simulacion.tiempo - antes) < 0, `el primer salto invierte el sentido: ${antes} → ${escena.simulacion.tiempo}`);
    escena.destruir();
    e.limpio();
  });
}

async function ritmoDeLaEscena() {
  const e = entorno(), objeto = { tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, tierra: { semieje_ua: 1 } } };
  const escena = await Alondra.crear(e.canvas, objeto, { movimiento: false });
  try {
    assert.equal(escena.actualizar({ cuerpos: { tierra: { semieje_ua: 4 } } }), true);
    const factor = escena.simulacion.ritmo * UNIDADES.sistema.s;
    assert.equal(Alondra.describir(escena.objeto).ritmo.factor, Alondra.simular(escena.objeto).ritmo * UNIDADES.sistema.s);
    assert.notEqual(Alondra.describir(escena.objeto).ritmo.factor, factor);
    for (const velocidad of [1, 2, 0, -1]) {
      assert.equal(escena.correr(velocidad), true);
      assert.deepEqual(escena.describir().ritmo, { clase: 'simulacion', segundos: 1, factor });
    }
    escena.congelar();
    assert.equal(escena.actualizar({ cuerpos: { tierra: { semieje_ua: 9 } } }), true);
    assert.notEqual(Alondra.describir(escena.objeto).ritmo.factor, factor);
    assert.deepEqual(escena.describir().ritmo, { clase: 'simulacion', segundos: 1, factor });
  } finally { escena.destruir(); }
  e.limpio();
}

for (const congelada of [false, true]) {
  test(`describir da el ritmo de los datos pendientes ${congelada ? 'con la escena congelada' : 'sin WebGL'}`, async () => {
    const e = entorno(), objeto = { tipo: 'cumulo', datos: { masa_msol: 1e5, radio_pc: 2 } };
    const escena = await Alondra.crear(e.canvas, objeto, { movimiento: false });
    try {
      const antes = escena.simulacion.ritmo;
      if (congelada) escena.congelar(); else e.perder();
      assert.equal(escena.actualizar({ radio_pc: 4 }), true);
      assert.equal(escena.simulacion.ritmo, antes);
      const esperado = Alondra.describir(escena.objeto).ritmo;
      assert.notEqual(esperado.factor, antes * UNIDADES.cumulo.s);
      assert.deepEqual(escena.describir().ritmo, esperado);
    } finally { escena.destruir(); }
    e.limpio();
  });
}

test('describir da el ritmo nuevo si los cuerpos pendientes no conservan ninguno', async () => {
  const e = entorno(), escena = await Alondra.crear(e.canvas, { tipo: 'sistema', cuerpos: [{ id: 'sol', masa_msol: 1 }, { id: 'tierra', semieje_ua: 1 }] }, { movimiento: false });
  try {
    escena.congelar();
    assert.equal(escena.actualizar({ cuerpos: [{ id: 'alfa', masa_msol: 1 }, { id: 'beta', semieje_ua: 9 }] }), true);
    const pendiente = escena.describir().ritmo;
    escena.congelar(false);
    assert.deepEqual(pendiente, escena.describir().ritmo);
    assert.deepEqual(pendiente, Alondra.describir(escena.objeto).ritmo);
  } finally { escena.destruir(); }
  e.limpio();
});

test('descongelar aplica en el acto un cambio sin duración, también con movimiento', async () => {
  const e = entorno(), escena = await Alondra.crear(e.canvas, { tipo: 'cumulo', datos: { masa_msol: 1e5, radio_pc: 2 } });
  try {
    escena.congelar();
    const antes = escena.simulacion.ritmo;
    assert.equal(escena.actualizar({ radio_pc: 4 }), true);
    assert.equal(escena.simulacion.ritmo, antes);
    escena.congelar(false);
    assert.notEqual(escena.simulacion.ritmo, antes);
    assert.equal(escena.simulacion.ritmo * UNIDADES.cumulo.s, escena.describir().ritmo.factor);
  } finally { escena.destruir(); }
  e.limpio();
});

async function ritmoDeLaDisrupcion() {
  const e = entorno(), objeto = { tipo: 'disrupcion', datos: { masa_msol: 1e6, masa2_msol: 1 } };
  const escena = await Alondra.crear(e.canvas, objeto, { movimiento: false });
  try {
    assert.equal(Alondra.describir(objeto).ritmo, null);
    const [inicio, fin] = escena.simulacion.limites;
    assert.equal(escena.ir(inicio), true);
    const factor = () => escena.simulacion.ritmo * UNIDADES.marea.s;
    const antes = factor();
    assert.equal(escena.describir().ritmo, null);
    assert.equal(escena.ir(fin), true);
    assert.notEqual(factor(), antes);
    assert.equal(escena.describir().ritmo, null);
  } finally { escena.destruir(); }
  e.limpio();
}

async function cuerposOmitidosAlActualizar() {
  const e = entorno(), cuerpos = Array.from({ length: 71 }, (_, i) => ({ id: `cuerpo-${i + 1}`, masa_msol: 1, x_ua: i }));
  const escena = await Alondra.crear(e.canvas, { tipo: 'sistema', cuerpos: cuerpos.slice(0, 64) }, { movimiento: false });
  const aviso = () => escena.describir().avisos.find(a => a.clave === 'cuerpos-omitidos')?.texto;
  const reenviar = Object.fromEntries(cuerpos.slice(64).map(({ id, ...datos }) => [id, datos]));
  assert.equal(escena.actualizar({ cuerpos: reenviar }), true);
  assert.equal(escena.objeto.cuerpos.length, 64);
  assert.match(aviso(), /\b7\b.*cuerpo-65.*cuerpo-69, …/);
  assert.equal(Alondra.describir(escena.objeto).avisos.find(a => a.clave === 'cuerpos-omitidos')?.texto, aviso());
  assert.equal(escena.actualizar({ cuerpos: { 'cuerpo-65': reenviar['cuerpo-65'] } }), true);
  assert.match(aviso(), /\b7\b.*cuerpo-65/);
  assert.equal(escena.actualizar({ cuerpos: { 'cuerpo-65': null, 'cuerpo-64': null } }), true);
  assert.equal(escena.objeto.cuerpos.length, 63);
  assert.match(aviso(), /\b6\b.*cuerpo-66.*cuerpo-70, …/);
  assert.doesNotMatch(aviso(), /cuerpo-65/);
  assert.equal(escena.actualizar({ cuerpos: { 'cuerpo-71': reenviar['cuerpo-71'] } }), true);
  assert.equal(escena.objeto.cuerpos.at(-1).id, 'cuerpo-71');
  assert.match(aviso(), /\b5\b.*cuerpo-66.*cuerpo-70/);
  assert.doesNotMatch(aviso(), /cuerpo-71|…/);
  assert.equal(escena.actualizar({ cuerpos: Object.fromEntries(cuerpos.slice(65, 70).map(c => [c.id, null])) }), true);
  assert.equal(aviso(), undefined);
  assert.equal(escena.actualizar({ cuerpos }), true);
  assert.match(aviso(), /\b7\b.*cuerpo-65.*cuerpo-69, …/);
  assert.equal(escena.actualizar({ cuerpos: { 'cuerpo-65': null } }), true);
  assert.match(aviso(), /\b6\b.*cuerpo-66.*cuerpo-70, …/);
  escena.destruir();
  e.limpio();
}

async function atributosWebGL(objeto) {
  const e = entorno(), escena = await Alondra.crear(e.canvas, objeto);
  assert.deepEqual(e.contextos[0], ['webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }]);
  escena.destruir();
  e.limpio();
}

async function erroresWebGL(objeto) {
  for (const [idioma, mensajes] of [['es', [/contexto WebGL/, /precisión alta/, /sombreador/]],
    ['en', [/WebGL context/, /high precision/, /shader/]]]) {
    const motivos = ['contexto', 'precision', 'sombreador'];
    for (const [i, motivo] of motivos.entries()) {
      const e = entorno();
      if (motivo === 'contexto') e.canvas.getContext = () => null;
      if (motivo === 'precision') e.gl.getShaderPrecisionFormat = () => ({ precision: 0 });
      if (motivo === 'sombreador') e.gl.getProgramParameter = () => false;
      await assert.rejects(Alondra.crear(e.canvas, objeto, { idioma }), { codigo: 'webgl', motivo, message: mensajes[i] });
      e.limpio();
    }
  }
}

async function capturasSimuladas(oculta) {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sistema, { movimiento: false });
  e.paso();
  const fotos = [];
  for (const lado of oculta ? [600, 0] : [200, 390, 900]) {
    e.canvas.clientWidth = e.canvas.clientHeight = lado;
    e.medir();
    if (lado) {
      e.paso();
      assert.equal(e.uniformes.get('uLienzo')[3], Math.max(0.6, Math.min(Math.sqrt(lado / 600), 1.35)));
    }
    const medidas = [e.canvas.width, e.canvas.height];
    assert.ok(escena.imagen(1000, 1000));
    const foto = e.foto;
    assert.equal(escena.capturar(1000, 1000, null, () => assert.deepEqual(e.uniformes, foto)), true);
    assert.deepEqual([e.canvas.width, e.canvas.height], medidas);
    fotos.push(foto);
  }
  for (const foto of fotos.slice(1)) assert.deepEqual(foto, fotos[0]);
  escena.destruir();
  e.limpio();
}

async function encuadreYRestauracion() {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false, encuadre: { x: 90, y: 120, lado: 100 } });
  e.paso();
  assert.deepEqual(e.uniformes.get('uCentro'), [90, 280]);
  assert.equal(e.uniformes.get('uRadio'), 33);
  const antes = e.uniformes.get('uCeldas');
  assert.equal(escena.capturar(1000, 1000, null, () => assert.ok(e.uniformes.get('uCeldas') > antes)), true);
  assert.equal(e.uniformes.get('uCeldas'), antes, 'la captura restauró la escala del motor');
  assert.deepEqual(e.uniformes.get('uCentro'), [90, 280]);
  escena.destruir();
  e.limpio();
}

test('la granulación de imagen() es independiente del tamaño en pantalla', async () => {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { movimiento: false });
  e.paso();
  const antes = e.uniformes.get('uCeldas');
  assert.ok(escena.imagen(1000, 1000));
  const celdas = e.foto.get('uCeldas');
  assert.ok(celdas > antes);
  assert.equal(e.uniformes.get('uCeldas'), antes);
  e.canvas.clientWidth = e.canvas.clientHeight = 1200;
  e.medir();
  e.paso();
  const grande = e.uniformes.get('uCeldas');
  assert.ok(grande > antes);
  assert.ok(escena.imagen(1000, 1000));
  assert.equal(e.foto.get('uCeldas'), celdas);
  assert.equal(e.uniformes.get('uCeldas'), grande);
  escena.destruir();
  e.limpio();
});

async function encuadreConRelleno() {
  const e = entorno();
  e.vista.getComputedStyle = () => ({ paddingLeft: '100px', paddingRight: '100px' });
  const escena = await Alondra.crear(e.canvas, sol, { movimiento: false, encuadre: { x: 300, y: 200, lado: 200 } });
  e.paso();
  assert.deepEqual([e.canvas.width, e.canvas.height], [400, 400]);
  assert.deepEqual(e.uniformes.get('uCentro'), [300, 200]);
  assert.equal(e.uniformes.get('uRadio'), 66);
  escena.destruir();
  e.limpio();
}

async function gestosSimulados(gesto) {
  const e = entorno(), escena = await Alondra.crear(e.canvas, { ...sistema, datos: { cinturon_min_ua: 1, cinturon_max_ua: 2 } }, { movimiento: false });
  const p = (tipo, id, x, isPrimary, pointerType = 'touch') => e.canvas.emitir('pointer' + tipo, {
    pointerType, isPrimary, button: 0, pointerId: id, clientX: x, clientY: 0
  });
  if (gesto === 'pellizco') {
    p('down', 1, 0, true); p('down', 2, 100, false); p('up', 1, 0, true);
    p('down', 3, 200, true); p('move', 3, 300, true);
    assert.equal(escena.ampliacion, 2, 'el dedo primario nuevo retoma el pellizco');
  } else if (gesto === 'raton') {
    p('down', 4, 0, true, 'mouse'); p('down', 5, 100, true); p('move', 5, 300, true);
    assert.equal(escena.ampliacion, 1, 'los punteros de distinto tipo no se mezclan');
    // Un toque secundario también se ignora si el primario empezó fuera del lienzo.
    p('down', 6, 120, false); p('move', 6, 300, false);
    assert.equal(escena.ampliacion, 1);
  } else for (const zoom of [1, 4, 200]) {
    escena.restablecer(); escena.acercar(zoom);
    e.paso();
    const rumbo = () => Math.atan2(e.uniformes.get('uCamara')[1], e.uniformes.get('uCamara')[0]);
    const antes = rumbo();
    p('down', 7, 0, true, 'mouse'); p('move', 7, 200, true, 'mouse'); p('up', 7, 200, true, 'mouse');
    e.paso();
    const giro = Math.abs(rumbo() - antes);
    if (zoom <= 4) assert.ok(Math.abs(giro - 1 / (0.54 * zoom)) < 1e-9);
    else assert.ok(giro >= 0.3, `giro a ${zoom}: ${giro} rad`);
  }
  escena.destruir();
  e.limpio();
}

async function movimientoReducido() {
  const e = entorno();
  e.vista.matchMedia('(prefers-reduced-motion: reduce)').matches = true;
  const escena = await Alondra.crear(e.canvas, sistema, { movimiento: true });
  assert.equal(escena.enPausa, true);
  e.paso();
  assert.equal(escena.simulacion.tiempo, 0);
  escena.destruir();
  e.limpio();
}

async function pausarTransicion(preferencia, congelada = false) {
  const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false });
  e.paso();
  assert.equal(escena.actualizar({ teff_k: 9000 }, { duracion: 1000 }), true);
  e.paso(30, 3);
  const temperatura = () => e.uniformes.get('uLogTeff'), intermedia = temperatura();
  assert.ok(intermedia > Math.log(5772) && intermedia < Math.log(9000));
  if (congelada) escena.congelar(true);
  if (preferencia) {
    const consulta = e.vista.matchMedia('(prefers-reduced-motion: reduce)');
    consulta.matches = true;
    consulta.emitir('change');
  } else escena.pausar(true);
  if (congelada) {
    e.paso();
    assert.equal(temperatura(), intermedia, 'la transición espera mientras la escena está congelada');
    escena.congelar(false);
  }
  e.paso();
  assert.ok(Math.abs(temperatura() - Math.log(9000)) < 1e-5, `temperatura al pausar: ${temperatura()}`);
  assert.equal(e.cuadros.size, 0);
  escena.destruir();
  e.limpio();
}
// Un sistema en marcha rechaza un cuerpo puesto justo encima de otro, también con la imagen congelada.
async function encima() {
  const suelto = (id, x) => ({ id, masa_msol: 1e-6, x_ua: x, y_ua: 0, z_ua: 0, vx_kms: 0, vy_kms: 0, vz_kms: 0 });
  const e = entorno(), escena = await Alondra.crear(e.canvas, { tipo: 'sistema', id: 'x', cuerpos: [{ id: 's', masa_msol: 1 }, suelto('a', 3), suelto('b', 5)] }, { gestos: false });
  escena.ir(20);
  const sitio = id => escena.simulacion.cuerpos.find(c => c.id === id).posicion, choque = () => {
    const [x_ua, y_ua, z_ua] = sitio('a');
    return { cuerpos: { b: { x_ua, y_ua, z_ua } } };
  };
  for (const congelada of [false, true]) {
    escena.congelar(congelada);
    const antes = [JSON.stringify(escena.objeto), JSON.stringify(sitio('b'))];
    assert.equal(escena.actualizar(choque()), false);
    assert.deepEqual([JSON.stringify(escena.objeto), JSON.stringify(sitio('b'))], antes);
  }
  escena.congelar(false);
  assert.equal(escena.actualizar({ cuerpos: { b: { x_ua: 2 } } }), true);
  assert.equal(sitio('b')[0], 2);
  // Aceptado con la imagen congelada y llevado después a donde ya no cabe: siguen los datos de antes.
  // El cinturón son puntos: con ellos se ve la matriz de la cámara.
  const cinturon = { cinturon_min_ua: 1, cinturon_max_ua: 2 };
  const otra = await Alondra.crear(e.canvas, { tipo: 'sistema', id: 'y', cuerpos: [{ id: 's', masa_msol: 1 }, suelto('a', 3), suelto('b', 5)], datos: cinturon }, { gestos: false });
  otra.ir(20);
  const [x_ua, y_ua, z_ua] = otra.simulacion.cuerpos.find(c => c.id === 'a').posicion;
  otra.ir(0);
  otra.congelar();
  assert.equal(otra.actualizar({ cuerpos: { b: { x_ua, y_ua, z_ua } } }), true);
  otra.ir(20);
  otra.congelar(false);
  e.paso(30, 2);
  assert.ok(otra.simulacion.cuerpos.every(c => c.posicion.every(Number.isFinite)));
  const b = otra.objeto.cuerpos.find(c => c.id === 'b');
  assert.equal(b.x_ua, 5, 'los datos y la imagen no coinciden');
  // «cambiar» sí puede pedirlo: el mismo sistema empieza de nuevo, sin mover el punto de vista ni a quién se sigue.
  assert.equal(otra.seguir('a'), true);
  otra.girar(1, 0.4);
  otra.acercar(3);
  e.paso();
  const [xa, ya, za] = otra.simulacion.cuerpos.find(c => c.id === 'a').posicion, camara = otra.ampliacion, vista = JSON.stringify(e.uniformes.get('uCamara'));
  assert.equal(await otra.cambiar({ tipo: 'sistema', id: 'y', cuerpos: [{ id: 's', masa_msol: 1 }, suelto('a', 3), { ...suelto('b', xa), y_ua: ya, z_ua: za }], datos: cinturon }), true);
  assert.ok(otra.simulacion.tiempo < 1, 'empieza de nuevo');
  assert.equal(otra.simulacion.seguido, 'a');
  assert.equal(otra.ampliacion, camara);
  e.paso();
  assert.ok(vista);
  assert.equal(JSON.stringify(e.uniformes.get('uCamara')), vista, 'la cámara giró');
  otra.destruir();
}

async function capturaOcultoCambioMotor() {
  // Nunca medido: cambiar de motor con el lienzo en cero sigue sin capturar, aunque se pase medido en opciones.
  {
    const e = entorno();
    e.canvas.clientWidth = e.canvas.clientHeight = 0;
    const escena = await Alondra.crear(e.canvas, sol, { gestos: false, movimiento: false, medido: true });
    assert.equal(escena.imagen(200, 200), null);
    assert.equal(escena.capturar(200, 200, null, () => assert.fail('no debió capturar sin medirse')), false);
    for (const otro of [agujero, sistema, sol]) {
      assert.equal(await escena.cambiar(otro), true, otro.tipo);
      assert.equal(escena.imagen(200, 200), null, otro.tipo);
      assert.equal(escena.capturar(200, 200, null, () => assert.fail('no debió capturar sin medirse')), false, otro.tipo);
    }
    // Al mostrarse una vez y volver a ocultarse, ya puede capturar tras cambiar de motor.
    e.canvas.clientWidth = e.canvas.clientHeight = 300;
    e.medir();
    e.canvas.clientWidth = e.canvas.clientHeight = 0;
    e.medir();
    assert.equal(await escena.cambiar(agujero), true);
    assert.ok(escena.imagen(200, 200));
    assert.equal(escena.capturar(200, 200, null, () => {}), true);
    escena.destruir();
    e.limpio();
  }
  // Medido desde el principio y oculto después: cambiar entre los tres motores conserva la captura.
  {
    const e = entorno();
    const escena = await Alondra.crear(e.canvas, sol, { gestos: false, movimiento: false });
    e.canvas.clientWidth = e.canvas.clientHeight = 0;
    e.medir();
    for (const otro of [agujero, sistema, sol]) {
      assert.equal(await escena.cambiar(otro), true, otro.tipo);
      let copiado = false;
      assert.ok(escena.imagen(200, 200), otro.tipo);
      assert.equal(escena.capturar(200, 200, null, foto => { copiado = foto === e.canvas; }), true, otro.tipo);
      assert.equal(copiado, true, otro.tipo);
    }
    escena.destruir();
    e.limpio();
  }
}

async function velocidadAlCambiar() {
  const e = entorno();
  const s1 = { tipo: 'sistema', id: 's1', cuerpos: [{ id: 'a', masa_msol: 1 }, { id: 'b', semieje_ua: 1, masa_mtierra: 1 }] };
  const s1Bis = { tipo: 'sistema', id: 's1', cuerpos: [{ id: 'a', masa_msol: 1.5 }, { id: 'b', semieje_ua: 1, masa_mtierra: 1 }] };
  const s2 = { tipo: 'sistema', id: 's2', cuerpos: [{ id: 'a', masa_msol: 1 }, { id: 'b', semieje_ua: 2, masa_mtierra: 1 }] };
  const disrupcion = { tipo: 'disrupcion', id: 'd1', datos: { masa_msol: 1e6, masa2_msol: 1 } };
  const escena = await Alondra.crear(e.canvas, s1, { gestos: false });
  e.paso();
  // Con actualizar() y con cambiar() del mismo tipo e id se conserva la velocidad.
  assert.equal(escena.correr(-4), true);
  assert.equal(escena.simulacion.velocidad, -4);
  assert.equal(escena.actualizar({ cuerpos: { a: { masa_msol: 1.2 } } }), true);
  assert.equal(escena.simulacion.velocidad, -4);
  assert.equal(await escena.cambiar(s1Bis), true);
  assert.equal(escena.simulacion.velocidad, -4);
  // Al cambiar a otro id del mismo tipo vuelve a 1.
  assert.equal(await escena.cambiar(s2), true);
  assert.equal(escena.simulacion.velocidad, 1);
  // Al cambiar a otro tipo simulado vuelve a 1 y una simulación acotada avanza desde su inicio.
  assert.equal(escena.correr(-4), true);
  assert.equal(await escena.cambiar(disrupcion), true);
  assert.equal(escena.simulacion.velocidad, 1);
  const t0 = escena.simulacion.tiempo;
  e.paso(30, 5);
  assert.ok(escena.simulacion.tiempo > t0, 'la nueva simulación debe avanzar');
  // También vuelve a 1 desde velocidad 0 al cambiar a otro tipo o a otro id del mismo tipo.
  assert.equal(escena.correr(0), true);
  assert.equal(escena.simulacion.velocidad, 0);
  assert.equal(await escena.cambiar(s1), true);
  assert.equal(escena.simulacion.velocidad, 1);
  assert.equal(escena.correr(0), true);
  assert.equal(escena.simulacion.velocidad, 0);
  assert.equal(await escena.cambiar(s2), true);
  assert.equal(escena.simulacion.velocidad, 1);
  const t1 = escena.simulacion.tiempo;
  e.paso(30, 5);
  assert.ok(escena.simulacion.tiempo > t1, 'desde velocidad 0 también reanuda');
  escena.destruir();
  e.limpio();
}

async function irSueltaSeguidoAbsorbido() {
  const e = entorno();
  const objeto = { tipo: 'sistema', relatividad: false, cuerpos: [
    { id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }
  ] };
  const escena = await Alondra.crear(e.canvas, objeto, { gestos: false, movimiento: false });
  e.paso();
  assert.equal(escena.seguir('b'), true);
  assert.equal(escena.simulacion.seguido, 'b');
  const vistos = [];
  const alSuceso = () => vistos.push(escena.simulacion.seguido);
  e.canvas.addEventListener('alondra:suceso', alSuceso);
  assert.equal(escena.ir(40), true);
  assert.deepEqual(escena.simulacion.cuerpos.map(c => c.id), ['a']);
  assert.equal(escena.simulacion.seguido, null);
  assert.deepEqual(vistos, [null], 'al emitir el suceso el seguido ya se soltó');
  // Al volver al principio no reengancha al cuerpo que ya había soltado.
  assert.equal(escena.ir(), true);
  assert.equal(escena.simulacion.seguido, null);
  e.canvas.removeEventListener('alondra:suceso', alSuceso);
  escena.destruir();
  e.limpio();
}

// ir() al instante que ya se ve olvida un avance que quedó a medias.
async function irOlvidaLoPendiente() {
  const ratones = require('../ejemplos/reales.json').objetos.find(o => o.id === 'ratones');
  const e = entorno(), escena = await Alondra.crear(e.canvas, ratones, { gestos: false });
  e.paso(30, 2);
  const visto = escena.simulacion.tiempo, reloj = Date.now;
  let ahora = reloj();
  try {
    // Cada consulta agota el presupuesto del cuadro.
    Date.now = () => ahora += 1000;
    escena.correr(100);
    e.paso(60, 2);
    assert.equal(escena.simulacion.tiempo, visto, 'el avance queda a medias');
  } finally { Date.now = reloj; }
  assert.equal(escena.ir(visto), true);
  escena.correr(1);
  e.paso(60, 2);
  const avance = escena.simulacion.tiempo - visto;
  assert.ok(avance > 0 && avance < 10, `avance: ${avance} Ma`);
  escena.destruir();
  e.limpio();
}

async function congelarNoPausa() {
  const ratones = require('../ejemplos/reales.json').objetos.find(o => o.id === 'ratones');
  {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false });
    assert.equal(escena.enPausa, false);
    e.paso(30, 2);
    assert.equal(escena.actualizar({ teff_k: 9000 }, { duracion: 1000 }), true);
    e.paso(30, 2);
    const tAntes = e.uniformes.get('uTiempo'), tempAntes = e.uniformes.get('uLogTeff');
    assert.ok(tempAntes > Math.log(5772) && tempAntes < Math.log(9000));
    escena.congelar(true);
    assert.equal(escena.enPausa, false, 'congelar no cambia enPausa');
    e.paso(30);
    assert.equal(e.cuadros.size, 0, 'congelada no programa más cuadros');
    assert.equal(e.uniformes.get('uTiempo'), tAntes, 'congelada no anima');
    assert.equal(e.uniformes.get('uLogTeff'), tempAntes, 'congelada no interpola');
    escena.congelar(false);
    assert.equal(escena.enPausa, false);
    e.paso(30, 3);
    assert.ok(e.uniformes.get('uTiempo') > tAntes, 'al soltar sigue animando');
    assert.ok(e.uniformes.get('uLogTeff') > tempAntes, 'al soltar sigue interpolando');
    escena.pausar(true);
    escena.congelar(true);
    assert.equal(escena.enPausa, true);
    escena.congelar(false);
    assert.equal(escena.enPausa, true);
    escena.destruir();
    e.limpio();
  }
  {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sistema, { gestos: false });
    e.paso();
    escena.congelar(true);
    assert.equal(escena.enPausa, false);
    assert.equal(await escena.cambiar(ratones), true);
    assert.equal(escena.enPausa, false);
    assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0], 'congelada sin pausa empieza en el inicio');
    e.paso();
    assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0]);
    assert.equal(e.cuadros.size, 0);
    escena.congelar(false);
    e.paso(30, 4);
    assert.ok(escena.simulacion.tiempo > escena.simulacion.limites[0], 'al soltar avanza');
    escena.destruir();
    e.limpio();
  }
}

async function pausaAlCambiarMotor() {
  const ratones = require('../ejemplos/reales.json').objetos.find(o => o.id === 'ratones');
  // Creada en movimiento, pausada a mano y cambiada a otro motor: muestra el momento sugerido.
  {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false });
    escena.pausar(true);
    assert.equal(await escena.cambiar(ratones), true);
    assert.equal(escena.enPausa, true);
    assert.ok(Math.abs(escena.simulacion.tiempo - ratones.datos.tiempo_ma) < 1e-9, `tiempo: ${escena.simulacion.tiempo}`);
    escena.destruir();
    e.limpio();
  }
  // Creada con movimiento: false, reanudada a mano y cambiada a otro motor: empieza en el inicio.
  {
    const e = entorno(), escena = await Alondra.crear(e.canvas, sol, { gestos: false, movimiento: false });
    escena.pausar(false);
    assert.equal(await escena.cambiar(ratones), true);
    assert.equal(escena.enPausa, false);
    assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0]);
    escena.destruir();
    e.limpio();
  }
  // Con movimiento reducido del sistema, pausar(false) manda también al cambiar de motor; sin pausar(), manda el sistema.
  for (const reanudar of [true, false]) {
    const e = entorno();
    e.vista.matchMedia('(prefers-reduced-motion: reduce)').matches = true;
    const escena = await Alondra.crear(e.canvas, sol, { gestos: false, movimiento: true });
    if (reanudar) escena.pausar(false);
    assert.equal(await escena.cambiar(ratones), true);
    assert.equal(escena.enPausa, !reanudar);
    if (reanudar) assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0]);
    else assert.ok(Math.abs(escena.simulacion.tiempo - ratones.datos.tiempo_ma) < 1e-9);
    escena.destruir();
    e.limpio();
  }
  // «pausa» no es una opción pública de crear().
  {
    const e = entorno(), escena = await Alondra.crear(e.canvas, ratones, { gestos: false, pausa: true });
    assert.equal(escena.enPausa, false);
    assert.equal(escena.simulacion.tiempo, escena.simulacion.limites[0]);
    escena.destruir();
    e.limpio();
  }
}

let terminada = false;
// Una promesa pendiente no mantiene vivo a Node.
process.once('beforeExit', codigo => {
  if (!terminada && !codigo) {
    console.error('Pruebas del control incompletas: quedó una promesa pendiente.');
    process.exitCode = 1;
  }
});

(async () => {
  for (const [objeto, motor, matriz, tope] of casos) {
    // Pantalla de 24 Hz: 42 ms por cuadro es su ritmo normal y no baja la calidad.
    const cine = entorno(), lenta = await Alondra.crear(cine.canvas, objeto);
    cine.paso(42);
    const completo = cine.canvas.width;
    cine.paso(42, 200);
    assert.equal(cine.canvas.width, completo);
    lenta.destruir();
    // El mismo ritmo sí es lento en una pantalla que refresca más rápido.
    const rapida = entorno(), forzada = await Alondra.crear(rapida.canvas, objeto);
    rapida.paso(16, 4);
    const antes = rapida.canvas.width;
    rapida.paso(42, 20);
    assert.ok(rapida.canvas.width < antes);
    forzada.destruir();
    await calidad(objeto, tope);
    await vista(objeto, motor, matriz);
    const e = entorno();
    const escena = await Alondra.crear(e.canvas, objeto, { gestos: false, movimiento: false, tacto: 'none' });
    assert.deepEqual([...e.canvas.escuchas.values()].map(l => l.tipo).sort(), [
      'alondra:lista', 'alondra:perdida', 'webglcontextlost', 'webglcontextrestored'
    ]);
    assert.equal(e.canvas.hasAttribute('tabindex'), false);
    assert.equal(e.estilos.has('touch-action'), false);
    assert.equal(e.canvas.emitir('wheel', { ctrlKey: true, deltaY: -50 }), false);
    assert.equal(escena.ampliacion, 1);
    assert.equal(escena.acercar(1.5), 1.5);
    escena.destruir();
    e.limpio();

    // Solo girar: lo pide quien tiene su propio acercamiento, y es lo habitual en los motores por separado.
    for (const abrir of [c => Alondra.crear(c, objeto, { gestos: 'girar', movimiento: false }),
      c => motor.crear(c, objeto.tipo === 'estrella' ? objeto.datos : objeto, { movimiento: false })]) {
      const g = entorno(), solo = await abrir(g.canvas);
      const toque = (tipo, id, x) => g.canvas.emitir(tipo, { pointerType: 'touch', isPrimary: id === 1, button: 0, pointerId: id, clientX: x, clientY: 0 });
      g.paso();
      const quieta = g.uniformes.get(matriz);
      toque('pointerdown', 1, 0);
      toque('pointerdown', 2, 108);
      toque('pointermove', 2, 216);
      g.canvas.emitir('wheel', { ctrlKey: true, deltaY: -50 });
      for (const key of ['+', '-', '0']) g.canvas.emitir('keydown', { key });
      // Lo ignorado no cambia nada ni pide otro cuadro.
      assert.equal(solo.ampliacion, 1);
      assert.equal(g.cuadros.size, 0);
      toque('pointermove', 1, 50);
      g.paso();
      assert.notDeepEqual(g.uniformes.get(matriz), quieta);
      solo.destruir();
      g.limpio();
    }

    const directo = entorno();
    const datos = objeto.tipo === 'estrella' ? objeto.datos : objeto;
    const control = motor.crear(directo.canvas, datos);
    assert.ok(control);
    directo.perder();
    directo.volver(true);
    assert.equal(await motor.preparar(directo.canvas, objeto), true);
    control.destruir();
    directo.limpio();
  }
  {
    // Lo que enseña la escena no se puede modificar, y se puede devolver a cambiar().
    const e = entorno(), propio = { ...agujero, aspecto: { nota: { a: [1] } }, datos: { masa_msol: 10, barra_kpc: -1 } }, escena = await Alondra.crear(e.canvas, propio, null);
    const visto = escena.objeto;
    assert.equal(escena.objeto, visto, 'la misma copia mientras no cambie');
    assert.throws(() => { visto.datos.masa_msol = -5; }, TypeError);
    assert.throws(() => { visto.tipo = 'otro'; }, TypeError);
    assert.throws(() => { visto.aspecto.nota.a.push(2); }, TypeError);
    assert.equal(escena.datos.masa_msol, 10);
    class Aspecto { #alto = 0.2; motor = 'agujero'; get alto() { return this.#alto; } get roto() { throw new Error('sin valor'); } get [Symbol.toStringTag]() { throw new Error('sin etiqueta'); } }
    // Lo que no es un objeto corriente pasa tal cual, venga de donde venga; un «get» que falla se intenta una vez.
    let intentos = 0;
    class Base { get alto() { return 1; } }
    class Hija extends Base { get alto() { if (++intentos === 1) throw new Error('sin valor'); return 2; } }
    const ajenos = { fecha: new Date(0), otra: require('node:vm').runInNewContext('new Date(0)'), url: new URL('https://example.org/') };
    const conAjenos = entorno(), deAjenos = await Alondra.crear(conAjenos.canvas, { ...agujero, aspecto: { ...ajenos, hija: new Hija() } });
    for (const k of Object.keys(ajenos)) assert.equal(deAjenos.objeto.aspecto[k], ajenos[k], k);
    assert.deepEqual([intentos, 'alto' in deAjenos.objeto.aspecto.hija], [1, false]);
    deAjenos.destruir();
    const deOtraVentana = require('node:vm').runInNewContext('({ a: 1, lista: [1, 2] })');
    const conOtra = entorno(), deOtra = await Alondra.crear(conOtra.canvas, { ...agujero, aspecto: { deOtraVentana, sinPrototipo: Object.assign(Object.create(null), { b: 2 }) } });
    assert.equal(JSON.stringify(deOtra.objeto.aspecto), '{"deOtraVentana":{"a":1,"lista":[1,2]},"sinPrototipo":{"b":2}}');
    deOtra.destruir();
    const conClase = entorno(), deClase = await Alondra.crear(conClase.canvas, { ...agujero, aspecto: new Aspecto() });
    assert.throws(() => { deClase.objeto.aspecto.motor = 'binaria'; }, TypeError);
    assert.equal(deClase.objeto.aspecto.alto, 0.2);
    assert.equal(await deClase.cambiar(deClase.objeto), true);
    deClase.destruir();
    const conCuerpos = entorno(), sistema = await Alondra.crear(conCuerpos.canvas, { tipo: 'sistema', cuerpos: { a: { masa_msol: 1 }, b: { semieje_ua: 1, radio_rsol: -1 } } });
    const fuera = () => sistema.describir().avisos.filter(a => a.clave === 'fuera-de-rango').map(a => a.texto.split(': ')[1]);
    assert.deepEqual(fuera(), ['cuerpos.b.radio_rsol.']);
    assert.equal(sistema.actualizar({ cuerpos: { b: { radio_rsol: -2 } } }), true);
    assert.deepEqual(fuera(), ['cuerpos.b.radio_rsol.']);
    assert.equal(sistema.actualizar({ cuerpos: { b: { radio_rsol: 0.1 } } }), true);
    assert.deepEqual(fuera(), []);
    sistema.destruir();
    const avisa = () => escena.describir().avisos.some(a => a.clave === 'fuera-de-rango');
    assert.equal(avisa(), true);
    assert.equal(await escena.cambiar(visto), true);
    assert.equal(avisa(), true, 'el aviso sigue al devolver el mismo objeto');
    assert.equal(escena.actualizar({ masa_msol: 12 }, null), true);
    assert.deepEqual([visto.datos.masa_msol, escena.objeto.datos.masa_msol], [10, 12]);
    for (const masa_msol of [-1, 1e308]) assert.equal(escena.actualizar({ masa_msol }), false);
    assert.equal(escena.objeto.datos.masa_msol, 12);

    // Un lienzo, una escena: la nueva reemplaza a la anterior al dibujarse; si falla, la anterior sigue.
    await assert.rejects(Alondra.crear(e.canvas, { tipo: 'agujero', datos: {} }), { codigo: 'datos' });
    assert.equal(escena.actualizar({ masa_msol: 13 }), true);
    const nueva = await Alondra.crear(e.canvas, sol);
    assert.equal(escena.objeto?.tipo, 'agujero');
    assert.equal(escena.actualizar({ masa_msol: 14 }), false);
    await assert.rejects(escena.cambiar(sol), { codigo: 'destruida' });
    assert.equal(e.cuadros.size, 1, 'una sola animación');
    // Varias a la vez: queda la última que se pidió, y las otras se rechazan o quedan destruidas.
    const varias = await Promise.allSettled([sol, agujero, { ...sol, id: 'tercera' }].map(o => Alondra.crear(e.canvas, o)));
    assert.equal(varias[2].status, 'fulfilled');
    assert.equal(varias[2].value.actualizar({ teff_k: 6000 }), true);
    for (const v of varias.slice(0, 2)) assert.ok(v.status === 'rejected' ? v.reason.codigo === 'destruida' : v.value.actualizar({}) === false);
    assert.equal(nueva.actualizar({ teff_k: 6000 }), false);
    assert.equal(e.cuadros.size, 1);
    varias[2].value.destruir();
    e.limpio();
  }
  await duraciones();
  await enlaceFallido();
  await sinRestos();
  await sinRestosDespues();
  await recuperacionCompartida();
  await datoPerdido();
  await encima();
  await cuerposQueRotan();
  // Aparte: esperan a que compile, y con las demás ocupando el proceso agotarían ese plazo en un equipo lento.
  await cambioPendiente();
  await cambioPendiente(true);
  const contratos = [sucesos, () => sucesos('destruir'), () => sucesos('cambiar'), sucesosTrasReemplazar, destruirAlRecuperar,
    cambioOculto, buscarMomento, buscarCercaDeCero, cuerposOmitidosAlActualizar,
    ritmoDeLaEscena, ritmoDeLaDisrupcion,
    capturaOcultoCambioMotor, velocidadAlCambiar, irSueltaSeguidoAbsorbido, congelarNoPausa, pausaAlCambiarMotor, irOlvidaLoPendiente,
    ...[sol, agujero, sistema].flatMap(o => [() => atributosWebGL(o), () => erroresWebGL(o)]),
    capturasSimuladas, () => capturasSimuladas(true), encuadreYRestauracion, encuadreConRelleno, movimientoReducido,
    () => pausarTransicion(false), () => pausarTransicion(true), () => pausarTransicion(false, true),
    ...['pellizco', 'raton', 'giro'].map(gesto => () => gestosSimulados(gesto))];
  const fallos = (await Promise.allSettled(contratos.map(probar => probar()))).filter(r => r.status === 'rejected');
  if (fallos.length) throw new AggregateError(fallos.map(r => r.reason), 'Contratos de escena');
  console.log('Pruebas del control aprobadas en ambos motores.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { terminada = true; });
