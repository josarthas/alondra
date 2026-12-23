'use strict';
// Enanas blancas, púlsares, magnetares, supernovas, agujeros negros y cuásares.
// Motor aparte de estrella.js; comparte sus eventos y la forma de su control.
const contexto = require('./lienzo.js');
const { lanzar, esperar, enlazado } = require('./programas.js');
const { crearControl, mismoObjeto, idDe, vigilarPreparacion, vigilante: medirRitmo } = require('./control.js');
const {
  positivo, colorTemperatura, derivar, giro, RADIO_NEUTRONES_KM, RADIO_SOL_KM, UA_KM, PC_AL, PC_KM
} = require('./fisica.js');

const TAU = 2 * Math.PI;
const PIXELES_MAX = 1.2e6;

// Sombreadores y aspecto de los objetos que no son un solo cuerpo compacto.
const escenas = require('./escenas.js');
// De dónde sale el aspecto de cada objeto: su tipo, sus datos y los ajustes que traiga la base.
const aspectos = require('./aspectos.js');
const aspectoDe = o => aspectos.de(o);

const VERTICE = 'attribute vec2 aPosicion;void main(){gl_Position=vec4(aPosicion,0.0,1.0);}';

const { COMUN, AGUJERO, NEUTRONES, ENANA, SUPERNOVA } = require('./glsl-compactos.js');

const NOMBRES = ['Marco', 'Camara', 'Distancia', 'Tiempo', 'TinteA', 'TinteB', 'Disco', 'Flujos', 'Companera',
  'Magnetico', 'Rasgos', 'Llamarada', 'Torsion', 'Planeta', 'TinteC', 'Modo', 'Forma', 'Gas', 'Lente', ...escenas.NOMBRES];

const esNeutrones = tipo => tipo === 'pulsar' || tipo === 'magnetar';
const FUENTES_GLSL = { neutrones: NEUTRONES, enana: ENANA, supernova: SUPERNOVA, agujero: AGUJERO };
for (const [k, fuente] of Object.entries(escenas.GLSL)) FUENTES_GLSL[k] = COMUN + fuente;
const GIRO_ILUSTRATIVO = 60;     // s por vuelta, si no hay periodo medido
const cacheProgramas = new WeakMap();
// Objetos en los que se dibuja la curvatura de la luz y, por eso, tienen vista de esquema.
const curvaLuz = o => Boolean(aspectoDe(o)) && (clave(o) === 'agujero' || (clave(o) === 'fusion' && aspectoDe(o).modo === 1));
const clave = o => escenas.usa(o) ? escenas.clave(o) : esNeutrones(o.tipo) ? 'neutrones' : FUENTES_GLSL[o.tipo] ? o.tipo : 'agujero';

function programasDe(gl) {
  if (!cacheProgramas.has(gl)) cacheProgramas.set(gl, new Map());
  return cacheProgramas.get(gl);
}

function compilar(gl, claveShader) {
  const [p] = lanzar(gl, [{ vertice: VERTICE, fragmento: FUENTES_GLSL[claveShader], atributos: ['aPosicion'] }]) || [];
  return p ? { p, listo: false, usos: 0 } : null;
}

function preparar(canvas, objeto) {
  try {
    if (!aspectoDe(objeto)) return Promise.resolve(false);
    const gl = contexto(canvas);
    if (!gl || gl.isContextLost()) return Promise.resolve(false);
    const programas = programasDe(gl);
    const k = clave(objeto);
    const anterior = programas.get(k);
    if (anterior) { if (anterior.esperas) anterior.esperas++; return anterior.tarea || Promise.resolve(anterior.listo); }
    const entrada = compilar(gl, k);
    if (!entrada) return Promise.resolve(false);
    // Cuántas escenas esperan a que compile. Al terminar, cada una lo toma.
    entrada.esperas = 1;
    programas.set(k, entrada);
    entrada.dejarDeVigilar = vigilarPreparacion(canvas, () => programas.delete(k));
    const vigente = () => programas.get(k) === entrada;
    entrada.tarea = esperar(gl, [entrada.p], vigente, () => entrada.listo).then(estado => {
      entrada.esperas = 0;
      // Sin aviso del navegador se pregunta ya, aunque espere: si no enlazó, la escena anterior debe seguir.
      if (estado !== false && (entrada.listo || (entrada.listo = enlazado(gl, entrada.p)))) return true;
      if (vigente()) {
        entrada.dejarDeVigilar();
        programas.delete(k);
        try { gl.deleteProgram(entrada.p); } catch { /* El contexto pudo perderse. */ }
      }
      return false;
    });
    return entrada.tarea;
  } catch {
    return Promise.resolve(false);
  }
}

// Borra los programas que se prepararon y ninguna escena usa.
function olvidar(canvas) {
  const gl = contexto(canvas), programas = gl && cacheProgramas.get(gl);
  if (!programas) return;
  for (const [k, entrada] of programas) if (!entrada.usos) {
    programas.delete(k);
    entrada.dejarDeVigilar?.();
    gl.deleteProgram(entrada.p);
  }
}

function vigilante(calidad, espera, ritmo, minimo = 0.4) {
  return medirRitmo(calidad, espera, ritmo, minimo);
}

function crear(canvas, objeto, opciones) {
  const ajustes = opciones || {};
  if (!canvas || typeof canvas.getContext !== 'function' || !aspectoDe(objeto)) return null;
  const doc = canvas.ownerDocument;
  const vista = doc && doc.defaultView;
  let gl;
  try { gl = contexto(canvas); } catch { return null; }
  if (!gl || !vista) return null;
  const cache = programasDe(gl);

  const guinadaInicial = 0.5;

  const programas = {};
  let quad = null, actual = objeto, identidad, aspecto = aspectoDe(objeto), tinte, tintes, vuelta;
  let tiempo = 0, guinada = guinadaInicial, cabeceo = 0.3, listo = false, curva = true;
  let recuperacion;
  // Vueltas dadas por lo que se repite. Al cambiar un periodo en marcha se ajusta el desfase para que nada salte.
  let relojes = {};
  const fase = k => tiempo / relojes[k].s + relojes[k].desfase;
  function ajustarRelojes(diferente) {
    const segundos = { giro: vuelta ? vuelta.segundos : GIRO_ILUSTRATIVO, rafagas: aspecto.rafagas || 1, ciclo: aspecto.motor ? escenas.vuelta(aspecto) : 1 };
    for (const [k, s] of Object.entries(segundos)) relojes[k] = { s, desfase: diferente || !relojes[k] ? 0 : fase(k) - tiempo / s };
  }

  function programa(k) {
    if (gl.isContextLost()) return null;
    if (programas[k]) return programas[k];
    const entrada = cache.get(k) || compilar(gl, k);
    if (!entrada) return null;
    entrada.dejarDeVigilar?.();
    const { p } = entrada;
    if (!entrada.listo && !enlazado(gl, p)) {
      cache.delete(k);
      gl.deleteProgram(p);
      return null;
    }
    entrada.listo = true;
    if (!entrada.u) {
      entrada.u = {};
      for (const n of NOMBRES) entrada.u[n] = gl.getUniformLocation(p, 'u' + n);
    }
    cache.set(k, entrada);
    entrada.usos++;
    return (programas[k] = entrada);
  }
  function prepararBuffer() {
    quad = gl.createBuffer();
    if (!quad) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  // Giro alrededor de Y y después inclinación del eje magnético.
  function orientar(g, eje) {
    const [sg, cg, se, ce] = [Math.sin(g), Math.cos(g), Math.sin(eje), Math.cos(eje)];
    return [cg * ce, cg * se, -sg, -se, ce, 0, sg * ce, sg * se, cg];
  }

  // Las supernovas no giran: lo que da la vuelta, despacio, es el punto de vista.
  function giroCamara(a, t) {
    return (a.motor || a.modo) === undefined || (a.motor && a.motor !== 'gas') ? 0 : 0.06 * t;
  }

  function pintar(x, y, lado) {
    const { p, u } = programas[clave(actual)];
    const a = aspecto;
    gl.useProgram(p);
    const g = -TAU * (fase('giro') % 1);
    const desde = guinada + giroCamara(a, tiempo);
    const [sy, cy, sp, cp] = [Math.sin(desde), Math.cos(desde), Math.sin(cabeceo), Math.cos(cabeceo)];
    gl.uniform3fv(u.Marco, [x, y, lado]);
    // Columnas: derecha, arriba y hacia el observador.
    gl.uniformMatrix3fv(u.Camara, false, [cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp]);
    gl.uniform1f(u.Tiempo, tiempo);
    gl.uniform3fv(u.TinteA, tinte);
    gl.uniform3fv(u.TinteB, a.b);
    if (a.motor) escenas.pintar(gl, u, actual, tiempo, tintes, curva, fase('ciclo'));
    else if (esNeutrones(actual.tipo)) {
      gl.uniform1f(u.Distancia, 13.5);
      gl.uniformMatrix3fv(u.Magnetico, false, orientar(g, a.eje));
      gl.uniform4f(u.Rasgos, a.haces, a.lineas, a.nebulosa || 0, a.grietas || 0);
      gl.uniform1f(u.Torsion, a.torsion || 0);
      let fuerza = 0, l = 0;
      if (a.rafagas) {
        const ciclo = fase('rafagas') + 0.8;
        const f = ciclo % 1;
        fuerza = Math.min(1, f / 0.08) * Math.max(0, 1 - f / 0.6) ** 1.5;
        l = 2.4 * Math.floor(ciclo);
      }
      gl.uniform4f(u.Llamarada, 0.8 * Math.cos(l), 0.6, 0.8 * Math.sin(l), fuerza);
    } else if (actual.tipo === 'enana') {
      gl.uniform1f(u.Distancia, a.distancia);
      gl.uniformMatrix3fv(u.Magnetico, false, orientar(g, a.eje || 0));
      gl.uniform4f(u.Rasgos, a.lineas || 0, a.caras || 0, a.rugosidad, 0);
      const o = guinadaInicial + TAU * (tiempo / (a.orbita || 1) % 1) - 0.9;
      gl.uniform4f(u.Planeta, (a.planeta || 0) * Math.sin(o), 0, (a.planeta || 0) * Math.cos(o), a.planeta ? actual.datos.planeta_radios : 0);
      gl.uniform4f(u.Companera, -0.5647, 0.2, -0.8007, a.companera || 0);
    } else if (actual.tipo === 'supernova') {
      gl.uniform1f(u.Distancia, a.distancia);
      gl.uniform3fv(u.TinteC, a.c);
      gl.uniform4f(u.Modo, a.modo, a.ciclo ? tiempo / a.ciclo % 1 : 0, a.punto || 0, 0);
      gl.uniform4fv(u.Forma, a.forma || [0, 0, 0, 0]);
      gl.uniform4fv(u.Gas, a.gas || [0, 0, 0, 0]);
    } else {
      gl.uniform1f(u.Distancia, a.distancia);
      gl.uniform1f(u.Lente, curva ? 1 : 0);
      gl.uniform4fv(u.Disco, a.disco || [2.6, 3, 0, 0]);
      gl.uniform3f(u.Flujos, a.chorro || 0, a.viento || 0, a.resplandor || 0);
      const o = 0.5 + Math.PI + 0.42 * Math.sin(0.22 * tiempo + 0.75);
      const norma = Math.hypot(1, 0.05);
      gl.uniform4f(u.Companera, Math.sin(o) / norma, -0.05 / norma, Math.cos(o) / norma, a.companera || 0);
    }
  }

  function aplicar(o, diferente) {
    const nuevo = aspectoDe(o);
    const giroNuevo = nuevo ? giro(positivo(o.datos.periodo_s) ? o.datos.periodo_s : derivar(o.datos).periodo_s) : null;
    if (!nuevo || (esNeutrones(o.tipo) && !giroNuevo)) return false;
    if (!programa(clave(o))) return false;
    if (!diferente) guinada += giroCamara(aspecto, tiempo) - giroCamara(nuevo, tiempo);
    actual = o;
    identidad = { tipo: o.tipo, id: idDe(o) };
    aspecto = nuevo;
    vuelta = giroNuevo;
    // El color de una enana blanca se calcula con su temperatura.
    tinte = o.tipo === 'enana' ? colorTemperatura(o.datos.teff_k) : nuevo.a;
    tintes = nuevo.motor ? escenas.colores(o, colorTemperatura) : null;
    if (diferente) {
      tiempo = nuevo.inicio || 0;
      restablecer();
    }
    ajustarRelojes(diferente);
    return true;
  }
  function girar(x, y) {
    guinada = (guinada - x) % TAU;
    cabeceo = Math.max(-1.5, Math.min(1.5, cabeceo + y));
  }
  function restablecer() {
    guinada = guinadaInicial + (giroCamara(aspecto, aspecto.inicio || 0) - giroCamara(aspecto, tiempo));
    cabeceo = Number.isFinite(aspecto.alto) ? aspecto.alto : 0.3;
  }

  const control = crearControl(canvas, gl, ajustes, {
    pixeles: PIXELES_MAX, densidad: 1.25, minimos: [0.4, 0.28], franja: 3e5,
    inicial: () => clave(actual) === 'gas' ? 0.75 : 1,
    listo: () => listo, animar: () => true,
    avanzar(dt) { tiempo += dt; },
    pintar, girar, restablecer,
    camara: () => ({ guinada, cabeceo, tiempo, relojes }),
    perder() {
      listo = false;
      for (const k of Object.keys(programas)) {
        programas[k].usos--;
        cache.delete(k);
        delete programas[k];
      }
      quad = null;
    },
    async recuperar(vigente) {
      const k = clave(actual);
      const tarea = preparar(canvas, actual);
      recuperacion = [k, cache.get(k)];
      if (!await tarea || !vigente()) return false;
      try { listo = prepararBuffer() && Boolean(programa(k)); } catch { listo = false; }
      if (listo) recuperacion = null;
      return listo;
    },
    liberar() {
      for (const [k, entrada] of Object.entries(programas)) {
        if (--entrada.usos === 0 && cache.get(k) === entrada) {
          cache.delete(k);
          gl.deleteProgram(entrada.p);
        }
      }
      const [k, entrada] = recuperacion || [];
      // Salvo que otra escena los espere.
      if (entrada?.esperas < 2 && !entrada.usos && cache.get(k) === entrada) {
        cache.delete(k);
        entrada.dejarDeVigilar?.();
        gl.deleteProgram(entrada.p);
      }
      if (quad) gl.deleteBuffer(quad);
    }
  });

  try {
    if (!prepararBuffer() || !aplicar(objeto, true)) { control.api.destruir(); return null; }
    if (ajustes.estado?.camara) {
      ({ guinada, cabeceo, tiempo } = ajustes.estado.camara);
      relojes = { ...ajustes.estado.camara.relojes };
      ajustarRelojes(false);
    }
    listo = true;
    control.iniciar();
  } catch {
    control.api.destruir();
    return null;
  }

  return Object.defineProperties(control.api, Object.getOwnPropertyDescriptors({
    // Otros datos del mismo objeto, sin volver a medir el lienzo ni mover el punto de vista.
    actualizar(o) {
      if (control.destruido || !listo || gl.isContextLost() || !aplicar(o, false)) return false;
      control.invalidar();
      return true;
    },
    cambiar(o, mismo = false) {
      if (control.destruido || !listo || !o || gl.isContextLost()) return false;
      const diferente = !mismo && !mismoObjeto(identidad, o);
      const otroPrograma = clave(actual) !== clave(o);
      if (!aplicar(o, diferente)) return false;
      // Ajusta el búfer reutilizado cuando se va a dibujar el primer cuadro.
      control.reiniciar(diferente, otroPrograma);
      return true;
    },
    curvar(valor) {
      if (control.destruido) return;
      curva = Boolean(valor);
      control.invalidar();
    },
    get giro() { return vuelta; },
    get tiempo() { return tiempo; }
  }));
}

const api = { derivar, curvaLuz, clave, giro, crear, preparar, olvidar, vigilante, RADIO_NEUTRONES_KM, RADIO_SOL_KM, UA_KM, PC_AL, PC_KM };
module.exports = api;
