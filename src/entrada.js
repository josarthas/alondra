'use strict';
// Entrada única: un lienzo, un objeto con datos y una escena que se puede cambiar por otra.
const estrella = require('./estrella.js');
const aspectos = require('./aspectos.js');
const escenas = require('./escenas.js');
const compactos = require('./compactos.js');
const fisica = require('./fisica.js');
const simulacion = require('./simulacion.js');
const { omitidosDe, conOmitidos } = require('./cuerpos.js');
const { recordando } = require('./memoria.js');
const universo = require('./universo.js');
const contexto = require('./lienzo.js');
const { precisionAlta } = require('./programas.js');
const { calidadValida, idDe, mismoObjeto } = require('./control.js');
const { IDIOMAS, frase, claseAviso } = require('./textos.js');

const VERSION = '0.5.0';
const REQUISITOS = { ...aspectos.REQUISITOS, ...simulacion.REQUISITOS };
const TIPOS = Object.freeze(['estrella', ...Object.keys(REQUISITOS)]);
const SUBTIPOS = Object.freeze(Object.fromEntries(Object.entries({ ...aspectos.SUBTIPOS, ...simulacion.SUBTIPOS }).map(([k, v]) => [k, Object.freeze([...v])])));
const VISTAS = ['activa', 'natural', 'disco'];
const MAX_IDS_OMITIDOS = 5;
const esEstrella = o => o.tipo === 'estrella';
const { esSimulado } = simulacion;
function normalizar(objeto, avisar) {
  const leido = aspectos.normalizar(objeto), o = esSimulado(leido) ? simulacion.completar(leido) : leido;
  const { impreciso, fuera } = aspectos.notasDe(o);
  if (impreciso) avisar?.('id-impreciso');
  if (fuera.length) avisar?.('fuera-de-rango', fuera.join(', ') + '.');
  const omitidos = o.tipo === 'sistema' && omitidosDe(o.cuerpos);
  if (omitidos && avisar) {
    const cantidad = omitidos.length, ids = omitidos.slice(0, MAX_IDS_OMITIDOS);
    avisar('cuerpos-omitidos', `${cantidad} (${ids.join(', ')}${cantidad > ids.length ? ', …' : ''}).`);
  }
  return o;
}
const motorDe = o => esEstrella(o) ? estrella : esSimulado(o) ? universo : compactos;
const paraMotor = o => esEstrella(o) ? { ...o.datos, id: o.id ?? o.datos.id } : o;
const DURACION = 250;       // ms que tarda en verse entero un cambio de datos

function fallo(codigo, idioma, extra = {}) {
  const clave = 'error-' + codigo + (extra.motivo ? '-' + extra.motivo : '');
  return Object.assign(new Error(frase(clave, idioma)), { codigo, ...extra });
}
// Los errores de datos dicen cómo corregirlos: qué dato sirve en lugar del que falta y qué tipos hay.
function falloTipo(tipo, idioma, admitidos = TIPOS) {
  const e = fallo('tipo', idioma);
  // Solo un texto se repite entero: lo demás podría no tener forma escrita.
  const escrito = typeof tipo === 'string' ? JSON.stringify(tipo) : tipo === null ? 'null' : typeof tipo;
  e.message += ` ${escrito}. ${idioma === 'en' ? 'Use one of' : 'Usa uno de'}: ${admitidos.join(', ')}.`;
  return e;
}
// «[object Object]», «[object Date]»… Una clase puede declarar su etiqueta con un «get» que falla: es un objeto cualquiera.
function etiqueta(valor) {
  try { return Object.prototype.toString.call(valor); } catch { return '[object Object]'; }
}
// Copia que no se puede modificar, para enseñar el estado sin exponerlo.
function copiaFija(valor, hechas = new Map()) {
  if (!valor || typeof valor !== 'object') return valor;
  if (hechas.has(valor)) return hechas.get(valor);
  // Una fecha, un mapa, un elemento de la página: tal cual, no intervienen en la escena.
  if (!Array.isArray(valor) && etiqueta(valor) !== '[object Object]') return valor;
  const copia = Array.isArray(valor) ? [] : {}, leidas = new Set();
  hechas.set(valor, copia);
  // De una clase se copian los valores, también los que calcula con «get», hasta la raíz: el «Object.prototype» de su ventana.
  for (let p = valor; p && (p === valor || Object.getPrototypeOf(p)); p = Object.getPrototypeOf(p)) {
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(p))) {
      if (!(d.enumerable || d.get) || leidas.has(k)) continue;
      leidas.add(k);
      let v;
      try { v = valor[k]; } catch { continue; }       // Un «get» que falla no tiene valor que enseñar.
      Object.defineProperty(copia, k, { value: copiaFija(v, hechas), enumerable: true });
    }
  }
  return Object.freeze(copia);
}
const DE_ESTRELLA = [['radio_rsol', 'luminosidad_lsol'], ['logg_cgs', 'masa_msol']];
function falloDatos(o, faltan, idioma) {
  const e = fallo('datos', idioma, { faltan }), grupos = esEstrella(o) ? DE_ESTRELLA : REQUISITOS[o.tipo];
  e.message += ' ' + faltan.map(k => {
    const otros = (grupos.find(g => g[0] === k) || []).slice(1);
    return otros.length ? `${k} (${idioma === 'en' ? 'or' : 'o'} ${otros.join(', ')})` : k;
  }).join(', ');
  // Quizá el dato sí venía, con un valor imposible.
  const { fuera } = aspectos.notasDe(o);
  if (fuera.length) e.message += `. ${frase('fuera-de-rango', idioma)} ${fuera.join(', ')}`;
  return e;
}

const faltanEn = o => esEstrella(o) ? estrella.completar(o.datos).faltan : esSimulado(o) ? simulacion.faltan(o) : aspectos.faltan(o);

function avisosDe(o, vista, curvatura) {
  if (esEstrella(o)) {
    const c = estrella.completar(o.datos), caliente = estrella.atmosfera(c) === 'ninguna' ? '-caliente' : '';
    return [vista === 'disco' ? 'estrella-disco' : `estrella-${vista}${caliente}`,
      ...(c.derivados.includes('radio_rsol') ? ['radio-calculado'] : []),
      ...(c.derivados.includes('logg_cgs') ? ['gravedad-calculada'] : [])];
  }
  if (esSimulado(o)) return simulacion.avisos(o);
  const a = aspectos.de(o);
  return [compactos.curvaLuz(o) ? (curvatura ? 'curvatura' : 'sin-curvatura') : 'ilustrativo',
    ...(o.aspecto && typeof o.aspecto === 'object' ? ['ajuste-propio'] : []), ...a.supuestos];
}

// Datos que solo se leen al construir la escena: la ficha no la construye, así que se declaran aquí.
const GIROS = ['inclinacion_gr', 'periastro_gr', 'inclinacion2_gr', 'periastro2_gr'];
const AL_DIBUJAR = {
  pulsante: (_, aspecto) => aspecto?.motor === 'cuerpo' && aspecto.modo === 1 ? ['teff_min_k', 'teff_max_k'] : [],
  cumulo: () => ['estrellas'],
  colision: () => [...GIROS, 'tiempo_ma'],
  galaxia: subtipo => subtipo === 'eliptica' ? ['elipticidad']
    : ['bulbo', ...(subtipo === 'espiral' || subtipo === 'barrada' ? ['brazos', 'paso_gr'] : []), ...(subtipo === 'barrada' ? ['barra_kpc'] : [])]
};

// Lo que se sabe y lo que se supone de un objeto, sin dibujarlo. Funciona también fuera del navegador.
// Lo que se calcule dos veces dentro de una misma descripción se calcula una.
const describir = (objeto, opciones) => recordando(() => describirSin(objeto, opciones));
function describirSin(objeto, opciones, sim) {
  const { idioma = 'es', vista = 'activa', curvatura = true } = opciones ?? {};
  const avisos = [];
  const avisar = (clave, detalle) => avisos.push({ clave, texto: frase(clave, idioma) + (detalle ? ' ' + detalle : ''), clase: claseAviso(clave) });
  const o = normalizar(objeto, avisar), datos = o.datos;
  const consultados = new Set();
  // La ficha registra los datos que consulta para validar, calcular y explicar el aspecto.
  o.datos = new Proxy(datos, {
    get(d, clave) {
      if (Object.hasOwn(d, clave)) consultados.add(clave);
      return d[clave];
    }
  });
  const faltan = faltanEn(o);
  const r = { tipo: o.tipo, subtipo: null, faltan, avisos, recibidos: [], calculados: {}, ritmo: null };
  if (!faltan.length) {
    const aspecto = esEstrella(o) || esSimulado(o) ? null : aspectos.de(o);
    for (const clave of avisosDe(o, VISTAS.includes(vista) ? vista : 'activa', curvatura)) avisar(clave);
    if (esEstrella(o)) {
      const c = fisica.completar(o.datos);
      for (const k of c.derivados) r.calculados[k] = c[k];
    } else if (esSimulado(o)) {
      r.subtipo = simulacion.subtipo(o);
      r.calculados = simulacion.calcular(o);
      const factor = sim && o.tipo !== 'disrupcion' ? sim.ritmo * sim.U.s : simulacion.ritmo(o);
      if (factor) r.ritmo = { clase: 'simulacion', segundos: 1, factor };
    } else {
      r.subtipo = aspectos.subtipo(o);
      r.calculados = fisica.derivar(o.datos, o.tipo);
      const giro = fisica.giro(o.datos.periodo_s > 0 ? o.datos.periodo_s : r.calculados.periodo_s);
      // factor: segundos reales por cada segundo de la imagen.
      r.ritmo = escenas.ritmo(o) || (giro && { clase: 'giro', segundos: giro.segundos, factor: 1 / giro.factor });
    }
    for (const clave of AL_DIBUJAR[o.tipo]?.(r.subtipo, aspecto) ?? []) consultados.add(clave);
  }
  r.recibidos = Object.keys(datos).filter(clave => consultados.has(clave) && !Object.hasOwn(r.calculados, clave));
  return r;
}

// Escenas e intentos en curso de cada lienzo, en el orden en que se pidieron: lo compartido se suelta cuando termina el último.
const enUso = new WeakMap();

// Los cambios sobre un objeto: sus datos y, en un sistema, sus cuerpos y la relatividad.
function fundir(base, cambios) {
  const o = aspectos.fundir(base, cambios);
  if (o.tipo !== 'sistema') return o;
  const { impreciso, fuera } = aspectos.notasDe(o), perdido = { impreciso, fuera };
  if ('cuerpos' in cambios) o.cuerpos = simulacion.fundirCuerpos(base.cuerpos, cambios.cuerpos, perdido);
  if ('relatividad' in cambios) o.relatividad = cambios.relatividad;
  return aspectos.anotar(o, perdido);
}

// Promesa con la escena. Se rechaza con un error que lleva «codigo» y, si faltan datos, «faltan».
async function crear(lienzo, objeto, opciones) {
  opciones ??= {};
  const idioma = IDIOMAS.includes(opciones.idioma) ? opciones.idioma : 'es';
  if (!lienzo || typeof lienzo.getContext !== 'function' || !lienzo.ownerDocument || !lienzo.ownerDocument.defaultView) throw fallo('lienzo', idioma);
  // pedido: lo que todavía no se ve porque espera su sombreador, a que vuelva WebGL o a que se suelte la imagen.
  let control = null, actual = null, origen, pedido = null, perdidas = 0, destruida = false, mostrado = null, ocupado = null, caida = false;
  let vista = VISTAS.includes(opciones.vista) ? opciones.vista : 'activa';
  let curvatura = opciones.curvatura !== false, pausa = null, marco = opciones.encuadre || null, congelada = false;
  let calidad = calidadValida(opciones.calidad) ? opciones.calidad : 'auto';
  let ultimaAmpliacion = 1, ensenado = null, yaMedido = false;

  const uso = enUso.get(lienzo) || { escenas: new Set(), motores: new Set() };
  uso.escenas.add(destruir);
  enUso.set(lienzo, uso);
  const alPerder = () => { caida = true; perdidas++; }, alVolver = () => { caida = false; reanudar(); };
  lienzo.addEventListener('alondra:perdida', alPerder);
  lienzo.addEventListener('alondra:lista', alVolver);

  function soltar() {
    if (control) {
      ultimaAmpliacion = control.ampliacion;
      // Si el lienzo ya se midió, cambiar de motor estando oculto conserva la posibilidad de capturar.
      yaMedido ||= control.medido;
      control.destruir();
    }
    control = null;
  }
  function destruir() {
    if (destruida) return;
    destruida = true;
    pedido?.resolver?.(false);
    pedido = null;
    soltar();
    lienzo.removeEventListener('alondra:perdida', alPerder);
    lienzo.removeEventListener('alondra:lista', alVolver);
    uso.escenas.delete(destruir);
    if (uso.escenas.size) return;
    enUso.delete(lienzo);
    for (const motor of uso.motores) motor.olvidar(lienzo);
  }

  const mismoPrograma = (a, b) => motorDe(a) === motorDe(b) && (esEstrella(a) || motorDe(a).clave(a) === motorDe(b).clave(b));

  async function poner(nuevo) {
    if (destruida) throw fallo('destruida', idioma);
    const o = normalizar(nuevo), faltan = faltanEn(o);
    if (!TIPOS.includes(o.tipo)) throw falloTipo(o.tipo, idioma);
    if (faltan.length) throw falloDatos(o, faltan, idioma);
    uso.motores.add(motorDe(o));
    // Sin contexto no hay con qué dibujarlo, y lo que ya esperaba sigue en pie.
    if (sinContexto()) throw fallo('webgl', idioma, { motivo: 'contexto' });
    control?.interrumpir();
    pedido?.resolver?.(false);
    return new Promise((resolver, rechazar) => {
      pedido = { o, nuevo, mismo: false, resolver, rechazar };
      traer(pedido);
    });
  }
  // Un pedido puede necesitar varios intentos si cambian sus datos mientras compila.
  async function traer(p) {
    const intento = p.intento = {}, antes = perdidas, motor = motorDe(p.o);
    uso.motores.add(motor);
    const vigente = () => pedido === p && p.intento === intento;
    const terminar = () => {
      if (!vigente()) return;
      pedido = null;
      p.resolver?.(true);
    };
    try {
      const lista = await motor.preparar(lienzo, p.o);
      if (!vigente()) return;
      const perdido = sinContexto();
      if (!lista || perdido) {
        if (p.mismo && (caida || perdido)) return;
        if (p.mismo && antes !== perdidas) { traer(p); return; }
        throw fallo('webgl', idioma, { motivo: motivoWebGL() });
      }
      if (p.mismo && congelada) return;
      instalar(p);
      if (caida) control.anunciarVuelta();
      if (p.repreparado) {
        p.instalado = true;
        control.pintarCambio(terminar);
      } else terminar();
    } catch (error) {
      if (!vigente()) return;
      pedido = null;
      p.rechazar?.(error);
    }
  }
  function sinContexto() {
    const gl = contexto(lienzo);
    return !gl || gl.isContextLost();
  }
  function motivoWebGL() {
    const gl = contexto(lienzo);
    if (!gl || gl.isContextLost()) return 'contexto';
    return precisionAlta(gl) ? 'sombreador' : 'precision';
  }
  // Al volver WebGL, o al soltar la imagen congelada.
  function reanudar() { if (pedido?.mismo) traer(pedido); }

  // Lo que ve quien usa la escena: siempre la misma copia mientras el objeto no cambie.
  function objetoFijo() {
    if (actual && ensenado?.de !== actual) {
      const copia = aspectos.anotar(copiaFija(actual), aspectos.notasDe(actual));
      if (actual.tipo === 'sistema') conOmitidos(copia.cuerpos, omitidosDe(actual.cuerpos));
      ensenado = { de: actual, copia };
    }
    return actual && ensenado.copia;
  }
  // Un lienzo tiene una sola escena: al dibujarse, reemplaza a las que se pidieron antes.
  function reemplazar() {
    for (const otra of [...uso.escenas]) {
      if (otra === destruir) return;
      otra();
    }
  }
  function instalar({ o, nuevo, mismo }) {
    reemplazar();
    const motor = motorDe(o), datos = paraMotor(o);
    // Recién recuperado WebGL, el motor anterior puede no estar listo para cambiar: se abre otro.
    if (!control || motor !== ocupado || !control.cambiar(datos, mismo)) {
      const mismoSinId = caida && actual?.tipo === o.tipo && !idDe(actual) && !idDe(o) && (nuevo === origen || nuevo === objetoFijo());
      const estado = motor === ocupado && (mismo || mismoObjeto(actual, o) || mismoSinId) ? control?.estado() : undefined;
      soltar();
      actual = null;
      ocupado = motor;
      control = motor.crear(lienzo, datos, { ...opciones, gestos: opciones.gestos ?? true, vista, calidad, estado, medido: yaMedido, pausa });
      if (!control) throw fallo('webgl', idioma, { motivo: motivoWebGL() });
      if (marco) control.encuadrar(marco);
      if (congelada) control.congelar(true);
    }
    if (esEstrella(o)) control.ver(vista);
    else control.curvar(curvatura);
    actual = mostrado = o;
    origen = nuevo;
  }

  // Cambia solo los datos que llegan, sin esperar ni interrumpir el movimiento. Si con ellos no se puede dibujar,
  // devuelve false y sigue la imagen anterior.
  function actualizar(cambios, opciones) {
    let { duracion = DURACION } = opciones ?? {};
    const base = pedido?.o ?? actual;
    if (destruida || !base || !cambios || typeof cambios !== 'object') return false;
    const o = fundir(base, cambios);
    // Una simulación responde al dato nuevo con su propio movimiento: no hay estados intermedios que inventar.
    if (esSimulado(o)) duracion = 0;
    if (faltanEn(o).length) return false;
    if (pedido && !pedido.mismo) {
      const otroPrograma = !mismoPrograma(pedido.o, o);
      pedido.o = o;
      pedido.repreparado ||= otroPrograma;
      if (otroPrograma || pedido.instalado) traer(pedido);
      return true;
    }
    if (!mismoPrograma(actual, o)) {
      // Hace falta otro sombreador: se prepara aparte y, mientras, sigue la imagen actual.
      if (pedido && mismoPrograma(pedido.o, o)) pedido.o = o;
      else {
        pedido = { o, nuevo: origen, mismo: true };
        reanudar();
      }
      return true;
    }
    // En un sistema en marcha, los cuerpos ya no están donde empezaron: se pregunta con las posiciones de ahora.
    if (control.admite && !control.admite(paraMotor(o))) return false;
    pedido = null;
    const desde = mostrado;
    actual = o;
    control.transitar(t => {
      const paso = t < 1 ? aspectos.intermedio(desde, o, t) : o;
      if (control.actualizar(paraMotor(paso))) mostrado = paso;
      // Congelada, la simulación pudo ir a otro momento donde el cambio ya no cabe: siguen los datos anteriores.
      else if (esSimulado(o) && actual === o) actual = mostrado;
    }, duracion);
    return true;
  }
  // Los datos del objeto, para leerlos o asignarlos: escena.datos.masa_msol = 12.
  const vivos = new Proxy({}, {
    get: (_, k) => actual?.datos[k],
    has: (_, k) => Boolean(actual) && Object.hasOwn(actual.datos, k),
    ownKeys: () => Object.keys(actual?.datos || {}),
    getOwnPropertyDescriptor: (_, k) => actual && Object.hasOwn(actual.datos, k)
      ? { value: actual.datos[k], writable: true, enumerable: true, configurable: true } : undefined,
    set(_, k, v) { actualizar({ [k]: v }); return true; },
    deleteProperty(_, k) { actualizar({ [k]: null }); return true; }
  });

  const enSimulacion = () => Boolean(control && actual) && esSimulado(actual);
  // La simulación conserva su ritmo mientras no espere un cambio que lo recalcule. En un sistema, solo una lista sin ningún cuerpo en común.
  const ritmoVigente = () => enSimulacion() && (actual === mostrado
    || (actual.tipo === 'sistema' && control.simulacion.cuerpos.some(c => actual.cuerpos.some(q => q.id === c.id))));

  try {
    await poner(objeto);
  } catch (error) {
    destruir();
    throw error;
  }
  // Otra escena pedida después se dibujó antes.
  if (destruida) throw fallo('destruida', idioma);

  return {
    // Devuelve una promesa: true si se dibuja; false si otro cambio posterior la reemplazó.
    cambiar: nuevo => poner(nuevo),
    actualizar,
    destruir,
    pausar(si = true) {
      if (destruida) return;
      pausa = Boolean(si);
      if (control) control.pausar(pausa);
    },
    // Detiene la imagen sin tocar la pausa elegida por quien mira.
    congelar(si = true) {
      if (destruida) return;
      congelada = Boolean(si);
      if (control) control.congelar(congelada);
      if (!congelada) reanudar();
    },
    // Giro en radianes: horizontal y vertical.
    girar(x, y) { if (control) control.girar(x, y); },
    ajustar(nombre) {
      if (destruida || !calidadValida(nombre) || (control && !control.ajustar(nombre))) return false;
      calidad = nombre;
      return true;
    },
    acercar(factor) { return control?.acercar(factor) ?? ultimaAmpliacion; },
    restablecer() { control?.restablecer(); },
    // Zona del lienzo, en píxeles CSS, donde se centra el objeto: { x, y, lado }. Con null, todo el lienzo.
    encuadrar(zona) {
      if (!control || !control.encuadrar(zona)) return false;
      marco = zona || null;
      return true;
    },
    // Solo estrellas. Se recuerda para la siguiente.
    ver(nombre) {
      if (destruida || !VISTAS.includes(nombre)) return false;
      vista = nombre;
      if (control && actual && esEstrella(actual)) control.ver(nombre);
      return true;
    },
    // Solo agujeros negros y sus fusiones. Se recuerda para el siguiente.
    curvar(si = true) {
      if (destruida) return;
      curvatura = Boolean(si);
      if (control && actual && !esEstrella(actual)) control.curvar(curvatura);
    },
    // Solo simulaciones. Cuántas veces más deprisa que su ritmo; con un número negativo, hacia atrás.
    correr(veces) {
      if (!enSimulacion() || !Number.isFinite(veces)) return false;
      control.correr(veces);
      return true;
    },
    // Lleva la simulación a un momento, en sus unidades de tiempo. Sin número, vuelve a empezar.
    ir(momento) {
      if (!enSimulacion() || !(momento === undefined || Number.isFinite(momento))) return false;
      if (momento !== undefined) return control.ir(momento);
      control.reempezar();
      return true;
    },
    // Pone en el centro a un cuerpo, por su id. Con null, a todo el sistema.
    seguir(id) { return enSimulacion() && control.seguir(id == null ? null : String(id)); },
    // La simulación que se ve: tiempo, unidades, cuerpos, sucesos. null si el objeto no es una simulación.
    get simulacion() { return enSimulacion() ? simulacion.exponer(control.simulacion, { velocidad: control.velocidad, seguido: control.seguido }) : null; },
    // Dibuja un cuadro a otro tamaño y entrega el lienzo a «copiar» antes de restaurar la escena.
    capturar(ancho, alto, zona, copiar) {
      return Boolean(control) && control.capturar(ancho, alto, zona, copiar);
    },
    // Lienzo nuevo con la imagen, o null si el equipo no admite ese tamaño.
    imagen(ancho, alto, fondo) {
      if (!control) return null;
      const copia = lienzo.ownerDocument.createElement('canvas');
      copia.width = ancho;
      copia.height = alto;
      const c = copia.getContext('2d');
      if (!c) return null;
      if (fondo) { c.fillStyle = fondo; c.fillRect(0, 0, ancho, alto); }
      return control.capturar(ancho, alto, null, foto => c.drawImage(foto, 0, 0)) ? copia : null;
    },
    describir: () => actual && recordando(() => describirSin(actual, { idioma, vista, curvatura },
      ritmoVigente() ? control.simulacion : null)),
    get objeto() { return objetoFijo(); },
    get datos() { return vivos; },
    get vista() { return vista; },
    get curvatura() { return curvatura; },
    get calidad() { return calidad; },
    get ampliacion() { return control?.ampliacion ?? ultimaAmpliacion; },
    get enPausa() { return Boolean(control) && control.enPausa; }
  };
}

// La física sin la imagen: sirve en un servidor, en una prueba o para otro motor gráfico.
function simular(objeto, opciones) {
  const { idioma = 'es' } = opciones ?? {};
  let o = normalizar(objeto);
  if (!esSimulado(o)) throw falloTipo(o.tipo, idioma, simulacion.TIPOS);
  const faltan = simulacion.faltan(o);
  if (faltan.length) throw falloDatos(o, faltan, idioma);
  const sim = simulacion.iniciar(o);
  return Object.defineProperties({
    // En las unidades de tiempo de la simulación. Hacia atrás, con un número negativo.
    // false si no pudo avanzar todo lo pedido: un acercamiento imposible de resolver o un límite del choque.
    avanzar(dt) {
      if (!Number.isFinite(dt)) return false;
      const meta = sim.tiempo + dt;
      sim.avanzar(dt);
      return !dt || sim.tiempo === meta || Math.abs(sim.tiempo - meta) <= 1e-9 * Math.abs(dt);
    },
    reiniciar: () => sim.comenzar(),
    actualizar(cambios) {
      if (!cambios || typeof cambios !== 'object') return false;
      const nuevo = fundir(o, cambios);
      if (simulacion.faltan(nuevo).length) return false;
      if (!sim.cambiar(nuevo)) return false;
      o = nuevo;
      sim.avanzar(0);
      return true;
    },
    energia: () => sim.energia?.() ?? null,
    giro: () => sim.giro?.() ?? null
  }, Object.getOwnPropertyDescriptors(simulacion.exponer(sim)));
}

module.exports = {
  VERSION, TIPOS, SUBTIPOS, crear, describir, simular, frase,
  faltan: objeto => faltanEn(normalizar(objeto)),
  // Piezas sueltas, para quien necesite más control. Pueden cambiar entre versiones.
  partes: { estrella, aspectos, escenas, compactos, fisica, simulacion, universo }
};
