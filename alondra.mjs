/*! Alondra 0.5.0. Copyright (c) 2026 Josafad Diaz Ramos (josarthas). Licencia MIT.
   Incluye hash33, (c) 2014 David Hoskins, también MIT: su aviso está más abajo.
   Archivo generado por scripts/construir.js: los cambios van en src/. */
const Alondra = (function () {
'use strict';
const piezas = {};
const pedir = nombre => piezas[nombre];

piezas['./lienzo.js'] = (function (module, require) {
'use strict';
module.exports = lienzo => {
try {
return lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
} catch { return null; }
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./programas.js'] = (function (module, require) {
'use strict';
const ESPERA_MAXIMA_MS = 30000, SONDEO_MS = 16;
const unidos = new WeakMap();
function lanzar(gl, fuentes, { sincrono = false } = {}) {
if (gl.isContextLost() || !precisionAlta(gl)) return null;
const hechos = [];
let completo = false;
try {
for (const { vertice, fragmento, atributos = [] } of fuentes) {
const sombreadores = [];
try {
for (const [tipo, fuente] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]]) {
const sombreador = gl.createShader(tipo);
if (!sombreador) return null;
sombreadores.push(sombreador);
gl.shaderSource(sombreador, fuente);
gl.compileShader(sombreador);
}
if (sincrono && !sombreadores.every(s => gl.getShaderParameter(s, gl.COMPILE_STATUS))) return null;
const programa = gl.createProgram();
if (!programa) return null;
hechos.push(programa);
for (const s of sombreadores) gl.attachShader(programa, s);
unidos.set(programa, [...sombreadores]);
atributos.forEach((nombre, i) => gl.bindAttribLocation(programa, i, nombre));
gl.linkProgram(programa);
} finally {
for (const s of sombreadores) gl.deleteShader(s);
}
}
completo = true;
return hechos;
} finally {
if (!completo) for (const programa of hechos) gl.deleteProgram(programa);
}
}
function esperar(gl, programas, vigentes, listos = () => false) {
const limite = Date.now() + ESPERA_MAXIMA_MS;
let extension;
return new Promise(resolver => {
function sondear() {
try {
if (!vigentes() || gl.isContextLost()) { resolver(false); return; }
if (listos()) { resolver(true); return; }
if (extension === undefined) extension = gl.getExtension('KHR_parallel_shader_compile');
if (!extension) { resolver(null); return; }
if (programas.every(p => gl.getProgramParameter(p, extension.COMPLETION_STATUS_KHR))) { resolver(true); return; }
if (Date.now() < limite) { setTimeout(sondear, Math.min(SONDEO_MS, limite - Date.now())); return; }
} catch { /* El contexto ya no puede completar los programas. */ }
resolver(false);
}
try { setTimeout(sondear, 0); } catch { resolver(false); }
});
}
function enlazado(gl, programa) {
try { if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return false; } catch { return false; }
const sombreadores = unidos.get(programa) || [];
unidos.delete(programa);
try { for (const s of sombreadores) gl.detachShader(programa, s); } catch { /* sin consecuencia */ }
return true;
}
const precisionAlta = gl => Boolean(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision);
module.exports = { lanzar, esperar, enlazado, precisionAlta };
return module.exports;
})({ exports: {} }, pedir);

piezas['./control.js'] = (function (module, require) {
'use strict';
const INTERVALO = 30;
const LIMITE = 1000 / 24;
const PASO = 0.75;
const RECUPERACION = 6000;
const DENSIDADES = { baja: 0.6, media: 1, alta: 2 };
const teclas = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] };
const calidadValida = nombre => typeof nombre === 'string' && (nombre === 'auto' || Object.hasOwn(DENSIDADES, nombre));
const idDe = o => {
const id = String(o?.id ?? o?.datos?.id ?? '');
return id.trim() ? id : '';
};
const mismoObjeto = (a, b) => a?.tipo === b?.tipo && Boolean(idDe(a)) && idDe(a) === idDe(b);
const diametro = encuadre => encuadre ? 0.66 : 0.54;
function escucharMedia(consulta, fn) {
if (consulta?.addEventListener) {
consulta.addEventListener('change', fn);
return () => consulta.removeEventListener('change', fn);
}
consulta?.addListener?.(fn);
return () => consulta?.removeListener?.(fn);
}
function vigilante(calidad, espera, { lentos = 0, muyLentos = 0 } = {}, minimo = 0.5) {
lentos = espera > LIMITE ? lentos + 1 : 0;
muyLentos = espera > 4 * LIMITE ? muyLentos + 1 : 0;
if (lentos < 8 && muyLentos < 3) return { calidad, lentos, muyLentos };
const factor = muyLentos >= 3 ? PASO ** 2 : PASO;
return { calidad: Math.max(minimo, calidad * factor), lentos: 0, muyLentos: 0 };
}
function vigilarPreparacion(canvas, invalidar) {
function perdida(evento) { evento.preventDefault(); quitar(); invalidar(); }
function quitar() { canvas.removeEventListener('webglcontextlost', perdida); }
canvas.addEventListener('webglcontextlost', perdida);
return quitar;
}
function crearControl(canvas, gl, opciones, motor) {
const doc = canvas.ownerDocument, vista = doc.defaultView;
const consulta = vista.matchMedia?.('(prefers-reduced-motion: reduce)');
const limpieza = [], dedos = new Map();
const atributos = ['width', 'height'];
const originales = atributos.map(a => canvas.getAttribute?.(a));
const asignadas = [];
const guardado = opciones.estado?.control;
const conAcercar = opciones.gestos === true;
let marco = null, destruido = false, enPantalla = true, pendiente = true, raf = null, generacion = 0;
let revision = 0, alPintar = null, medido = Boolean(opciones.medido), anunciar = false;
let ultimo = -Infinity, animado = null, ritmo, normales = 0, requiereMedir = false, transicion = null;
let inicial = motor.inicial(), escala = guardado?.escala ?? inicial;
let esperaSubida = guardado?.esperaSubida ?? RECUPERACION, ultimaSubida = guardado?.ultimaSubida ?? -Infinity;
let calidad = calidadValida(opciones.calidad) ? opciones.calidad : 'auto';
let ampliacion = guardado?.ampliacion ?? 1, pausa = typeof opciones.pausa === 'boolean' ? opciones.pausa : null, congelada = false;
let ancho = 0, alto = 0, anchoCss = 0, dpr, quitarDpr;
const detenida = () => pausa ?? (opciones.movimiento === false || Boolean(consulta?.matches));
const animar = () => !congelada && !detenida() && motor.animar();
const visible = () => !destruido && motor.listo() && enPantalla && !doc.hidden && ancho > 0 && alto > 0;
function escuchar(destino, nombre, fn, opciones) {
destino.addEventListener(nombre, fn, opciones);
limpieza.push(() => destino.removeEventListener(nombre, fn, opciones));
}
function estiloTemporal(propiedad, valor) {
if (!canvas.style?.setProperty || typeof valor !== 'string') return;
const anterior = canvas.style.getPropertyValue(propiedad);
const prioridad = canvas.style.getPropertyPriority(propiedad);
canvas.style.setProperty(propiedad, valor);
limpieza.push(() => {
if (canvas.style.getPropertyValue(propiedad) !== valor) return;
if (anterior) canvas.style.setProperty(propiedad, anterior, prioridad);
else canvas.style.removeProperty(propiedad);
});
}
function dimensionar(w, h) {
[w, h].forEach((valor, i) => {
const a = atributos[i];
if (canvas[a] === valor) return;
canvas[a] = valor;
asignadas[i] = canvas.getAttribute?.(a);
});
}
function medir() {
if (destruido) return;
const nuevoDpr = vista.devicePixelRatio || 1;
if (nuevoDpr !== dpr) {
dpr = nuevoDpr;
quitarDpr?.();
quitarDpr = escucharMedia(vista.matchMedia?.(`(resolution: ${dpr}dppx)`), medir);
}
if (!motor.listo() || gl.isContextLost()) return;
requiereMedir = false;
const w = canvas.clientWidth, h = canvas.clientHeight;
const estilo = vista.getComputedStyle?.(canvas) || {};
const { width: anchoCssOriginal, height: altoCssOriginal } = estilo;
const px = nombre => parseFloat(estilo[nombre]) || 0;
anchoCss = Math.max(0, w - px('paddingLeft') - px('paddingRight'));
const altoCss = Math.max(0, h - px('paddingTop') - px('paddingBottom'));
const maximo = gl.getParameter?.(gl.MAX_VIEWPORT_DIMS);
const tope = motor.pixeles * (calidad === 'alta' ? 2 : 1);
const densidad = Math.min(dpr, DENSIDADES[calidad] ?? motor.densidad,
Math.sqrt(tope / Math.max(1, anchoCss * altoCss)),
maximo ? maximo[0] / anchoCss : Infinity, maximo ? maximo[1] / altoCss : Infinity);
const redondear = calidad === 'auto' ? Math.round : Math.floor;
const factor = densidad * (calidad === 'auto' ? escala : 1);
ancho = redondear(anchoCss * factor);
alto = redondear(altoCss * factor);
motor.medir?.(Math.round((marco ? marco.lado : Math.min(anchoCss, altoCss)) * densidad));
if (ancho > 0 && alto > 0) {
medido = true;
dimensionar(ancho, alto);
if (Math.abs(canvas.clientWidth - w) > 1) estiloTemporal('width', anchoCssOriginal);
if (Math.abs(canvas.clientHeight - h) > 1) estiloTemporal('height', altoCssOriginal);
}
invalidar();
}
let cadencia = Infinity, refresco = null;
function detenerRitmo() { animado = null; ritmo = undefined; normales = 0; }
function cancelar() {
if (raf !== null) vista.cancelAnimationFrame(raf);
raf = refresco = null;
detenerRitmo();
}
function programar() {
if (!visible() || (!pendiente && !(transicion && !congelada) && !animar())) cancelar();
else if (raf === null) raf = vista.requestAnimationFrame(dibujar);
}
function invalidar() { pendiente = true; programar(); }
function anunciarVuelta() { anunciar = true; invalidar(); }
function avisarSiVolvio() {
if (!anunciar || destruido || gl.isContextLost()) return;
anunciar = false;
canvas.dispatchEvent(new vista.Event('alondra:lista'));
}
function transitar(paso, duracion) {
if (destruido) return;
transicion = { paso, duracion: !doc.hidden && !detenida() && duracion > 0 && duracion < Infinity ? duracion : 0, hecho: 0, visto: null };
if (!(transicion.duracion > 0) && !congelada && motor.listo() && !gl.isContextLost()) terminar();
invalidar();
}
function terminar() {
const t = transicion;
transicion = null;
t?.paso(1);
}
function avanzarCambio(ahora) {
if (!transicion || congelada) return;
transicion.hecho += transicion.visto === null ? INTERVALO : ahora - transicion.visto;
transicion.visto = ahora;
const t = transicion.hecho / transicion.duracion;
if (t < 1) transicion.paso(1 - (1 - t) ** 2); else terminar();
}
function vigilar(espera, ahora) {
const minimo = motor.minimos[marco ? 1 : 0];
if (cadencia > 40 && espera <= 44) espera = LIMITE;
normales = espera <= LIMITE ? normales + espera : 0;
if (escala > minimo) {
ritmo = vigilante(escala, espera, ritmo, minimo);
if (ritmo.calidad < escala) {
escala = ritmo.calidad;
if (ahora - ultimaSubida < 10000) esperaSubida = Math.min(120000, 2 * esperaSubida);
ultimaSubida = -Infinity;
return true;
}
}
if (escala >= inicial || normales < esperaSubida) return false;
escala = Math.min(inicial, escala / PASO);
normales = 0;
ultimaSubida = ahora;
return true;
}
function dibujar(ahora) {
if (refresco !== null) cadencia = Math.min(cadencia, ahora - refresco);
refresco = ahora;
if (requiereMedir || (vista.devicePixelRatio || 1) !== dpr) medir();
raf = null;
if (!visible() || gl.isContextLost()) { cancelar(); return; }
if (ahora - ultimo >= INTERVALO) {
const cuadro = revision;
if (animar()) {
const espera = animado === null ? 0 : ahora - animado;
if (animado !== null && calidad === 'auto' && vigilar(espera, ahora)) medir();
motor.avanzar(Math.min(0.07, espera / 1000));
if (destruido || !motor.listo() || gl.isContextLost() || revision !== cuadro) { programar(); return; }
animado = ahora;
} else detenerRitmo();
avanzarCambio(ahora);
pintar();
ultimo = ahora;
pendiente = false;
avisarSiVolvio();
}
programar();
}
function ajustar(nombre) {
if (destruido || !calidadValida(nombre)) return false;
if (calidad !== nombre) {
calidad = nombre;
reiniciarCalidad();
medir();
}
return true;
}
function reiniciarCalidad() {
escala = inicial = motor.inicial();
cadencia = Infinity;
esperaSubida = RECUPERACION;
ultimaSubida = -Infinity;
detenerRitmo();
}
function reiniciar(diferente, medirAhora = true) {
transicion = null;
if (diferente) {
restablecer();
reiniciarCalidad();
}
ultimo = -Infinity;
if (medirAhora) medir();
else { requiereMedir = true; invalidar(); }
}
function pintar(zona, foto = false) {
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
const densidad = !foto && marco ? w / Math.max(1, anchoCss) : 1;
const encuadre = foto ? zona : marco && { x: marco.x * densidad, y: marco.y * densidad, lado: marco.lado * densidad };
const { x = w / 2, y = h / 2, lado = Math.min(w, h) } = encuadre || {};
gl.viewport(0, 0, w, h);
motor.pintar(x, h - y, zona ? lado : lado * ampliacion, foto ? Boolean(zona) : Boolean(marco), foto);
if (!motor.completo) {
if (foto) pintarFranjas(w, h);
else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
const hecho = alPintar;
alPintar = null;
hecho?.();
}
function pintarFranjas(w, h) {
const paso = Math.max(16, Math.floor(motor.franja / w));
gl.enable(gl.SCISSOR_TEST);
try {
for (let fila = 0; fila < h; fila += paso) {
gl.scissor(0, fila, w, Math.min(paso, h - fila));
gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
gl.flush();
}
} finally { gl.disable(gl.SCISSOR_TEST); }
}
function capturar(w, h, zona, copiar) {
if (destruido || !motor.listo() || gl.isContextLost() || !medido ||
![w, h].every(n => Number.isSafeInteger(n) && n > 0) || typeof copiar !== 'function') return false;
if (!congelada && (!visible() || transicion?.duracion === 0)) terminar();
const previo = [canvas.width, canvas.height];
const restaurar = motor.prepararCaptura?.(zona?.lado ?? Math.min(w, h), Boolean(zona));
try {
dimensionar(w, h);
if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) return false;
pintar(zona, true);
copiar(canvas);
} finally {
restaurar?.();
if (!destruido) {
dimensionar(...(ancho && alto ? [ancho, alto] : previo));
if (ancho && alto && motor.listo() && !gl.isContextLost()) pintar();
invalidar();
}
}
const bien = !destruido && !gl.isContextLost();
avisarSiVolvio();
return bien;
}
function girar(x, y) {
if (destruido || !Number.isFinite(x) || !Number.isFinite(y) || (!x && !y)) return;
motor.girar(x, y);
invalidar();
}
function acercar(factor) {
if (!destruido && Number.isFinite(factor) && factor > 0) {
const [minima, maxima] = motor.ampliacion || [0.5, 4];
ampliacion = Math.max(minima, Math.min(maxima, ampliacion * factor));
invalidar();
}
return ampliacion;
}
function restablecer() {
if (destruido) return;
ampliacion = 1;
motor.restablecer();
invalidar();
}
function presionar(e) {
if (e.button !== 0 || dedos.size === (conAcercar ? 2 : 1) || dedos.has(e.pointerId)) return;
if (dedos.size ? e.pointerType !== 'touch' || dedos.values().next().value.tipo !== 'touch' : e.isPrimary === false) return;
dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, tipo: e.pointerType });
try { canvas.setPointerCapture(e.pointerId); } catch { /* El puntero pudo terminar. */ }
}
function mover(e) {
const previo = dedos.get(e.pointerId);
if (!previo) return;
const { x, y } = previo;
let dx = e.clientX - x, dy = e.clientY - y;
if (dedos.size === 2) {
const { x: a, y: b } = [...dedos.values()].find(p => p !== previo);
acercar(Math.hypot(e.clientX - a, e.clientY - b) / Math.hypot(x - a, y - b));
dx /= 2;
dy /= 2;
}
Object.assign(previo, { x: e.clientX, y: e.clientY });
const lado = marco?.lado ?? Math.min(canvas.clientWidth, canvas.clientHeight);
const radio = diametro(marco) * lado * Math.min(ampliacion, 4) / 2;
if (radio > 0) girar(dx / radio, dy / radio);
}
function soltar(id) {
if (!dedos.delete(id)) return;
try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch { /* El puntero pudo terminar. */ }
}
function teclado(e) {
if (e.altKey || e.ctrlKey || e.metaKey) return;
if (!conAcercar && !Object.hasOwn(teclas, e.key)) return;
if (e.key === '+' || e.key === '=') acercar(1.2);
else if (e.key === '-' || e.key === '−' || e.key === '_') acercar(1 / 1.2);
else if (e.key === '0') restablecer();
else if (!e.shiftKey && Object.hasOwn(teclas, e.key)) girar(...teclas[e.key]);
else return;
e.preventDefault();
}
function rueda(e) {
if (!e.ctrlKey) return;
e.preventDefault();
acercar(Math.exp(-0.002 * e.deltaY * ([1, 16, canvas.clientHeight][e.deltaMode] || 1)));
}
function visibilidad() {
const r = canvas.getBoundingClientRect?.();
enPantalla = !r || (r.bottom > 0 && r.right > 0 && r.top < vista.innerHeight && r.left < vista.innerWidth);
programar();
}
function movimiento() {
if (transicion && detenida()) transicion.duracion = 0;
if (transicion?.duracion === 0 && !congelada && motor.listo() && !gl.isContextLost()) terminar();
if (!animar()) detenerRitmo();
invalidar();
}
function destruir() {
if (destruido) return;
destruido = true;
alPintar = null;
cancelar();
for (const id of dedos.keys()) soltar(id);
quitarDpr?.();
for (const quitar of limpieza.reverse()) quitar();
motor.liberar();
}
function iniciar() {
limpieza.push(() => atributos.forEach((a, i) => {
if (asignadas[i] === undefined || canvas.getAttribute(a) !== asignadas[i]) return;
if (originales[i] === null) canvas.removeAttribute(a);
else canvas.setAttribute(a, originales[i]);
}));
if (opciones.gestos !== false) {
if (canvas.hasAttribute && !canvas.hasAttribute('tabindex')) {
canvas.setAttribute('tabindex', '0');
limpieza.push(() => { if (canvas.getAttribute('tabindex') === '0') canvas.removeAttribute('tabindex'); });
}
const tactoCss = vista.getComputedStyle?.(canvas)?.touchAction;
if (opciones.tacto || !tactoCss || tactoCss === 'auto') estiloTemporal('touch-action', opciones.tacto || 'pan-y');
escuchar(canvas, 'pointerdown', presionar);
escuchar(canvas, 'pointermove', mover);
for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) escuchar(canvas, fin, e => soltar(e.pointerId));
escuchar(canvas, 'keydown', teclado);
if (conAcercar) escuchar(canvas, 'wheel', rueda, { passive: false });
}
escuchar(canvas, 'webglcontextlost', e => {
e.preventDefault();
generacion++;
anunciar = false;
cancelar();
motor.perder();
canvas.dispatchEvent(new vista.Event('alondra:perdida'));
});
escuchar(canvas, 'webglcontextrestored', async () => {
if (destruido || motor.listo()) return;
const vuelta = generacion;
const vigente = () => !destruido && vuelta === generacion;
if (!await motor.recuperar(vigente) || !vigente()) return;
medir();
if (!vista.IntersectionObserver) visibilidad();
anunciarVuelta();
});
escuchar(doc, 'visibilitychange', programar);
escuchar(vista, 'resize', medir);
if (consulta) limpieza.push(escucharMedia(consulta, movimiento));
if (vista.IntersectionObserver) {
const ojo = new vista.IntersectionObserver(e => { enPantalla = e[e.length - 1].isIntersecting; programar(); });
limpieza.push(() => ojo.disconnect());
ojo.observe(canvas);
} else {
visibilidad();
escuchar(vista, 'scroll', visibilidad, { capture: true, passive: true });
escuchar(vista, 'resize', visibilidad);
}
if (vista.ResizeObserver) {
const regla = new vista.ResizeObserver(() => { medir(); if (!vista.IntersectionObserver) visibilidad(); });
limpieza.push(() => regla.disconnect());
regla.observe(canvas);
}
medir();
}
const api = {
ajustar, acercar, restablecer, girar, capturar, destruir, transitar,
interrumpir() { revision++; },
anunciarVuelta,
pintarCambio(hecho) {
alPintar = hecho;
if (visible() && !gl.isContextLost()) {
pintar();
avisarSiVolvio();
} else if (!gl.isContextLost()) {
alPintar = null;
hecho?.();
}
},
get calidad() { return calidad; },
get ampliacion() { return ampliacion; },
get medido() { return medido; },
get enPausa() { return detenida(); },
pausar(si) { if (!destruido) { pausa = Boolean(si); movimiento(); } },
congelar(si) { if (!destruido) { if (congelada !== Boolean(si) && transicion) transicion.visto = null; congelada = Boolean(si); movimiento(); } },
encuadrar(zona) {
if (destruido || (zona && (![zona.x, zona.y].every(Number.isFinite) || !(Number.isFinite(+zona.lado) && +zona.lado > 0)))) return false;
marco = zona ? { x: zona.x, y: zona.y, lado: +zona.lado } : null;
medir();
return true;
},
estado() { return { control: { escala, esperaSubida, ultimaSubida, ampliacion }, camara: motor.camara() }; }
};
return { api, iniciar, invalidar, reiniciar, get destruido() { return destruido; }, get revision() { return revision; }, get marco() { return marco; } };
}
module.exports = { crearControl, calidadValida, mismoObjeto, idDe, diametro, vigilarPreparacion, vigilante };
return module.exports;
})({ exports: {} }, pedir);

piezas['./fisica.js'] = (function (module, require) {
'use strict';
const T_SOL = 5772;
const LOGG_SOL = 4.438;
const GRANULOS_SOL = 1000;
const MUESTRAS = 1024;
const LOG_T_MIN = Math.log(500);
const RANGO_LOG_T = Math.log(200000) - LOG_T_MIN;
const FACTOR_T_CENTRO = (0.75 * (1 + 2 / 3)) ** 0.25;
const RS_SOL_KM = 2.95325;       // 2GM☉/c²
const UA_KM = 149597870.7;
const PC_AL = 3.26156;
const ANIO_S = 31557600;
const RADIO_SOL_KM = 695700;
const PC_KM = 3.0856776e13;
const LUZ_SOL_ERG = 3.828e33;
const GRAVEDAD_SOL = 27.94;      // gravedad del Sol respecto a la de la Tierra
const INERCIA = 1e45;            // g·cm², valor convencional
const RADIO_NEUTRONES_KM = 12;   // supuesto, no medido
const PERIODO_MIN = 1.2;         // s; por debajo, el giro se ralentiza para poder verlo
const ANIO_D = ANIO_S / 86400;
const RSOL_POR_UA = 215.032;      // radios solares por unidad astronómica
const LUZ_KMS = 299792.458;
const positivo = valor => Number.isFinite(valor) && valor > 0;
function completar(datos) {
const origen = datos || {};
const teff_k = positivo(origen.teff_k) ? origen.teff_k : null;
let logg_cgs = Number.isFinite(origen.logg_cgs) ? origen.logg_cgs : null;
let radio_rsol = positivo(origen.radio_rsol) ? origen.radio_rsol : null;
const faltan = [];
const derivados = [];
if (radio_rsol === null && teff_k !== null && positivo(origen.luminosidad_lsol)) {
const radio = Math.exp(0.5 * Math.log(origen.luminosidad_lsol) +
2 * (Math.log(T_SOL) - Math.log(teff_k)));
if (positivo(radio)) {
radio_rsol = radio;
derivados.push('radio_rsol');
}
}
if (logg_cgs === null && radio_rsol !== null && positivo(origen.masa_msol)) {
logg_cgs = LOGG_SOL + Math.log10(origen.masa_msol) - 2 * Math.log10(radio_rsol);
derivados.push('logg_cgs');
}
if (teff_k === null) faltan.push('teff_k');
if (logg_cgs === null) faltan.push('logg_cgs');
if (radio_rsol === null) faltan.push('radio_rsol');
return { ok: faltan.length === 0, faltan, derivados, teff_k, logg_cgs, radio_rsol };
}
function granulos(completo) {
if (!completo || !positivo(completo.teff_k) || !positivo(completo.radio_rsol) ||
!Number.isFinite(completo.logg_cgs)) return 0;
const exponente = Math.log10(GRANULOS_SOL) + (Math.log10(T_SOL) - Math.log10(completo.teff_k)) +
(completo.logg_cgs - LOGG_SOL) + Math.log10(completo.radio_rsol);
return 10 ** exponente;
}
function atmosfera(completo) {
if (!completo || !completo.ok) return null;
if (completo.teff_k > 8100) return 'ninguna';
return completo.logg_cgs < 3.5 && completo.teff_k < 4600 ? 'envoltura' : 'corona';
}
function gauss(lambda, centro, izquierda, derecha) {
const distancia = (lambda - centro) * (lambda < centro ? izquierda : derecha);
return Math.exp(-0.5 * distancia * distancia);
}
let espectro;
function integrarPlanck(temperatura) {
if (!espectro) {
espectro = [];
for (let lambda = 360; lambda <= 830; lambda += 5) {
const x = 0.362 * gauss(lambda, 442.0, 0.0624, 0.0374) +
1.056 * gauss(lambda, 599.8, 0.0264, 0.0323) -
0.065 * gauss(lambda, 501.1, 0.0490, 0.0382);
const yAjuste = 0.821 * gauss(lambda, 568.8, 0.0213, 0.0247) +
0.286 * gauss(lambda, 530.9, 0.0613, 0.0322);
const y = lambda > 680 ? Math.min(yAjuste, x / 2.75) : yAjuste;
const z = 1.217 * gauss(lambda, 437.0, 0.0845, 0.0278) +
0.681 * gauss(lambda, 459.0, 0.0385, 0.0725);
const peso = (lambda === 360 || lambda === 830 ? 0.5 : 1) * (560 / lambda) ** 5;
espectro.push([1.438776877e7 / lambda, x * peso, y * peso, z * peso]);
}
}
const rojo = espectro[espectro.length - 1][0];
const exponenteRojo = rojo / temperatura;
const logBase = exponenteRojo > 50 ? -exponenteRojo : -Math.log(Math.expm1(exponenteRojo));
let X = 0;
let Y = 0;
let Z = 0;
for (const [exponente, x, y, z] of espectro) {
const a = exponente / temperatura;
const peso = exponenteRojo > 50
? Math.exp(-(exponente - rojo) / temperatura)
: a > 50 ? Math.exp(-a - logBase) : Math.expm1(exponenteRojo) / Math.expm1(a);
X += x * peso;
Y += y * peso;
Z += z * peso;
}
const rgb = [
Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z),
Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z),
Math.max(0, 0.0557 * X - 0.2040 * Y + 1.0570 * Z)
];
const pico = Math.max(...rgb);
return { rgb: rgb.map(canal => canal / pico), logPico: logBase + Math.log(pico) };
}
function colorTemperatura(temperatura) {
return positivo(temperatura) ? integrarPlanck(temperatura).rgb : [0, 0, 0];
}
function tablaPlanck() {
const filas = Array.from({ length: MUESTRAS }, (_, i) =>
integrarPlanck(Math.exp(LOG_T_MIN + RANGO_LOG_T * i / (MUESTRAS - 1))));
const minimo = filas[0].logPico;
const rango = filas[MUESTRAS - 1].logPico - minimo;
const pixeles = new Uint8Array(MUESTRAS * 2 * 4);
for (let i = 0; i < MUESTRAS; i++) {
const { rgb, logPico } = filas[i];
const intensidad = Math.round(65535 * (logPico - minimo) / rango);
pixeles.set([...rgb.map(canal => Math.round(255 * canal)), 255], i * 4);
pixeles.set([intensidad >> 8, intensidad & 255, 0, 255], (MUESTRAS + i) * 4);
}
return { pixeles, rango };
}
function derivar(datos, tipo) {
const d = datos || {};
const r = {};
const periodo = positivo(d.periodo_s) ? d.periodo_s : positivo(d.frecuencia_hz) ? 1 / d.frecuencia_hz : null;
const frenado = positivo(d.periodo_derivada) ? d.periodo_derivada
: periodo && d.frecuencia_derivada < 0 ? -d.frecuencia_derivada * periodo ** 2 : null;
if (periodo && !positivo(d.periodo_s)) r.periodo_s = periodo;
if (periodo && frenado) {
if (!positivo(d.campo_g)) r.campo_g = 3.2e19 * Math.sqrt(periodo * frenado);
if (!positivo(d.edad_anios)) r.edad_anios = periodo / (2 * frenado) / ANIO_S;
r.frenado_erg_s = 4 * Math.PI ** 2 * INERCIA * frenado / periodo ** 3;
}
if (!positivo(d.distancia_pc) && positivo(d.paralaje_mas)) r.distancia_pc = 1000 / d.paralaje_mas;
const parsecs = positivo(d.distancia_pc) ? d.distancia_pc : r.distancia_pc;
const orb = tipo === 'doble' || tipo === 'nova' ? orbita(d) : null;
if (orb) {
if (positivo(d.periodo_orbital_d)) r.separacion_rsol = orb.separacion_rsol;
else r.periodo_orbital_d = orb.periodo_orbital_d;
for (const k of ['lobulo_rsol', 'lobulo2_rsol', 'orbital_kms', 'orbital2_kms']) r[k] = orb[k];
}
if (tipo === 'extrema' && !positivo(d.achatamiento)) {
const razon = achatamiento(d.masa_msol, d.radio_rsol, d.velocidad_giro_kms);
if (razon) r.achatamiento = razon;
}
if (positivo(d.diametro_mas) && parsecs && !positivo(d.radio_rsol)) {
r.radio_rsol = d.diametro_mas / 2 / 206264806 * parsecs * PC_KM / RADIO_SOL_KM;
}
const radio = tipo && tipo !== 'enana' ? null : positivo(d.radio_km) ? d.radio_km : positivo(d.radio_rsol) ? RADIO_SOL_KM * d.radio_rsol : null;
if (radio && !positivo(d.radio_km)) r.radio_km = radio;
if (positivo(d.masa_msol)) {
if (radio) r.gravedad_tierras = GRAVEDAD_SOL * d.masa_msol / (radio / RADIO_SOL_KM) ** 2;
else if (!tipo || tipo === 'agujero' || tipo === 'cuasar') r.horizonte_km = RS_SOL_KM * d.masa_msol;
}
if (positivo(d.pico_erg_s)) r.pico_lsol = d.pico_erg_s / LUZ_SOL_ERG;
if (!positivo(d.radio_pc)) {
if (positivo(d.radio_arcmin) && parsecs) r.radio_pc = parsecs * Math.tan(d.radio_arcmin * Math.PI / 10800);
else if (positivo(d.expansion_pct) && positivo(d.velocidad_kms)) r.radio_pc = d.velocidad_kms * ANIO_S / (d.expansion_pct / 100) / PC_KM;
}
return r;
}
function giro(periodo) {
if (!positivo(periodo)) return null;
if (periodo > 60) return { segundos: 24, factor: 24 / periodo };
return periodo >= PERIODO_MIN ? { segundos: periodo, factor: 1 } : { segundos: 2.4, factor: 2.4 / periodo };
}
function distanciaLagrange(mayor, menor, lado) {
let a = 0, b = Math.cbrt(menor);
for (let i = 0; i < 55; i++) {
const d = (a + b) / 2, s = lado * d;
if (d ** 3 * (1 + mayor * (2 + s) / (1 + s) ** 2) < menor) a = d; else b = d;
}
return (a + b) / 2;
}
function roche(masa1, masa2) {
const razon = Math.min(masa1, masa2) / Math.max(masa1, masa2), menor = razon / (1 + razon), mayor = 1 - menor;
const signo = masa1 >= masa2 ? 1 : -1, [m1, m2] = signo > 0 ? [mayor, menor] : [menor, mayor];
const omega = (x, z = 0) => m1 / Math.hypot(x + m2, z) + m2 / Math.hypot(x - m1, z) + 0.5 * (x * x + z * z);
const interior = distanciaLagrange(mayor, menor, -1), exterior = distanciaLagrange(mayor, menor, 1);
const base = mayor + 0.5 * mayor ** 2;
const nivel = s => base + (menor / Math.abs(s) + s * s * (0.5 + mayor / (1 + s)));
return { m1, m2, l1: signo * (mayor - interior), omega, potencial1: nivel(-interior), potencial2: nivel(exterior) };
}
const extremoRoche = r => Math.min(r.m1, r.m2) < 1e-4;
function trayecto(r, tope) {
const partida = Math.min(0.01, 0.5 * Math.min(r.l1 + r.m2, r.m1 - r.l1));
let x = r.l1 - partida, z = 0, vx = -2 * partida, vz = 0, lejos = Infinity;
const puntos = [[x, z]];
for (let i = 0; i < 12000; i++) {
const h = 0.001, ra = Math.hypot(x + r.m2, z), rb = Math.hypot(x - r.m1, z);
const ax = -r.m1 * (x + r.m2) / ra ** 3 - r.m2 * (x - r.m1) / rb ** 3 + x - 2 * vz;
const az = -r.m1 * z / ra ** 3 - r.m2 * z / rb ** 3 + z + 2 * vx;
vx += h * ax; vz += h * az; x += h * vx; z += h * vz;
const distancia = Math.hypot(x + r.m2, z);
if (distancia > lejos) break;
lejos = distancia;
puntos.push([x, z]);
if (distancia < tope) break;
}
return { puntos, minimo: lejos };
}
function caida(r, radioDisco, muestras = 12) {
const { puntos } = trayecto(r, Math.max(radioDisco, Math.min(0.02, 0.2 * (r.l1 + r.m2))));
const salida = [];
for (let i = 0; i < muestras; i++) salida.push(...puntos[Math.round(i * (puntos.length - 1) / (muestras - 1))]);
return salida;
}
const acercamiento = (masa1, masa2) => trayecto(roche(masa1, masa2), 0).minimo;
const separacion = (masa, dias) => RSOL_POR_UA * Math.cbrt(masa * (dias / ANIO_D) ** 2);
const periodoOrbital = (masa, radios) => ANIO_D * Math.sqrt((radios / RSOL_POR_UA) ** 3 / masa);
const dibujables = (m1, m2) => [Math.max(m1, m2 / 1e4), Math.max(m2, m1 / 1e4)];
function lobulo(m1, m2) {
const q = Math.cbrt(m2 / m1);
return 0.49 * q * q / (0.6 * q * q + Math.log(1 + q));
}
const DIRECCIONES = [];
for (let i = 0; i < 24; i++) {
const t = Math.PI * (i + 0.5) / 24, mu = Math.cos(t), s = Math.sqrt(1 - mu * mu);
const peso = Math.cos(Math.PI * i / 24) - Math.cos(Math.PI * (i + 1) / 24);
for (let j = 0; j < 5; j++) DIRECCIONES.push([mu, s * Math.sin(Math.PI * (j + 0.5) / 10), peso / 10]);
}
function alcance(r, potencial, mu, wz) {
if (extremoRoche(r)) return alcanceExtremo(r, potencial, mu, wz);
const tope = mu < 0 ? Math.min(1, (r.l1 - r.m1) / mu) : 1;
let s = r.m2 / potencial;
for (let i = 0; i < 30 && s < tope; i++) {
const x = r.m1 + s * mu, z = s * wz, lejos = Math.sqrt(1 + 2 * s * mu + s * s);
const valor = r.m1 / lejos + r.m2 / s + 0.5 * (x * x + z * z) - potencial;
const pendiente = -r.m1 * (mu + s) / lejos ** 3 - r.m2 / (s * s) + x * mu + z * wz;
if (pendiente > -1e-6) return Math.abs(valor) < 1e-12 ? Math.min(s, tope) : tope;
const paso = -valor / pendiente;
s += paso;
if (paso < 1e-7) break;
}
return Math.min(s, tope);
}
function alcanceExtremo(r, potencial, mu, wz) {
const l1 = r.m1 - r.l1 || distanciaLagrange(r.m1, r.m2, -1);
if (mu === -1 && wz === 0 && potencial <= r.potencial1) return l1;
const tope = Math.min(r.m2 < r.m1 ? 1.1 * l1 : 1, mu < 0 ? -l1 / mu : 1);
const plano = mu * mu + wz * wz, base = r.m1 + 0.5 * r.m1 ** 2, nivel = potencial - base;
const distancia2 = s => 2 * s * mu + s * s;
const pendiente = s => {
const lejos = Math.sqrt(1 + distancia2(s));
return r.m1 * (mu - (mu + s) / lejos ** 3) + s * plano - r.m2 / s ** 2;
};
let a = 0, b = tope;
if (pendiente(b) > 0) {
for (let i = 0; i < 45; i++) {
const s = (a + b) / 2;
if (pendiente(s) < 0) a = s; else b = s;
}
}
a = 0;
for (let i = 0; i < 50; i++) {
const s = (a + b) / 2, d2 = distancia2(s), lejos = Math.sqrt(1 + d2);
const otro = r.m1 * (s * mu * d2 * (lejos + 2) / (1 + lejos) - s * s) / (lejos * (1 + lejos));
if (r.m2 / s + otro + 0.5 * s * s * plano > nivel) a = s; else b = s;
}
return (a + b) / 2;
}
const radioCubico = (r, potencial) => DIRECCIONES.reduce((v, [mu, wz, peso]) => v + peso * alcance(r, potencial, mu, wz) ** 3, 0);
const espejo = r => ({ ...r, m1: r.m2, m2: r.m1, l1: -r.l1, omega: (x, z) => r.omega(-x, z) });
function superficieEn(r, radio) {
if (radioCubico(r, r.potencial1) <= radio ** 3) return r.potencial1;
if (extremoRoche(r)) {
let a = r.potencial1, b = a + r.m2 / radio;
for (let i = 0; i < 50; i++) {
const p = (a + b) / 2;
if (radioCubico(r, p) > radio ** 3) a = p; else b = p;
}
return (a + b) / 2;
}
let otro = r.m1 + 0.5 * r.m1 ** 2, p = r.m2 / radio + otro;
for (let i = 0; i < 12; i++) {
otro = p - r.m2 / Math.cbrt(radioCubico(r, p));
const nuevo = Math.max(r.potencial1, r.m2 / radio + otro);
if (Math.abs(nuevo - p) < 1e-6 * p) return nuevo;
p = nuevo;
}
return p;
}
const superficie = (masa1, masa2, radio) => superficieEn(roche(masa1, masa2), radio);
function contacto(masa1, masa2, radio, radio2) {
const r = roche(masa1, masa2), e = espejo(r), pedido = radio ** 3 + radio2 ** 3;
const sobra = f => { const p = r.potencial1 - f * (r.potencial1 - r.potencial2); return radioCubico(r, p) + radioCubico(e, p) - pedido; };
if (sobra(0) >= 0) return 0;
if (sobra(1) <= 0) return 1;
let a = 0, b = 1;
for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (sobra(c) < 0) a = c; else b = c; }
return (a + b) / 2;
}
function achatamiento(masa, radio, velocidad) {
if (![masa, radio, velocidad].every(positivo)) return null;
return Math.min(1.5, 1 + (velocidad / LUZ_KMS) ** 2 * radio * RADIO_SOL_KM / (RS_SOL_KM * masa));
}
function orbita(datos) {
const d = datos || {};
if (!positivo(d.masa_msol) || !positivo(d.masa2_msol)) return null;
const total = d.masa_msol + d.masa2_msol;
const a = positivo(d.periodo_orbital_d) ? separacion(total, d.periodo_orbital_d) : d.separacion_rsol;
if (!positivo(a)) return null;
const dias = positivo(d.periodo_orbital_d) ? d.periodo_orbital_d : periodoOrbital(total, a);
const relativa = 2 * Math.PI * a * RADIO_SOL_KM / (dias * 86400);
const r = {
separacion_rsol: a, periodo_orbital_d: dias,
lobulo_rsol: a * lobulo(d.masa2_msol, d.masa_msol), lobulo2_rsol: a * lobulo(d.masa_msol, d.masa2_msol),
orbital_kms: relativa * d.masa2_msol / total, orbital2_kms: relativa * d.masa_msol / total
};
if (positivo(d.radio_rsol)) r.llenado = d.radio_rsol / r.lobulo_rsol;
if (positivo(d.radio2_rsol)) r.llenado2 = d.radio2_rsol / r.lobulo2_rsol;
return Object.values(r).every(v => v > 1e-30 && v < 1e30) ? r : null;
}
module.exports = {
positivo, completar, granulos, atmosfera, integrarPlanck, colorTemperatura, tablaPlanck,
derivar, giro, roche, caida, acercamiento, separacion, periodoOrbital, lobulo, dibujables, orbita,
superficie, superficieEn, contacto, alcance, radioCubico, espejo, achatamiento,
T_SOL, LOGG_SOL, GRANULOS_SOL, MUESTRAS, LOG_T_MIN, RANGO_LOG_T, FACTOR_T_CENTRO,
RS_SOL_KM, UA_KM, PC_AL, ANIO_S, RADIO_SOL_KM, PC_KM, LUZ_SOL_ERG, GRAVEDAD_SOL,
INERCIA, RADIO_NEUTRONES_KM, PERIODO_MIN, RSOL_POR_UA
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./puntos.js'] = (function (module, require) {
'use strict';
const { colorTemperatura } = require('./fisica.js');
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const suave = (a, b, x) => { const t = acotar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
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
const crearPuntos = n => ({ n, x: new Float32Array(4 * n), tinte: new Float32Array(4 * n), capa: new Float32Array(n), version: 0, estilo: 0 });
function pintarPunto(p, i, capa, rgb, talla) {
p.tinte.set(rgb, 4 * i);
p.tinte[4 * i + 3] = talla;
p.capa[i] = capa;
}
module.exports = { acotar, mezclar, suave, azar, campana, color, crearPuntos, pintarPunto };
return module.exports;
})({ exports: {} }, pedir);

piezas['./azar.js'] = (function (module, require) {
'use strict';
/*
Números al azar dentro de los sombreadores. La función es hash33, de «Hash without Sine»,
con otro nombre: https://www.shadertoy.com/view/4djSRW
Copyright (c) 2014 David Hoskins.
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
module.exports = `
vec3 azar(vec3 p) {
p = fract(p * vec3(0.1031, 0.1030, 0.0973));
p += dot(p, p.yxz + 33.33);
return fract((p.xxy + p.yxx) * p.zyx);
}`;
return module.exports;
})({ exports: {} }, pedir);

piezas['./glsl-estrella.js'] = (function (module, require) {
'use strict';
const AZAR = require('./azar.js');
module.exports = ({ REGIONES, LOG_T_MIN, RANGO_LOG_T, MUESTRAS, CONTRASTE_GRANULOS }) => `
precision highp float;
uniform vec2 uCentro;
uniform float uRadio;
uniform float uBorde;   // radios a los que se apaga toda la luz
uniform float uLogTeff;
uniform float uRangoLuz;
uniform float uLuzCentro;
uniform vec3 uColorCentro;
uniform float uCeldas;
uniform float uContraste;
uniform vec2 uFase;
uniform vec3 uExterior;
uniform vec3 uActiva;
uniform float uTiempo;
uniform vec3 uTinte;
uniform vec4 uRegion[${REGIONES.length}];
uniform vec4 uArco[${REGIONES.length}];
uniform mat3 uOrientacion;
uniform sampler2D uPlanck;
float coordenadaTabla(float logT) {
float fraccion = clamp((logT - ${LOG_T_MIN}) / ${RANGO_LOG_T}, 0.0, 1.0);
return (fraccion * ${MUESTRAS - 1}.0 + 0.5) / ${MUESTRAS}.0;
}
float muestraLuz(float indice) {
vec2 bytes = texture2D(uPlanck, vec2((indice + 0.5) / ${MUESTRAS}.0, 0.75)).rg;
return dot(bytes, vec2(256.0, 1.0)) * (uRangoLuz / 257.0);
}
float logLuz(float u) {
float indice = u * ${MUESTRAS}.0 - 0.5;
float base = floor(indice);
return mix(muestraLuz(base), muestraLuz(base + 1.0), fract(indice));
}
${AZAR}
float granulo(vec3 p) {
vec3 celda = floor(p);
vec3 local = fract(p);
float primera = 4.0;
float segunda = 4.0;
float propia = 0.5;
for (int z = -1; z <= 1; z++) {
for (int y = -1; y <= 1; y++) {
for (int x = -1; x <= 1; x++) {
vec3 vecina = vec3(float(x), float(y), float(z));
vec3 semilla = azar(celda + vecina);
vec3 deriva = (semilla.yzx - 0.5) * uFase.x + (semilla.zxy - 0.5) * uFase.y;
vec3 d = vecina + 0.07 + 0.86 * semilla + 0.1 * deriva - local;
float distancia = dot(d, d);
segunda = min(segunda, max(primera, distancia));
if (distancia < primera) {
primera = distancia;
propia = semilla.x;
}
}
}
}
float margen = sqrt(segunda) - sqrt(primera);
return (1.2 + 0.8 * propia) * smoothstep(-0.12, 0.5, margen) - 1.0;
}
float ruido(vec3 p) {
vec3 i = floor(p);
vec3 f = fract(p);
f = f * f * (3.0 - 2.0 * f);
vec2 e = vec2(0.0, 1.0);
return mix(
mix(mix(azar(i).x, azar(i + e.yxx).x, f.x), mix(azar(i + e.xyx).x, azar(i + e.yyx).x, f.x), f.y),
mix(mix(azar(i + e.xxy).x, azar(i + e.yxy).x, f.x), mix(azar(i + e.xyy).x, azar(i + e.yyy).x, f.x), f.y),
f.z);
}
float exterior(vec2 p, float r) {
float d = max(0.0, r - 1.0);
float luz = uExterior.x * (0.11 * exp(-11.0 * d) + 0.03 * exp(-3.2 * d));
if (uExterior.y + uExterior.z > 0.0) {
float haces = 0.0;
float bruma = 0.0;
for (int k = -1; k <= 1; k++) {
vec3 punto = vec3(p, float(k) * 0.6 * r);
vec3 n = uOrientacion * (punto / max(length(punto), 0.00001));
float peso = k == 0 ? 0.5 : 0.25;
float ancho = smoothstep(0.38, 0.78, ruido(n * 2.6 + vec3(7.3, 31.1, 17.7)));
haces += peso * ancho * (0.4 + 1.2 * ruido(n * 13.0 + vec3(41.7, 11.9, 5.3)));
bruma += peso * ruido(n * 1.8 + vec3(23.1, 3.7, 47.9));
}
float q = max(r, 1.0);
luz += uExterior.y * (0.10 * pow(q, -9.0) * (0.5 + haces) + 0.17 * pow(q, -3.5) * haces);
luz += uExterior.z * 0.075 * pow(q, -4.5) * (0.5 + bruma);
}
return luz * (1.0 - smoothstep(0.66 * uBorde, 0.985 * uBorde, r));
}
vec3 srgb(vec3 rgb) {
return mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055,
step(vec3(0.0031308), rgb));
}
float fbm(vec3 q) {
float suma = 0.0;
float peso = 0.53;
for (int i = 0; i < 4; i++) {
suma += peso * ruido(q);
q = q.yzx * 2.03 + vec3(11.3, 5.7, 23.9);
peso *= 0.5;
}
return suma;
}
vec3 paleta(float i) {
vec3 c = i * mix(uTinte * uTinte, uTinte, smoothstep(0.1, 0.75, i));
c = mix(c, i * mix(uTinte, vec3(1.0), 0.8), smoothstep(0.75, 1.9, i));
return 1.0 - exp(-1.7 * c);
}
float cercania(vec3 n, float dureza) {
float suma = 0.0;
for (int i = 0; i < ${REGIONES.length}; i++) {
suma += (0.55 + 0.6 * uRegion[i].w) * exp(-dureza * (1.0 - dot(n, uRegion[i].xyz)));
}
return suma * uActiva.y;
}
vec2 arcos(vec2 p, float r) {
vec2 suma = vec2(0.0);
float superficie = sqrt(max(0.0, 1.0 - r * r));
for (int i = 0; i < ${REGIONES.length}; i++) {
if (uRegion[i].w < 0.004) continue;
vec3 c = uRegion[i].xyz * uOrientacion;
vec3 t = uArco[i].xyz * uOrientacion;
float h = uArco[i].w;
vec2 a = 1.15 * h * c.xy;
vec2 b = 0.62 * h * t.xy;
vec2 q = p - 0.985 * c.xy;
float det = b.x * a.y - b.y * a.x;
float canto = smoothstep(0.10, 0.34, abs(det) / (0.713 * h * h));
det = det < 0.0 ? min(det, -0.00002) : max(det, 0.00002);
vec2 gx = vec2(a.y, -a.x) / det;
vec2 gy = vec2(-b.y, b.x) / det;
vec2 e = vec2(dot(q, gx), dot(q, gy));
float rho = length(e);
float z = c.z + h * (0.62 * e.x * t.z + 1.15 * e.y * c.z);
if (e.y > -0.05 && rho < 1.6 && rho > 0.05) {
float pendiente = max(length(e.x * gx + e.y * gy) / rho, 0.001);
float ancho = 0.006 + 0.022 * h;
float nudo = ruido(vec3(e * 3.2 + vec2(0.0, -0.5 * uTiempo), float(i) * 7.1));
float hebra = ruido(vec3(e * 9.0 + vec2(0.0, -1.1 * uTiempo), float(i) * 3.7));
float ondas = (0.12 + 0.3 * clamp(e.y, 0.0, 1.0)) * (nudo - 0.5) + 0.09 * (hebra - 0.5);
float brillo = 0.0;
for (int k = 0; k < 4; k++) {
float d = (rho - 1.0 + 0.15 * float(k) + ondas * (1.0 + 0.35 * float(k))) / pendiente / ancho;
brillo += exp(-d * d) * (0.85 - 0.16 * float(k));
}
float aporte = canto * uRegion[i].w * brillo * smoothstep(0.15, 0.75, 0.6 * nudo + 0.4 * hebra) * 1.5 * smoothstep(-0.05, 0.12, e.y)
* (1.0 - 0.45 * clamp(e.y, 0.0, 1.0));
suma += z > superficie ? vec2(aporte, 0.0) : vec2(0.0, aporte);
}
}
return suma * uActiva.y;
}
vec4 activa(vec2 p, float r, float disco) {
vec2 arco = uActiva.y > 0.0 ? arcos(p, r) : vec2(0.0);
vec3 dentro = vec3(0.0);
vec3 fuera = vec3(0.0);
if (disco > 0.0) {
float mu = sqrt(max(0.0, 1.0 - r * r));
vec3 n = uOrientacion * vec3(p, mu);
vec3 lento = vec3(0.0, 0.02, 0.013) * uTiempo;
vec3 q = n * uActiva.z;
vec3 giro = vec3(ruido(q * 0.45 + lento), ruido(q * 0.45 + 31.7 - lento), ruido(q * 0.45 + 67.1)) - 0.5;
float moteado = fbm(q + 2.4 * giro + 2.0 * lento);
float grande = ruido(n * 2.3 + vec3(5.1, 17.3, 9.7));
float region = cercania(n, 38.0);
float nucleo = cercania(n, 260.0);
float i = 0.50 + (0.25 + 0.95 * uActiva.y) * (moteado - 0.47) + 0.22 * (grande - 0.5);
float cresta = 1.0 - abs(2.0 * fbm(q * 0.8 + 3.0 * giro + 41.0) - 1.0);
i += uActiva.y * smoothstep(0.80, 1.0, cresta) * (0.22 + 0.9 * region);
float f = abs(ruido(n * vec3(2.6, 4.4, 2.6) + 1.3 * giro + 83.0) - 0.5);
i *= 1.0 - 0.45 * uActiva.y * (1.0 - smoothstep(0.0, 0.075, f)) * smoothstep(0.45, 0.65, grande) * (1.0 - min(1.0, region));
i += region * (0.05 + 0.85 * moteado) + nucleo * (0.1 + 1.2 * moteado);
i += 0.5 * (1.0 - mu) * (1.0 - mu) * (1.0 - mu);
dentro = srgb(paleta(max(0.04, i) + 0.9 * arco.x));
}
if (disco < 1.0) {
float d = max(0.0, r - 1.0);
float i = 1.1 * exterior(p, r) + 0.42 * exp(-34.0 * d);
if (uActiva.y > 0.0) {
vec3 n = uOrientacion * vec3(p / r, 0.0);
float region = cercania(n, 22.0);
float alto = 0.03 + 0.07 * ruido(n * 5.0 + 19.0) + 0.11 * region;
float llama = fbm(n * 10.0 + vec3(13.0 * d - 0.28 * uTiempo));
i += uActiva.y * smoothstep(0.36, 0.72, llama) * exp(-d / alto) * (0.55 + 0.5 * region);
}
i += 0.95 * (arco.x + arco.y) * (1.0 - smoothstep(uBorde - 0.62, 0.985 * uBorde, r));
float trama = (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
fuera = srgb(paleta(i));
fuera = max(fuera + trama * step(0.004, fuera), 0.0);
}
vec3 luz = mix(fuera, dentro, disco);
return vec4(luz, max(disco, max(luz.r, max(luz.g, luz.b))));
}
void main() {
vec2 p = (gl_FragCoord.xy - uCentro) / uRadio;
float r = length(p);
if (r >= uBorde) {
gl_FragColor = vec4(0.0);
return;
}
float pixel = 1.0 / uRadio;
float disco = 1.0 - smoothstep(1.0 - 0.6 * pixel, 1.0 + 0.6 * pixel, r);
if (uActiva.x > 0.0) {
gl_FragColor = activa(p, r, disco);
return;
}
vec3 luz = vec3(0.0);
float alfa = disco;
vec2 arco = uExterior.x * uActiva.y > 0.0 ? arcos(p, r) : vec2(0.0);
vec3 plasma = mix(uColorCentro, vec3(1.0, 0.22, 0.13), 0.7);
if (disco < 1.0) {
float trama = (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
float limbo = 0.912 * exp(logLuz(coordenadaTabla(uLogTeff + 0.25 * log(0.5))) - uLuzCentro) + 0.11;
float resplandor = exterior(p, r) + uExterior.x * (0.34 * exp(-22.0 * max(0.0, r - 1.0)) + 0.07 * exp(-5.0 * max(0.0, r - 1.0)))
* (1.0 - smoothstep(0.66 * uBorde, 0.985 * uBorde, r));
vec3 fuera = srgb(pow(uColorCentro, vec3(1.7)) * limbo * (1.0 - exp(-resplandor / limbo)) + plasma * (1.0 - exp(-1.3 * (arco.x + arco.y))));
fuera = max(fuera + trama * step(0.004, fuera), 0.0) * (1.0 - disco);
luz = fuera;
alfa += max(fuera.r, max(fuera.g, fuera.b));
}
if (disco > 0.0) {
float mu = sqrt(max(0.0, 1.0 - r * r));
float fluctuacion = 0.0;
vec3 normal = vec3(p, mu);
float gas = 0.0;
if (uExterior.x * uContraste > 0.0) {
vec3 q = uOrientacion * normal;
vec3 deriva = vec3(0.0, 0.05, 0.035) * uTiempo;
vec3 giro = vec3(ruido(q * 9.0 + deriva), ruido(q * 9.0 + 31.7 - deriva), ruido(q * 9.0 + 67.1 + deriva)) - 0.5;
float grandes = granulo(q * 8.0 + 1.5 * giro + 37.4);
float hebras = fbm(q * 21.0 + 2.2 * giro - 2.0 * deriva) - 0.5;
float masas = ruido(q * 2.4 + 0.3 * deriva + 11.0) - 0.5;
gas = (uContraste / ${CONTRASTE_GRANULOS}) * (0.040 * grandes + 0.17 * hebras + 0.05 * masas);
}
if (uContraste > 0.0 && mu > 0.12) {
vec3 girada = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * (uOrientacion * normal);
vec3 punto = girada * (0.5 * uCeldas) + vec3(16.17, 53.83, 91.19);
fluctuacion = uContraste * smoothstep(0.12, 0.48, mu) * granulo(punto);
}
fluctuacion = clamp(fluctuacion + gas, -0.2, 0.16);
float logT = uLogTeff + 0.25 * log(0.75 * (mu + 2.0 / 3.0)) + log(1.0 + fluctuacion);
float u = coordenadaTabla(logT);
float brillo = (uExterior.x > 0.0 ? 0.74 : 0.76) * exp(logLuz(u) - uLuzCentro);
float tono = uExterior.x > 0.0 ? coordenadaTabla(logT + 1.1 * log(1.0 + fluctuacion) - 0.10 * (1.0 - mu)) : u;
vec3 color = texture2D(uPlanck, vec2(tono, 0.25)).rgb;
if (uExterior.x > 0.0) color = mix(pow(color, vec3(1.45)), vec3(1.0), mix(0.8, 0.42, min(1.0, uContraste / ${CONTRASTE_GRANULOS})) * smoothstep(0.55, 1.25, brillo) * mu);
brillo = brillo * (1.0 + 0.2 * uExterior.x) + uExterior.x * (0.11 * exp(-9.0 * max(0.0, 1.0 - r)) + 0.16 * exp(-30.0 * max(0.0, 1.0 - r)));
float exceso = max(brillo - 0.8, 0.0);
brillo = min(brillo, 0.8) + 0.2 * exceso / (0.2 + exceso);
luz += srgb(min(color * brillo + 0.12 * arco.x * plasma, 1.0)) * disco;
}
gl_FragColor = vec4(luz, alfa);
}
`;
return module.exports;
})({ exports: {} }, pedir);

piezas['./estrella.js'] = (function (module, require) {
'use strict';
const contexto = require('./lienzo.js');
const { lanzar, esperar, enlazado } = require('./programas.js');
const { crearControl, diametro, idDe, vigilarPreparacion, vigilante } = require('./control.js');
const {
positivo, completar, granulos, atmosfera, colorTemperatura, tablaPlanck,
MUESTRAS, LOG_T_MIN, RANGO_LOG_T, FACTOR_T_CENTRO
} = require('./fisica.js');
const { suave } = require('./puntos.js');
const CONTRASTE_GRANULOS = 0.035;
const CELDA_MIN_PX = 7;
const BORDE_INMERSIVO = 2.3;
const PIXELES_MAX = 2.4e6;
const LADO_CAPTURA = 900;   // lado mínimo, en píxeles, con el que se calculan las celdas de una captura
const TAU = 2 * Math.PI;
const VISTAS = ['activa', 'natural', 'disco'];
const REGIONES = [
[1.30, 0.42, 0.5, 21, 0.36], [-1.42, -0.30, -0.4, 25, 0.30], [-0.45, 0.30, 0.9, 19, 0.70],
[0.40, -0.36, 0.3, 0, 0.5], [2.60, 0.25, -0.7, 23, 0.75], [-2.45, 0.38, 0.6, 20, 0.1],
[1.95, -0.55, 0.9, 27, 0.05], [-1.80, 0.75, -0.3, 24, 0.55]
];
const ERUPCIONES = [
{ nombre: 'pequeña', frecuencia: 0.54, altura: 0.14, duracion: 4.5, fuerza: 1.5 },
{ nombre: 'mediana', frecuencia: 0.27, altura: 0.28, duracion: 7, fuerza: 1.7 },
{ nombre: 'grande', frecuencia: 0.13, altura: 0.48, duracion: 10, fuerza: 1.9 },
{ nombre: 'enorme', frecuencia: 0.06, altura: 0.74, duracion: 14, fuerza: 2.1 }
];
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
entrada.esperas = 1;
programas.set(gl, entrada);
entrada.dejarDeVigilar = vigilarPreparacion(canvas, () => programas.delete(gl));
const vigente = () => programas.get(gl) === entrada;
entrada.tarea = esperar(gl, [entrada.programa], vigente, () => entrada.listo).then(estado => {
entrada.esperas = 0;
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
function actualizarEstrella(diferente) {
logTeff = Math.log(estrella.teff_k);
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
if (activa && vistaActual !== 'activa' && activa.tamano > 1) altura *= ERUPCIONES[1].altura / ERUPCIONES[activa.tamano].altura;
} else if (vistaActual !== 'activa') {
fuerza = 0;
}
regiones.set([cb * sl, sb, cb * cl, fuerza], 4 * i);
const [e, n] = [Math.cos(giro), Math.sin(giro)];
arcos.set([e * cl - n * sb * sl, n * cb, -e * sl - n * sb * cl, altura], 4 * i);
});
}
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
return module.exports;
})({ exports: {} }, pedir);

piezas['./limites.js'] = (function (module, require) {
'use strict';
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
function admite(clave, valor) {
const l = LIMITES.get(clave);
return !l || !valor || (valor >= l.minimo && valor <= l.maximo && Math.abs(valor) >= l.menor);
}
module.exports = { LIMITES, admite };
return module.exports;
})({ exports: {} }, pedir);

piezas['./aspectos.js'] = (function (module, require) {
'use strict';
const { positivo, T_SOL, INERCIA, lobulo, dibujables, orbita, acercamiento, contacto, achatamiento } = require('./fisica.js');
const { admite } = require('./limites.js');
const { acotar, mezclar } = require('./puntos.js');
const LED = 3.2e4;            // L☉ por M☉: luminosidad de Eddington
function azar(id, n) {
let h = 2166136261 ^ n;
for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
h = Math.imul(h ^ (h >>> 15), 2246822507);
return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const IDENTIFICADOR = /^(?:id|.*_id|gaia.*|hip|hd|tic|tyc|tmass|kic|designacion|id_.*)$/i;
const UNIDAD = /_(?:k|msol|mjup|rsol|rjup|lsol|s|d|anios|kms|km|cm|g|cgs|ua|pc|kpc|ma|gr|mtierra|rtierra|mas|uas|arcmin|hz|erg|erg_s|pct)$/i;
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const ENTERO_LARGO = /^[+-]?\d{16,}$/;
const NADA = { impreciso: false, fuera: [] }, notas = new WeakMap();
const notasDe = o => notas.get(o) || NADA;
function anotar(o, { impreciso, fuera }) {
if (impreciso || fuera.length) notas.set(o, { impreciso, fuera });
else notas.delete(o);
return o;
}
const fueraDeRango = (clave, valor) => (typeof valor === 'number' || typeof valor === 'bigint' || (typeof valor === 'string' && DECIMAL.test(valor.trim())))
&& Number.isFinite(Number(valor)) && !admite(clave, Number(valor));
function normalizar(objeto) {
const o = objeto && typeof objeto === 'object' ? objeto : {};
let idImpreciso = notasDe(o).impreciso;
function idEnTexto(valor) {
if (typeof valor === 'string') return valor.trim() ? valor : undefined;
if (typeof valor === 'bigint') return String(valor);
if (!Number.isFinite(valor)) return undefined;
if (Number.isInteger(valor) && !Number.isSafeInteger(valor)) idImpreciso = true;
return String(valor);
}
const entradas = [];
const datos = o.datos && typeof o.datos === 'object' ? o.datos : {};
const fuera = new Set(notasDe(o).fuera);
for (const [clave, valor] of Object.entries(datos)) {
if (fueraDeRango(clave, valor)) {
fuera.add(clave);
continue;
}
if (IDENTIFICADOR.test(clave)) {
const id = idEnTexto(valor);
if (id !== undefined) entradas.push([clave, id]);
} else if (typeof valor === 'bigint') {
if (!UNIDAD.test(clave)) entradas.push([clave, String(valor)]);
else if (Number.isFinite(Number(valor))) entradas.push([clave, Number(valor)]);
} else if (Number.isFinite(valor)) {
entradas.push([clave, valor]);
} else if (typeof valor === 'string') {
const texto = valor.trim();
if (!texto) continue;
if (clave === 'clase') {
entradas.push([clave, valor]);
} else if (DECIMAL.test(texto)) {
const numero = Number(texto);
if (!UNIDAD.test(clave) && ENTERO_LARGO.test(texto) &&
(!Number.isFinite(numero) || BigInt(numero) !== BigInt(texto))) {
entradas.push([clave, valor]);
} else if (Number.isFinite(numero)) {
entradas.push([clave, numero]);
}
}
}
}
const r = { ...o, datos: Object.fromEntries(entradas), fuentes: o.fuentes || {} };
if (Object.hasOwn(o, 'id')) {
const id = idEnTexto(o.id);
if (id === undefined) delete r.id;
else r.id = id;
}
if (typeof o.aspecto === 'string') {
try { r.aspecto = JSON.parse(o.aspecto); } catch { delete r.aspecto; }
}
return anotar(r, { impreciso: idImpreciso, fuera: [...fuera] });
}
function fundir(o, cambios) {
const nuevos = normalizar({ datos: cambios }), datos = { ...o.datos, ...nuevos.datos };
const [antes, ahora] = [notasDe(o), notasDe(nuevos)];
for (const [k, v] of Object.entries(cambios)) if (v === null || ahora.fuera.includes(k)) delete datos[k];
const siguen = antes.fuera.filter(k => !Object.hasOwn(datos, k) && cambios[k] !== null && !ahora.fuera.includes(k));
return anotar({ ...o, datos }, { impreciso: antes.impreciso || ahora.impreciso, fuera: [...siguen, ...ahora.fuera] });
}
function intermedio(a, b, t) {
const datos = { ...b.datos };
for (const [k, v] of Object.entries(datos)) {
const u = a.datos[k];
if (typeof v !== 'number' || typeof u !== 'number' || u === v) continue;
datos[k] = u > 0 && v > 0 && k !== 'logg_cgs' ? u * (v / u) ** t : u + (v - u) * t;
}
if (positivo(a.datos.periodo_orbital_d) !== positivo(datos.periodo_orbital_d)) {
const [una, otra] = [orbita(a.datos), orbita(b.datos)];
if (una && otra) {
delete datos.periodo_orbital_d;
datos.separacion_rsol = una.separacion_rsol * (otra.separacion_rsol / una.separacion_rsol) ** t;
}
}
return { ...b, datos };
}
const ORBITA = [['masa_msol'], ['masa2_msol'], ['periodo_orbital_d', 'separacion_rsol']];
const REQUISITOS = {
pulsar: [['periodo_s', 'frecuencia_hz']], magnetar: [['periodo_s', 'frecuencia_hz']],
agujero: [['masa_msol']], cuasar: [['masa_msol']], enana: [['teff_k']], marron: [['teff_k', 'teff_min_k']],
joven: [['disco_ua']], pulsante: [['periodo_pulso_d']], doble: ORBITA,
nova: [], supernova: [], extrema: [], planetaria: [], fusion: []
};
const SUBTIPOS = {
doble: ['separada', 'transferencia', 'contacto'], nova: ['transferencia', 'capa'],
supernova: ['explosion', 'anillos', 'resto'], extrema: ['achatada', 'capa', 'lobulos', 'espiral'],
planetaria: ['anillo', 'lobulos'], agujero: ['activo', 'inactivo'],
fusion: ['agujeros', 'neutrones', 'estrellas', 'estallido']
};
function faltan(o) {
const grupos = o && Object.hasOwn(REQUISITOS, o.tipo) ? REQUISITOS[o.tipo] : null;
if (!grupos) return ['tipo'];
const d = o.datos || {};
const sin = lista => lista.filter(g => !g.some(k => positivo(d[k]))).map(g => g[0]);
const falta = sin(grupos);
if (o.tipo === 'fusion' && subtipo(o) === 'agujeros') for (const k of ['masa_msol', 'masa2_msol']) if (!positivo(d[k])) falta.push(k);
const pareja = o.tipo === 'doble' || (o.aspecto && o.aspecto.motor === 'binaria') || (o.tipo === 'nova' && subtipo(o) === 'transferencia');
if (pareja && o.tipo !== 'doble') falta.push(...sin(ORBITA));
if (pareja && !falta.length && !orbita(d)) falta.push('periodo_orbital_d');
return falta;
}
const LLENA = 0.95;
const giroRapido = d => achatamiento(d.masa_msol, d.radio_rsol, d.velocidad_giro_kms) || 0;
function subtipo(o) {
const d = o.datos || {}, validos = SUBTIPOS[o.tipo];
if (!validos) return null;
if (validos.includes(o.subtipo)) return o.subtipo;
switch (o.tipo) {
case 'doble': {
const r = orbita(d) || {}, llena1 = r.llenado > LLENA, llena2 = r.llenado2 > LLENA;
return llena1 && llena2 ? 'contacto' : llena1 || llena2 ? 'transferencia' : 'separada';
}
case 'nova': return orbita(d) ? 'transferencia' : 'capa';
case 'supernova': return positivo(d.anillo_cm) ? 'anillos' : positivo(d.radio_previo_rsol) || positivo(d.pico_erg_s) ? 'explosion' : 'resto';
case 'extrema': return d.achatamiento > 1 || giroRapido(d) > 1 ? 'achatada' : 'capa';
case 'planetaria': return 'anillo';
case 'agujero': return ['luminosidad_lsol', 'pico_erg_s', 'anillo_uas', 'espin_min'].some(k => positivo(d[k])) ? 'activo' : 'inactivo';
default: // fusion
if (positivo(d.masa_final_msol)) return 'agujeros';
if (positivo(d.energia_min_erg)) return 'estallido';
if (positivo(d.masa_total_msol) ? d.masa_total_msol < 4 : positivo(d.masa_msol) && positivo(d.masa2_msol) && d.masa_msol < 3 && d.masa2_msol < 3 && positivo(d.velocidad_kms) && d.velocidad_kms > 20000) return 'neutrones';
return d.masa_msol > 5 && d.masa2_msol > 5 && positivo(d.corrimiento) ? 'agujeros' : 'estrellas';
}
}
const MARRONES = [[250, [0.40, 0.30, 0.42]], [700, [0.62, 0.28, 0.34]], [1300, [1, 0.42, 0.16]], [2400, [1, 0.56, 0.26]]];
function marron(t) {
let i = 1;
while (i < MARRONES.length - 1 && t > MARRONES[i][0]) i++;
const [[t0, a], [t1, b]] = [MARRONES[i - 1], MARRONES[i]];
return mezclar(a, b, acotar((t - t0) / (t1 - t0), 0, 1));
}
function radiosPulso(d) {
if (!d || !positivo(d.radio_max_rsol) || !positivo(d.radio_min_rsol)) return null;
return d.radio_min_rsol <= d.radio_max_rsol
? [d.radio_min_rsol, d.radio_max_rsol]
: [d.radio_max_rsol, d.radio_min_rsol];
}
const FABRICAS = {
enana(o, d, di) {
const campo = Math.max(d.campo_g || 0, d.campo_max_g || 0);
const lineas = campo > 1e5 ? acotar((Math.log10(campo) - 5) / 3.6, 0.15, 1.2) : 0;
const r = { a: [0.7, 0.8, 1], b: [0.3, 0.5, 1], rugosidad: d.teff_k < 12000 ? 0.18 : 0.12, lineas, eje: lineas ? 0.2 + 0.6 * azar(o.id, 1) : 0.1, distancia: lineas ? 8.5 : 5.4, alto: 0.18 };
if (lineas) di('campo-inclinado');
if (positivo(d.planeta_radios)) Object.assign(r, { b: [0.62, 0.36, 0.2], planeta: 20, orbita: 14, inicio: 1.6, distancia: 60, alto: 0.366 });
return r;
},
pulsar(o, d, di) {
const p = positivo(d.periodo_s) ? d.periodo_s : 1 / d.frecuencia_hz;
const pp = positivo(d.periodo_derivada) ? d.periodo_derivada : d.frecuencia_derivada < 0 ? -d.frecuencia_derivada * p * p : 0;
const potencia = pp ? 4 * INERCIA * Math.PI ** 2 * pp / p ** 3 : 0;
const nebulosa = potencia > 1e36 ? acotar(0.1 + 0.3 * (Math.log10(potencia) - 36), 0, 1) : 0;
const joven = acotar((Math.log10(potencia || 1e31) - 31) / 7, 0, 1);
di('haces');
if (!pp) di('sin-frenado');
return { a: mezclar([1, 0.86, 0.66], [0.62, 0.82, 1], joven), b: mezclar([0.95, 0.5, 0.25], [0.2, 0.42, 1], joven), haces: 0.95, lineas: 0.8 - 0.45 * nebulosa, nebulosa, eje: 0.35 + 0.6 * azar(o.id, 1) };
},
magnetar(o, d, di) {
const fuerte = positivo(d.campo_g) ? acotar((Math.log10(d.campo_g) - 13.5) / 2, 0, 1) : 0.5;
const t = azar(o.id, 2);
di('magnetar');
return { a: mezclar([1, 0.5, 0.72], [0.5, 0.95, 0.9], t), b: mezclar([0.55, 0.16, 0.95], [0.12, 0.4, 0.95], t), haces: 0.25, lineas: 1.2 + 0.35 * fuerte, grietas: 1 + 0.6 * fuerte, torsion: 0.5 + 0.6 * fuerte, rafagas: 10 - 3 * fuerte, eje: 0.4 + 0.4 * azar(o.id, 1) };
},
agujero(o, d, di) {
const estelar = d.masa_msol < 1000;
if (subtipo(o) === 'inactivo') {
di('sin-disco');
return { a: [1, 0.86, 0.66], b: [1, 0.7, 0.4], companera: positivo(d.periodo_orbital_d) ? 0.05 : 0, distancia: 15, alto: 0.06 };
}
const tasa = positivo(d.luminosidad_lsol) ? acotar((Math.log10(d.luminosidad_lsol / (LED * d.masa_msol)) + 4) / 4, 0, 1) : 0.4;
di('disco');
return { a: estelar ? [0.75, 0.87, 1] : [1, 0.76, 0.42], b: estelar ? [0.35, 0.5, 1] : [1, 0.3, 0.06], disco: [3, 8 + 2 * tasa, 2.2 + 2 * tasa, 0.4 + 0.5 * tasa], resplandor: 0.4 + 0.4 * tasa, distancia: 17, alto: 0.2 + 0.35 * azar(o.id, 1) };
},
cuasar(o, d, di) {
const tasa = positivo(d.luminosidad_lsol) ? acotar((Math.log10(d.luminosidad_lsol / (LED * d.masa_msol)) + 2) / 2, 0, 1) : 0.8;
di('cuasar');
return { a: [1, 0.87, 0.7], b: [1, 0.4, 0.16], disco: [3, 13, 4 + 2.5 * tasa, 0.9], viento: 0.4, resplandor: 0.8 + 0.6 * tasa, distancia: 25, alto: 0.2 + 0.25 * azar(o.id, 1) };
},
supernova(o, d, di) {
const s = subtipo(o);
di('gas');
if (s === 'explosion') return { modo: 2, a: [1, 0.5, 0.14], b: [0.85, 0.1, 0.05], c: [1, 0.86, 0.62], ciclo: 16, inicio: 6.5, distancia: 4.1, alto: 0.2 };
if (s === 'anillos') return { modo: 1, a: [1, 0.72, 0.5], b: [1, 0.3, 0.26], c: [0.5, 0.3, 1], punto: 0, distancia: 7.2, alto: 0.72 };
const v = d.velocidad_kms || d.velocidad_max_kms || 2500, rapida = acotar((v - 1000) / 4000, 0, 1), t = azar(o.id, 1);
return /^Ia/.test(d.clase || '')
? { modo: 0, a: [1, 0.22, 0.1], b: [1, 0.8, 0.3], c: [0.2, 0.45, 1], forma: [8, 0.6 + 1.8 * rapida, 0, 0], gas: [0.7, 5.5 + 2 * t, 8, 0.3], distancia: 2.9, alto: 0.2 }
: { modo: 0, a: [1, 0.40, 0.16], b: [0.66, 0.86, 0.72], c: [0.22, 0.42, 1], forma: [34, 0.4 + 1.2 * rapida, 0, 0], gas: [0.70 + 0.06 * t, 8 + 2 * t, 9, 0.6], distancia: 2.9, alto: 0.2 };
},
marron(o, d, di) {
const t = d.teff_k || (positivo(d.teff_max_k) ? (d.teff_min_k + d.teff_max_k) / 2 : d.teff_min_k), a = marron(t);
di('nubes');
return { motor: 'cuerpo', modo: 0, a, b: a.map((c, i) => c * [0.4, 0.3, 0.5][i]), c: a, forma: [1.03, 10 + 12 * azar(o.id, 1), acotar(0.35 + 0.0007 * t, 0.5, 1.4), acotar(t / 13000, 0.03, 0.15)], distancia: 5.4, alto: 0.18 };
},
pulsante(o, d, di) {
const par = radiosPulso(d);
const radio = (par ? par[1] : d.radio_max_rsol) || d.radio_rsol || 0, gigante = radio ? acotar((Math.log10(radio) - 1.7) / 0.8, 0, 1) : 0.3;
const min = positivo(d.teff_min_k), max = positivo(d.teff_max_k);
const t = d.teff_k || (min === max ? 0 : max ? d.teff_max_k / 1.06 : d.teff_min_k / 0.88);
if (!t && !min && !max) di('sin-temperatura');
if (!par) di('pulso');
return { motor: 'cuerpo', modo: 1, a: [1, 0.88, 0.62], b: [1, 0.6, 0.28], c: [1, 0.9, 0.7], teffA: t * 1.06, teffB: t * 0.88, forma: [1, 6.5 - 4.3 * gigante, 0.8 + 0.45 * gigante, 0.5 - 0.08 * gigante], pulso: 0.06, brillo: 0.22 + 0.2 * gigante, vuelta: acotar(8 * (d.periodo_pulso_d / 10) ** 0.2, 3, 20), distancia: 6.2, alto: 0.15 };
},
extrema(o, d, di) {
const s = subtipo(o), t = d.teff_k || 0;
if (s === 'achatada') {
const razon = d.achatamiento > 1 ? d.achatamiento : giroRapido(d);
di(razon === d.achatamiento ? null : razon ? 'achatamiento-calculado' : 'achatamiento');
if (!t) di('sin-temperatura');
return { motor: 'cuerpo', modo: 2, a: [0.72, 0.84, 1], b: [0.60, 0.72, 1], c: [0.62, 0.30, 0.42], forma: [acotar(razon || 1.2, 1, 1.5), 0, 0, 0.5], distancia: 6.6, alto: 0.22 };
}
di('nube');
if (s === 'lobulos') return { motor: 'gas', modo: 2, a: [1, 0.78, 0.52], b: [0.62, 0.22, 0.14], c: [0.95, 0.72, 0.75], forma: [0, 0, 0, 0], gas: [5.5, 2.4, 3.4, 0], punto: 2, distancia: 4.1, alto: 0.42 };
if (s === 'espiral') return { motor: 'gas', modo: 4, a: [1, 0.78, 0.42], b: [0.88, 0.22, 0.06], c: [1, 0.92, 0.82], forma: [4.2, 0, 0, 0], gas: [0, 0, 3.4, 0], punto: 1.2, distancia: 4.4, alto: 1.1 };
return { motor: 'gas', modo: 3, a: [1, 0.52, 0.24], b: [0.55, 0.12, 0.16], c: [0.86, 0.92, 1], forma: [0.3 + 0.15 * azar(o.id, 1), 0.1, 5, 2], gas: [8 + 5 * azar(o.id, 2), 4.5, 1, 0], punto: 1.6, distancia: 4, alto: 0.2 };
},
nova(o, d, di) {
if (subtipo(o) === 'transferencia') return { ...dos(o, d, di), nova: true, inicio: 2 };
di('nube');
return { motor: 'gas', modo: 3, a: [1, 0.45, 0.35], b: [0.75, 0.16, 0.14], c: [1, 0.86, 0.66], forma: [0.72, 0.085, 9, 0.9], gas: [6.5 + 2 * azar(o.id, 1), 6, 1, 0], punto: 0.8, distancia: 4, alto: 0.2 };
},
doble: dos,
planetaria(o, d, di) {
di('nebulosa');
if (subtipo(o) === 'lobulos') return { motor: 'gas', modo: 2, a: [1, 0.80, 0.52], b: [0.95, 0.25, 0.16], c: [0.6, 0.75, 1], forma: [1, 0, 0, 0], gas: [5, 2.6, 2.2, 0], punto: 0.4, distancia: 4.2, alto: 0.2 };
const t = d.teff_k || d.teff_minima_k || 60000, calor = acotar((t - 40000) / 80000, 0, 1);
return { motor: 'gas', modo: 1, a: mezclar([1, 0.5, 0.25], [0.5, 0.86, 0.42], calor), b: [1, 0.26, 0.13], c: mezclar([0.5, 0.35, 0.3], [0.06, 0.38, 0.78], calor), forma: [0.75 + 0.35 * azar(o.id, 1), 0.9, 1, 0], gas: [5 + 2 * azar(o.id, 2), 3.4, 0.8, 0.2], punto: 0.5, distancia: 4.4, alto: 1.1 };
},
joven(o, d, di) {
di('anillos');
const r = 0.2 + 0.15 * azar(o.id, 1);
return { motor: 'gas', modo: 0, a: [1, 0.63, 0.26], b: [0.78, 0.2, 0.05], c: [1, 0.84, 0.6], forma: [0.5, 0.02, 0.5, 0.04], gas: [0, 0, 4.8, 0], huecos: [0, r, r + 0.35, 0], punto: 0.9, distancia: 4, alto: 0.6 + 0.5 * azar(o.id, 2) };
},
fusion(o, d, di) {
const s = subtipo(o);
if (s === 'agujeros') {
di('onda');
if (!positivo(d.masa_final_msol)) di('masa-final');
const total = (d.masa_msol + d.masa2_msol) * (1 + (d.corrimiento || 0));
return { motor: 'fusion', modo: 1, a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], horizonte: 0.18, separacion: 1.35, vueltas: acotar(Math.round(5 * (71 / total) ** 0.4), 3, 8), onda: {}, inicio: 2, distancia: 5, alto: 0.35 };
}
di('fusion');
if (s === 'neutrones') return { motor: 'fusion', modo: 0, a: [0.75, 0.86, 1], b: [0.95, 0.17, 0.07], c: [0.35, 0.60, 1], radios: [0.11, 0.10], separacion: 0.95, vueltas: 7, forma: [2.6, 0.9, 1.05, 1], gas: [1, 0.8, 0.5, 0.05], onda: { tono: 1, real: true }, inicio: 2, distancia: 5, alto: 0.4 };
if (s === 'estallido') return { motor: 'fusion', modo: 3, a: [0.70, 0.82, 1], b: [1, 0.48, 0.2], c: [0.5, 0.65, 1], radios: [0.42, 0], separacion: 0, vueltas: 0, forma: [2.2, 0.5, 1.1, 0.55], gas: [0.6, 0.6, 2.4, 0.055], inicio: 5, distancia: 5.6, alto: 0.25 };
const q = positivo(d.masa_msol) && positivo(d.masa2_msol) ? Math.cbrt(Math.min(d.masa_msol, d.masa2_msol) / Math.max(d.masa_msol, d.masa2_msol)) : 0.55;
return { motor: 'fusion', modo: 2, a: [1, 0.66, 0.30], b: [0.95, 0.22, 0.06], c: [1, 0.5, 0.2], radios: [0.40, 0.40 * q], separacion: 0.72, vueltas: 4, forma: [1.7, 0.4, 1.15, 1.1], gas: [0.3, 2.4, 0, 0.1], inicio: 2, distancia: 5, alto: 0.4 };
}
};
function dos(o, d, di) {
const s = subtipo(o), orb = orbita(d), unidad = orb.separacion_rsol;
const color = m => acotar(T_SOL * m ** 0.54, 2600, 45000), tamano = m => m ** 0.8;
const invertida = s === 'transferencia' && orb.llenado > LLENA && !(orb.llenado2 > LLENA);
const orden = ([a, b]) => invertida ? [b, a] : [a, b];
const M = orden([d.masa_msol, d.masa2_msol]), R = orden([d.radio_rsol, d.radio2_rsol]).map(r => positivo(r) ? Math.min(1, r / unidad) : 0);
const T = orden([d.teff_k, d.teff2_k]), [llena] = orden([orb.llenado2 || 0, orb.llenado || 0]);
const comun = { motor: 'binaria', a: [1, 0.9, 0.75], b: [1, 0.9, 0.75], c: [1, 0.5, 0.25], invertida, distancia: 3.7, alto: 0.35,
vuelta: acotar(14 * (orb.periodo_orbital_d / 3) ** 0.2, 5, 40) };
const refleja = (t, t2, r, r2) => acotar(0.6 * (t / t2) ** 4 * (r / (1 - Math.min(0.6, r2))) ** 2, 0, 0.9);
di('mareas');
if (s === 'transferencia') {
const [m1, m2] = dibujables(...M), radio2 = lobulo(m1, m2);
const abre = llena > LLENA ? acotar((llena - LLENA) / 0.04, 0, 1) : 1;
const compacta = R[0] < 0.01;
if (!R[0]) di('compacta-supuesta');
else if (compacta) di('compacta-ampliada');
if (!T[1]) di('companera-sin-temperatura');
if (!compacta && !T[0]) di('temperatura-por-masa');
const teffB = compacta ? T[0] : T[0] || color(M[0]), radio = compacta ? 0.01 : R[0];
const disco = acotar((acercamiento(...M) / radio - 1) / 0.25, 0, 1);
return { ...comun, modo: 1, a: [1, 0.52, 0.22], b: [0.68, 0.82, 1], teffA: T[1], teffB, rugosidad: 0.8, radio, radio2: radio2 * (LLENA + (1.01 - LLENA) * abre),
disco: disco ? 0.8 * lobulo(m2, m1) : 0, brilloDisco: disco * abre, resplandor: compacta ? 0.7 : 0.4, chorro: 0.8 * abre,
refleja: compacta || !T[1] ? 0.3 : refleja(teffB, T[1], radio, radio2), refleja2: 0 };
}
const teffA = T[1] || color(M[1]), teffB = T[0] || color(M[0]);
if (!T[0] || !T[1]) di('temperatura-por-masa');
const base = { ...comun, teffA, teffB, rugosidad: 0.4, resplandor: 0.35 };
if (s === 'contacto') {
const medidos = R[0] && R[1];
if (!medidos) di('contacto-supuesto');
return { ...base, modo: 0, lleno: medidos ? Math.min(0.9, contacto(...M, ...R)) : 0.3 };
}
di('separadas');
if (!R[0] || !R[1]) di('radio-por-masa');
const [r1, r2] = R.map((r, i) => r || Math.min(1, tamano(M[i]) / unidad));
if (Math.min(r1, r2) < 0.02) di('estrellas-ampliadas');
return { ...base, modo: 1, chorro: 0, radio: Math.max(r1, 0.02), radio2: Math.max(r2, 0.02), refleja: refleja(teffB, teffA, r1, r2), refleja2: refleja(teffA, teffB, r2, r1) };
}
const guardados = new WeakMap();
const VECTORES = { a: 3, b: 3, c: 3, radios: 2, forma: 4, gas: 4, huecos: 4 };
const formasDe = (o, motor) => !motor && (o.tipo === 'agujero' || o.tipo === 'cuasar') ? { ...VECTORES, disco: 4 } : VECTORES;
function vector(v, n) {
if (!(Array.isArray(v) || ArrayBuffer.isView(v)) || v.length !== n) return false;
for (let i = 0; i < n; i++) if (!Object.hasOwn(v, i) || !Number.isFinite(v[i])) return false;
return true;
}
const sirve = (v, base, n) => v !== null && v !== undefined && (n ? vector(v, n)
: typeof base === 'number' ? Number.isFinite(v) : true);
function de(o) {
if (!o || typeof o !== 'object') return null;
if (!guardados.has(o)) {
let r = null;
if (!faltan(o).length) {
const propio = o.aspecto && typeof o.aspecto === 'object' ? o.aspecto : null;
if (propio && propio.fijo) r = { ...propio, automatico: false, supuestos: [] };
else {
const supuestos = [];
const base = FABRICAS[o.tipo](o, o.datos, t => { if (t && !supuestos.includes(t)) supuestos.push(t); });
const formas = formasDe(o, propio?.motor ?? base.motor);
const ajustes = Object.fromEntries(Object.entries(propio || {}).filter(([k, v]) => sirve(v, base[k], Object.hasOwn(formas, k) && formas[k])));
r = { ...base, ...ajustes, automatico: true, supuestos };
}
}
guardados.set(o, r);
}
return guardados.get(o);
}
const api = { de, faltan, normalizar, notasDe, anotar, fundir, intermedio, subtipo, lobulo, radiosPulso, REQUISITOS, SUBTIPOS };
module.exports = api;
return module.exports;
})({ exports: {} }, pedir);

piezas['./glsl-compactos.js'] = (function (module, require) {
'use strict';
const AZAR = require('./azar.js');
const FILAMENTOS = `  float cresta(vec3 q) { return 1.0 - abs(2.0 * ruido(q) - 1.0); }
float filamentos(vec3 x, float escala, float finura) {
vec3 w = vec3(ruido(x * 2.3 + 3.0), ruido(x * 2.3 + 19.0), ruido(x * 2.3 + 41.0)) - 0.5;
vec3 q = (x + 0.45 * w) * escala + 30.0;
return pow(clamp(0.5 * cresta(q) + 0.32 * cresta(q.zxy * 2.1 + 7.0) + 0.22 * cresta(q.yzx * 4.6 + 3.0), 0.0, 1.0), finura);
}
`;
const COMUN = `
precision highp float;
uniform vec3 uMarco;      // centro y lado de la escena, en píxeles
uniform mat3 uCamara;
uniform float uDistancia;
uniform float uTiempo;
uniform vec3 uTinteA;
uniform vec3 uTinteB;
${AZAR}
float ruido(vec3 p) {
vec3 i = floor(p), f = fract(p);
f = f * f * (3.0 - 2.0 * f);
vec2 e = vec2(0.0, 1.0);
return mix(
mix(mix(azar(i).x, azar(i + e.yxx).x, f.x), mix(azar(i + e.xyx).x, azar(i + e.yyx).x, f.x), f.y),
mix(mix(azar(i + e.xxy).x, azar(i + e.yxy).x, f.x), mix(azar(i + e.xyy).x, azar(i + e.yyy).x, f.x), f.y), f.z);
}
float fbm(vec3 q) {
float s = 0.0, w = 0.53;
for (int i = 0; i < 4; i++) { s += w * ruido(q); q = q.yzx * 2.03 + vec3(11.3, 5.7, 23.9); w *= 0.5; }
return s;
}
float flujo(vec3 q, vec3 n, float avance) {
float s = 0.0;
for (int k = 0; k < 2; k++) {
float f = fract(uTiempo / 7.0 + 0.5 * float(k));
vec3 x = q - n * avance * f + 20.0 + 13.0 * float(k);
s += (1.0 - abs(2.0 * f - 1.0)) * (0.6 * ruido(x) + 0.28 * ruido(x.yzx * 2.1 + 5.0) + 0.12 * ruido(x.zxy * 4.3 + 9.0));
}
return s;
}
float dipolo(vec3 q, float r, float eje, float torsion) {
float capa = log(r * r * r / max(eje * eje, 0.0001));
float lat = q.y / r;
float hilo = 0.5 + 0.5 * cos(9.0 * (atan(q.z, q.x) + torsion * lat));
hilo *= hilo; hilo *= hilo; hilo *= hilo;
float c1 = (capa - 0.75) / 0.10, c2 = (capa - 1.28) / 0.085, c3 = (capa - 1.75) / 0.07;
float capas = exp(-c1 * c1) + 0.8 * exp(-c2 * c2) + 0.6 * exp(-c3 * c3);
return (0.05 + hilo) * capas * (0.7 + 0.5 * sin(5.0 * lat - 2.5 * uTiempo));
}
vec3 cielo(vec3 d) {
vec3 luz = vec3(0.0);
for (int k = 0; k < 2; k++) {
float escala = k == 0 ? 17.0 : 34.0;
vec3 q = d * escala + float(k) * 7.7;
vec3 celda = floor(q);
vec3 s = azar(celda + 3.0);
vec3 centro = 0.25 + 0.5 * azar(celda + 71.0);
float lejos = length(fract(q) - centro) / escala;
float nitidez = exp(-lejos * lejos * 190000.0) + 0.10 * exp(-lejos * lejos * 60000.0);
luz += step(0.80, s.x) * (0.3 + 2.2 * s.y * s.y * s.y) * nitidez * mix(vec3(1.0, 0.72, 0.5), vec3(0.65, 0.8, 1.0), s.z);
}
return luz;
}
float cubre(float mu, float pixel) { return smoothstep(0.0, 1.0, mu / sqrt(2.5 * pixel)); }
float pixelEn(float lejos) { return lejos / (1.05 * uMarco.z); }
vec3 salida(vec3 c) {
c = 1.0 - exp(-c);
c = pow(max(c, 1.0e-10), vec3(1.0 / 2.2)) * step(1.0e-10, c);
return c + (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
}
`;
const AGUJERO = COMUN + `
uniform vec4 uDisco;      // radio interior, exterior, brillo, opacidad
uniform vec3 uFlujos;     // chorro, viento, resplandor
uniform vec4 uCompanera;  // dirección y tamaño aparente
uniform float uLente;     // 1: la luz se curva; 0: esquema con rayos rectos
vec3 disco(vec3 q, float rq, float impacto, out float alfa) {
float omega = sqrt(0.5 / (rq * rq * rq));
float textura = 0.0;
for (int k = 0; k < 2; k++) {
float f = fract(uTiempo / 14.0 + 0.5 * float(k));
float b = omega * 14.0 * 1.6 * f;
vec2 w = vec2(q.x * cos(b) - q.z * sin(b), q.x * sin(b) + q.z * cos(b)) / rq;
vec3 n = vec3(1.7 * w, 1.1 * rq + 9.0 * float(k)) + 20.0;
textura += (1.0 - abs(2.0 * f - 1.0)) * (0.7 * fbm(n) + 0.3 * ruido(n * vec3(1.5, 1.5, 4.5) + 5.0));
}
textura = smoothstep(0.22, 0.78, textura);
float g = sqrt(max(0.02, 1.0 - 1.5 / rq)) / max(0.05, 1.0 + omega * impacto);
float perfil = pow(uDisco.x / rq, 1.9) * smoothstep(uDisco.x * 0.98, uDisco.x * 1.22, rq);
float borde = 1.0 - smoothstep(0.55 * uDisco.y, uDisco.y, rq);
alfa = uDisco.w * borde * smoothstep(uDisco.x * 0.98, uDisco.x * 1.1, rq) * (0.35 + 0.65 * textura);
float calor = clamp(g * pow(uDisco.x / rq, 0.6), 0.0, 1.3);
vec3 color = mix(uTinteB, uTinteA, smoothstep(0.25, 1.05, calor));
return 2.6 * uDisco.z * perfil * borde * (0.10 + 1.6 * textura * textura) * g * g * g * color * color;
}
vec3 trazar(vec3 d) {
vec3 x = uCamara * vec3(0.0, 0.0, uDistancia);
vec3 giro = cross(x, d);
float h2 = dot(giro, giro);
vec3 luz = vec3(0.0);
float paso_luz = 1.0, hasta_borde = 1.0;
bool dentro = false;
for (int i = 0; i < 170; i++) {
float r = length(x);
if (r < 1.0) { dentro = true; break; }
if (r > 1.15 * uDistancia && dot(x, d) > 0.0) break;
if (paso_luz < 0.01) break;
if (dot(x, d) < 0.0) hasta_borde = paso_luz;
float paso = clamp(0.13 * (r - 0.75), 0.035, 0.75);
float r2 = r * r;
d -= uLente * paso * 1.5 * h2 * x / (r2 * r2 * r);
vec3 y = x + paso * d;
if (x.y * y.y < 0.0 && uDisco.z > 0.0) {
vec3 q = mix(x, y, x.y / (x.y - y.y));
float rq = length(q.xz);
if (rq > uDisco.x * 0.98 && rq < uDisco.y) {
float alfa;
vec3 c = disco(q, rq, giro.y, alfa);
luz += paso_luz * c;
paso_luz *= 1.0 - alfa;
}
}
float alto = abs(x.y);
float eje = length(x.xz);
if (uFlujos.x > 0.0 && alto > 1.0) {
float ancho = 0.16 + 0.075 * alto;
float nudos = 0.35 + 1.3 * smoothstep(0.3, 0.75, ruido(vec3(x.x * 0.9, 1.1 * alto - 2.4 * uTiempo, x.z * 0.9)));
float acerca = x.y * uCamara[2].y > 0.0 ? 1.0 : 0.35;
luz += paso_luz * paso * uFlujos.x * acerca * nudos * exp(-eje * eje / (ancho * ancho)) * smoothstep(1.0, 2.4, alto)
/ (1.0 + 0.1 * alto) * mix(uTinteA, vec3(0.45, 0.68, 1.0), 0.7);
}
if (uFlujos.y > 0.0 && alto > 0.4) {
float cono = eje / (alto + 0.5);
float banda = smoothstep(0.5, 1.0, cono) * (1.0 - smoothstep(1.6, 2.8, cono));
if (banda > 0.0) {
float nube = smoothstep(0.40, 0.75, flujo(0.6 * x, x / r, 2.2));
luz += paso_luz * paso * uFlujos.y * nube * banda * exp(-0.22 * r) * 0.3 * mix(uTinteA, uTinteB, 0.6);
}
}
luz += paso_luz * paso * uFlujos.z * exp(-1.6 * alto) * smoothstep(1.6, 3.2, r) / (1.0 + 0.06 * r2 * r) * 0.22 * mix(uTinteB, uTinteA, 0.5);
x = y;
}
if (uLente < 0.5) {
float lejos = sqrt(h2);
luz += hasta_borde * vec3(0.55, 0.78, 1.0) * (dentro ? 0.8 * smoothstep(0.90, 0.99, lejos) : 0.35 * exp(-(lejos - 1.0) * 14.0));
}
if (!dentro) {
vec3 n = normalize(d);
luz += paso_luz * cielo(n);
if (uCompanera.w > 0.0) {
float lejos = acos(clamp(dot(n, uCompanera.xyz), -1.0, 1.0)) / uCompanera.w;
float mu = sqrt(max(0.0, 1.0 - lejos * lejos));
luz += paso_luz * uTinteA * ((1.0 - smoothstep(0.94, 1.0, lejos)) * (1.1 + 1.9 * mu) + 0.35 * exp(-2.2 * max(0.0, lejos - 1.0)));
}
}
return luz;
}
vec3 direccion(vec2 q) { return uCamara * normalize(vec3(2.0 * (q - uMarco.xy) / uMarco.z, -2.1)); }
void main() {
vec3 d = direccion(gl_FragCoord.xy);
vec3 luz = trazar(d);
float b = length(cross(uCamara * vec3(0.0, 0.0, uDistancia), d));
if (uLente > 0.5 && abs(b - 2.64) < 0.07 + 1.5 * pixelEn(uDistancia)) {
vec3 suma = 1.0 - exp(-luz);
for (int i = 0; i < 4; i++) {
vec2 e = i == 0 ? vec2(0.375, 0.125) : i == 1 ? vec2(-0.125, 0.375) : i == 2 ? vec2(-0.375, -0.125) : vec2(0.125, -0.375);
suma += 1.0 - exp(-trazar(direccion(gl_FragCoord.xy + e)));
}
luz = -log(max(1.0 - 0.2 * suma, 0.0001));
}
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
const NEUTRONES = COMUN + `
uniform mat3 uMagnetico;  // del espacio al sistema del eje magnético
uniform vec4 uRasgos;     // haces, líneas de campo, nebulosa, grietas
uniform vec4 uLlamarada;  // dirección y fuerza
uniform float uTorsion;
void main() {
vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
vec3 d = uCamara * normalize(vec3(p, -2.1));
vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
float b = dot(o, d);
float cerca = dot(o, o) - b * b;
float fin = 2.0 * uDistancia;
vec3 luz = vec3(0.0);
vec3 fondo = vec3(0.0);
if (cerca < 1.0) {
fin = -b - sqrt(1.0 - cerca);
vec3 n = o + fin * d;
vec3 q = uMagnetico * n;
float mu = max(0.0, -dot(n, d));
float polo = exp(-9.0 * (1.0 - abs(q.y)));
float grano = fbm(q * 5.0 + 3.0);
float brillo = (0.5 + 0.55 * mu) * (0.7 + 0.6 * grano) + 2.6 * polo;
fondo = brillo * mix(uTinteB, uTinteA, clamp(0.35 + 0.5 * grano + polo, 0.0, 1.0));
if (uRasgos.w > 0.0) {
float red = abs(fbm(q * 3.1 + 2.0 * ruido(q * 4.0)) - 0.5);
float grieta = exp(-red * 42.0) + 0.5 * exp(-red * 13.0);
fondo = fondo * 0.4 + uRasgos.w * grieta * (1.3 + 0.5 * sin(1.7 * uTiempo + 9.0 * grano)) * mix(uTinteA, vec3(1.0), 0.35);
}
fondo *= 2.2 * mix(vec3(1.0), uTinteA, 0.5);
fondo += uLlamarada.w * 5.0 * exp(-14.0 * (1.0 - dot(q, uLlamarada.xyz))) * vec3(1.0, 0.9, 0.95);
fondo = mix(0.6 * uTinteA, fondo, cubre(mu, pixelEn(uDistancia)));
} else {
fondo = cielo(d);
float halo = sqrt(cerca) - 1.0;
luz += uTinteA * (0.55 * exp(-5.0 * halo) + 0.07 * exp(-0.9 * halo)) * (1.0 + 1.5 * uLlamarada.w);
}
const float ALCANCE = 8.5;
float medio = ALCANCE * ALCANCE - cerca;
if (medio > 0.0) {
float desde = max(0.0, -b - sqrt(medio));
float hasta = min(fin, -b + sqrt(medio));
float paso = max(0.0, hasta - desde) / 96.0;
float t = desde + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
for (int i = 0; i < 96; i++) {
vec3 x = o + t * d;
vec3 q = uMagnetico * x;
float r = max(length(x), 1.0);
float ext = 1.0 - smoothstep(0.6 * ALCANCE, ALCANCE, r);
float eje = length(q.xz);
if (uRasgos.x > 0.0) {
float ancho = 0.10 + 0.13 * abs(q.y);
luz += paso * ext * uRasgos.x * exp(-eje * eje / (ancho * ancho)) * step(0.5, abs(q.y)) * 1.1 / (1.0 + 0.28 * abs(q.y))
* mix(uTinteA, vec3(0.8, 0.9, 1.0), 0.4);
}
if (uRasgos.y > 0.0 && eje > 0.001) {
luz += paso * ext * uRasgos.y * dipolo(q, r, eje, uTorsion) * mix(uTinteB * uTinteB, uTinteA, 0.18) * (1.0 + 2.0 * uLlamarada.w);
}
if (uRasgos.z > 0.0) {
float ro = length(x.xz);
float anillo = exp(-(ro - 5.3) * (ro - 5.3) / 1.1 - x.y * x.y / 0.28) + 0.5 * exp(-(ro - 3.1) * (ro - 3.1) / 0.12 - x.y * x.y / 0.09);
float viento = 0.0;
if (uRasgos.z * ext * anillo > 1.0e-5) {
float onda = flujo(1.2 * vec3(x.x, 1.6 * x.y, x.z), vec3(x.x, 0.0, x.z) / max(ro, 0.1), 2.4);
viento = anillo * smoothstep(0.25, 0.75, onda) * 1.5;
}
float tubo = exp(-ro * ro / (0.05 + 0.012 * x.y * x.y)) * smoothstep(1.2, 2.5, abs(x.y));
luz += paso * ext * uRasgos.z * (viento + 0.35 * tubo) * vec3(0.14, 0.36, 1.0);
}
if (uLlamarada.w > 0.0) {
vec3 f = q - uLlamarada.xyz * (1.1 + 1.5 * (1.0 - uLlamarada.w));
float nube = 0.4 + 1.2 * ruido(q * 2.6 - 2.0 * uTiempo);
luz += paso * uLlamarada.w * 1.6 * nube * exp(-dot(f, f) / (0.25 + 1.5 * (1.0 - uLlamarada.w))) * vec3(1.0, 0.55, 0.85);
}
t += paso;
}
}
gl_FragColor = vec4(salida(luz + fondo), 1.0);
}
`;
const ENANA = COMUN + `
uniform mat3 uMagnetico;
uniform vec4 uRasgos;     // líneas de campo, dos caras, rugosidad
uniform vec4 uPlaneta;    // centro y radio
uniform vec4 uCompanera;  // dirección y tamaño aparente
void main() {
vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
vec3 d = uCamara * normalize(vec3(p, -2.1));
vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
float b = dot(o, d);
float cerca = dot(o, o) - b * b;
float fin = 2.0 * uDistancia;
vec3 luz = vec3(0.0);
vec3 fondo = vec3(0.0);
vec3 vivo = uTinteA; // ya es luz lineal
bool tapada = false, delante = false;
if (uPlaneta.w > 0.0) {
vec3 c = o - uPlaneta.xyz;
float bp = dot(c, d);
float h = bp * bp - dot(c, c) + uPlaneta.w * uPlaneta.w;
if (h > 0.0 && bp < 0.0) {
float tp = -bp - sqrt(h);
if (tp < -b || cerca > 1.0) {
tapada = true;
delante = tp < -b;
fin = tp;
vec3 x = o + tp * d;
vec3 n = (x - uPlaneta.xyz) / uPlaneta.w;
float dia = max(0.0, dot(n, -x / max(length(x), 0.0001)));
float franjas = 0.75 + 0.35 * sin(17.0 * n.y + 2.2 * fbm(vec3(1.3 * n.x, 5.0 * n.y, 1.3 * n.z) + 4.0));
fondo = uTinteB * franjas * (0.012 + 0.75 * dia);
}
}
}
if (!tapada) {
if (cerca < 1.0) {
fin = -b - sqrt(1.0 - cerca);
vec3 q = uMagnetico * (o + fin * d);
float mu = sqrt(1.0 - cerca);
float grano = fbm(q * 3.4 + 3.0);
float brillo = (0.38 + 0.62 * mu) * (1.0 + uRasgos.z * (grano - 0.5));
vec3 tinte = vivo;
if (uRasgos.x > 0.0) {
brillo *= 0.75 + 0.5 * smoothstep(0.35, 0.65, fbm(q * 2.2 + 8.0));
brillo += 1.1 * exp(-10.0 * (1.0 - abs(q.y)));
}
if (uRasgos.y > 0.0) {
float lado = smoothstep(-0.10, 0.10, q.x + 0.35 * (fbm(q * 2.7 + 2.0) - 0.5));
float celdas = abs(2.0 * ruido(q * 7.5 + 1.5 * ruido(q * 5.0)) - 1.0);
brillo *= mix(1.0 + 0.10 * sin(9.0 * q.y + 5.0 * grano), 0.34 + 0.95 * celdas, lado);
tinte = mix(vivo, uTinteB, lado);
}
fondo = brillo * (1.25 * tinte * tinte + 1.5 * mu * mu * mix(tinte, vec3(1.0), 0.6));
fondo = mix(0.95 * vivo, fondo, cubre(mu, pixelEn(uDistancia)));
} else {
fondo = cielo(d);
if (uCompanera.w > 0.0) {
float lejos = acos(clamp(dot(d, uCompanera.xyz), -1.0, 1.0)) / uCompanera.w;
fondo += uTinteB * (3.0 * (1.0 - smoothstep(0.85, 1.0, lejos)) + 1.3 * exp(-1.1 * max(0.0, lejos - 1.0)) + 0.25 / (1.0 + 0.12 * lejos * lejos));
}
}
}
if (cerca >= 1.0 && !delante) {
float halo = sqrt(cerca) - 1.0;
vec3 lado = normalize(o - b * d);
float rayos = 0.65 + 0.7 * ruido(lado * 6.0 + vec3(0.0, 0.15 * uTiempo, 0.0));
fondo += vivo * (0.95 * exp(-6.5 * halo) + 0.26 * rayos * exp(-1.9 * halo));
}
if (uRasgos.x > 0.0) {
float medio = 36.0 - cerca;
if (medio > 0.0) {
float desde = max(0.0, -b - sqrt(medio));
float paso = max(0.0, min(fin, -b + sqrt(medio)) - desde) / 80.0;
float t = desde + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
for (int i = 0; i < 80; i++) {
vec3 q = uMagnetico * (o + t * d);
float r = max(length(q), 1.0);
float eje = length(q.xz);
if (eje > 0.001) luz += paso * (1.0 - smoothstep(3.2, 6.0, r)) * uRasgos.x * dipolo(q, r, eje, 0.0) * uTinteB;
t += paso;
}
}
}
gl_FragColor = vec4(salida(luz + fondo), 1.0);
}
`;
const SUPERNOVA = COMUN + `
uniform vec3 uTinteC;
uniform vec4 uModo;   // 0 resto, 1 anillos, 2 explosión; fase de la explosión; punto central
uniform vec4 uForma;  // gas interior, borde, concentración del borde en dos lados, chorros
uniform vec4 uGas;    // inicio de la capa, escala, finura de los filamentos, irregularidad
const vec3 EJE = vec3(0.7071, 0.7071, 0.0);
${FILAMENTOS}
vec3 resto(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
vec3 luz = vec3(0.0);
vec3 pc = o - b * d;
float rb = sqrt(cerca);
vec3 np = pc / max(rb, 0.001);
float R = 1.0 + uGas.w * (0.16 * (ruido(np * 2.4 + 7.0) - 0.5) + 0.07 * (ruido(np * 8.0 + 3.0) - 0.5));
if (rb < R) {
float z = sqrt(max(0.0, R * R - cerca));
float largo = z - sqrt(max(0.0, 0.965 * R * R - cerca));
for (int k = 0; k < 2; k++) {
vec3 n = normalize(pc + (k == 0 ? -z : z) * d);
float ej = abs(dot(n, EJE));
float lados = mix(1.0, 0.05 + 1.5 * ej * ej * ej, uForma.z);
float hebras = (0.25 + 1.5 * pow(cresta(n * vec3(7.0, 9.0, 8.0) + 1.6 * ruido(n * 5.0)), 3.0)) * (0.35 + 1.3 * smoothstep(0.3, 0.7, ruido(n * 2.7 + 5.0)));
luz += uForma.y * largo * lados * mix(0.45, hebras, smoothstep(0.6, 0.97, rb / R)) * uTinteC;
}
}
float alcance = uForma.w > 0.0 ? 1.5 : 1.0;
float medio = alcance * alcance - cerca;
if (medio <= 0.0) return luz;
float mitad = sqrt(medio);
float paso = 2.0 * mitad / 80.0;
float t = -b - mitad + paso * azarInicial;
for (int i = 0; i < 80; i++) {
vec3 x = o + t * d;
float r = length(x);
vec3 n = x / max(r, 0.001);
float s = r / R;
float capa = smoothstep(uGas.x - 0.12, uGas.x + 0.10, s) * (1.0 - smoothstep(0.86, 0.97, s));
if (capa > 0.001) {
float trozo = smoothstep(0.40, 0.72, 0.65 * ruido(x * 3.1 + 23.0) + 0.35 * ruido(x * 8.0 + 61.0));
float f = trozo > 0.0 ? trozo * filamentos(x, uGas.y, uGas.z) : 0.0;
float mezcla = smoothstep(0.30, 0.80, 0.5 * ruido(x * 2.6 + 11.0) + 0.5 * ruido(x * 11.0 + 3.0));
float onda = 0.8 + 0.35 * sin(9.0 * r - 0.9 * uTiempo + 6.0 * mezcla);
luz += paso * uForma.x * capa * (0.006 + f * 1.5) * onda * mix(uTinteA * uTinteA, uTinteB * uTinteB, mezcla);
}
if (uForma.w > 0.0 && r > 0.7) {
float cono = smoothstep(0.90, 0.99, abs(dot(n, EJE)));
luz += paso * uForma.w * cono * smoothstep(0.75, 1.0, r) * (1.0 - smoothstep(1.05, 1.5, r))
* pow(cresta(n * 15.0 + 0.7 * ruido(x * 5.0)), 3.0) * (0.4 + ruido(x * 9.0)) * mix(uTinteB, uTinteC, 0.3);
}
t += paso;
}
return luz;
}
vec3 anillos(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
vec3 luz = vec3(0.0);
float medio = 7.3 - cerca;
if (medio <= 0.0) return luz;
float mitad = sqrt(medio);
float paso = 2.0 * mitad / 100.0;
float t = -b - mitad + paso * azarInicial;
for (int i = 0; i < 100; i++) {
vec3 x = o + t * d;
float ro = length(x.xz);
vec2 c = vec2(ro - 1.0, x.y);
float central = exp(-dot(c, c) / 0.0042);
if (central > 0.001) {
float a = atan(x.z, x.x + 0.0001);
float perla = 0.5 + 0.5 * cos(26.0 * a + 2.0 * sin(3.0 * a));
float late = 0.75 + 0.5 * sin(1.1 * uTiempo + 5.0 * sin(7.0 * floor(26.0 * a / 6.2832 + 0.5)));
luz += paso * central * (2.2 + 16.0 * perla * perla * perla * late) * uTinteA;
}
vec2 e = vec2(ro - 1.85, abs(x.y) - 1.65);
luz += paso * 1.7 * exp(-dot(e, e) / 0.0036) * (0.6 + 0.7 * ruido(x * 4.0)) * uTinteB;
luz += paso * 0.16 * exp(-(ro - 1.15) * (ro - 1.15) / 0.06 - x.y * x.y / 0.05) * uTinteC;
vec3 q = x / vec3(0.34, 0.52, 0.34);
float r = length(q);
if (r < 1.3) {
float f = filamentos(x * 1.8, 4.0, 2.5);
luz += paso * 7.0 * (1.0 - smoothstep(0.45, 1.25, r)) * (0.10 + f) * (0.3 + 0.9 * smoothstep(0.1, 0.8, r)) * mix(uTinteC, uTinteB, 0.45);
}
t += paso;
}
return luz;
}
vec3 explosion(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
vec3 luz = vec3(0.0);
float rb = sqrt(cerca);
float fase = uModo.y;
float antes = 1.0 - smoothstep(0.135, 0.145, fase);
if (antes > 0.0) {
float R = 0.20 * (1.0 + 0.03 * sin(4.0 * uTiempo)) * (1.0 - 0.5 * smoothstep(0.115, 0.14, fase));
float visible = antes * smoothstep(0.0, 0.05, fase);
if (rb < R) {
float z = sqrt(max(0.0, R * R - cerca));
vec3 n = (o - (b + z) * d) / R;
float mu = z / R;
luz += visible * 2.6 * (0.3 + 0.7 * mu) * (0.45 + fbm(n * 2.6 + vec3(0.0, 0.1 * uTiempo, 5.0))) * vec3(1.0, 0.30, 0.07);
} else luz += visible * vec3(1.0, 0.26, 0.06) * (0.6 * exp(-14.0 * (rb - R)) + 0.12 * exp(-4.0 * (rb - R)));
}
if (fase <= 0.135) return luz;
float e = (fase - 0.135) / 0.865;
float R = 0.12 + 1.25 * (1.0 - exp(-2.7 * e));
float apaga = 1.0 - smoothstep(0.86, 1.0, e);
float fuerza = apaga * (0.34 + 1.9 * exp(-5.5 * e));
luz += apaga * (2.6 * exp(-26.0 * e) + 0.35 * exp(-3.0 * e)) * exp(-2.6 * rb) * vec3(0.8, 0.9, 1.0);
luz += apaga * (4.0 * exp(-7.0 * e) + 0.25) * exp(-rb * rb / (0.012 + 0.03 * R * R)) * vec3(1.0, 0.92, 0.8);
if (rb < R) {
float z = sqrt(max(0.0, R * R - cerca));
float largo = (z - sqrt(max(0.0, 0.97 * R * R - cerca))) / R;
for (int k = 0; k < 2; k++) {
vec3 n = normalize(o + (-b + (k == 0 ? -z : z)) * d);
luz += fuerza * 0.55 * largo * (0.25 + cresta(n * 6.0 + ruido(n * 4.0))) * mix(vec3(0.45, 0.7, 1.0), vec3(0.5, 0.55, 1.0), e);
}
float paso = 2.0 * z / 72.0;
float t = -b - z + paso * azarInicial;
for (int i = 0; i < 72; i++) {
vec3 x = (o + t * d) / R;
float r = length(x);
vec3 n = x / max(r, 0.001);
float f = filamentos(x, 4.2, 5.0);
float dedos = cresta(n * 8.0 + 4.0);
float borde = 0.70 + 0.28 * dedos;
float gas = (1.0 - smoothstep(borde - 0.18, borde, r)) * (0.05 + 0.95 * smoothstep(0.2, 0.75, r));
float calor = clamp(1.25 - 0.75 * r - 0.95 * e + 0.5 * f, 0.0, 1.0);
vec3 color = mix(uTinteB, uTinteA, smoothstep(0.1, 0.6, calor));
color = mix(color, uTinteC, smoothstep(0.6, 1.0, calor));
luz += paso / R * fuerza * 2.6 * gas * (0.03 + 2.6 * f) * color * color;
t += paso;
}
}
return luz;
}
void main() {
vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
vec3 d = uCamara * normalize(vec3(p, -2.1));
vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
float b = dot(o, d);
float cerca = max(0.0, dot(o, o) - b * b);
float inicio = azar(vec3(gl_FragCoord.xy, 1.0)).x;
vec3 luz = cielo(d);
if (uModo.x < 0.5) luz += resto(o, d, b, cerca, inicio);
else if (uModo.x < 1.5) luz += anillos(o, d, b, cerca, inicio);
else luz += explosion(o, d, b, cerca, inicio);
luz += uModo.z * (1.6 * exp(-cerca * 9000.0) + 0.25 * exp(-cerca * 700.0)) * vec3(0.85, 0.93, 1.0);
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
module.exports = { COMUN, FILAMENTOS, AGUJERO, NEUTRONES, ENANA, SUPERNOVA };
return module.exports;
})({ exports: {} }, pedir);

piezas['./glsl-escenas.js'] = (function (module, require) {
'use strict';
const { FILAMENTOS } = require('./glsl-compactos.js');
const N_CHORRO = 12;   // puntos con los que se dibuja el chorro de gas de una doble
const BASE = `
uniform vec3 uTinteC;
uniform vec4 uModo;
uniform vec4 uForma;
uniform vec4 uGas;
float cuadrado(float v) { return v * v; }   // pow() no admite bases negativas
${FILAMENTOS}  // Primer cruce con una esfera; -1 si no hay.
float esfera(vec3 o, vec3 d, float r) {
float b = dot(o, d), h = b * b - dot(o, o) + r * r;
if (h < 0.0) return -1.0;
float t = -b - sqrt(h);
return t > 0.0 ? t : -1.0;
}
float chorros(vec3 o, vec3 d, float ancho, float largo, float nudos) {
float q = max(1.0 - d.y * d.y, 0.0004);
float t = (o.y * d.y - dot(o, d)) / q;
vec3 x = o + t * d;
float y = abs(x.y), w = max(ancho, 0.001) * (0.25 + y);
float golpe = mix(1.0, 0.25 + 1.6 * cuadrado(cuadrado(0.5 + 0.5 * sin(nudos * y - 2.2 * uTiempo))), step(0.5, nudos));
return step(0.0, t) * exp(-dot(x.xz, x.xz) / (w * w)) * golpe * smoothstep(0.02, 0.12, y) * (1.0 - smoothstep(0.55 * largo, largo, y));
}
void rayo(out vec3 o, out vec3 d) {
vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
d = uCamara * normalize(vec3(p, -2.1));
o = uCamara * vec3(0.0, 0.0, uDistancia);
}
`;
const CUERPO = BASE + `
uniform mat3 uMagnetico;
void main() {
vec3 o, d;
rayo(o, d);
vec3 escala = vec3(1.0, max(uForma.x, 0.001), 1.0) / max(uModo.y, 0.001);
vec3 oe = o * escala, de = d * escala;
float A = dot(de, de), B = dot(oe, de), h = B * B - A * (dot(oe, oe) - 1.0);
vec3 luz = cielo(d);
float corte = 1.0e6;
float lejos = max(0.0, length((o - dot(o, d) * d) * escala) - 1.0);
vec3 medio = mix(uTinteB, uTinteA, uModo.z);
if (h > 0.0) {
corte = (-B - sqrt(h)) / A;
vec3 u = oe + corte * de;
vec3 n = normalize(u * escala);
float mu = max(0.0, -dot(n, d));
vec3 q = u * uMagnetico, detras = luz;
if (uModo.x < 0.5) {
vec3 w = vec3(fbm(q * vec3(2.2, 5.0, 2.2) + 9.0), fbm(q * vec3(2.2, 5.0, 2.2) + 27.0), 0.0) - 0.5;
float banda = 0.5 + 0.5 * sin(uForma.y * (q.y + 0.22 * w.x) + 2.0 * w.y);
float nube = fbm(vec3(q.x * 3.0, q.y * 9.0, q.z * 3.0) + 2.6 * w + vec3(0.05 * uTiempo, 0.0, 14.0));
float hueco = smoothstep(0.30, 1.02, 0.36 * banda + 0.75 * nube + 0.22 * fbm(q * vec3(9.0, 26.0, 9.0) + 5.0 * w));
float borde = 0.0;
if (mu > 0.0) borde = pow(mu, 0.6);
luz = mix(uTinteB, uTinteA, hueco) * (0.28 + 1.5 * hueco * uForma.z + 0.25 * banda) * (0.22 + 0.78 * borde);
} else if (uModo.x < 1.5) {
vec3 w = vec3(ruido(q * uForma.y + 5.0), ruido(q * uForma.y + 21.0), ruido(q * uForma.y + 43.0)) - 0.5;
float celda = fbm(q * uForma.y + 1.6 * w + vec3(0.0, 0.07 * uTiempo, 11.0));
float hebra = cresta(q * uForma.y * 2.6 + 2.0 * w + vec3(0.06 * uTiempo, 0.0, 3.0));
float calor = clamp(0.5 + uForma.z * (1.5 * (celda - 0.5) - 0.35 * pow(hebra, 5.0)), 0.0, 1.0);
vec3 color = mix(uTinteB, uTinteA, clamp(0.55 * uModo.z + 0.75 * calor - 0.12, 0.0, 1.0));
luz = uModo.w * color * mix(color, vec3(1.0), 0.3) * (0.45 + 1.25 * calor) * (0.30 + 0.70 * mu) * 1.9;
} else {
float polo = smoothstep(0.0, 0.95, abs(u.y));
luz = mix(uTinteB, uTinteA, polo) * mix(0.75, 2.1, polo) * (0.35 + 0.65 * mu) * (0.96 + 0.08 * fbm(q * 5.0));
}
luz = mix(detras + uModo.w * medio * uForma.w, luz, cubre(mu, pixelEn(uDistancia)));
} else {
luz += uModo.w * medio * (uForma.w * exp(-16.0 * lejos) + 0.35 * uForma.w * exp(-4.0 * lejos));
}
if (uGas.x > 0.0 && abs(d.y) > 0.0005) {
float t = -o.y / d.y;
vec3 x = o + t * d;
float r = length(x.xz);
if (t > 0.0 && t < corte && r > 1.0) {
float a = atan(x.z, x.x) + 0.5 * uTiempo / (r * sqrt(r));
float gas = uGas.x * exp(-(r - 1.0) / max(uGas.y, 0.001)) * (1.0 - smoothstep(1.8, 2.7, r)) * (0.75 + 0.5 * ruido(vec3(3.0 * cos(a), 3.0 * sin(a), 7.0 * r)));
luz = luz * (1.0 - 0.35 * gas) + gas * uTinteC;
}
}
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
const GAS = BASE + `
uniform vec4 uHuecos;   // radios de los anillos oscuros
float hueco(float r, float centro) {
float c = (r - centro) / (0.022 + 0.10 * centro);
return centro > 0.0 ? exp(-c * c) : 0.0;
}
vec4 disco(vec3 x) {
float r = length(x.xz);
if (r > 1.08 || r <= max(uForma.y, 0.0001)) return vec4(0.0);
float alto = 0.008 + 0.05 * pow(r, 1.2);
float a = atan(x.z, x.x) + 0.10 * uTiempo / (0.12 + r * sqrt(r));
float grano = ruido(vec3(4.0 * r * cos(a), 4.0 * r * sin(a), 15.0 * r));
float anillos = 1.0 - uForma.x * min(1.0, hueco(r, uHuecos.x) + hueco(r, uHuecos.y) + hueco(r, uHuecos.z) + hueco(r, uHuecos.w));
anillos *= 0.88 + 0.12 * sin(64.0 * r + 2.0 * grano);
float denso = exp(-0.5 * x.y * x.y / (alto * alto)) * anillos * smoothstep(uForma.y, uForma.y + 0.03, r) * (1.0 - smoothstep(0.82, 1.06, r)) * (0.7 + 0.6 * grano);
vec3 color = mix(uTinteB, uTinteA, exp(-3.2 * r));
return vec4(color * denso * (1.1 + uForma.z * 0.35 / (0.05 + r * r)), 11.0 * denso);
}
vec4 capa(vec3 x) {
vec3 e = vec3(x.x, x.y * uForma.x, x.z);
float r = length(e);
if (r > 1.45) return vec4(0.0);
vec3 n = e / max(r, 0.001);
float borde = 0.80 + uGas.w * (ruido(n * 2.6 + 4.0) - 0.5);
float cintura = mix(1.0, 1.0 - 0.82 * n.y * n.y, uForma.y);
float f = abs(r - borde) < 0.3 || r > borde ? filamentos(x, uGas.x, uGas.y) : 0.0;
float radios = pow(cresta(n * 13.0 + 2.0), 3.0);
float pared = exp(-cuadrado((r - borde) / 0.10)) * (0.25 + 1.5 * f + 0.4 * radios);
float dentro = (1.0 - smoothstep(borde - 0.22, borde, r)) * (0.10 + 0.30 * smoothstep(0.1, 0.7, r));
float halo = uForma.z * smoothstep(borde, borde + 0.06, r) * (1.0 - smoothstep(1.0, 1.42, r)) * (0.10 + 0.9 * radios * f);
vec3 color = mix(uTinteA, uTinteB, smoothstep(borde - 0.16, borde + 0.05, r));
color = mix(color, uTinteC, (1.0 - smoothstep(0.30, borde - 0.10, r)));
return vec4(cintura * (1.5 * pared * color + 0.75 * dentro * mix(uTinteC, uTinteA, smoothstep(0.35, 0.75, r)) + halo * uTinteB), 0.0);
}
vec4 lobulos(vec3 x) {
float y = abs(x.y), r = length(x.xz);
float y82 = 0.0;
if (uForma.x >= 0.5 && y > 0.0) y82 = pow(y, 0.82);
if (uForma.x < 0.5 ? abs(length(vec3(x.x, y - 0.50, x.z)) - 0.475) > 0.13 && y > 0.10
: r > 0.22 + 0.62 * y82 + 0.17 * y || y > 1.3) return vec4(0.0);
vec3 nudo = x * uGas.x + 12.0;
float f = filamentos(x, uGas.x, uGas.y);
if (uForma.x < 0.5) {
vec3 c = vec3(x.x, y - 0.50, x.z);
float s = length(c) + 0.05 * (fbm(nudo) - 0.5) + 0.03 * cresta(nudo * 2.0);
float grano = fbm(nudo * 1.7 + 5.0), surco = pow(cresta(nudo * 0.9 + 3.0 * vec3(grano)), 4.0);
float pared = exp(-cuadrado((s - 0.475) / 0.028)) * (0.25 + 1.2 * f);
float claro = smoothstep(0.30, 0.70, grano) * (1.0 - 0.75 * surco);
float falda = 0.0;
if (r > 0.10 && r < 0.78) {
falda = exp(-x.y * x.y / 0.0012) * smoothstep(0.10, 0.2, r) * (1.0 - smoothstep(0.35, 0.78, r)) * pow(cresta(vec3(normalize(x.xz + 0.0001) * 7.0, 2.0)), 3.0);
}
vec3 color = mix(0.5 * uTinteB, uTinteA * uTinteA, claro) * (0.45 + 2.6 * exp(-3.2 * length(x)));
return vec4(pared * color * 4.2 + falda * 1.4 * uTinteC, 13.0 * pared);
}
float ala = 0.05 + 0.62 * y82 + 0.16 * (fbm(nudo * 0.6) - 0.5);
float pared = exp(-cuadrado((r - ala) / (0.028 + 0.075 * y)));
float dentro = (1.0 - smoothstep(0.5 * ala, ala, r)) * 0.16;
float fin = smoothstep(0.03, 0.10, y) * (1.0 - smoothstep(0.62, 1.15, y + 0.3 * (ruido(nudo) - 0.5)));
float banda = exp(-x.y * x.y / 0.0016) * (1.0 - smoothstep(0.10, 0.26, r));
vec3 color = mix(uTinteA, uTinteB, smoothstep(0.1, 0.85, y + 0.5 * (f - 0.3)));
return vec4(fin * (pared * (0.12 + 1.9 * f) + dentro * (0.4 + f)) * color * 2.4 + fin * 0.5 * exp(-7.0 * y) * (1.0 - smoothstep(0.6 * ala, ala, r)) * uTinteC, 30.0 * banda);
}
vec4 nudos(vec3 x) {
float r = length(x);
if (r > 1.25 || r < 0.10) return vec4(0.0);
vec3 n = x / r;
float zona = smoothstep(uForma.x - 0.18, uForma.x + 0.08, r) * (1.0 - smoothstep(0.90, 1.2, r + 0.25 * (ruido(n * 4.0) - 0.5)));
if (zona < 0.004) return vec4(0.0);
float nudo = 0.0;
for (int k = 0; k < 2; k++) {
vec3 q = n * uGas.x * (1.0 + 0.7 * float(k)) + 9.0 * float(k);
vec3 s = azar(floor(q) + 5.0);
float lado = length(fract(q) - 0.3 - 0.4 * azar(floor(q) + 40.0));
float fuera = r - mix(uForma.x, 0.98, s.y);
float largo = fuera > 0.0 ? 0.035 : max(uForma.y, 0.001);   // no menos que el paso del rayo, o salen púas
nudo += step(0.35, s.x) * (0.4 + 1.6 * s.z * s.z) * exp(-lado * lado * 26.0) * exp(-fuera * fuera / (largo * largo));
}
float f = uForma.w > 0.6 ? filamentos(x, 4.5, uGas.y) : 0.3 * ruido(x * 5.0 + 8.0);
float mancha = smoothstep(0.30, 0.68, ruido(n * 3.0 + 14.0));
vec3 color = mix(uTinteB, uTinteA, clamp(0.5 * nudo + 0.8 * f, 0.0, 1.0));
return vec4(zona * (uForma.z * nudo * (0.4 + mancha) + uForma.w * f * (0.2 + mancha) + 0.02) * color, 0.0);
}
vec4 espiral(vec3 x) {
float r = length(x.xz);
if (r > 1.1 || r < 0.035) return vec4(0.0);
float vuelta = atan(x.z, x.x) / 6.2831853 + uForma.x * r - uModo.y;
float f = fract(vuelta);
float grano = fbm(vec3(x.xz * 9.0, 4.0));
float brazo = smoothstep(0.0, 0.10, f) * (1.0 - smoothstep(0.20, 0.62, f + 0.25 * (grano - 0.5)));
float alto = 0.012 + 0.10 * r;
float denso = brazo * exp(-0.5 * x.y * x.y / (alto * alto)) * (1.0 - smoothstep(0.6, 1.08, r)) * smoothstep(0.035, 0.08, r);
return vec4(mix(uTinteB, uTinteA, exp(-3.5 * r)) * denso * (0.5 + 1.0 * grano) * (1.3 + 0.25 / (0.06 + r)), 4.0 * denso);
}
void main() {
vec3 o, d;
rayo(o, d);
float b = dot(o, d), cerca = max(0.0, dot(o, o) - b * b);
vec3 luz = vec3(0.0);
float pasa = 1.0, antesDelCentro = 1.0;
float radio = uModo.x < 0.5 || uModo.x > 3.5 ? 1.1 : uModo.x < 1.5 ? 1.45 / clamp(uForma.x, 0.5, 1.0) : uModo.x > 2.5 ? 1.25 : uForma.x < 0.5 ? 1.06 : 1.5;
float medio = radio * radio - cerca;
float a = 0.0, z = 0.0;
if (medio > 0.0) {
a = -b - sqrt(medio);
z = -b + sqrt(medio);
if (uModo.x < 0.5 || uModo.x > 3.5) {
float grueso = uModo.x < 0.5 ? 0.17 : 0.32;
float inv = 1.0 / (abs(d.y) < 0.0001 ? 0.0001 : d.y);
float t1 = (-grueso - o.y) * inv, t2 = (grueso - o.y) * inv;
a = max(a, min(t1, t2));
z = min(z, max(t1, t2));
}
}
if (z > a) {
float paso = (z - a) / 52.0;
float t = a + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
for (int i = 0; i < 52; i++) {
vec3 x = o + t * d;
vec4 m = uModo.x < 0.5 ? disco(x) : uModo.x < 1.5 ? capa(x) : uModo.x < 2.5 ? lobulos(x) : uModo.x < 3.5 ? nudos(x) : espiral(x);
luz += pasa * m.rgb * paso * uGas.z;
pasa *= exp(-m.a * paso);
if (t < -b) antesDelCentro = pasa;
if (pasa < 0.01) break;
t += paso;
}
} else if (a > -b) antesDelCentro = 1.0;
luz += antesDelCentro * uModo.z * (3.0 * exp(-cerca * 5200.0) + 0.5 * exp(-cerca * 420.0) + 0.05 * exp(-cerca * 30.0)) * uTinteC;
if (uModo.w > 0.0) luz += uModo.w * chorros(o, d, uForma.w, 1.75, 17.0) * mix(vec3(1.0, 0.42, 0.34), vec3(0.55, 0.75, 1.0), 0.35);
luz += pasa * cielo(d);
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
const BINARIA = BASE + `
uniform vec4 uRoche;       // masa 1, masa 2, gravedad de referencia de la estrella 1, posición de L1
uniform vec4 uSuperficies; // potencial en la superficie de cada estrella (0: la 1 es un punto redondo) y radio que la encierra
uniform vec4 uAcretor;     // radio de la estrella 1, radio del disco, resplandor, estallido
uniform vec2 uCurva[${N_CHORRO}];
vec4 potencial(vec3 x) {   // gradiente y valor
vec3 a = x + vec3(uRoche.y, 0.0, 0.0), b = x - vec3(uRoche.x, 0.0, 0.0);
float ra = max(length(a), 0.004), rb = max(length(b), 0.004);
vec3 g = -uRoche.x * a / (ra * ra * ra) - uRoche.y * b / (rb * rb * rb) + vec3(x.x, 0.0, x.z);
return vec4(g, uRoche.x / ra + uRoche.y / rb + 0.5 * dot(x.xz, x.xz));
}
float superficie(vec3 o, vec3 d, vec3 centro, float nivel, float alcance, float lado) {
vec3 a = o - centro;
float b = dot(a, d), h = b * b - dot(a, a) + alcance * alcance;
if (h < 0.0) return -1.0;
float t = max(0.0, -b - sqrt(h)), fin = -b + sqrt(h);
float falta = lado * (o.x - uRoche.w), ritmo = lado * d.x;
if (abs(ritmo) > 0.00001) {
if (ritmo > 0.0) t = max(t, -falta / ritmo); else fin = min(fin, -falta / ritmo);
} else if (falta < 0.0) return -1.0;
float masa = lado < 0.0 ? uRoche.x : uRoche.y;
float escala = max(1.0, nivel * alcance / (3.0 * masa));
for (int i = 0; i < 72; i++) {
if (t > fin) return -1.0;
vec3 x = o + t * d;
float f = (1.0 - potencial(x).w / nivel) * escala;
if (f < 0.0006) return t;
t += max(0.001, 0.95 * length(x - centro) * f);
}
return -1.0;
}
void main() {
vec3 o, d;
rayo(o, d);
vec3 luz = cielo(d);
float s = sin(uModo.y), c = cos(uModo.y);
o = vec3(c * o.x - s * o.z, o.y, s * o.x + c * o.z);
d = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
o.x += uForma.x;
vec3 centro1 = vec3(-uRoche.y, 0.0, 0.0), centro2 = vec3(uRoche.x, 0.0, 0.0);
bool contacto = uModo.x < 0.5, forma = uSuperficies.x > 0.0;
float corte = 1.0e6;
float t1 = forma ? superficie(o, d, centro1, uSuperficies.x, uSuperficies.z, -1.0) : -1.0;
float t2 = superficie(o, d, centro2, uSuperficies.y, uSuperficies.w, 1.0);
if (max(t1, t2) > 0.0) {
bool una = t1 > 0.0 && (t2 < 0.0 || t1 < t2);
corte = una ? t1 : t2;
vec3 x = o + corte * d;
vec3 g = potencial(x).xyz;
float fuerza = length(g), radio = una ? uAcretor.x : uModo.z;
vec3 n = -g / max(fuerza, 0.0001);
n = dot(n, d) > 0.0 ? -n : n;
float mu = max(0.0, -dot(n, d));
float oscuro = pow(clamp(fuerza / (una ? uRoche.z : uForma.y), 0.02, 1.4), 0.45);
vec3 q = (x - (una ? centro1 : centro2)) * max(uForma.z, 1.4 / radio) + (una ? 9.0 : 0.0);
float gas = fbm(q + 17.0 + vec3(0.0, 0.10 * uTiempo, 0.0));
vec3 base = mix(uTinteB, uTinteA, contacto ? smoothstep(-0.08, 0.08, x.x - uRoche.w) : una ? 0.0 : 1.0);
float grano = fbm(2.6 * q + 2.0 * gas + vec3(0.06 * uTiempo, 0.0, 41.0));
vec3 detras = luz;
luz = base * mix(base, vec3(1.0), 0.35 * mu) * oscuro * (0.22 + 0.78 * mu) * (0.55 + 0.75 * gas + 0.9 * uForma.w * (grano - 0.35) + 0.25 * (1.0 - uForma.w)) * 2.1;
if (!contacto) {
vec3 hacia = normalize((una ? centro2 : centro1) - x);
luz += (una ? uModo.w : uGas.y) * max(0.0, dot(n, hacia)) * mix(una ? uTinteA : uTinteB, base, 0.35) * (0.5 + 0.5 * mu);
}
luz = mix(detras + 0.30 * base, luz, cubre(mu, pixelEn(uDistancia) / radio));
} else {
vec3 g2 = o - centro2, g1 = o - centro1;
luz += 0.30 * uTinteA * exp(-9.0 * max(0.0, length(g2 - dot(g2, d) * d) - 0.95 * uModo.z));
if (forma) luz += 0.30 * uTinteB * exp(-9.0 * max(0.0, length(g1 - dot(g1, d) * d) - 0.95 * uAcretor.x));
}
if (!contacto) {
vec3 oa = o - centro1;
float ba = dot(oa, d);
float te = forma ? -1.0 : esfera(oa, d, uAcretor.x);
float tp = abs(d.y) > 0.0005 ? -o.y / d.y : -1.0;
vec3 x = o + tp * d;
float r = length(x.xz - centro1.xz);
vec4 plano = vec4(0.0);
if (tp > 0.0 && tp < corte) {
if (uGas.x > 0.0 && r < uAcretor.y && r > uAcretor.x) {
float f = r / uAcretor.y;
float textura = 0.0;
for (int k = 0; k < 2; k++) {
float m = fract(uTiempo / 9.0 + 0.5 * float(k));
float w = atan(x.z, x.x - centro1.x) + 9.0 * m * 0.45 / (0.12 + f * sqrt(f));
textura += (1.0 - abs(2.0 * m - 1.0)) * ruido(vec3(3.0 * cos(w), 3.0 * sin(w), 9.0 * f + 7.0 * float(k)) + 20.0);
}
float calor = pow(clamp(0.16 / (f + 0.05), 0.0, 1.0), 0.75);
vec3 color = mix(uTinteC, uTinteB, smoothstep(0.12, 0.75, calor));
float borde = 1.0 - smoothstep(0.88, 1.0, f);
plano = vec4(color * (0.22 + 2.6 * calor) * (0.45 + 1.1 * textura) * borde * uGas.x, 0.85 * borde * min(1.0, 2.0 * uGas.x));
}
if (uGas.z > 0.0) {
float cerca = 99.0;
for (int i = 0; i < ${N_CHORRO - 1}; i++) {
vec2 u = uCurva[i], v = uCurva[i + 1] - u;
float k = clamp(dot(x.xz - u, v) / max(dot(v, v), 0.00001), 0.0, 1.0);
cerca = min(cerca, length(x.xz - u - k * v) / (0.014 + 0.012 * (1.0 - (float(i) + k) / 11.0)));
}
float hilo = uGas.z * exp(-cerca * cerca) * (0.8 + 0.4 * ruido(vec3(x.xz * 22.0, 3.0 * uTiempo)));
plano.rgb += hilo * mix(uTinteC, uTinteA, 0.4) * 1.5;
plano.a = max(plano.a, 0.6 * hilo);
}
}
float ea = length(oa - ba * d);
bool visible = -ba < corte;
if (te > 0.0 && te < corte) {
vec3 n = (oa + te * d) / uAcretor.x;
float mu = max(0.0, -dot(n, d));
float grano = fbm(9.0 * n + 2.0 * fbm(n * 4.0 + 9.0) + vec3(0.06 * uTiempo, 0.0, 9.0));
vec3 cuerpo = uTinteB * mix(uTinteB, vec3(1.0), 0.35 * mu) * (0.22 + 0.78 * mu) * (0.65 + 0.8 * grano) * 2.4;
cuerpo = mix(luz + (0.3 + uAcretor.z) * uTinteB, cuerpo, cubre(mu, pixelEn(uDistancia) / uAcretor.x));
luz = tp > 0.0 && tp < te ? mix(cuerpo, vec3(0.0), plano.a) + plano.rgb : cuerpo;
} else {
luz = luz * (1.0 - plano.a) + plano.rgb;
if (visible && !forma) luz += uAcretor.z * (0.9 * exp(-max(0.0, ea - uAcretor.x) * 60.0) + 0.16 * exp(-max(0.0, ea - uAcretor.x) * 11.0)) * uTinteB;
}
if (uGas.w > 0.0) luz += uGas.w * chorros(oa, d, 0.035, 0.9, 13.0) * vec3(0.5, 0.65, 1.0);
if (uAcretor.w > 0.0) {
float e = uAcretor.w;
float R = 0.05 + 1.7 * (1.0 - exp(-2.4 * e));
float f = 0.0;
if (e < 1.0) f = pow(1.0 - e, 1.6);
luz += f * (2.6 * exp(-9.0 * e) + 0.2) * exp(-2.2 * ea) * vec3(1.0, 0.93, 0.85);
float z = R * R - ea * ea;
if (z > 0.0) {
float largo = sqrt(z) - sqrt(max(0.0, 0.90 * R * R - ea * ea));
vec3 n = normalize(oa + (-ba - sqrt(z)) * d);
luz += f * 1.3 * largo / R * (0.3 + 1.2 * pow(cresta(n * 5.0 + ruido(n * 7.0)), 2.0)) * mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.28, 0.2), e);
}
}
}
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
const FUSION = BASE + `
uniform vec4 uCuerpos;  // x, z de cada cuerpo
uniform vec4 uRadios;   // radio de cada cuerpo, avance tras el choque, deformación
uniform float uLente;   // 1: la luz se curva; 0: esquema con rayos rectos
float bulto(vec3 c) {
float p2 = dot(c.xz, c.xz);
if (uRadios.w == 0.0 || p2 < 1.0e-10) return 1.0;
return 1.0 + uRadios.w * sin(2.0 * atan(c.z, c.x) + 9.0 * uTiempo) * p2 / max(dot(c, c), 0.0001);
}
float seguir(vec3 c1, vec3 c2, vec3 x, inout vec3 d) {
float hondo = 0.0;
for (int i = 0; i < 110; i++) {
vec3 a = x - c1, b = x - c2;
float ra = max(length(a), 0.0001), rb = max(length(b), 0.0001), sa = uRadios.x * bulto(a), sb = uRadios.y * bulto(b);
float pozo = sa / ra + sb / rb;
hondo = max(hondo, pozo);
if (pozo > 1.0) return 1.0;
if (dot(x, d) > 0.0 && dot(x, x) > 40.0) break;
float paso = clamp(0.15 * min(ra - 0.75 * sa, rb - 0.75 * sb), 0.006, 0.9);
vec3 ha = cross(a, d), hb = cross(b, d);
d -= paso * 1.5 * (sa * dot(ha, ha) * a / (ra * ra * ra * ra * ra) + sb * dot(hb, hb) * b / (rb * rb * rb * rb * rb));
x += paso * d;
}
d = normalize(d);
return min(hondo, 0.999);
}
float bola(vec3 o, vec3 d, vec3 centro, float r, inout vec3 luz, float halo) {
vec3 c = o - centro;
float b = dot(c, d);
vec3 pc = c - b * d;
float borde = max(r * bulto(pc), 0.0001), lejos = length(pc) / borde;
if (r <= 0.0 || b > 0.0) return 1.0e6;
if (lejos < 1.0) luz = vec3(0.55, 0.78, 1.0) * 0.9 * smoothstep(0.90, 0.99, lejos);
else luz += halo * vec3(0.55, 0.78, 1.0) * 0.5 * exp(-(lejos - 1.0) * 22.0);
return lejos < 1.0 ? -b - sqrt(max(0.0, borde * borde - dot(pc, pc))) : 1.0e6;
}
vec3 esquema(vec3 x, vec3 c1, vec3 c2) {
float r = length(x.xz), a = r > 0.0001 ? atan(x.z, x.x) : 0.0;
vec3 luz = vec3(0.0);
for (int k = 0; k < 2; k++) {
vec3 c = k == 0 ? c1 : c2;
float rc = length(c);
if (rc < 0.02) continue;
float atras = mod(a - atan(c.z, c.x), 6.2831853);
luz += (k == 0 ? vec3(1.0, 0.62, 0.25) : vec3(0.35, 0.75, 1.0)) * 1.1 * exp(-0.55 * atras) * exp(-cuadrado((r - rc * (1.0 + 0.012 * atras)) / 0.011));
}
float onda = cos(2.0 * (a - uModo.w) - 8.0 * r);
float cresta = smoothstep(0.55, 1.0, onda);
return luz + uModo.z * 28.0 * vec3(0.30, 0.55, 0.85) * 0.22 * (cresta + 0.12) * smoothstep(0.45, 0.9, r) * exp(-0.55 * r);
}
vec3 fondo(vec3 d) {
float franja = exp(-cuadrado((d.y * 0.86 + d.x * 0.42 - 0.02) / 0.30));
float nube = fbm(d * 5.0 + 3.0), polvo = fbm(d * 8.0 + 21.0);
vec3 luz = cielo(d) * 1.3 + cielo(d.zxy * 1.31) * franja;
return luz + franja * (0.05 + 0.50 * nube * nube) * (1.0 - 0.75 * smoothstep(0.45, 0.65, polvo)) * mix(vec3(0.46, 0.40, 0.55), vec3(0.75, 0.58, 0.42), nube);
}
vec4 cuerpo(vec3 o, vec3 d, vec3 centro, float r, float brillo) {
vec3 c = o - centro;
float t = r > 0.0 ? esfera(c, d, r) : -1.0;
if (t > 0.0) {
vec3 n = (c + t * d) / r;
float mu = max(0.0, -dot(n, d));
return vec4(brillo * uTinteA * (0.35 + 0.65 * mu) * (0.6 + 0.8 * fbm(n * 4.0 + vec3(0.0, 0.2 * uTiempo, 9.0))), t);
}
return vec4(0.0, 0.0, 0.0, -1.0);
}
vec3 brilloDe(vec3 o, vec3 d, vec3 centro, float r, float nitidez) {
vec3 c = o - centro;
float b = dot(c, d);
return r > 0.0 && b < 0.0 ? uTinteA * exp(-nitidez * max(0.0, length(c - b * d) - r)) : vec3(0.0);
}
void main() {
vec3 o, d;
rayo(o, d);
vec3 c1 = vec3(uCuerpos.x, 0.0, uCuerpos.y), c2 = vec3(uCuerpos.z, 0.0, uCuerpos.w);
float e = uRadios.z;
float b = dot(o, d), cerca = max(0.0, dot(o, o) - b * b), rb = sqrt(cerca);
vec3 luz;
if (uModo.x > 0.5 && uModo.x < 1.5) {
if (uLente < 0.5) {
luz = 0.5 * cielo(d);
float tp = abs(d.y) > 0.0005 ? -o.y / d.y : -1.0;
vec3 plano = tp > 0.0 ? esquema(o + tp * d, c1, c2) * (1.0 - smoothstep(3.0, 6.0, length(o + tp * d))) : vec3(0.0);
bool antes = dot(c1, o) < dot(c2, o);
float unidos = 1.0 - smoothstep(0.0, 1.1 * (uRadios.x + uRadios.y), length(c1 - c2));
float r1 = uRadios.x + unidos * uRadios.y, r2 = uRadios.y > 0.0 ? uRadios.y + unidos * uRadios.x : 0.0;
float corte = bola(o, d, antes ? c1 : c2, antes ? r1 : r2, luz, antes ? 1.0 : 1.0 - unidos);
corte = min(corte, bola(o, d, antes ? c2 : c1, antes ? r2 : r1, luz, antes ? 1.0 - unidos : 1.0));
if (tp < corte) luz += plano;
gl_FragColor = vec4(salida(luz), 1.0);
return;
}
vec3 v = d;
float hondo = seguir(c1, c2, o, v);
vec3 pc = o - b * d;
float onda = uModo.z * sin(8.0 * rb - uModo.y) * exp(-0.7 * rb) * smoothstep(0.25, 0.7, rb);
v = normalize(v + onda * pc / max(rb, 0.05));
float aro = cuadrado(cuadrado(smoothstep(0.56, 0.67, hondo)));
luz = hondo >= 1.0 ? vec3(0.0) : 2.6 * fondo(v) * (1.0 + 2.2 * onda) + aro * 0.22 * vec3(0.8, 0.85, 1.0);
gl_FragColor = vec4(salida(luz), 1.0);
return;
}
luz = cielo(d);
float corte = 1.0e6;
float nitidez = uModo.x < 0.5 ? 16.0 : 7.0;
vec4 u = cuerpo(o, d, c1, uRadios.x, uForma.x), w = cuerpo(o, d, c2, uRadios.y, uForma.x);
if (u.w > 0.0) { luz = u.rgb; corte = u.w; }
if (w.w > 0.0 && w.w < corte) { luz = w.rgb; corte = w.w; }
if (corte > 1.0e5) luz += uForma.y * (brilloDe(o, d, c1, uRadios.x, nitidez) + brilloDe(o, d, c2, uRadios.y, nitidez));
if (e > 0.0) {
float apaga = 1.0 - smoothstep(0.80, 1.0, e);
float R = uForma.z * (0.10 + 1.0 - exp(-2.6 * e));
luz += apaga * (5.0 * exp(-22.0 * e) + 0.9 * exp(-5.0 * e)) * exp(-3.0 * rb) * vec3(0.85, 0.92, 1.0);
float medio = R * R - cerca;
if (medio > 0.0 && uForma.w > 0.0) {
float z = sqrt(medio), paso = 2.0 * z / 56.0;
float t = -b - z + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
vec3 nube = vec3(0.0);
float pasa = 1.0;
for (int i = 0; i < 56; i++) {
vec3 x = (o + t * d) / R;
float r = length(x);
vec3 n = x / max(r, 0.001);
float f = filamentos(x, 3.6, 3.0);
float polar = smoothstep(0.45, 0.85, abs(n.y));
float gas = (1.0 - smoothstep(0.72, 1.0, r + 0.25 * (ruido(n * 5.0 + 3.0) - 0.5))) * smoothstep(0.05, 0.6, r);
float vivo = mix(exp(-1.2 * e), exp(-5.0 * e), polar);
vec3 color = mix(uTinteB, uTinteC, polar * uGas.x);
float denso = gas * (0.10 + 2.2 * f);
nube += pasa * paso / R * denso * vivo * color * 5.0;
pasa *= exp(-uGas.y * denso * paso / R);
t += paso;
}
luz = luz * mix(1.0, pasa, apaga) + apaga * uForma.w * nube;
}
if (uGas.z > 0.0) {
float avance = min(1.0, 5.0 * e);
luz += apaga * uGas.z * chorros(o, d, uGas.w, 0.1 + 2.1 * avance, 0.0) * vec3(0.75, 0.85, 1.0) * (0.35 + 1.6 * exp(-3.0 * e));
}
}
gl_FragColor = vec4(salida(luz), 1.0);
}
`;
module.exports = { N_CHORRO, GLSL: { cuerpo: CUERPO, gas: GAS, binaria: BINARIA, fusion: FUSION } };
return module.exports;
})({ exports: {} }, pedir);

piezas['./escenas.js'] = (function (module, require) {
'use strict';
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
function cuello(r, potencial) {
let a = 0, b = 0.6;
for (let i = 0; i < 20; i++) {
const y = (a + b) / 2;
if (r.m1 / Math.hypot(r.l1 + r.m2, y) + r.m2 / Math.hypot(r.l1 - r.m1, y) + 0.5 * r.l1 ** 2 > potencial) a = y; else b = y;
}
return b;
}
function pareja(o, a) {
let p = preparados.get(o);
if (!p) {
const d = o.datos, masas = dibujables(d.masa_msol, d.masa2_msol), r = roche(...(a.invertida ? masas.reverse() : masas));
const comun = a.modo === 0 ? r.potencial1 - (a.lleno || 0) * (r.potencial1 - r.potencial2) : 0;
const radio = a.radio || (d.radio_rsol || 0) / orbita(d).separacion_rsol;
const medir = (r, pedido) => {
const potencial = comun || (pedido ? superficieEn(r, pedido) : r.potencial1);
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
function colores(o, colorTemperatura) {
const a = aspectoDe(o), d = o.datos;
const r = { a: a.a, b: a.b, c: a.c };
if (!colorTemperatura) return r;
const poner = (k, t) => { if (t > 0) r[k] = colorTemperatura(t); };
if (a.motor === 'binaria') {
poner('a', a.teffA || !a.automatico && d.teff2_k);
poner('b', a.teffB || !a.automatico && d.teff_k);
} else if (a.motor === 'cuerpo' && a.modo === 1) {
poner('a', d.teff_max_k || a.teffA);
poner('b', 0.72 * d.teff_min_k || a.teffB);
} else if (a.motor === 'cuerpo' && a.modo === 2) { poner('a', 1.1 * d.teff_k); poner('b', 0.8 * d.teff_k); }
else if (o.tipo === 'extrema' && a.modo === 3) poner('c', d.teff_k);
return r;
}
const vuelta = a => a.vuelta || (a.motor === 'cuerpo' ? CICLO_PULSO : CICLO_ORBITA);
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
gl.uniform4f(u.Forma, a.automatico ? 0 : 0.5 * (p.r.m1 - p.r.m2), otra.gravedad, 5, a.rugosidad || 0);
gl.uniform4f(u.Acretor, una.radio, a.disco || 0, a.resplandor || 0, ciclo > 0.3 && ciclo < 0.85 ? (ciclo - 0.3) / 0.55 : 0);
gl.uniform4f(u.Gas, a.brilloDisco || 0, a.refleja || 0, a.chorro || 0, a.lanza || 0);
gl.uniform2fv(u.Curva, p.curva);
return;
}
const d = o.datos;
const m1 = d.masa_msol || 1, m2 = d.masa2_msol || (a.modo === 2 ? 0.3 : 1);
const f = fusion(a, [m1, m2, d.masa_final_msol || 0.95 * (m1 + m2)], tiempo / CICLO_FUSION % 1);
const onda = a.modo === 1 ? 0.035 * (f.e ? Math.exp(-10 * f.e) : 0.25 / Math.max(0.25, f.falta ** 0.25)) : 0;
gl.uniform4f(u.Modo, a.modo, 5 * tiempo, onda, f.giro);
gl.uniform1f(u.Lente, curva ? 1 : 0);
gl.uniform4fv(u.Cuerpos, f.cuerpos);
gl.uniform4f(u.Radios, f.r1, f.r2, f.e, f.temblor);
}
function ritmo(o) {
const a = usa(o) ? aspectoDe(o) : null;
if (!a) return null;
if (a.motor === 'fusion') return { clase: 'fusion', segundos: CICLO_FUSION };
const segundos = vuelta(a), dias = a.motor === 'binaria' ? orbita(o.datos).periodo_orbital_d : a.modo === 4 ? o.datos.periodo_orbital_d : 0;
if (dias) return { clase: 'orbita', segundos, factor: dias * 86400 / segundos };
if (o.datos.periodo_pulso_d) return { clase: 'pulso', segundos, factor: o.datos.periodo_pulso_d * 86400 / segundos };
return null;
}
const compas = o => clave(o) === 'fusion' ? { vueltas: aspectoDe(o).vueltas, ciclo: CICLO_FUSION, choque: CHOQUE } : null;
const api = { GLSL, NOMBRES, CHOQUE, usa, clave, colores, pintar, ritmo, vuelta, roche, caida, separacion, fusion, compas };
module.exports = api;
return module.exports;
})({ exports: {} }, pedir);

piezas['./compactos.js'] = (function (module, require) {
'use strict';
const contexto = require('./lienzo.js');
const { lanzar, esperar, enlazado } = require('./programas.js');
const { crearControl, mismoObjeto, idDe, vigilarPreparacion, vigilante: medirRitmo } = require('./control.js');
const {
positivo, colorTemperatura, derivar, giro, RADIO_NEUTRONES_KM, RADIO_SOL_KM, UA_KM, PC_AL, PC_KM
} = require('./fisica.js');
const TAU = 2 * Math.PI;
const PIXELES_MAX = 1.2e6;
const escenas = require('./escenas.js');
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
entrada.esperas = 1;
programas.set(k, entrada);
entrada.dejarDeVigilar = vigilarPreparacion(canvas, () => programas.delete(k));
const vigente = () => programas.get(k) === entrada;
entrada.tarea = esperar(gl, [entrada.p], vigente, () => entrada.listo).then(estado => {
entrada.esperas = 0;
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
function orientar(g, eje) {
const [sg, cg, se, ce] = [Math.sin(g), Math.cos(g), Math.sin(eje), Math.cos(eje)];
return [cg * ce, cg * se, -sg, -se, ce, 0, sg * ce, sg * se, cg];
}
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
return module.exports;
})({ exports: {} }, pedir);

piezas['./gravedad.js'] = (function (module, require) {
'use strict';
const GM_SOL = 1.32712440018e11;          // km³/s²
const { UA_KM: UA, PC_KM: PC, RADIO_SOL_KM: RSOL } = require('./fisica.js');
const C = 299792.458, DIA = 86400, MA = 31557600e6;
const TAU = 2 * Math.PI, RAD = Math.PI / 180;
const unidades = (longitud, tiempo, km, s) => ({
longitud, tiempo, km, s,
G: GM_SOL * s * s / km ** 3,            // por masa solar
c: C * s / km, kms: s / km              // kms: una velocidad de 1 km/s en estas unidades
});
const UNIDADES = {
sistema: unidades('ua', 'd', UA, DIA), cumulo: unidades('pc', 'ma', PC, MA),
galaxia: unidades('kpc', 'ma', 1000 * PC, MA), marea: unidades('rsol', 'd', RSOL, DIA)
};
function sinhMenos(x) {
if (Math.abs(x) > 0.5) return Math.sinh(x) - x;
const x2 = x * x;
let t = x * x2 / 6, s = t;
for (let n = 4; Math.abs(t) > 1e-17 * Math.abs(s); n += 2) { t *= x2 / (n * (n + 1)); s += t; }
return s;
}
function anomalia(M, e) {
if (e > 1) {
const m = Math.abs(M), d = e - 1;
if (!m) return 0;
const f = H => d * Math.sinh(H) + sinhMenos(H) - m, df = H => d * Math.cosh(H) + 2 * Math.sinh(H / 2) ** 2;
const asinhDe = (num, den) => Number.isFinite(num / den) ? Math.asinh(num / den) : Math.LN2 + Math.log(num) - Math.log(den);
let a = 0, b = Math.min(asinhDe(m, d), Math.cbrt(6) * Math.cbrt(m) + Math.asinh(m)), H = Math.min(asinhDe(m, e), b);
for (let i = 0; i < 200; i++) {
const v = f(H);
if (v > 0) b = H; else a = H;
let nueva = H - v / df(H);
if (!(nueva > a && nueva < b)) nueva = (a + b) / 2;
if (Math.abs(nueva - H) <= 1e-15 * Math.abs(nueva) || b - a <= 1e-15 * b) { H = nueva; break; }
H = nueva;
}
if (!Number.isFinite(Math.sinh(H))) H = a;
return Math.sign(M) * H;
}
M = Math.atan2(Math.sin(M), Math.cos(M));
let a = -Math.PI, b = Math.PI, E = e < 0.8 ? M : Math.sign(M || 1) * Math.PI;
for (let i = 0; i < 80; i++) {
const f = E - e * Math.sin(E) - M;
if (f > 0) b = E; else a = E;
let nueva = E - f / (1 - e * Math.cos(E));
if (!(nueva >= a && nueva <= b)) nueva = (a + b) / 2;
if (Math.abs(nueva - E) < 1e-15 * (1 + Math.abs(E))) return nueva;
E = nueva;
}
return E;
}
function ejes(i, nodo, periastro) {
const [co, so, cn, sn, ci, si] = [Math.cos(periastro), Math.sin(periastro), Math.cos(nodo), Math.sin(nodo), Math.cos(i), Math.sin(i)];
return [[co * cn - so * sn * ci, co * sn + so * cn * ci, so * si], [-so * cn - co * sn * ci, -so * sn + co * cn * ci, co * si]];
}
function deElementos(mu, { a, e = 0, i = 0, nodo = 0, periastro = 0, media = 0 }) {
const E = anomalia(media, e), n = Math.sqrt(mu / Math.abs(a) ** 3);
let x, y, vx, vy;
if (e > 1) {
const ch = Math.cosh(E), sh = Math.sinh(E), b = -a * Math.sqrt(e * e - 1), E1 = n / (e * ch - 1);
[x, y, vx, vy] = [-a * (e - ch), b * sh, a * sh * E1, b * ch * E1];
} else {
const c = Math.cos(E), s = Math.sin(E), b = a * Math.sqrt((1 - e) * (1 + e)), E1 = n / (1 - e * c);
[x, y, vx, vy] = [a * (c - e), b * s, -a * s * E1, b * c * E1];
}
const [P, Q] = ejes(i, nodo, periastro);
return { x: P.map((p, k) => p * x + Q[k] * y), v: P.map((p, k) => p * vx + Q[k] * vy) };
}
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ajustado = (n, d) => Math.max(-1, Math.min(1, n / d));
const vuelta = a => (a % TAU + TAU) % TAU;
function aElementos(mu, x, v) {
const r = Math.hypot(...x), h = cruz(x, v), H = Math.hypot(...h), v2 = punto(v, v), rv = punto(x, v);
const exc = x.map((p, k) => ((v2 - mu / r) * p - rv * v[k]) / mu), e = Math.hypot(...exc), a = 1 / (2 / r - v2 / mu);
if (!(H > 0) || !Number.isFinite(a)) return null;
const i = Math.acos(ajustado(h[2], H)), N = Math.hypot(h[0], h[1]);
const nodoDefinido = N > 1e-12 * H, nodo = nodoDefinido ? Math.atan2(h[0], -h[1]) : 0;
const u = [Math.cos(nodo), Math.sin(nodo), 0], w = cruz(h.map(c => c / H), u);
const periastro = e > 1e-10 ? Math.atan2(punto(exc, w), punto(exc, u)) : 0;
const f = Math.atan2(punto(x, w), punto(x, u)) - periastro;
let media;
if (e < 1) {
const E = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(f), e + Math.cos(f));
media = vuelta(E - e * Math.sin(E));
} else {
const E = Math.asinh(rv / (e * Math.sqrt(mu * Math.abs(a))));
media = e * Math.sinh(E) - E;
}
return { a, e, i, nodo: vuelta(nodo), periastro: vuelta(periastro), media, nodoDefinido };
}
const SERIE = [2, 4, 6, 8, 10, 12, 14, 16];
class Cuerpos {
constructor(G, c, { precision = 1e-11, relatividad = true } = {}) {
Object.assign(this, { G, c, precision, relatividad, tiempo: 0, n: 0, m: [], r: [], eventos: [], paso: 0, evaluaciones: 0 });
this.y = new Float64Array(0);
}
poner(m, r, x, v) {
const n = this.n, y = new Float64Array(6 * (n + 1));
for (let k = 0; k < 3 * n; k++) { y[k] = this.y[k]; y[3 * (n + 1) + k] = this.y[3 * n + k]; }
for (let k = 0; k < 3; k++) { y[3 * n + k] = x[k]; y[3 * (n + 1) + 3 * n + k] = v[k]; }
this.m.push(m);
this.r.push(r);
this.n = n + 1;
this.memoria(y);
}
quitar(i) {
const n = this.n, y = new Float64Array(6 * (n - 1));
for (let j = 0, k = 0; j < n; j++) if (j !== i) {
for (let d = 0; d < 3; d++) {
y[3 * k + d] = this.y[3 * j + d]; y[3 * (n - 1) + 3 * k + d] = this.y[3 * n + 3 * j + d];
}
k++;
}
this.m.splice(i, 1);
this.r.splice(i, 1);
this.n = n - 1;
this.memoria(y);
}
memoria(y, previo = y.slice()) {
this.y = y;
const nuevo = () => new Float64Array(y.length);
Object.assign(this, { f0: nuevo(), f: nuevo(), a: nuevo(), b: nuevo(), tabla: SERIE.map(nuevo), previo });
this.paso = 0;
}
x(i) { return [0, 1, 2].map(k => this.y[3 * i + k]); }
v(i) { return [0, 1, 2].map(k => this.y[3 * (this.n + i) + k]); }
fijar(i, x, v) {
for (let k = 0; k < 3; k++) { this.y[3 * i + k] = x[k]; this.y[3 * (this.n + i) + k] = v[k]; }
this.paso = 0;
}
centro(lista = this.m.map((_, i) => i)) {
let M = 0;
const x = [0, 0, 0], v = [0, 0, 0];
for (const i of lista) {
M += this.m[i];
for (let k = 0; k < 3; k++) { x[k] += this.m[i] * this.y[3 * i + k]; v[k] += this.m[i] * this.y[3 * (this.n + i) + k]; }
}
if (!(M > 0)) return { masa: 0, x: lista.length ? [0, 1, 2].map(k => lista.reduce((t, i) => t + this.y[3 * i + k], 0) / lista.length) : [0, 0, 0],
v: lista.length ? [0, 1, 2].map(k => lista.reduce((t, i) => t + this.y[3 * (this.n + i) + k], 0) / lista.length) : [0, 0, 0] };
return { masa: M, x: x.map(c => c / M), v: v.map(c => c / M) };
}
centrar() {
const { x, v } = this.centro();
for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) { this.y[3 * i + k] -= x[k]; this.y[3 * (this.n + i) + k] -= v[k]; }
}
derivar(y, f) {
const { n, m, G } = this, p = 3 * n;
this.evaluaciones++;
for (let k = 0; k < p; k++) { f[k] = y[p + k]; f[p + k] = 0; }
for (let i = 0; i < n; i++) {
for (let j = i + 1; j < n; j++) {
const dx = y[3 * j] - y[3 * i], dy = y[3 * j + 1] - y[3 * i + 1], dz = y[3 * j + 2] - y[3 * i + 2];
const r2 = dx * dx + dy * dy + dz * dz, g = G / (r2 * Math.sqrt(r2)), gi = g * m[j], gj = g * m[i];
const a = p + 3 * i, b = p + 3 * j;
f[a] += gi * dx; f[a + 1] += gi * dy; f[a + 2] += gi * dz;
f[b] -= gj * dx; f[b + 1] -= gj * dy; f[b + 2] -= gj * dz;
}
}
if (this.relatividad) this.corregir(y, f);
}
corregir(y, f) {
const { n, m, G } = this, p = 3 * n, c2 = this.c * this.c;
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
const M = m[i] + m[j];
if (!(M > 0)) continue;
const mu = G * M, nu = m[i] * m[j] / (M * M), a = 3 * i, b = 3 * j;
const x = y[a] - y[b], Y = y[a + 1] - y[b + 1], z = y[a + 2] - y[b + 2];
const u = y[p + a] - y[p + b], v = y[p + a + 1] - y[p + b + 1], w = y[p + a + 2] - y[p + b + 2];
const r = Math.sqrt(x * x + Y * Y + z * z), v2 = u * u + v * v + w * w, rr = (x * u + Y * v + z * w) / r;
const q = mu / (c2 * r * r);
const A = q * ((4 + 2 * nu) * mu / r - (1 + 3 * nu) * v2 + 1.5 * nu * rr * rr) / r, B = q * (4 - 2 * nu) * rr;
const fi = m[j] / M, fj = m[i] / M, dx = A * x + B * u, dy = A * Y + B * v, dz = A * z + B * w;
f[p + a] += dx * fi; f[p + a + 1] += dy * fi; f[p + a + 2] += dz * fi;
f[p + b] -= dx * fj; f[p + b + 1] -= dy * fj; f[p + b + 2] -= dz * fj;
}
}
escala() {
const { n, m, y, G } = this, p = 3 * n;
let menor = Infinity;
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
let r2 = 0, v2 = 0;
for (let k = 0; k < 3; k++) { r2 += (y[3 * j + k] - y[3 * i + k]) ** 2; v2 += (y[p + 3 * j + k] - y[p + 3 * i + k]) ** 2; }
const mu = G * (m[i] + m[j]);
if (v2 > 0 && r2 > 0) menor = Math.min(menor, r2 / v2);
if (mu > 0) menor = Math.min(menor, Math.sqrt(r2) ** 3 / mu);
}
return Math.sqrt(menor);
}
intentar(h, { talla, rapidez }) {
const { y, f0, f, tabla } = this, n = y.length, p = n / 2;
let { a, b } = this, anterior = Infinity;
for (let j = 0; j < SERIE.length; j++) {
const pasos = SERIE[j], s = h / pasos;
for (let k = 0; k < n; k++) { a[k] = y[k]; b[k] = y[k] + s * f0[k]; }
for (let q = 1; q < pasos; q++) {
this.derivar(b, f);
for (let k = 0; k < n; k++) { const t = a[k] + 2 * s * f[k]; a[k] = b[k]; b[k] = t; }
}
this.derivar(b, f);
const fila = tabla[j];
for (let k = 0; k < n; k++) fila[k] = 0.5 * (a[k] + b[k] + s * f[k]);
let error = 0;
for (let q = j - 1; q >= 0; q--) {
const razon = 1 / ((SERIE[j] / SERIE[q]) ** 2 - 1), alta = tabla[q + 1], baja = tabla[q];
for (let k = 0; k < n; k++) baja[k] = alta[k] + (alta[k] - baja[k]) * razon;
}
if (j > 2) {
for (let i = 0; i < this.n; i++) for (const d of [3 * i, p + 3 * i]) {
const e = Math.hypot(tabla[0][d] - tabla[1][d], tabla[0][d + 1] - tabla[1][d + 1], tabla[0][d + 2] - tabla[1][d + 2]);
const escala = d < p ? talla : rapidez;
error = Math.max(error, e / (escala * this.precision));
}
if (error <= 1) return { error, orden: 2 * j + 1 };
if (!(error < 1e4 * anterior) || !Number.isFinite(error)) return { error: Infinity, orden: 3 };
anterior = error;
}
}
return { error: anterior, orden: 2 * SERIE.length - 1 };
}
avanzar(dt, tope = Infinity, hasta = Infinity) {
const fin = this.tiempo + dt, sentido = Math.sign(dt), desde = this.evaluaciones, inicio = this.tiempo;
if (!dt || !this.n) return true;
while (sentido * (fin - this.tiempo) > 1e-13 * Math.abs(dt)) {
if (!this.paso) this.unirContactos(this.tocando());
if (this.n === 1) {
for (let k = 0; k < 3; k++) this.y[k] += (fin - this.tiempo) * this.y[3 + k];
break;
}
if (this.evaluaciones - desde > tope) return false;
if (this.tiempo !== inicio && Date.now() > hasta) return false;
const natural = this.escala();
if (!(natural > 0)) return false;
const cercano = this.parCercano();
let h = Math.min(this.paso || 0.5 * natural, 4 * natural);
const resto = Math.abs(fin - this.tiempo), cabe = h >= resto;
if (cabe) h = resto;
if (this.tiempo + sentido * h === this.tiempo) return false;
this.derivar(this.y, this.f0);
const { error, orden } = this.intentar(sentido * h, cercano);
if (!(error <= 1)) {
this.paso = h * (Number.isFinite(error) ? Math.max(0.1, 0.8 * error ** (-1 / orden)) : 0.25);
if (this.paso < 1e-14 * natural) return false;
continue;
}
this.previo.set(this.y);
const contacto = this.buscarContacto(sentido * h, this.tabla[0]);
if (contacto) {
if (h > Math.cbrt(this.precision) * natural && h / 2 >= Number.EPSILON * Math.abs(this.tiempo)) {
this.paso = h / 2;
continue;
}
const tramo = sentido * h * contacto.t;
if (contacto.t === 1) this.y.set(this.tabla[0]);
else if (tramo) {
if (!(this.intentar(tramo, cercano).error <= 1)) {
this.paso = h / 2;
continue;
}
this.y.set(this.tabla[0]);
}
this.tiempo = cabe && contacto.t === 1 ? fin : this.tiempo + tramo;
const pares = this.tocando(this.precision) || [];
pares.push(contacto.par);
pares.sort(([i, j], [k, l]) => i - k || j - l);
this.unirContactos(pares);
continue;
}
this.y.set(this.tabla[0]);
this.tiempo = cabe ? fin : this.tiempo + sentido * h;
const crece = Math.min(2.5, 0.85 * Math.max(error, 1e-8) ** (-1 / orden));
this.paso = cabe && this.paso ? Math.max(this.paso, h * crece) : h * crece;
}
this.tiempo = fin;
return true;
}
parCercano() {
const { n, y } = this, p = 3 * n;
let talla = Infinity, rapidez = Infinity;
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
const r = Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
if (r > 0) talla = Math.min(talla, r);
const v = Math.hypot(y[p + 3 * j] - y[p + 3 * i], y[p + 3 * j + 1] - y[p + 3 * i + 1], y[p + 3 * j + 2] - y[p + 3 * i + 2]) +
(r > 0 ? Math.sqrt(this.G * (this.m[i] + this.m[j]) / talla) : 0);
if (v > 0) rapidez = Math.min(rapidez, v);
}
return { talla: Number.isFinite(talla) ? talla : 1, rapidez: Number.isFinite(rapidez) ? rapidez : 1 };
}
distanciaContacto(i, j) {
const suma = this.r[i] + this.r[j];
if (!this.relatividad) return suma;
const factor = 2 * this.G / this.c ** 2;
const a = factor * this.m[i], b = factor * this.m[j];
if ((a > 0 && Math.abs(this.r[i] - a) <= 1e-7 * a) ||
(b > 0 && Math.abs(this.r[j] - b) <= 1e-7 * b)) {
const total = this.m[i] + this.m[j], nu = (this.m[i] / total) * (this.m[j] / total);
return Math.max(suma, 2 * (a + b) * (1 + nu));
}
return suma;
}
buscarContacto(h, final) {
let primero;
for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) {
const suma = this.distanciaContacto(i, j);
if (!(suma > 0)) continue;
const t = this.primerContacto(i, j, h, suma, final);
if (t !== null && (!primero || t < primero.t)) primero = { t, par: [i, j] };
}
return primero;
}
tocando(margen = 8 * Number.EPSILON) {
const { y } = this;
let pares;
for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) {
const suma = this.distanciaContacto(i, j);
if (!(suma > 0)) continue;
const distancia = Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
if (distancia <= suma * (1 + margen)) (pares ||= []).push([i, j]);
}
return pares;
}
unirContactos(pares) {
while (pares?.length) {
for (let k = 0; k < pares.length; k++) {
const [i, j] = pares[k];
if (i === j) continue;
const [g, p] = this.m[i] >= this.m[j] ? [i, j] : [j, i], { masa, x, v } = this.centro([i, j]);
this.eventos.push({ tipo: 'choque', tiempo: this.tiempo, queda: g, absorbido: p });
this.m[g] = masa;
this.r[g] = Math.cbrt(this.r[g] ** 3 + this.r[p] ** 3);
this.fijar(g, x, v);
this.alUnir?.(g, p);
this.quitar(p);
const indice = i => { const j = i === p ? g : i; return j > p ? j - 1 : j; };
for (let l = k + 1; l < pares.length; l++) pares[l] = pares[l].map(indice);
}
pares = this.tocando();
}
}
lejos(i, j, h, suma, y) {
const { previo, n } = this, p = 3 * n;
let medio = 0, rapidez = 0;
for (let k = 0; k < 3; k++) {
const a = previo[3 * j + k] - previo[3 * i + k], b = y[3 * j + k] - y[3 * i + k];
const u = h * (previo[p + 3 * j + k] - previo[p + 3 * i + k]), w = h * (y[p + 3 * j + k] - y[p + 3 * i + k]);
const c2 = 3 * (b - a) - 2 * u - w, c3 = 2 * (a - b) + u + w, r = a + 0.5 * (u + 0.5 * (c2 + 0.5 * c3));
medio += r * r;
rapidez += (Math.abs(u) + 2 * Math.abs(c2) + 3 * Math.abs(c3)) ** 2;
}
return Math.sqrt(medio) - Math.sqrt(rapidez) / 2 > suma;
}
primerContacto(i, j, h, suma, y = this.y) {
if (this.lejos(i, j, h, suma, y)) return null;
const { previo, n } = this, p = 3 * n, ejes = [];
for (let k = 0; k < 3; k++) {
const a = previo[3 * j + k] - previo[3 * i + k], b = y[3 * j + k] - y[3 * i + k];
const u = h * (previo[p + 3 * j + k] - previo[p + 3 * i + k]), w = h * (y[p + 3 * j + k] - y[p + 3 * i + k]);
const c2 = 3 * (b - a) - 2 * u - w, c3 = 2 * (a - b) + u + w;
ejes.push([a, u, c2, c3]);
}
const r = t => ejes.map(([a, u, c2, c3]) => a + t * (u + t * (c2 + t * c3)));
const ruido = 8 * Number.EPSILON * Math.max(...ejes.flat().map(Math.abs));
const D = t => r(t).reduce((s, v) => s + v * v, 0), limite = (suma + ruido) ** 2;
const D1 = t => 2 * ejes.reduce((s, [a, u, c2, c3]) => s + (a + t * (u + t * (c2 + t * c3))) * (u + t * (2 * c2 + 3 * t * c3)), 0);
let coef = [0, 0, 0, 0, 0, 0, 0];
for (const c of ejes) for (let q = 0; q < 4; q++) for (let s = 0; s < 4; s++) coef[q + s] += c[q] * c[s];
const derivadas = [];
for (let k = 1; k <= 6; k++) { coef = coef.slice(1).map((c, q) => c * (q + 1)); derivadas.push(coef); }
const horner = c => t => c.reduceRight((s, v) => s * t + v, 0);
const funciones = [D, D1, ...derivadas.slice(1).map(horner)];
const biseccion = (f, lo, hi) => {
let flo = f(lo);
for (let q = 0; q < 200; q++) {
const m = (lo + hi) / 2;
if (m <= lo || m >= hi) break;
const fm = f(m);
if (fm === 0) return [m, m];
if (Math.sign(fm) === Math.sign(flo)) { lo = m; flo = fm; } else hi = m;
}
return [lo, hi];
};
const raices = (k, a, b) => {
if (k >= funciones.length) return [];
const f = funciones[k], puntos = [a, ...raices(k + 1, a, b), b], lista = [];
for (let q = 0; q + 1 < puntos.length; q++) {
const lo = puntos[q], hi = puntos[q + 1], flo = f(lo), fhi = f(hi);
if (flo === 0 && q) lista.push(lo);
else if (Math.sign(flo) * Math.sign(fhi) < 0) lista.push(...biseccion(f, lo, hi));
}
return lista;
};
const puntos = [0, ...raices(1, 0, 1).filter(t => t > 0 && t < 1), 1];
if (D(0) < limite) return 0;
for (let q = 0; q + 1 < puntos.length; q++) {
const lo = puntos[q], hi = puntos[q + 1];
if (!(D(hi) < limite)) continue;
const [, t] = biseccion(t => D(t) - limite, lo, hi);
return t;
}
return null;
}
correccion() {
const { n, m, G } = this, c2 = this.c * this.c, L = [0, 0, 0];
let E = 0;
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
const M = m[i] + m[j], reducida = m[i] * m[j] / M;
if (!(reducida > 0)) continue;
const [xi, xj, vi, vj] = [this.x(i), this.x(j), this.v(i), this.v(j)], x = xi.map((p, k) => p - xj[k]), v = vi.map((p, k) => p - vj[k]);
const nu = reducida / M, r = Math.hypot(...x), v2 = punto(v, v), rr = punto(x, v) / r, g = G * M / r;
E += reducida / c2 * (0.375 * (1 - 3 * nu) * v2 * v2 + 0.5 * g * ((3 + nu) * v2 + nu * rr * rr + g));
const f = reducida / c2 * (0.5 * (1 - 3 * nu) * v2 + (3 + nu) * g);
cruz(x, v).forEach((c, k) => { L[k] += f * c; });
}
return { E, L };
}
energia() {
const { n, m, y, G } = this, p = 3 * n;
let E = this.relatividad ? this.correccion().E : 0;
for (let i = 0; i < n; i++) {
E += 0.5 * m[i] * (y[p + 3 * i] ** 2 + y[p + 3 * i + 1] ** 2 + y[p + 3 * i + 2] ** 2);
for (let j = i + 1; j < n; j++) E -= G * m[i] * m[j] / Math.hypot(y[3 * j] - y[3 * i], y[3 * j + 1] - y[3 * i + 1], y[3 * j + 2] - y[3 * i + 2]);
}
return E;
}
giro() {
const L = this.relatividad ? this.correccion().L : [0, 0, 0];
for (let i = 0; i < this.n; i++) cruz(this.x(i), this.v(i)).forEach((c, k) => { L[k] += this.m[i] * c; });
return L;
}
}
const hernquist = {
masa: (M, a, r) => M * (r / (r + a)) ** 2,
circular: (G, M, a, r) => Math.sqrt(G * M * r) / (r + a),
escape: (G, M, a, r) => Math.sqrt(2 * G * M / (r + a)),
densidad: (M, a, r) => M * a / (TAU * r * (r + a) ** 3),
dispersion(G, M, a, r) {
const q = r / a, s = q + 1;
const f = q > 60 ? 1 / (5 * q) * (1 - 7 / (6 * q))
: 12 * q * s ** 3 * Math.log(s / q) - q / s * (25 + q * (52 + q * (42 + 12 * q)));
return Math.sqrt(Math.max(0, G * M / (12 * a) * (q > 60 ? 12 * f : f)));
}
};
function erf(x) {
if (x < 2.5) {
let t = x, s = x;
for (let n = 1; n < 60; n++) { t *= -x * x / n; s += t / (2 * n + 1); if (Math.abs(t) < 1e-17) break; }
return 2 / Math.sqrt(Math.PI) * s;
}
let f = 0;
for (let n = 40; n > 0; n--) f = n / 2 / (x + f);
return 1 - Math.exp(-x * x) / (Math.sqrt(Math.PI) * (x + f));
}
function friccion(G, M, a, m, r, v, coulomb) {
if (!(v > 0)) return 0;
const X = v / (Math.SQRT2 * hernquist.dispersion(G, M, a, r));
const f = X < 1e-3 ? 4 * X ** 3 / (3 * Math.sqrt(Math.PI)) : erf(X) - 2 * X * Math.exp(-X * X) / Math.sqrt(Math.PI);
return 4 * Math.PI * G * G * m * hernquist.densidad(M, a, r) * coulomb * f / (v * v);
}
module.exports = { UNIDADES, TAU, RAD, C, UA, PC, RSOL, DIA, MA, GM_SOL, anomalia, ejes, deElementos, aElementos, punto, cruz, Cuerpos, hernquist, erf, friccion };
return module.exports;
})({ exports: {} }, pedir);

piezas['./cuerpos.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, RAD, UA, RSOL, deElementos, Cuerpos } = require('./gravedad.js');
const { positivo, RS_SOL_KM } = require('./fisica.js');
const { normalizar, notasDe } = require('./aspectos.js');
const MTIERRA = 3.0034896e-6, MJUP = 9.545942e-4;         // en masas solares
const MAX_CUERPOS = 64;
const omitidos = new WeakMap();
const omitidosDe = lista => omitidos.get(lista);
function conOmitidos(lista, ids) {
if (ids?.length) omitidos.set(lista, ids);
return lista;
}
const primero = (d, opciones) => { for (const [k, f] of opciones) if (positivo(d[k])) return d[k] * f; return 0; };
const ESTADO = ['x_ua', 'y_ua', 'z_ua', 'vx_kms', 'vy_kms', 'vz_kms'];
const ORBITALES = ['semieje_ua', 'periodo_d', 'excentricidad', 'inclinacion_gr', 'nodo_gr', 'periastro_gr', 'anomalia_gr'];
const GRUPOS = [['masa_msol', 'masa_mjup', 'masa_mtierra'], ['radio_rsol', 'radio_rjup', 'radio_rtierra', 'radio_km'], ['semieje_ua', 'periodo_d']];
const textoDe = v => typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' || typeof v === 'bigint' ? String(v) : undefined;
const deJson = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };
function leerCuerpos(valor, perdido = { impreciso: false, fuera: [] }) {
valor = deJson(valor);
if (!valor || typeof valor !== 'object') return [];
const filas = Array.isArray(valor) ? valor : Object.entries(valor).map(([id, v]) => v && typeof v === 'object' ? { ...v, id } : null);
const vistos = new Set(), lista = [];
const ids = [];
for (const fila of filas) {
if (!fila || typeof fila !== 'object') continue;
if (lista.length === MAX_CUERPOS) {
const datos = fila.datos, id = datos && typeof datos === 'object' && Object.hasOwn(datos, 'id') ? datos.id : fila.id;
ids.push(textoDe(id) ?? `c${MAX_CUERPOS + ids.length + 1}`);
continue;
}
const plana = { ...fila, ...(fila.datos && typeof fila.datos === 'object' ? fila.datos : null) };
const leida = normalizar({ datos: plana }), c = leida.datos, { impreciso, fuera } = notasDe(leida);
for (const k of ['id', 'nombre', 'tipo', 'alrededor']) delete c[k];
let id = textoDe(plana.id) ?? `c${lista.length + 1}`;
while (vistos.has(id)) id += '_';
vistos.add(id);
perdido.impreciso ||= impreciso;
perdido.fuera.push(...fuera.map(k => `cuerpos.${id}.${k}`));
const nombre = plana.nombre && typeof plana.nombre === 'object' ? plana.nombre : textoDe(plana.nombre);
const tipo = textoDe(plana.tipo), alrededor = textoDe(plana.alrededor);
lista.push({ ...c, id, ...(nombre && { nombre }), ...(tipo && { tipo }), ...(alrededor && { alrededor }) });
}
return conOmitidos(lista, ids.length ? ids : omitidosDe(valor));
}
const masaDe = c => primero(c, [['masa_msol', 1], ['masa_mjup', MJUP], ['masa_mtierra', MTIERRA]]);
const esAgujero = c => c.tipo === 'agujero';
const radioDe = c => esAgujero(c) ? RS_SOL_KM * masaDe(c) / UA
: primero(c, [['radio_rsol', RSOL / UA], ['radio_rjup', 69911 / UA], ['radio_rtierra', 6371.0084 / UA], ['radio_km', 1 / UA]]);
const conOrbita = c => positivo(c.semieje_ua) || positivo(c.periodo_d);
const conEstado = c => ESTADO.some(k => Number.isFinite(c[k]));
const nombrados = alrededor => Array.isArray(alrededor) ? alrededor : [...new Set(alrededor.split('+').map(s => s.trim()))];
function cambiarIds(alrededor, otro) {
const ids = nombrados(alrededor), nuevos = ids.map(otro);
return nuevos.every((id, i) => id === ids[i]) ? alrededor : [...new Set(nuevos)];
}
const centroDe = (c, lista) => (c.alrededor ? nombrados(c.alrededor) : [lista[0].id]).map(id => lista.findIndex(o => o.id === id));
function ordenar(lista) {
const orden = [], puestos = new Set();
for (let avance = true; avance;) {
avance = false;
lista.forEach((c, i) => {
if (puestos.has(i) || (i && conOrbita(c) && !centroDe(c, lista).every(j => puestos.has(j)))) return;
puestos.add(i);
orden.push(i);
avance = true;
});
}
return orden;
}
function situar(s, c, i, indices) {
const U = UNIDADES.sistema;
if (i && conOrbita(c)) {
const centro = s.centro(indices.length ? indices : [0]), mu = U.G * (centro.masa + masaDe(c)), q = deElementos(mu, orbitaDe(c, mu, i));
return [q.x.map((p, k) => p + centro.x[k]), q.v.map((p, k) => p + centro.v[k])];
}
return [ESTADO.slice(0, 3).map(k => c[k] || 0), ESTADO.slice(3).map(k => (c[k] || 0) * U.kms)];
}
function poblar(s, cuerpos) {
const orden = ordenar(cuerpos), sitio = new Map();
for (const i of orden) {
const c = cuerpos[i], [x, v] = situar(s, c, i, i && conOrbita(c) ? centroDe(c, cuerpos).map(j => sitio.get(j)) : []);
sitio.set(i, s.n);
s.poner(masaDe(c), radioDe(c), x, v);
}
return orden;
}
function encimados(s) {
const parejas = [];
let tamano = 0;
for (let k = 0; k < s.n; k++) tamano = Math.max(tamano, Math.hypot(...s.x(k).map((p, q) => p - s.x(0)[q])));
const igual = (p, q) => Math.abs(p - q) <= Math.max(1e-12 * tamano, 16 * Number.EPSILON * Math.max(Math.abs(p), Math.abs(q)), 1e-300);
for (let k = 1; k < s.n; k++) {
const x = s.x(k);
for (let j = 0; j < k; j++) {
if (s.x(j).every((p, q) => igual(p, x[q]))) parejas.push([j, k]);
}
}
return parejas;
}
function coinciden(lista) {
const U = UNIDADES.sistema, s = new Cuerpos(U.G, U.c, { relatividad: false }), orden = poblar(s, lista);
return [...new Set(encimados(s).map(([j, k]) => {
const i = Math.max(orden[j], orden[k]), c = lista[i];
return `cuerpos.${c.id}.${i && conOrbita(c) ? 'anomalia_gr' : 'x_ua'}`;
}))];
}
function faltanCuerpos(lista) {
if (!lista.length) return ['cuerpos'];
const falta = [], orden = ordenar(lista);
lista.forEach((c, i) => {
const pedir = k => falta.push(`cuerpos.${c.id}.${k}`);
if (!masaDe(c) && (!i || esAgujero(c))) pedir('masa_msol');
if (i && !conOrbita(c) && !conEstado(c)) pedir('semieje_ua');
else if (!orden.includes(i)) pedir('alrededor');
if (c.excentricidad >= 1 || c.excentricidad < 0) pedir('excentricidad');
if (i && conOrbita(c) && orden.includes(i) && !centroDe(c, lista).some(j => masaDe(lista[j]))) pedir('alrededor');
const huella = o => {
if (!conOrbita(o) || !Number.isFinite(o.anomalia_gr)) return null;
const centro = centroDe(o, lista), mu = UNIDADES.sistema.G * (centro.reduce((t, j) => t + (j >= 0 ? masaDe(lista[j]) : 0), 0) + masaDe(o));
return [[...new Set(centro)].sort((a, b) => a - b).join('+'), orbitaDe(o, mu, 0).a, ...ORBITALES.slice(2).map(k => o[k] || 0)].join('|');
};
if (i && huella(c) && lista.some((o, j) => j && j < i && huella(o) === huella(c))) pedir('anomalia_gr');
const mismoPunto = o => ESTADO.slice(0, 3).every(k => (o[k] || 0) === (c[k] || 0));
if (i && !conOrbita(c) && conEstado(c) && lista.some((o, j) => j < i && !(j && conOrbita(o)) && mismoPunto(o))) pedir('x_ua');
});
return falta.length ? falta : coinciden(lista);
}
const orbitaDe = (c, mu, i) => ({
a: positivo(c.semieje_ua) ? c.semieje_ua : Math.cbrt(mu * (c.periodo_d / TAU) ** 2),
e: c.excentricidad || 0, i: (c.inclinacion_gr || 0) * RAD, nodo: (c.nodo_gr || 0) * RAD, periastro: (c.periastro_gr || 0) * RAD,
media: (Number.isFinite(c.anomalia_gr) ? c.anomalia_gr : 137.508 * i) * RAD
});
const iguales = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(q => a[q] === b[q]); };
function fundirCuerpos(lista, cambios, perdido = { impreciso: false, fuera: [] }) {
cambios = deJson(cambios);
if (!cambios || typeof cambios !== 'object') return lista;
if (Array.isArray(cambios)) perdido.fuera = perdido.fuera.filter(k => !k.startsWith('cuerpos.'));
const r = new Map(lista.map(c => [c.id, c]));
if (Array.isArray(cambios)) {
const leidos = leerCuerpos(cambios, perdido);
return conOmitidos(leidos.map(c => r.has(c.id) && iguales(r.get(c.id), c) ? r.get(c.id) : c), omitidosDe(leidos));
}
const anteriores = omitidosDe(lista) || [], pendientes = new Set(anteriores), nuevos = [];
for (const [id, cambio] of Object.entries(cambios)) {
if (cambio === null) {
perdido.fuera = perdido.fuera.filter(k => !k.startsWith(`cuerpos.${id}.`));
r.delete(id);
pendientes.delete(id);
continue;
}
if (typeof cambio !== 'object') continue;
if (!r.has(id)) {
if (r.size === MAX_CUERPOS) {
if (!pendientes.has(id)) nuevos.push(id);
continue;
}
pendientes.delete(id);
}
const viejo = r.get(id) || { id }, ahora = { impreciso: false, fuera: [] };
const plana = { ...cambio, ...(cambio.datos && typeof cambio.datos === 'object' ? cambio.datos : null), id };
const [nuevo] = leerCuerpos([{ datos: plana }], ahora), junto = { ...viejo, ...nuevo };
const rechazados = ahora.fuera.map(k => k.slice(`cuerpos.${id}.`.length)), llega = k => Object.hasOwn(nuevo, k) || rechazados.includes(k);
for (const grupo of GRUPOS) if (grupo.some(llega)) for (const k of grupo) if (!llega(k)) delete junto[k];
const quitados = [...Object.keys(plana).filter(k => plana[k] === null), ...rechazados];
for (const k of quitados) delete junto[k];
const vistos = [...Object.keys(nuevo), ...quitados].map(k => `cuerpos.${id}.${k}`);
perdido.fuera = [...perdido.fuera.filter(k => !vistos.includes(k)), ...ahora.fuera];
perdido.impreciso ||= ahora.impreciso;
r.set(id, iguales(viejo, junto) ? viejo : junto);
}
return conOmitidos([...r.values()], [...anteriores.filter(id => pendientes.has(id)), ...nuevos]);
}
module.exports = {
MAX_CUERPOS, ESTADO, ORBITALES, primero, leerCuerpos, fundirCuerpos, masaDe, radioDe, conOrbita, centroDe, cambiarIds, ordenar, encimados, situar, poblar,
faltanCuerpos, orbitaDe, omitidosDe, conOmitidos
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./memoria.js'] = (function (module, require) {
'use strict';
let activa = null;
function recordando(tarea) {
if (activa) return tarea();
activa = new Map();
try { return tarea(); } finally { activa = null; }
}
function recordado(tipo, clave, calcular) {
if (!activa) return calcular();
if (!activa.has(tipo)) activa.set(tipo, new Map());
const guardados = activa.get(tipo);
if (!guardados.has(clave)) guardados.set(clave, calcular());
return guardados.get(clave);
}
module.exports = { recordando, recordado };
return module.exports;
})({ exports: {} }, pedir);

piezas['./sistema.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, deElementos, aElementos, Cuerpos } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { mezclar, azar, campana, crearPuntos, pintarPunto } = require('./puntos.js');
const { recordado } = require('./memoria.js');
const { ESTADO, ORBITALES, masaDe, radioDe, conOrbita, centroDe, cambiarIds, ordenar, situar, poblar, encimados, orbitaDe } = require('./cuerpos.js');
const HUELLA = 150;                 // puntos del camino recorrido que se dibujan de cada cuerpo
const MAX_TRAMOS = 2500;            // tramos por llamada a avanzar, cada uno de una fracción de la órbita más corta
const TRAMOS_POR_ORBITA = 60;
const MAX_EVALUACIONES = 20000;     // cálculos de fuerzas por tramo antes de rendirse ante un acercamiento extremo
const ANGULOS = [['excentricidad', 'e'], ['inclinacion_gr', 'i'], ['nodo_gr', 'nodo'], ['periastro_gr', 'periastro'], ['anomalia_gr', 'media']];
function sistema(o) {
const U = UNIDADES.sistema;
let lista, s, cinta, periodos, huellas, sucesos, alcance, ritmo, medido, absorbidos;
const conRelatividad = () => o.relatividad !== false && o.relatividad !== 'false';
const horizonte = m => 2 * U.G * m / U.c ** 2;
function colocar() {
s = new Cuerpos(U.G, U.c, { relatividad: conRelatividad() });
lista = poblar(s, o.cuerpos).map(i => o.cuerpos[i]);
s.centrar();
s.alUnir = unir;
}
function unir(queda, va) {
const a = lista[queda], b = lista[va];
sucesos.push({ tipo: 'choque', tiempo: s.eventos.at(-1)?.tiempo ?? s.tiempo, queda: a.id, absorbido: b.id });
for (const [k, v] of absorbidos) if (v === b.id) absorbidos.set(k, a.id);
absorbidos.set(b.id, a.id);
if (a.tipo === 'agujero' || b.tipo === 'agujero') {
s.r[queda] = horizonte(s.m[queda]);
if (a.tipo !== 'agujero') lista[queda] = { ...a, tipo: 'agujero' };
}
lista = lista.map(c => c.alrededor ? { ...c, alrededor: cambiarIds(c.alrededor, id => id === b.id ? a.id : id) } : c).filter((_, i) => i !== va);
huellas.splice(va, 1);
medido = false;
}
const publicos = new WeakMap();
function datosDe(c) {
if (!Array.isArray(c.alrededor)) return c;
if (!publicos.has(c)) publicos.set(c, { ...c, alrededor: c.alrededor.join('+') });
return publicos.get(c);
}
const destino = id => lista.some(l => l.id === id) ? id : absorbidos.get(id) ?? id;
const esPrincipal = c => c.id === o.cuerpos[0].id;
const centroActual = c => c.alrededor ? centroDe(c, lista) : [lista.findIndex(l => l.id === destino(o.cuerpos[0].id))];
function orbita(i) {
const de = !esPrincipal(lista[i]) && (conOrbita(lista[i]) || lista[i].alrededor) ? centroActual(lista[i]).filter(j => j >= 0 && j !== i) : [];
if (!de.length) return null;
const centro = s.centro(de), mu = U.G * (centro.masa + s.m[i]);
const r = aElementos(mu, s.x(i).map((p, k) => p - centro.x[k]), s.v(i).map((p, k) => p - centro.v[k]));
return r && { ...r, centro, mu, rodea: de.length === 1 ? lista[de[0]].id : null, periodo: r.a > 0 ? TAU * Math.sqrt(r.a ** 3 / mu) : Infinity };
}
function medir() {
medido = true;
const orbitas = lista.map((_, i) => orbita(i)), escala = s.escala(), natural = Number.isFinite(escala) && escala > 0 ? TAU * escala : 1;
const propios = orbitas.map(r => r && Number.isFinite(r.periodo) ? r.periodo : 0), validos = propios.filter(Boolean);
const menor = validos.length ? Math.min(...validos) : natural, mayor = validos.length ? Math.max(...validos) : natural;
periodos = propios.map(p => p || menor);
return { orbitas, menor, mayor };
}
const lejos = (r, i) => r && r.a > 0 ? r.a * (1 + r.e) + Math.hypot(...r.centro.x) : Math.hypot(...s.x(i));
function comenzar() {
sucesos = [];
absorbidos = new Map();
huellas = o.cuerpos.map(() => []);
colocar();
const { orbitas, menor, mayor } = medir();
ritmo = menor * (mayor / menor) ** 0.25 / 10;
alcance = Math.max(...orbitas.map(lejos)) || 1;
orbitas.forEach((r, i) => {
if (!r || !(r.a > 0)) return;
for (let k = HUELLA; k > 0; k--) {
const t = -k * r.periodo / 160, q = deElementos(r.mu, { ...r, media: r.media + TAU * t / r.periodo });
huellas[i].push([s.tiempo + t, ...q.x.map((p, j) => p + r.centro.x[j] + r.centro.v[j] * t)]);
}
});
sembrar();
}
function sembrar() {
const { cinturon_min_ua: r0, cinturon_max_ua: r1 } = o.datos, dado = azar(o.id ?? 'sistema');
cinta = null;
if (!(positivo(r0) && r1 > r0)) return;
const [principal] = centroActual({});
if (principal < 0) return;
const n = 2200, p = crearPuntos(n), x = new Float64Array(3 * n), v = new Float64Array(3 * n);
const [cx, cv] = [s.x(principal), s.v(principal)], mu = U.G * s.m[principal];
for (let i = 0; i < n; i++) {
const a = Math.sqrt(r0 * r0 + dado() * (r1 * r1 - r0 * r0));
const excentricidad = Math.min(0.3, 0.05 * Math.abs(campana(dado))), inclinacion = 0.04 * Math.abs(campana(dado));
const q = deElementos(mu, { a, e: excentricidad, i: inclinacion, nodo: TAU * dado(), periastro: TAU * dado(), media: TAU * dado() });
for (let k = 0; k < 3; k++) { x[3 * i + k] = q.x[k] + cx[k]; v[3 * i + k] = q.v[k] + cv[k]; }
pintarPunto(p, i, 0, mezclar([0.75, 0.66, 0.56], [0.62, 0.68, 0.78], dado()), 0.6 + 0.6 * dado());
p.x[4 * i + 3] = 0.35 + 0.4 * dado();
}
cinta = { puntos: p, x, v, n, paso: TAU * Math.sqrt(r0 ** 3 / mu) / 70 };
alcance = Math.max(alcance, r1);
copiar();
}
function copiar() {
const { puntos: p, x, n } = cinta;
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p.x[4 * i + k] = x[3 * i + k];
p.version++;
}
function empujar(h, cuerpos = s) {
const { x, v, n, puntos } = cinta, { y, m, r } = cuerpos;
for (let i = 0; i < n; i++) {
const a = 3 * i;
if (!puntos.x[4 * i + 3]) continue;
for (let j = 0; j < cuerpos.n; j++) {
const dx = y[3 * j] - x[a], dy = y[3 * j + 1] - x[a + 1], dz = y[3 * j + 2] - x[a + 2], r2 = dx * dx + dy * dy + dz * dz;
if (r2 < r[j] * r[j]) { puntos.x[4 * i + 3] = 0; break; }
const g = h * U.G * m[j] / (r2 * Math.sqrt(r2));
v[a] += g * dx; v[a + 1] += g * dy; v[a + 2] += g * dz;
}
}
}
function registrar() {
for (let i = 0; i < s.n; i++) {
const h = huellas[i], ultimo = h[h.length - 1];
if (ultimo && s.tiempo < ultimo[0]) { while (h.length && h[h.length - 1][0] > s.tiempo) h.pop(); continue; }
if (ultimo && s.tiempo - ultimo[0] < periodos[i] / 160) continue;
h.push([s.tiempo, ...s.x(i)]);
if (h.length > HUELLA) h.shift();
}
}
function avanzar(dt, limite) {
const signo = Math.sign(dt), fin = s.tiempo + dt, hasta = limite ? Date.now() + limite : Infinity;
for (let vueltas = 0; vueltas < MAX_TRAMOS && signo * (fin - s.tiempo) > 1e-12 * Math.abs(dt); vueltas++) {
if (!medido) medir();
const h = signo * Math.min(Math.abs(fin - s.tiempo), Math.min(...periodos) / TRAMOS_POR_ORBITA, cinta ? cinta.paso : Infinity);
const antes = s.tiempo, desde = cinta && { y: s.y.slice(), m: s.m.slice(), r: s.r.slice(), n: s.n };
const va = s.avanzar(h, MAX_EVALUACIONES, hasta), hecho = s.tiempo - antes;
if (cinta && hecho) {
empujar(hecho / 2, desde);
for (let k = 0; k < cinta.x.length; k++) cinta.x[k] += hecho * cinta.v[k];
empujar(hecho / 2);
}
registrar();
if (!va || Date.now() > hasta) break;
}
if (cinta) copiar();
}
function lunasDe(i, vistas = new Set([i])) {
lista.forEach((l, j) => {
const centro = vistas.has(j) || esPrincipal(l) || !(l.alrededor || conOrbita(l)) ? [] : centroActual(l);
if (centro.length !== 1 || centro[0] !== i) return;
vistas.add(j);
lunasDe(j, vistas);
});
return vistas;
}
function aplicar(nuevo) {
const antes = o, principalAntes = destino(o.cuerpos[0].id);
o = nuevo;
s.relatividad = conRelatividad();
const viejos = new Map(antes.cuerpos.map(c => [c.id, c])), siguen = new Set(o.cuerpos.map(c => c.id));
if (!o.cuerpos.some(c => viejos.has(c.id) && lista.some(l => l.id === c.id))) {
const t = s.tiempo;
comenzar();
s.tiempo = t;
for (const h of huellas) for (const punto of h) punto[0] += t;
return true;
}
for (let i = lista.length - 1; i >= 0; i--) if (!siguen.has(lista[i].id) && s.n > 1) { s.quitar(i); lista.splice(i, 1); huellas.splice(i, 1); }
const redirigido = alrededor => cambiarIds(alrededor, destino);
const mismoCentro = (a, b) => {
const [x, y] = [a, b].map(l => l.filter(j => j >= 0));       // sin los que ya no están
return x.length === y.length && x.every(j => y.includes(j));
};
const cambiaPrincipal = () => destino(o.cuerpos[0].id) !== principalAntes && siguen.has(antes.cuerpos[0].id)
&& lista.some(l => l.id === principalAntes || l.id === antes.cuerpos[0].id);
for (const original of ordenar(o.cuerpos).map(i => o.cuerpos[i])) {
const viejo = viejos.get(original.id), i = lista.findIndex(q => q.id === original.id);
const estrenaOrbita = i >= 0 && original.id === antes.cuerpos[0].id && original !== o.cuerpos[0] && conOrbita(original)
&& !centroActual({ alrededor: original.alrededor && redirigido(original.alrededor) }).includes(i);
const otroPrimero = i >= 0 && viejo && !original.alrededor && conOrbita(original) && original !== o.cuerpos[0] && cambiaPrincipal();
if ((viejo === original && !otroPrimero && !estrenaOrbita) || (viejo && i < 0 && JSON.stringify(viejo) === JSON.stringify(original))) continue;
const c = i < 0 && original !== o.cuerpos[0] && original.alrededor && conOrbita(original)
? { ...original, alrededor: redirigido(original.alrededor) } : original;
if (i < 0) {
absorbidos.delete(c.id);
lista.push(c);
const [x, v] = situar(s, c, esPrincipal(c) ? 0 : lista.length - 1, conOrbita(c) ? centroActual(c).filter(j => j >= 0 && j < s.n) : []);
s.poner(masaDe(c), radioDe(c), x, v);
huellas.push([]);
continue;
}
const cambio = claves => claves.some(k => c[k] !== viejo[k]), gira = original !== o.cuerpos[0] && conOrbita(c);
const pedido = c.alrededor ? { ...c, alrededor: redirigido(c.alrededor) } : c;
const rodeaba = lista[i].alrededor ? centroDe(lista[i], lista) : [lista.findIndex(l => l.id === principalAntes)];
const otroCentro = (c.alrededor !== viejo.alrededor || otroPrimero) && !mismoCentro(centroActual(pedido), rodeaba);
const recolocar = gira && (estrenaOrbita || otroCentro || !conOrbita(viejo)), r = !recolocar && cambio(ORBITALES) && conOrbita(c) ? orbita(i) : null;
const tipo = c.tipo === viejo.tipo ? lista[i].tipo : c.tipo, cambiaMasa = masaDe(c) !== masaDe(viejo);
if (cambiaMasa) s.m[i] = masaDe(c);
if (tipo === 'agujero') {
if (cambiaMasa || tipo !== lista[i].tipo) s.r[i] = horizonte(s.m[i]);
} else if (radioDe(c) !== radioDe(viejo) || tipo !== lista[i].tipo) s.r[i] = radioDe(c);
lista[i] = !recolocar && c.alrededor === viejo.alrededor && lista[i].alrededor !== viejo.alrededor ? { ...c, alrededor: lista[i].alrededor }
: pedido;
if (tipo !== lista[i].tipo) lista[i] = { ...lista[i], tipo };
let x, v;
if (recolocar) {
const rodeados = centroActual(lista[i]).filter(j => j >= 0 && j !== i);
if (!rodeados.length) continue;
const medio = s.centro(rodeados), mu = U.G * (medio.masa + s.m[i]), q = deElementos(mu, orbitaDe(c, mu, i));
x = q.x.map((p, k) => p + medio.x[k]);
v = q.v.map((p, k) => p + medio.v[k]);
} else if (original !== o.cuerpos[0] && conOrbita(viejo) && !conOrbita(c)) [x, v] = situar(s, c, 0, []);
else if (r) {
const mu = U.G * (r.centro.masa + s.m[i]), pedida = orbitaDe(c, mu, i), el = { a: r.a, e: r.e, i: r.i, nodo: r.nodo, periastro: r.periastro, media: r.media };
const anterior = orbitaDe(viejo, mu, i);
if (!r.nodoDefinido) {
const signo = Math.cos(r.i) >= 0 ? 1 : -1;
el.nodo = anterior.nodo;
el.periastro += signo * (r.nodo - el.nodo);
}
if (r.e < 1e-4) {
el.media += el.periastro - anterior.periastro;
el.periastro = anterior.periastro;
}
if (cambio(['semieje_ua', 'periodo_d'])) el.a = pedida.a;
for (const [k, n] of ANGULOS) if (cambio([k])) el[n] = pedida[n];
const q = deElementos(mu, r.e < 1 && r.a > 0 && el.e < 1 && el.a > 0 ? el : pedida);
x = q.x.map((p, k) => p + r.centro.x[k]);
v = q.v.map((p, k) => p + r.centro.v[k]);
} else if (cambio(ESTADO)) {
x = s.x(i).map((p, k) => c[ESTADO[k]] !== viejo[ESTADO[k]] ? c[ESTADO[k]] || 0 : p);
v = s.v(i).map((p, k) => c[ESTADO[k + 3]] !== viejo[ESTADO[k + 3]] ? (c[ESTADO[k + 3]] || 0) * U.kms : p);
} else continue;
const quietos = new Set([i, ...(gira ? centroActual(lista[i]) : [])]);
const dx = s.x(i).map((p, k) => x[k] - p), dv = s.v(i).map((p, k) => v[k] - p);
for (const j of lunasDe(i, new Set(quietos))) {
if (quietos.has(j)) continue;
s.fijar(j, s.x(j).map((p, k) => p + dx[k]), s.v(j).map((p, k) => p + dv[k]));
huellas[j] = [];
}
s.fijar(i, x, v);
huellas[i] = [];
}
s.paso = 0;
const { orbitas } = medir(), limite = 3 * alcance;
alcance = Math.max(...orbitas.map((r, i) => Math.min(limite, lejos(r, i)))) || alcance;
if (['cinturon_min_ua', 'cinturon_max_ua'].some(k => o.datos[k] !== antes.datos[k])) sembrar();
else if (cinta) alcance = Math.max(alcance, o.datos.cinturon_max_ua);
return true;
}
function guardar() {
const cuerpos = s, { n, paso, relatividad, tiempo } = s, [y, previo, m, r] = [s.y, s.previo, s.m, s.r].map(l => l.slice());
const antes = { o, lista: [...lista], cinta, periodos, huellas: [...huellas], sucesos, alcance, ritmo, medido, absorbidos: new Map(absorbidos) };
return () => {
({ o, lista, cinta, periodos, huellas, sucesos, alcance, ritmo, medido, absorbidos } = antes);
s = cuerpos;
Object.assign(s, { n, m, r, relatividad, tiempo });
s.memoria(y, previo);
s.paso = paso;
};
}
const juntos = () => encimados(s).map(p => JSON.stringify(p.map(i => [lista[i].id, s.x(i)])));
function cambiar(nuevo, soloProbar = false) {
const volver = guardar(), habia = juntos();
aplicar(nuevo);
const bien = juntos().every(p => habia.includes(p));
if (!bien || soloProbar) volver();
return bien;
}
comenzar();
return {
U, avanzar, comenzar, cambiar, admite: nuevo => cambiar(nuevo, true),
get tiempo() { return s.tiempo; },
get ritmo() { return ritmo; },
get alcance() { return alcance; },
get puntos() { return cinta?.puntos || null; },
get eventos() { return sucesos; },
get cuerpos() {
return lista.map((c, i) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, datos: datosDe(c), masa: s.m[i], radio: s.r[i], x: s.x(i), v: s.v(i), huella: huellas[i] }));
},
orbitas: () => lista.map((_, i) => orbita(i)),
energia: () => s.energia(),
giro: () => s.giro()
};
}
function compresion(sim) {
const tamanos = sim.orbitas().filter(r => r && r.a > 0).map(r => r.a);
const razon = tamanos.length > 1 ? Math.max(...tamanos) / Math.min(...tamanos) : 1;
return razon > 14 ? Math.log(14) / Math.log(razon) : 1;
}
const sinCinturon = o => recordado('sinCinturon', o, () => sistema({ ...o, datos: {} }));
function avisos(o) {
const d = o.datos, r = ['sim-sistema', 'tamanos-ampliados'];
if (!Number.isFinite(o.aspecto?.distancias) && compresion(sinCinturon(o)) < 1) r.push('distancias-comprimidas');
if (o.relatividad !== false) r.push('relatividad');
if (o.cuerpos.some((c, i) => i && conOrbita(c) && !Number.isFinite(c.anomalia_gr))) r.push('posicion-supuesta');
if (o.cuerpos.some((c, i) => i && !masaDe(c))) r.push('sin-masa');
if (positivo(d.cinturon_min_ua) && d.cinturon_max_ua > d.cinturon_min_ua) r.push('cinturon');
return r;
}
function ritmo(o) {
const s = sinCinturon(o);
return s.ritmo * s.U.s;
}
module.exports = { sistema, avisos, ritmo, compresion };
return module.exports;
})({ exports: {} }, pedir);

piezas['./cumulo.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, cruz } = require('./gravedad.js');
const { positivo, T_SOL } = require('./fisica.js');
const { acotar, azar, color, crearPuntos, pintarPunto } = require('./puntos.js');
const CLASES = ['abierto', 'globular'];
const MAX_PASOS = 400;              // pasos por llamada a avanzar; lo que no cabe se deja
const MAX_DIRECTAS = 900, DIBUJADAS = 9000, MITAD = 1.3047660265;      // Radio con la mitad de la masa, en radios de Plummer.
function clase(o) {
if (CLASES.includes(o.subtipo)) return o.subtipo;
return o.datos.masa_msol > 3e4 || o.datos.estrellas > 2e4 ? 'globular' : 'abierto';
}
function masaEstelar(u, tope) {
const A = (0.1 ** -0.3 - 0.5 ** -0.3) / 0.3, B = tope > 0.5 ? 0.5 * (0.5 ** -1.3 - tope ** -1.3) / 1.3 : 0, w = u * (A + B);
return w < A ? (0.1 ** -0.3 - 0.3 * w) ** (-1 / 0.3) : (0.5 ** -1.3 - 2.6 * (w - A)) ** (-1 / 1.3);
}
function cumulo(o) {
const U = UNIDADES.cumulo, G = U.G;
let n, x, v, m, a, puntos, paso, suave2, resto, tiempo = 0, escala, directo, M;
function medir() {
M = o.datos.masa_msol;
escala = Math.sqrt(a ** 3 / (G * M));
paso = (directo ? 0.016 : 0.05) * escala;
}
function comenzar() {
const dado = azar(o.id ?? 'cumulo'), d = o.datos;
directo = clase(o) === 'abierto';
a = d.radio_pc / MITAD;
n = Math.round(acotar(d.estrellas || d.masa_msol / 0.6, 12, directo ? MAX_DIRECTAS : DIBUJADAS));
x = new Float64Array(3 * n); v = new Float64Array(3 * n); m = new Float64Array(n);
puntos = crearPuntos(n);
tiempo = resto = 0;
medir();
const edad = positivo(d.edad_anios) ? d.edad_anios / 1e6 : directo ? 100 : 12000, tope = acotar((10000 / edad) ** 0.4, 0.75, 40);
let suma = 0;
for (let i = 0; i < n; i++) suma += m[i] = masaEstelar(dado(), tope);
for (let i = 0; i < n; i++) {
let r, q, g;
do r = 1 / Math.sqrt((dado() * 0.999 + 1e-9) ** (-2 / 3) - 1); while (r > 9);
do { q = dado(); g = 0.1 * dado(); } while (g > q * q * (1 - q * q) ** 3.5);
for (const [w, largo] of [[x, r * a], [v, q * Math.SQRT2 * (1 + r * r) ** -0.25 * a / escala]]) {
const c = 2 * dado() - 1, s = Math.sqrt(1 - c * c), f = TAU * dado();
w.set([largo * s * Math.cos(f), largo * s * Math.sin(f), largo * c], 3 * i);
}
const masa = m[i], gigante = masa > 0.9 * tope, calida = !directo && dado() < 0.25;
const t = gigante && (!directo || edad > 300) ? (calida ? 9500 : 4300 + 500 * dado()) : T_SOL * masa ** 0.54;
const luz = Math.log10(gigante ? Math.max(40, tope ** 3.5 * 1.6) : masa ** 3.5);
pintarPunto(puntos, i, 0, color(t), acotar(directo ? 1.5 + 1.5 * (luz + 1) : 1 + 0.75 * (luz + 1.2), 1.1, directo ? 9 : 3.2));
puntos.x[4 * i + 3] = acotar(0.45 + 0.25 * (luz + 1.5), 0.25, 1.4);
m[i] *= M / suma;
}
for (const w of [x, v]) for (let k = 0; k < 3; k++) {
let c = 0;
for (let i = 0; i < n; i++) c += m[i] * w[3 * i + k];
for (let i = 0; i < n; i++) w[3 * i + k] -= c / M;
}
suave2 = directo ? (0.06 * a) ** 2 : 0;
copiar();
}
function copiar() {
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) puntos.x[4 * i + k] = x[3 * i + k] + resto * v[3 * i + k];
puntos.version++;
}
function empujar(h) {
if (!directo) {
for (let i = 0; i < 3 * n; i += 3) {
const q = x[i] * x[i] + x[i + 1] * x[i + 1] + x[i + 2] * x[i + 2] + a * a, g = -h * G * M / (q * Math.sqrt(q));
v[i] += g * x[i]; v[i + 1] += g * x[i + 1]; v[i + 2] += g * x[i + 2];
}
return;
}
const f = h * G;
for (let i = 0; i < n; i++) {
const p = 3 * i, px = x[p], py = x[p + 1], pz = x[p + 2], mi = f * m[i];
let ax = 0, ay = 0, az = 0;
for (let j = i + 1, q = 3 * j; j < n; j++, q += 3) {
const dx = x[q] - px, dy = x[q + 1] - py, dz = x[q + 2] - pz, r2 = dx * dx + dy * dy + dz * dz + suave2;
const g = 1 / (r2 * Math.sqrt(r2)), gj = g * f * m[j], gi = g * mi;
ax += gj * dx; ay += gj * dy; az += gj * dz;
v[q] -= gi * dx; v[q + 1] -= gi * dy; v[q + 2] -= gi * dz;
}
v[p] += ax; v[p + 1] += ay; v[p + 2] += az;
}
}
function saltar(h, pasos, hasta) {
if (!pasos) return 0;
empujar(h / 2);
for (let hechos = 1; ; hechos++) {
for (let k = 0; k < 3 * n; k++) x[k] += h * v[k];
if (hechos === pasos || Date.now() > hasta) { empujar(h / 2); return hechos; }
empujar(h);
}
}
function energia() {
let E = 0;
for (let i = 0; i < n; i++) {
const p = 3 * i;
E += 0.5 * m[i] * (v[p] ** 2 + v[p + 1] ** 2 + v[p + 2] ** 2);
if (!directo) { E -= G * M * m[i] / Math.sqrt(x[p] ** 2 + x[p + 1] ** 2 + x[p + 2] ** 2 + a * a); continue; }
for (let j = i + 1; j < n; j++) E -= G * m[i] * m[j] / Math.sqrt((x[p] - x[3 * j]) ** 2 + (x[p + 1] - x[3 * j + 1]) ** 2 + (x[p + 2] - x[3 * j + 2]) ** 2 + suave2);
}
return E;
}
comenzar();
return {
U, comenzar, energia, cuerpos: [], eventos: [],
get tiempo() { return tiempo; },
get puntos() { return puntos; },
get ritmo() { return escala / 2.2; },
get alcance() { return (directo ? 3.2 : 3.4) * a; },
giro() {
const L = [0, 0, 0];
for (let i = 0; i < n; i++) cruz(x.subarray(3 * i, 3 * i + 3), v.subarray(3 * i, 3 * i + 3)).forEach((c, k) => { L[k] += m[i] * c; });
return L;
},
avanzar(dt, limite) {
dt = acotar(dt, -(MAX_PASOS + 1) * paso, (MAX_PASOS + 1) * paso);
tiempo += dt;
resto += dt;
const s = Math.sign(resto), hechos = saltar(s * paso, Math.min(MAX_PASOS, Math.floor(Math.abs(resto) / paso)), limite ? Date.now() + limite : Infinity);
resto -= s * hechos * paso;
const sobra = s * Math.floor(Math.abs(resto) / paso) * paso;
tiempo -= sobra;
resto -= sobra;
copiar();
},
cambiar(nuevo) {
const antes = o, t = tiempo;
o = nuevo;
if (clase(antes) === clase(o) && ['radio_pc', 'estrellas', 'edad_anios'].every(k => o.datos[k] === antes.datos[k])) {
if (resto && o.datos.masa_msol !== M) {
saltar(resto, 1, Infinity);
resto = 0;
copiar();
}
for (let i = 0; i < n; i++) m[i] *= o.datos.masa_msol / M;
medir();
return true;
}
comenzar();
tiempo = t;
return true;
}
};
}
function calcular(o, poner) {
const d = o.datos, U = UNIDADES.cumulo, a = d.radio_pc / MITAD, g = U.G * d.masa_msol;
poner('dispersion_kms', Math.sqrt(g * Math.PI / (32 * a)) / U.kms, true);
poner('cruce_ma', Math.sqrt(a ** 3 / g) * (32 / (3 * Math.PI)) ** 1.5, true);
}
function avisos(o) {
const r = [clase(o) === 'abierto' ? 'sim-cumulo' : 'sim-globular', 'cumulo-muestra'];
if (!positivo(o.datos.edad_anios)) r.push('edad-supuesta');
return r;
}
const ritmo = o => Math.sqrt((o.datos.radio_pc / MITAD) ** 3 / (UNIDADES.cumulo.G * o.datos.masa_msol)) / 2.2 * UNIDADES.cumulo.s;
module.exports = { cumulo, clase, calcular, avisos, ritmo, CLASES };
return module.exports;
})({ exports: {} }, pedir);

piezas['./galaxia.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, RAD, cruz } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { acotar, suave, azar, campana, color, crearPuntos, pintarPunto } = require('./puntos.js');
const FORMAS = ['espiral', 'barrada', 'lenticular', 'eliptica', 'irregular', 'anular'];
const ROSA = [1, 0.28, 0.42], POLVO = [0, 0, 0];
function radioDisco(u, k) {
const total = 1 - (1 + k) * Math.exp(-k);
let s = 0.5;
for (let i = 0; i < 9; i++) {
const e = Math.exp(-k * s);
s = acotar(s - (1 - (1 + k * s) * e - u * total) / (k * k * s * e + 1e-9), 1e-4, 1);
}
return s;
}
function planoAlAzar(u, w) {
const c = 2 * u - 1, s = Math.sqrt(1 - c * c), f = TAU * w, e1 = [Math.sin(f), -Math.cos(f), 0];
return [e1, cruz([s * Math.cos(f), s * Math.sin(f), c], e1)];
}
const NUCLEO = 0.07;                       // radio donde deja de crecer, en radios de la galaxia
const curvaGiro = (v0, r0, r) => v0 * 2 / Math.PI * Math.atan(r / r0);
const BARRA_IRREGULAR = 0.25, CORROTACION_BARRA = 1.2;
const vuelta = (R, v, r = 0.5 * R) => TAU * r / curvaGiro(v, NUCLEO * R, r);
function forma(o) {
if (FORMAS.includes(o.subtipo)) return o.subtipo;
const d = o.datos;
return positivo(d.barra_kpc) ? 'barrada' : positivo(d.elipticidad) && !positivo(d.brazos) ? 'eliptica' : d.brazos === 0 ? 'lenticular' : 'espiral';
}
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
omega[i] = tipo === 'irregular' ? giroPatron : vel(r) / r;
z[i] = b === BULBO ? 0 : R * g2 * (b === VIEJA ? 0.016 : 0.006);
let rgb, talla, brillo;
if (b === GAS) [capa, rgb, talla, brillo] = [2, POLVO, R * (0.01 + 0.04 * k ** 3), 0.5];
else if (b === NACIMIENTO) [rgb, talla, brillo] = [k < 0.75 ? ROSA : color(22000), capa ? R * (0.012 + 0.014 * k) : 2.1, 1];
else if (b === JOVEN) [rgb, talla, brillo] = [color(8200 + 14000 * k * k), capa ? R * (0.026 + 0.04 * k) : 0.9 + 1.1 * k ** 6, capa ? 0.13 / (0.4 + k) : 0.34 + 0.6 * k ** 6];
else {
rgb = color((b === BULBO ? 4100 : 4400 + 1600 * Math.min(1, r / R)) + 500 * k);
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
const chi = brazos * (t + Math.log(r0 / corte) / tangente), dentro = suave(0.85 * corte, 1.25 * corte, r0);
r = r0 * (1 - eps * dentro * Math.sin(chi)) + (b === GAS ? 0.5 : 1) * 0.013 * R * gauss[2 * i];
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
function ritmo(o) {
const d = o.datos;
return vuelta(radioVisible(d), rapidezGiro(d) * UNIDADES.galaxia.kms) / 45;
}
module.exports = { galaxia, forma, calcular, avisos, ritmo, FORMAS, POR_ESCALA, POLVO, radioVisible, curvaGiro, radioDisco, planoAlAzar };
return module.exports;
})({ exports: {} }, pedir);

piezas['./colision.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, RAD, punto, hernquist, friccion } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { acotar, azar, campana, color, crearPuntos, pintarPunto } = require('./puntos.js');
const { POLVO, radioVisible, radioDisco, planoAlAzar } = require('./galaxia.js');
const { recordado } = require('./memoria.js');
const LOTES = 24, JUNTAS = 0.12, DURACION_JUNTAS = 1100;
function halo(M, R, v) {
const U = UNIDADES.galaxia, r = 0.5 * R;
return positivo(v) ? acotar(Math.sqrt(U.G * M * r) / (v * U.kms) - r, 0.05 * R, 20 * R) : 0.7 * R;
}
function coulomb(razon) {
const t = acotar(-Math.log10(razon), 0, 1), exponente = 0.26 + 0.74 * t, c = 0.17 * (1.22 / 0.17) ** t, piso = 0.02 * (1 - t);
return (r, a) => Math.max(piso, exponente * Math.log(r / (c * a)));
}
function encuentro(d, fijo) {
const U = UNIDADES.galaxia, G = U.G, m1 = d.masa_msol, m2 = d.masa2_msol, R1 = radioVisible(d);
const R2 = positivo(d.radio2_kpc) || positivo(d.escala2_kpc) ? radioVisible(d, 2) : R1 * Math.sqrt(m2 / m1);
const [a1, a2] = fijo?.a || [halo(m1, R1, d.rotacion_kms), halo(m2, R2, d.rotacion2_kms)];
const menor = Math.min(m1, m2) / Math.max(m1, m2), logaritmo = coulomb(menor), haciaMayor = acotar(1 + Math.log10(menor), 0, 1);
const paso = acotar(Math.min(...[[m1, R1, a1], [m2, R2, a2]].map(([m, R, a]) => TAU * 0.08 * R / hernquist.circular(G, m, a, 0.08 * R))) / 36, 0.1, 4);
const nucleo = fijo ? 0 : 0.01 * (a1 + a2);
const freno = (M, a, m, b, r, v) => friccion(G, M, a, m, r, v, logaritmo(r, b)) * (m > M ? haciaMayor : 1);
function acelerar(x, v) {
const r = Math.hypot(...x) || 1e-9, s = Math.hypot(...v), g = -G * (m1 / (r + a1) ** 2 + m2 / (r + a2) ** 2) / Math.hypot(r, nucleo);
const f = s > 0 && !fijo ? (freno(m1, a1, m2, a2, r + nucleo, s) + freno(m2, a2, m1, a1, r + nucleo, s)) / s : 0;
return x.map((p, k) => g * p - f * v[k]);
}
function andar([x, v], h) {
const mas = (p, q, t) => p.map((c, k) => c + t * q[k]);
const k1 = acelerar(x, v), v2 = mas(v, k1, h / 2), k2 = acelerar(mas(x, v, h / 2), v2);
const v3 = mas(v, k2, h / 2), k3 = acelerar(mas(x, v2, h / 2), v3), v4 = mas(v, k3, h), k4 = acelerar(mas(x, v3, h), v4);
return [x.map((p, k) => p + h / 6 * (v[k] + 2 * v2[k] + 2 * v3[k] + v4[k])), v.map((p, k) => p + h / 6 * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]))];
}
const separadas = positivo(d.separacion_kpc), antes = [];
let e;
if (separadas) e = [[d.separacion_kpc, 0, 0], [(d.velocidad_radial_kms || 0) * U.kms, (d.velocidad_tangencial_kms || 0) * U.kms, 0]];
else {
const q = d.pericentro_kpc, exc = Number.isFinite(d.excentricidad) ? Math.max(0, d.excentricidad) : 1;
const circular = G * q * q / Math.hypot(q, nucleo) * (m1 / (q + a1) ** 2 + m2 / (q + a2) ** 2), escape = 2 * G * (m1 / (q + a1) + m2 / (q + a2));
e = [[q, 0, 0], [0, Math.sqrt(circular + exc * (escape - circular)), 0]];
for (let k = 0, p = e, r = q; k < 3000 && r < 2.4 * (R1 + R2); k++) {
p = andar(p, -paso);
const nuevo = Math.hypot(...p[0]);
if (nuevo < r && k > 5) break;
r = nuevo;
antes.push(p);
}
}
const camino = antes.reverse(), origen = camino.length;
camino.push(e);
const llegan = separadas && d.velocidad_radial_kms < 0 ? d.separacion_kpc / (-d.velocidad_radial_kms * U.kms) : 0, limite = Math.min(9000, (2600 + 2 * llegan) / paso);
let juntas = 0;
for (let k = 0; k < limite && juntas < DURACION_JUNTAS; k++) {
camino.push(e = andar(e, paso));
const r = Math.hypot(...e[0]);
juntas = r < JUNTAS * (R1 + R2) ? juntas + paso : 0;
if (r > 14 * (R1 + R2) && punto(...e) > 0 && punto(...camino.at(-2)) > 0) break;
}
return { m: [m1, m2], a: [a1, a2], R: [R1, R2], paso, camino, origen, coalescida: juntas >= DURACION_JUNTAS };
}
function colision(o) {
const U = UNIDADES.galaxia, G = U.G, N = 19200, TAM = N / LOTES, puntos = crearPuntos(N), dado = azar(o.id ?? 'colision');
const sorteo = Float32Array.from({ length: 6 * N }, dado), gauss = Float32Array.from({ length: 4 * N }, () => campana(dado));
const x = new Float64Array(3 * N), v = new Float64Array(3 * N), luz = new Float32Array(N);
const lotes = new Int32Array(LOTES);      // En qué paso va cada grupo de estrellas; -1, sin sembrar.
let e, tiempo, meta, trabajo = null, centros, ancho, turno = 0;
function preparar() {
e = encuentro(o.datos);
const [m1, m2] = e.m, f1 = m2 / (m1 + m2), f2 = m1 / (m1 + m2);
centros = new Float64Array(6 * e.camino.length);
e.camino.forEach(([p], k) => { for (let j = 0; j < 3; j++) { centros[6 * k + j] = -f1 * p[j]; centros[6 * k + 3 + j] = f2 * p[j]; } });
lotes.fill(-1);
trabajo = null;
}
const ultimo = () => e.camino.length - 1, inicio = () => -e.origen * e.paso, fin = () => (ultimo() - e.origen) * e.paso;
const pasoExacto = (t = tiempo) => t >= fin() ? ultimo() : acotar((t - inicio()) / e.paso, 0, ultimo());
function base(g) {
const d = o.datos, i = (d[g ? 'inclinacion2_gr' : 'inclinacion_gr'] || 0) * RAD, n = (g ? Math.PI : 0) - (d[g ? 'periastro2_gr' : 'periastro_gr'] || 0) * RAD;
const [cn, sn, ci, si] = [Math.cos(n), Math.sin(n), Math.cos(i), Math.sin(i)];
return [[cn, sn, 0], [-sn * ci, cn * ci, si], [sn * si, -cn * si, ci]];
}
function sembrar(b) {
const [m1, m2] = e.m, [w1, w2] = [Math.sqrt(m1 * e.R[0]), Math.sqrt(m2 * e.R[1])], reparto = acotar(w1 / (w1 + w2), 0.2, 0.8);
const bases = [base(0), base(1)], [p0, v0] = e.camino[0];
for (let i = b * TAM; i < (b + 1) * TAM; i++) {
const [cual, tema, u, u3, u4, k] = sorteo.subarray(6 * i, 6 * i + 6), g = cual < reparto ? 0 : 1, R = e.R[g], [A, B, C] = bases[g];
const nucleo = tema < 0.13, q = Math.sqrt(u), r = R * (nucleo ? Math.min(0.4, 0.045 * q / (1.03 - q)) : radioDisco(u, 3));
const vc = hernquist.circular(G, e.m[g], e.a[g], r), f = TAU * u3, cf = Math.cos(f), sf = Math.sin(f), [e1, e2] = nucleo ? planoAlAzar(u4, k) : [A, B];
const peso = (g ? m1 : -m2) / (m1 + m2), alto = nucleo ? 0 : 0.012 * R * gauss[4 * i], ruido = nucleo ? 0 : 0.04 * vc;
for (let j = 0; j < 3; j++) {
x[3 * i + j] = peso * p0[j] + r * (e1[j] * cf + e2[j] * sf) + alto * C[j];
v[3 * i + j] = peso * v0[j] + vc * (e2[j] * cf - e1[j] * sf) + ruido * gauss[4 * i + j + 1];
}
const capa = i % 10 < 3 ? 1 : i % 10 === 3 && !nucleo ? 2 : 0, joven = u4 < 0.2 + 0.55 * r / R;
const rgb = capa === 2 ? POLVO : color(nucleo ? (g ? 4500 : 4000) : joven ? (g ? 12000 : 8600) : g ? 5600 : 4700);
const ancho = nucleo ? 0.03 + 0.2 * r / R : 0.06 + 0.1 * r / R, apretada = acotar(1.5 * (R / Math.max(...e.R)) ** 2, 0.08, 1);
pintarPunto(puntos, i, capa, rgb, capa ? R * (capa === 2 ? 0.02 + 0.05 * k : ancho) : 0.9 + 0.9 * k ** 7);
luz[i] = capa === 2 ? 0.22 : capa ? 9e-4 / ancho ** 2 : (0.34 + 0.45 * k ** 7) * apretada;
}
lotes[b] = 0;
puntos.estilo++;
}
function empujar(i0, i1, k, h) {
const [m1, m2] = e.m, [a1, a2] = e.a, g1 = h * G * m1, g2 = h * G * m2, [ax, ay, az, bx, by, bz] = centros.subarray(6 * k, 6 * k + 6);
for (let i = i0; i < i1; i += 3) {
const px = x[i], py = x[i + 1], pz = x[i + 2];
let dx = ax - px, dy = ay - py, dz = az - pz, r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, f = g1 / ((r + a1) * (r + a1) * r);
let vx = f * dx, vy = f * dy, vz = f * dz;
dx = bx - px; dy = by - py; dz = bz - pz;
r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
f = g2 / ((r + a2) * (r + a2) * r);
vx += f * dx; vy += f * dy; vz += f * dz;
v[i] += vx; v[i + 1] += vy; v[i + 2] += vz;
}
}
function llevar(b, hasta) {
const s = Math.sign(hasta - lotes[b]), h = s * e.paso, i0 = 3 * b * TAM, i1 = i0 + 3 * TAM;
if (!s) return;
let k = lotes[b];
empujar(i0, i1, k, h / 2);
while (k !== hasta) {
for (let i = i0; i < i1; i++) x[i] += h * v[i];
k += s;
empujar(i0, i1, k, k === hasta ? h / 2 : h);
}
lotes[b] = k;
}
function seguir(limite) {
const hasta = limite ? Date.now() + limite : Infinity, p = puntos.x;
if (!trabajo || !limite) trabajo = pasoExacto(meta);
const exacto = trabajo, k = Math.floor(exacto), dt = (exacto - k) * e.paso;
for (let j = 0; j < LOTES; j++) {
const b = (turno + j) % LOTES;
if (lotes[b] < 0) sembrar(b);
while (lotes[b] !== k) {
llevar(b, lotes[b] + Math.sign(k - lotes[b]) * Math.min(Math.abs(k - lotes[b]), 24));
if (Date.now() > hasta) { turno = b; return false; }
}
}
for (let i = 0; i < N; i++) {
for (let q = 0; q < 3; q++) p[4 * i + q] = x[3 * i + q] + dt * v[3 * i + q];
p[4 * i + 3] = luz[i];
}
tiempo = exacto === 0 ? inicio() : exacto === ultimo() ? fin() : inicio() + exacto * e.paso;
trabajo = null;
turno = 0;
puntos.version++;
const lejos = [];
for (let i = 0; i < N; i += 41) lejos.push(Math.hypot(p[4 * i], p[4 * i + 1], p[4 * i + 2]));
ancho = lejos.sort((a, b) => a - b)[Math.floor(0.95 * lejos.length)];
return true;
}
function centro(g) {
const k = pasoExacto(), i = Math.floor(k), j = Math.min(i + 1, ultimo());
return [0, 1, 2].map(q => centros[6 * i + 3 * g + q] * (1 - k + i) + centros[6 * j + 3 * g + q] * (k - i));
}
function mirador() {
const normales = [base(0)[2], base(1)[2]];
let mejor = null;
for (let alto = 0.25; alto < 1.5; alto += 0.15) for (let giro = 0; giro < TAU; giro += TAU / 24) {
const ojo = [Math.sin(giro) * Math.cos(alto), -Math.cos(giro) * Math.cos(alto), Math.sin(alto)], [a, b] = normales.map(n => Math.abs(punto(n, ojo)));
const nota = 1.2 * Math.min(a, b, 0.85) + 0.5 * Math.min(Math.max(a, b), 0.9) + 0.5 * ojo[2];
if (!mejor || nota > mejor[0] + 1e-9) mejor = [nota, alto, giro];
}
return mejor.slice(1);
}
function separacion() { const [a, b] = [centro(0), centro(1)]; return Math.hypot(...a.map((c, k) => c - b[k])); }
function comenzar() { preparar(); tiempo = meta = inicio(); seguir(); }
comenzar();
return {
U, comenzar, puntos, eventos: [],
get tiempo() { return tiempo; },
get limites() { return [inicio(), fin()]; },
get sugerido() { return acotar(o.datos.tiempo_ma ?? (positivo(o.datos.separacion_kpc) ? inicio() : 220), inicio(), fin()); },
get ritmo() { return Math.max(18, (fin() - inicio()) / 75); },
get separacion() { return separacion(); },
get vista() { return mirador(); },
get alcance() { const R = Math.max(...e.R); return Math.max(Math.min(1.15 * ancho, 1.1 * separacion() + 4 * R), 1.3 * R); },
get cuerpos() { return [0, 1].map(g => ({ id: String(g + 1), tipo: 'galaxia', masa: e.m[g], radio: e.R[g], x: centro(g), datos: {}, huella: [] })); },
avanzar(dt, limite) {
if (limite && dt * (meta - tiempo) < 0) { meta = tiempo; trabajo = null; }
meta = acotar((limite ? meta : tiempo) + dt, inicio(), fin());
return seguir(limite);
},
cambiar(nuevo) { o = nuevo; preparar(); tiempo = meta = acotar(tiempo, inicio(), fin()); seguir(); return true; }
};
}
const duracion = e => (e.camino.length - 1) * e.paso;
const encuentroLeido = d => recordado('encuentro', d, () => encuentro(d));
function minimoEnTramo(camino, i) {
const [x, v] = camino[i], [y, w] = camino[i + 1], delta = y.map((p, k) => p - x[k]);
const largo2 = punto(delta, delta), f = largo2 ? acotar(-punto(x, delta) / largo2, 0, 1) : 0;
return { k: i + f, r: Math.hypot(...x.map((p, k) => p + f * delta[k])), v: Math.hypot(...v.map((p, k) => p + f * (w[k] - p))) };
}
function primerPaso(camino, origen) {
if (!camino[origen][1][1]) {
const cruce = camino.findIndex(([x], i) => i > origen && x[0] <= 0);
if (cruce > origen) return { ...minimoEnTramo(camino, cruce - 1), r: 0 };
}
const radios = camino.map(([x]) => Math.hypot(...x));
if (punto(...camino[origen]) < 0 && radios[origen] <= radios[origen + 1]) {
const inicio = minimoEnTramo(camino, origen);
if (inicio.k > origen) return inicio;
}
const k = radios.findIndex((r, i) => i > origen && i < radios.length - 1 && r <= radios[i - 1] && r < radios[i + 1]);
if (k < 0) return null;
const a = minimoEnTramo(camino, k - 1), b = minimoEnTramo(camino, k);
return a.r <= b.r ? a : b;
}
function calcular(o, poner) {
const d = o.datos, U = UNIDADES.galaxia;
const { camino, paso, origen, R, coalescida } = encuentroLeido(d), cerca = JUNTAS * (R[0] + R[1]);
poner('radio_kpc', R[0]);
poner('radio2_kpc', R[1]);
const separadas = positivo(d.separacion_kpc);
const minimo = separadas ? primerPaso(camino, origen) : { k: origen, v: Math.hypot(...camino[origen][1]) };
if (!minimo) return;
const t = (minimo.k - origen) * paso;
poner('velocidad_kms', minimo.v / U.kms, true);
if (separadas) {
poner('pericentro_kpc', minimo.r, true);
poner('encuentro_ma', t, true);
}
if (coalescida) {
let j = camino.length - 1;
while (j > Math.floor(minimo.k) && Math.hypot(...camino[j - 1][0]) < cerca) j--;
poner('fusion_ma', Math.max(t, (j - origen) * paso), true);
}
}
function avisos(o) {
const d = o.datos;
const radio2 = !positivo(d.radio2_kpc), escala2 = radio2 && positivo(d.escala2_kpc);
return ['sim-colision', 'galaxia-ilustrativa',
...(positivo(d.rotacion_kms) && positivo(d.rotacion2_kms) ? [] : ['halo-supuesto']),
...(!positivo(d.radio_kpc) || escala2 ? ['radio-por-escala'] : []),
...(radio2 && !escala2 ? ['radio-por-masa'] : [])];
}
const ritmo = o => Math.max(18, duracion(encuentroLeido(o.datos)) / 75);
module.exports = { colision, encuentro, halo, calcular, avisos, ritmo };
return module.exports;
})({ exports: {} }, pedir);

piezas['./disrupcion.js'] = (function (module, require) {
'use strict';
const { UNIDADES, TAU, RSOL, deElementos, aElementos, anomalia, punto, cruz } = require('./gravedad.js');
const { positivo, RS_SOL_KM } = require('./fisica.js');
const { acotar, suave, azar, color, crearPuntos, pintarPunto } = require('./puntos.js');
function medidasMarea(d) {
const G = UNIDADES.marea.G, M = d.masa_msol, m = d.masa2_msol, R = positivo(d.radio2_rsol) ? d.radio2_rsol : m ** 0.8;
const marea = R * Math.cbrt(M / m), horizonte = RS_SOL_KM * M / RSOL, mu = G * M;
const cerca = marea / Math.max(1, d.penetracion || 1);
return {
M, m, R, marea, cerca, horizonte, mu, tragada: cerca <= 2 * horizonte,
regreso: TAU * Math.sqrt((marea * marea / (2 * R)) ** 3 / mu), dinamico: Math.sqrt(marea ** 3 / mu)
};
}
function disrupcion(o) {
const N = 7000, puntos = crearPuntos(N), dado = azar(o.id ?? 'disrupcion'), bola = new Float64Array(3 * N);
for (let i = 0; i < N; i++) {
let r2, p;
do { p = [0, 1, 2].map(() => 2 * dado() - 1); r2 = punto(p, p); } while (r2 > 1 || dado() > (1 - r2) ** 1.5);
bola.set(p, 3 * i);
}
const suerte = Float32Array.from({ length: 2 * N }, dado), orbitas = new Float64Array(10 * N);
const captura = new Float64Array(N);
let q, tiempo, congela, caido = 0;
function estrella(t) {
const B = 1.5 * t * Math.sqrt(q.mu / (2 * q.cerca ** 3)), y = Math.cbrt(Math.abs(B) + Math.sqrt(B * B + 1)), D = Math.sign(B) * (y - 1 / y);
const f = 2 * Math.atan(D), r = q.cerca * (1 + D * D), s = Math.sqrt(q.mu / (2 * q.cerca));
return { x: [r * Math.cos(f), r * Math.sin(f), 0], v: [-s * Math.sin(f), s * (1 + Math.cos(f)), 0] };
}
function preparar() {
q = medidasMarea(o.datos);
if (q.tragada) q.cerca = Math.min(q.cerca, q.horizonte);
const cruce = r => { const D = -Math.sqrt(Math.max(0, r / q.cerca - 1)); return Math.sqrt(2 * q.cerca ** 3 / q.mu) * (D + D ** 3 / 3); };
congela = cruce(q.marea);
q.cae = q.tragada ? cruce(q.horizonte) : Infinity;
const c = estrella(congela);
for (let i = 0; i < N; i++) {
pintarPunto(puntos, i, 0, color(14000), 1.3 + 1.2 * suerte[2 * i] ** 3);
if (q.tragada) continue;
const x = c.x.map((p, k) => p + q.R * bola[3 * i + k]), el = aElementos(q.mu, x, c.v) ?? aElementos(q.mu, x.map(p => p * (1 + 1e-9)), c.v), plano = { i: el.i, nodo: el.nodo, periastro: el.periastro };
const media = el.e < 1 && el.media > Math.PI ? el.media - TAU : el.media;
const h = cruz(x, c.v), periastro = punto(h, h) / (q.mu * (1 + el.e));
captura[i] = Infinity;
if (periastro <= 2 * q.horizonte) {
const u = Math.sqrt(Math.max(0, q.horizonte - periastro) / (2 * Math.abs(el.a) * el.e));
const E = el.e < 1 ? 2 * Math.asin(Math.min(1, u)) : 2 * Math.asinh(u);
captura[i] = el.e < 1 ? el.e * Math.sin(E) - E : E - el.e * Math.sinh(E);
}
orbitas.set([el.a, el.e, media, Math.sqrt(q.mu / Math.abs(el.a) ** 3),
...deElementos(1, { a: 1, ...plano }).x, ...deElementos(1, { a: 1, ...plano, media: Math.PI / 2 }).x], 10 * i);
}
puntos.estilo++;
}
function colocar() {
const p = puntos.x, junta = q.tragada || tiempo <= congela ? estrella(Math.min(tiempo, q.cae)).x : null;
caido = 0;
for (let i = 0; i < N; i++) {
const j = 4 * i;
if (junta) {
for (let k = 0; k < 3; k++) p[j + k] = junta[k] + q.R * bola[3 * i + k];
p[j + 3] = tiempo < q.cae ? 0.25 : 0;
continue;
}
const w = 10 * i, a = orbitas[w], e = orbitas[w + 1], n = orbitas[w + 3], M = orbitas[w + 2] + n * (tiempo - congela);
if (captura[i] === Infinity && e < 1 && M > TAU) {
const r = Math.max(q.horizonte, q.cerca * (0.8 + 2.6 * suerte[2 * i] ** 1.5)), f = TAU * suerte[2 * i + 1] + Math.sqrt(q.mu / r ** 3) * tiempo;
p[j] = r * Math.cos(f);
p[j + 1] = r * Math.sin(f);
p[j + 2] = 0.1 * r * (suerte[2 * i] - 0.5);
p[j + 3] = 0.6 * suave(0, 3 * q.dinamico, (M - TAU) / n);
caido++;
continue;
}
const E = anomalia(Math.min(M, captura[i]), e), u = e < 1 ? a * (Math.cos(E) - e) : -a * (e - Math.cosh(E));
const v = e < 1 ? a * Math.sqrt(1 - e * e) * Math.sin(E) : -a * Math.sqrt(e * e - 1) * Math.sinh(E);
for (let k = 0; k < 3; k++) p[j + k] = u * orbitas[w + 4 + k] + v * orbitas[w + 7 + k];
p[j + 3] = M < captura[i] ? 0.16 : 0;
}
caido /= N;
puntos.version++;
}
const caida = () => Math.sqrt(q.horizonte ** 3 / q.mu);
const inicio = () => q.tragada ? q.cae - 6 * caida() : congela - 6 * q.dinamico, fin = () => q.tragada ? q.cae + 2 * caida() : 4 * q.regreso;
function comenzar() { preparar(); tiempo = inicio(); colocar(); }
comenzar();
return {
U: UNIDADES.marea, comenzar, puntos, eventos: [], compresion: 0.45,
get tiempo() { return tiempo; },
get limites() { return [inicio(), fin()]; },
get sugerido() { return q.tragada ? q.cae - caida() : 2.2 * q.regreso; },
get ritmo() { return q.tragada ? caida() : (q.dinamico + Math.abs(tiempo)) / 3; },
get alcance() { return Math.max(3 * Math.max(q.marea, q.tragada ? q.horizonte : 0), 1.2 * Math.hypot(...estrella(Math.min(tiempo, q.cae)).x)); },
get caido() { return caido; },
get cuerpos() { return [{ id: 'agujero', tipo: 'agujero', masa: q.M, radio: q.horizonte, x: [0, 0, 0], v: [0, 0, 0], datos: {}, huella: [] }]; },
avanzar(dt) { tiempo = acotar(tiempo + dt, inicio(), fin()); colocar(); },
cambiar(nuevo) { o = nuevo; preparar(); tiempo = acotar(tiempo, inicio(), fin()); colocar(); return true; }
};
}
function calcular(o, poner) {
const d = o.datos;
const q = medidasMarea(d);
poner('radio2_rsol', q.R);
poner('radio_marea_rsol', q.marea, true);
poner('horizonte_km', RS_SOL_KM * q.M, true);
if (!q.tragada) poner('regreso_d', q.regreso, true);
}
function avisos(o) {
const d = o.datos;
const radio = positivo(d.radio2_rsol) ? [] : ['radio-por-masa'];
const minima = positivo(d.penetracion) && d.penetracion < 1 ? ['penetracion-minima'] : [];
if (medidasMarea(d).tragada) return ['tragada', ...radio, ...minima];
return ['sim-marea', 'marea-disco', 'tiempo-variable', ...radio, ...(!positivo(d.penetracion) ? ['penetracion-supuesta'] : minima)];
}
module.exports = { disrupcion, medidasMarea, calcular, avisos };
return module.exports;
})({ exports: {} }, pedir);

piezas['./galaxias.js'] = (function (module, require) {
'use strict';
const galaxia = require('./galaxia.js'), colision = require('./colision.js'), disrupcion = require('./disrupcion.js');
const MODELOS = { galaxia, colision, disrupcion };
const ritmo = o => o.tipo === 'colision' ? colision.ritmo(o) : galaxia.ritmo(o);
const modelo = o => Object.hasOwn(MODELOS, o.tipo) ? MODELOS[o.tipo] : disrupcion;
const calcular = (o, poner) => modelo(o).calcular(o, poner);
const avisos = o => modelo(o).avisos(o);
module.exports = {
galaxia: galaxia.galaxia, colision: colision.colision, disrupcion: disrupcion.disrupcion, forma: galaxia.forma, calcular, avisos, ritmo,
POR_ESCALA: galaxia.POR_ESCALA, radioVisible: galaxia.radioVisible, curvaGiro: galaxia.curvaGiro, FORMAS: galaxia.FORMAS,
halo: colision.halo, encuentro: colision.encuentro, medidasMarea: disrupcion.medidasMarea
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./simulacion.js'] = (function (module, require) {
'use strict';
const { UNIDADES, RAD } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { notasDe, anotar } = require('./aspectos.js');
const { leerCuerpos, fundirCuerpos, masaDe, radioDe, faltanCuerpos } = require('./cuerpos.js');
const sistemas = require('./sistema.js'), cumulos = require('./cumulo.js'), galaxias = require('./galaxias.js');
const TIPOS = { sistema: sistemas.sistema, cumulo: cumulos.cumulo, galaxia: galaxias.galaxia, colision: galaxias.colision, disrupcion: galaxias.disrupcion };
const REQUISITOS = {
sistema: [['cuerpos']], cumulo: [['masa_msol'], ['radio_pc']], galaxia: [['radio_kpc', 'escala_kpc'], ['rotacion_kms', 'masa_msol']],
colision: [['masa_msol'], ['masa2_msol'], ['radio_kpc', 'escala_kpc'], ['pericentro_kpc', 'separacion_kpc']],
disrupcion: [['masa_msol'], ['masa2_msol']]
};
const SUBTIPOS = { cumulo: cumulos.CLASES, galaxia: galaxias.FORMAS };
const esSimulado = o => Object.hasOwn(TIPOS, o?.tipo);
function completar(o) {
if (o.tipo !== 'sistema') return o;
const { impreciso, fuera } = notasDe(o), perdido = { impreciso, fuera: [...fuera] };
return anotar({ ...o, cuerpos: leerCuerpos(o.cuerpos, perdido) }, perdido);
}
function faltan(o) {
if (!esSimulado(o)) return ['tipo'];
if (o.tipo === 'sistema') return faltanCuerpos(o.cuerpos);
const separadas = o.tipo === 'colision' && positivo(o.datos.separacion_kpc);
const falta = REQUISITOS[o.tipo].filter(g => !(separadas && g[0] === 'pericentro_kpc') && !g.some(k => positivo(o.datos[k]))).map(g => g[0]);
if (o.tipo === 'disrupcion' && !falta.length && o.datos.masa_msol / o.datos.masa2_msol > 1e30) falta.push('masa2_msol');
return falta;
}
const subtipo = o => o.tipo === 'cumulo' ? cumulos.clase(o) : o.tipo === 'galaxia' ? galaxias.forma(o) : null;
function calcular(o) {
const d = o.datos, r = {}, poner = (k, v, prevalece = false) => { if (Number.isFinite(v) && (prevalece || !positivo(d[k]))) r[k] = v; };
if (o.tipo === 'cumulo') cumulos.calcular(o, poner);
else if (o.tipo !== 'sistema') galaxias.calcular(o, poner);
return r;
}
function avisos(o) {
if (o.tipo === 'sistema') return sistemas.avisos(o);
if (o.tipo === 'cumulo') return cumulos.avisos(o);
return galaxias.avisos(o);
}
function ritmo(o) {
if (o.tipo === 'disrupcion') return null;
if (o.tipo === 'sistema') return sistemas.ritmo(o);
if (o.tipo === 'cumulo') return cumulos.ritmo(o);
return galaxias.ritmo(o) * UNIDADES.galaxia.s;
}
const iniciar = o => TIPOS[o.tipo](o);
function exponer(sim, extra = {}) {
const { U } = sim;
const orbitas = () => sim.orbitas ? sim.orbitas() : [];
const vista = Object.defineProperties({}, Object.getOwnPropertyDescriptors(extra || {}));
if (sim.U === UNIDADES.marea) Object.defineProperty(vista, 'regreso', { enumerable: true, get: () => sim.caido });
return Object.freeze(Object.defineProperties(vista, Object.getOwnPropertyDescriptors({
unidades: { longitud: U.longitud, tiempo: U.tiempo },
get tiempo() { return sim.tiempo; },
get limites() { return sim.limites ? [...sim.limites] : null; },
get ritmo() { return sim.ritmo; },
get eventos() { return sim.eventos.map(e => ({ ...e })); },
get cuerpos() {
const r = orbitas();
return sim.cuerpos.map((c, i) => ({
id: c.id, nombre: c.nombre ?? null, tipo: c.tipo ?? null, masa_msol: c.masa, posicion: [...c.x], velocidad_kms: c.v ? c.v.map(v => v / U.kms) : null,
orbita: r[i] ? { semieje: r[i].a, excentricidad: r[i].e, inclinacion_gr: r[i].i / RAD, periodo: r[i].periodo } : null
}));
},
get puntos() { return sim.puntos ? { cantidad: sim.puntos.n, datos: sim.puntos.x } : null; }
})));
}
module.exports = {
iniciar, completar, faltan, subtipo, fundirCuerpos, calcular, avisos, exponer, ritmo, compresion: sistemas.compresion, esSimulado,
leerCuerpos, masaDe, radioDe, REQUISITOS, SUBTIPOS, TIPOS: Object.keys(TIPOS)
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./glsl-universo.js'] = (function (module, require) {
'use strict';
const azar = require('./azar.js');
const PRECISION = 'precision highp float;';
const PUNTOS_V = `${PRECISION}
attribute vec4 aX;
attribute vec4 aTinte;
attribute float aCapa;
uniform mat3 uCamara;
uniform vec3 uCentro;
uniform vec4 uMarco;
uniform vec4 uLienzo;
uniform vec2 uCompresion;
uniform float uNitida;
varying vec4 vColor;
varying float vGrande;
void main() {
bool nitida = aCapa < 0.5;
vec3 p = aX.xyz - uCentro;
float comprime = uCompresion.x < 1.0 ? pow(max(length(p) / uCompresion.y, 1e-5), uCompresion.x - 1.0) : 1.0;
p = (p * comprime) * uCamara;
float cerca = uMarco.w / max(uMarco.w - p.z, 1e-6);
vColor = vec4(0.0);
vGrande = smoothstep(2.2, 5.0, aTinte.w);
gl_PointSize = 1.0;
gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
if (nitida == (uNitida > 0.5) && p.z < 0.9 * uMarco.w && aX.w > 0.0) {
gl_Position = vec4((uMarco.xy + p.xy * cerca * uMarco.z) / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0);
float lado = nitida ? 2.6 * aTinte.w * uLienzo.w : 2.0 * aTinte.w * min(comprime, 4.0) * cerca * uMarco.z;
float justo = clamp(lado, nitida ? 1.6 : 2.0, uLienzo.z);
gl_PointSize = justo;
float luz = aX.w * min(1.0, lado * lado / (justo * justo));
vColor = aCapa > 1.5 ? vec4(0.0, 0.0, 0.0, luz) : vec4(aTinte.rgb * luz, 0.0);
}
}`;
const PUNTOS_F = `${PRECISION}
uniform float uNitida, uGanancia;
uniform sampler2D uLuz;
uniform vec4 uLienzo;
varying vec4 vColor;
varying float vGrande;
void main() {
vec2 q = 2.0 * gl_PointCoord - 1.0;
float d = dot(q, q);
if (d > 1.0) discard;
if (uNitida < 0.5) gl_FragColor = vColor * uGanancia * (exp(-3.2 * d) - 0.0408);
else {
vec3 c = vColor.rgb * mix(1.25 * (exp(-5.0 * d) - 0.0067), 1.6 * exp(-26.0 * d) + 0.3 * (exp(-5.0 * d) - 0.0067), vGrande);
c *= 0.2 + 0.8 * exp(-vec3(0.75, 1.0, 1.35) * texture2D(uLuz, gl_FragCoord.xy / uLienzo.xy).a / uGanancia);
gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}
}`;
const RECTANGULO_V = 'attribute vec2 aX;void main(){gl_Position=vec4(aX,0.0,1.0);}';
const REVELAR_F = `${PRECISION}
uniform sampler2D uLuz;
uniform vec4 uLienzo;
uniform float uGanancia, uExposicion;${azar}
void main() {
vec4 l = texture2D(uLuz, gl_FragCoord.xy / uLienzo.xy) / uGanancia;
vec3 c = l.rgb * (0.2 + 0.8 * exp(-vec3(0.75, 1.0, 1.35) * l.a)) * uExposicion;
float m = max(c.r, max(c.g, c.b));
if (m > 0.0) c = mix(c / m, vec3(1.0), 0.45 * (1.0 - exp(-0.35 * m))) * (1.0 - exp(-m));
c = max(vec3(0.0), c + (azar(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0 * step(0.002, m));
gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;
const LINEAS_V = `${PRECISION}
attribute vec3 aX;
attribute vec4 aTinte;
uniform vec4 uLienzo;
varying vec4 vColor;
varying float vBorde;
void main() { vColor = aTinte; vBorde = aX.z; gl_Position = vec4(aX.xy / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0); }`;
const LINEAS_F = `${PRECISION}
varying vec4 vColor;
varying float vBorde;
void main() { gl_FragColor = vColor * (1.0 - smoothstep(0.25, 1.0, abs(vBorde))); }`;
const CUERPOS_V = `${PRECISION}
attribute vec2 aX;
uniform vec4 uCuerpo, uLienzo;
varying vec2 vQ;
void main() { vQ = aX * uCuerpo.w / uCuerpo.z; gl_Position = vec4((uCuerpo.xy + aX * uCuerpo.w) / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0); }`;
const CUERPOS_F = `${PRECISION}
uniform vec4 uCuerpo;
uniform vec4 uClase;
uniform vec3 uTinte, uSol;
varying vec2 vQ;${azar}
float ruido(vec3 p) {
vec3 i = floor(p), f = fract(p);
f = f * f * (3.0 - 2.0 * f);
vec4 a = vec4(azar(i).x, azar(i + vec3(1, 0, 0)).x, azar(i + vec3(0, 1, 0)).x, azar(i + vec3(1, 1, 0)).x);
vec4 b = vec4(azar(i + vec3(0, 0, 1)).x, azar(i + vec3(1, 0, 1)).x, azar(i + vec3(0, 1, 1)).x, azar(i + vec3(1, 1, 1)).x);
a = mix(a, b, f.z);
a.xy = mix(a.xy, a.zw, f.y);
return mix(a.x, a.y, f.x);
}
void main() {
float r = length(vQ), pix = 1.0 / uCuerpo.z, dentro = 1.0 - smoothstep(1.0 - pix, 1.0 + pix, r), borde = uCuerpo.w / uCuerpo.z;
vec3 n = vec3(vQ, sqrt(max(0.0, 1.0 - r * r))), c;
float a;
if (uClase.x < 0.5) {
float q = max(r, 0.5);
float halo = max(0.0, 0.55 * exp(-0.9 * (r - 1.0)) + 0.10 / (q * q) - 0.10 / (borde * borde)) * (1.0 - smoothstep(0.4 * borde, borde, r));
c = mix(uTinte * halo, mix(uTinte, vec3(1.0), 0.55) * (0.62 + 0.45 * n.z), dentro);
a = max(dentro, max(c.r, max(c.g, c.b)));
} else if (uClase.x < 1.5) {
float sol = dot(n, uSol), dia = smoothstep(-0.08, 0.35, sol);
float t = uClase.z > 0.5 ? ruido(vec3(n.x * 1.2, n.y * 9.0, uClase.y)) : 0.5 * ruido(3.0 * n + uClase.y) + 0.5 * ruido(7.0 * n + uClase.y);
c = uTinte * (0.72 + 0.55 * t) * (0.2 + 0.95 * dia * (0.35 + 0.65 * max(0.0, sol))) * dentro;
a = dentro;
} else {
float anillo = exp(-pow(abs(r - 1.06) * 9.0, 2.0)) + 0.35 * exp(-2.2 * max(0.0, r - 1.06)) * step(1.0, r);
c = uTinte * anillo * uClase.w * (1.0 - smoothstep(0.5 * borde, borde, r));
a = max(dentro, max(c.r, max(c.g, c.b)));
}
gl_FragColor = vec4(min(c, vec3(1.0)), min(a, 1.0));
}`;
module.exports = {
puntos: [PUNTOS_V, PUNTOS_F, ['aX', 'aTinte', 'aCapa']], revelar: [RECTANGULO_V, REVELAR_F, ['aX']],
lineas: [LINEAS_V, LINEAS_F, ['aX', 'aTinte']], cuerpos: [CUERPOS_V, CUERPOS_F, ['aX']]
};
return module.exports;
})({ exports: {} }, pedir);

piezas['./universo.js'] = (function (module, require) {
'use strict';
const contexto = require('./lienzo.js');
const { lanzar, esperar, enlazado } = require('./programas.js');
const { crearControl, mismoObjeto, idDe, vigilarPreparacion } = require('./control.js');
const { positivo, T_SOL, UA_KM, RADIO_SOL_KM } = require('./fisica.js');
const { TAU, ejes } = require('./gravedad.js');
const { acotar, color, azar } = require('./puntos.js');
const simulacion = require('./simulacion.js');
const GLSL = require('./glsl-universo.js');
const UNIFORMES = ['Camara', 'Centro', 'Marco', 'Lienzo', 'Compresion', 'Nitida', 'Ganancia', 'Exposicion', 'Luz', 'Cuerpo', 'Clase', 'Tinte', 'Sol'];
const LADO_LUZ = 900;                 // píxeles de la capa de luz difusa
const ESPERA_FINAL = 4;               // s que se ve el final antes de empezar otra vez
const MAX_TRAMOS_IR = 400;            // tramos para llevar la simulación a un momento lejano
const PRESUPUESTO = 14;               // ms por cuadro para poner al día una simulación larga
const VISTA = { sistema: [0.75, 0.4], cumulo: [0.2, 0.4], galaxia: [0.95, 0.5], colision: [1.15, 0.2], disrupcion: [1.1, 0.3] };
const CERCANIA = { sistema: [0.3, 400], cumulo: [0.4, 12], galaxia: [0.4, 12], colision: [0.3, 12], disrupcion: [0.3, 40] };
const cache = new WeakMap();
const VUELTA = Array.from({ length: 121 }, (_, k) => [Math.cos(TAU * k / 120), Math.sin(TAU * k / 120)]);
function compilar(gl) {
const nombres = Object.keys(GLSL);
const hechos = lanzar(gl, nombres.map(n => { const [vertice, fragmento, atributos] = GLSL[n]; return { vertice, fragmento, atributos }; }));
return hechos && { programas: Object.fromEntries(nombres.map((n, i) => [n, { p: hechos[i] }])), usos: 0, esperas: 0, listo: false };
}
function borrar(gl, e) {
e.dejarDeVigilar?.();
for (const { p } of Object.values(e.programas)) gl.deleteProgram(p);
}
function terminar(gl, e) {
if (e.listo) return true;
for (const q of Object.values(e.programas)) {
if (!enlazado(gl, q.p)) return false;
q.u = {};
for (const n of UNIFORMES) q.u[n] = gl.getUniformLocation(q.p, 'u' + n);
}
return (e.listo = true);
}
function preparar(canvas, objeto) {
try {
const gl = contexto(canvas);
if (!simulacion.esSimulado(objeto) || !gl || gl.isContextLost()) return Promise.resolve(false);
const previa = cache.get(gl);
if (previa) { if (previa.esperas) previa.esperas++; return previa.tarea || Promise.resolve(previa.listo); }
const e = compilar(gl);
if (!e) return Promise.resolve(false);
e.esperas = 1;
cache.set(gl, e);
e.dejarDeVigilar = vigilarPreparacion(canvas, () => { if (cache.get(gl) === e) cache.delete(gl); });
const vigente = () => cache.get(gl) === e;
return (e.tarea = esperar(gl, Object.values(e.programas).map(q => q.p), vigente, () => e.listo).then(() => {
e.esperas = 0;
if (!vigente() || gl.isContextLost()) return false;
try { if (terminar(gl, e)) return true; } catch { /* El contexto ya no puede completarlos. */ }
cache.delete(gl);
try { borrar(gl, e); } catch { /* El contexto pudo perderse. */ }
return false;
}));
} catch { return Promise.resolve(false); }
}
function olvidar(canvas) {
const gl = contexto(canvas), e = gl && cache.get(gl);
if (e && !e.usos) { cache.delete(gl); borrar(gl, e); }
}
const TONOS = [[0.78, 0.70, 0.62], [0.93, 0.80, 0.58], [0.42, 0.62, 0.92], [0.90, 0.48, 0.32], [0.66, 0.76, 0.80]];
function apariencia(c) {
const d = c.datos, m = c.masa, u = azar(c.id)();
if (c.tipo === 'agujero') return { clase: 2, tinte: [1, 0.72, 0.42], bandas: 0 };
const apagado = c.tipo === 'planeta' || c.tipo === 'luna';
if (c.tipo === 'estrella' || (!apagado && (m > 0.07 || d.teff_k > 2200)))
return { clase: 0, tinte: color(positivo(d.teff_k) ? d.teff_k : m > 0.07 ? acotar(T_SOL * m ** 0.54, 2600, 40000) : 7000), bandas: 0 };
const radio = c.radio * UA_KM, gigante = radio > 20000 || m > 2.5e-5, mayor = radio > 45000 || m > 2e-4;
const tinte = d.teff_k > 1000 ? [1, 0.48, 0.28] : mayor ? [0.95, 0.80 - 0.1 * u, 0.60 - 0.1 * u] : gigante ? [0.50 + 0.12 * u, 0.78, 0.95] : TONOS[Math.floor(5 * u)];
return { clase: 1, tinte, bandas: gigante ? 1 : 0 };
}
function crear(canvas, objeto, opciones) {
const ajustes = opciones || {};
if (!canvas || typeof canvas.getContext !== 'function' || !simulacion.esSimulado(objeto)) return null;
const vista = canvas.ownerDocument && canvas.ownerDocument.defaultView;
let gl;
try { gl = contexto(canvas); } catch { return null; }
if (!gl || !vista) return null;
let entrada = null, recursos = null, recuperacion = null, listo = false, actual = objeto, identidad, sim, alcance, seguido = null;
let guinada = 0, cabeceo = 0, velocidad = 1, espera = 0, avisados = 0, exponente = 1, lineas = new Float32Array(7 * 4096);
let listaAvisada;
const estilos = new Map();
function instalar() {
const programas = cache.get(gl) || compilar(gl);
if (!programas) return false;
let enlazados = false;
try { enlazados = terminar(gl, programas); } catch { /* El contexto pudo perderse. */ }
if (!enlazados) {
if (cache.get(gl) === programas) cache.delete(gl);
if (!programas.usos) borrar(gl, programas);
return false;
}
entrada = programas;
cache.set(gl, entrada);
entrada.dejarDeVigilar?.();
entrada.usos++;
const bufer = () => gl.createBuffer();
recursos = { x: bufer(), tinte: bufer(), capa: bufer(), lineas: bufer(), cuadro: bufer(), vacia: gl.createTexture(), textura: null, marco: null, lado: [0, 0] };
if (!['x', 'tinte', 'capa', 'lineas', 'cuadro', 'vacia'].every(k => recursos[k])) return false;
gl.bindTexture(gl.TEXTURE_2D, recursos.vacia);
texturaSimple();
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
gl.bindTexture(gl.TEXTURE_2D, null);
gl.bindBuffer(gl.ARRAY_BUFFER, recursos.cuadro);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const media = gl.getExtension('OES_texture_half_float');
gl.getExtension('EXT_color_buffer_half_float');
const fina = gl.getExtension('OES_texture_half_float_linear');
recursos.formatos = [...(media && fina ? [[media.HALF_FLOAT_OES, 1]] : []), [gl.UNSIGNED_BYTE, 0.12]];
return true;
}
function texturaSimple() {
const filtros = [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]];
for (const [k, v] of filtros) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
function capaLuz(w, h) {
const r = recursos;
if (r.ganancia && r.lado[0] === w && r.lado[1] === h) return true;
r.textura ||= gl.createTexture();
r.marco ||= gl.createFramebuffer();
if (!r.textura || !r.marco) return false;
r.lado = [w, h];
r.ganancia = 0;
gl.bindTexture(gl.TEXTURE_2D, r.textura);
texturaSimple();
gl.bindFramebuffer(gl.FRAMEBUFFER, r.marco);
while (r.formatos.length && !r.ganancia) {
const [tipo, ganancia] = r.formatos[0];
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, tipo, null);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.textura, 0);
if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) r.ganancia = ganancia;
else r.formatos.shift();
}
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
return Boolean(r.ganancia);
}
function atributo(i, bufer, n, paso = 0, desde = 0) {
gl.bindBuffer(gl.ARRAY_BUFFER, bufer);
gl.enableVertexAttribArray(i);
gl.vertexAttribPointer(i, n, gl.FLOAT, false, paso, desde);
}
function limpiar() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
const foco = () => (seguido !== null && sim.cuerpos.find(c => c.id === seguido)) || null;
function medida() {
if (seguido === null || !sim.orbitas) return sim.alcance;
const cuerpos = sim.cuerpos, lunas = sim.orbitas().filter((r, i) => r && r.a > 0 && cuerpos[i].datos.alrededor && r.rodea === seguido).map(r => r.a * (1 + r.e));
return lunas.length ? Math.max(...lunas) : sim.alcance;
}
function medirCompresion() {
const propia = actual.aspecto?.distancias;
exponente = Number.isFinite(propia) ? acotar(propia, 0.2, 1) : actual.tipo === 'sistema' ? simulacion.compresion(sim) : sim.compresion || 1;
}
function proyeccion(x, y, lado, foto) {
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
const css = foto ? Math.min(w, h) : Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
const centrado = foco(), centro = centrado ? centrado.x : [0, 0, 0], escala = 0.45 * lado / alcance, lejos = 5 * alcance;
const [sy, cy, sp, cp] = [Math.sin(guinada), Math.cos(guinada), Math.sin(cabeceo), Math.cos(cabeceo)];
const D = [cy, sy, 0], A = [-sy * sp, cy * sp, cp], O = [sy * cp, -cy * cp, sp];
return {
x, y, w, h, centrado, centro, escala, lejos, ejes: [D, A, O],
tope: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1],
densidad: Math.min(w, h) / css * acotar(Math.sqrt(css / 600), 0.6, 1.35),
punto(p, origen = centro) {
let [a, b, c] = [p[0] - origen[0], p[1] - origen[1], p[2] - origen[2]];
if (exponente < 1) { const f = Math.max(Math.hypot(a, b, c) / alcance, 1e-5) ** (exponente - 1); a *= f; b *= f; c *= f; }
const z = a * O[0] + b * O[1] + c * O[2], cerca = lejos / Math.max(lejos - z, 1e-3 * lejos);
return [x + (a * D[0] + b * D[1]) * cerca * escala, y + (a * A[0] + b * A[1] + c * A[2]) * cerca * escala, z, cerca, z < 0.9 * lejos];
}
};
}
function pintar(x, y, lado, encuadrada, foto) {
const v = proyeccion(x, y, lado, foto);
gl.enable(gl.BLEND);
gl.blendFunc(gl.ONE, gl.ONE);
gl.activeTexture(gl.TEXTURE0);
if (sim.puntos) pintarPuntos(sim.puntos, v); else limpiar();
const cuerpos = sim.cuerpos.filter(c => c.tipo !== 'galaxia');
if (cuerpos.length) {
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
if (sim.orbitas) pintarCaminos(cuerpos, v);
pintarCuerpos(cuerpos, v);
}
gl.disable(gl.BLEND);
atributo(0, recursos.cuadro, 2);
}
function pintarPuntos(p, v) {
const difusa = actual.tipo === 'galaxia' || actual.tipo === 'colision', f = difusa ? Math.min(1, LADO_LUZ / Math.max(v.w, v.h)) : 0;
const luz = [v.w, v.h].map(q => Math.max(1, Math.round(q * f))), q = entrada.programas.puntos, medidas = [v.w, v.h, v.tope, v.densidad];
const conLuz = capaLuz(...luz);
if (recursos.puntos !== p || recursos.version !== p.version) {
gl.bindBuffer(gl.ARRAY_BUFFER, recursos.x);
gl.bufferData(gl.ARRAY_BUFFER, p.x, gl.DYNAMIC_DRAW);
}
if (recursos.puntos !== p || recursos.estilo !== p.estilo) for (const k of ['tinte', 'capa']) {
gl.bindBuffer(gl.ARRAY_BUFFER, recursos[k]);
gl.bufferData(gl.ARRAY_BUFFER, p[k], gl.STATIC_DRAW);
}
Object.assign(recursos, { puntos: p, version: p.version, estilo: p.estilo });
function trazar(nitida, [fx, fy], lienzo) {
gl.useProgram(q.p);
atributo(0, recursos.x, 4);
atributo(1, recursos.tinte, 4);
atributo(2, recursos.capa, 1);
gl.uniformMatrix3fv(q.u.Camara, false, v.ejes.flat());
gl.uniform3fv(q.u.Centro, v.centro);
gl.uniform2f(q.u.Compresion, exponente, alcance);
gl.uniform1i(q.u.Luz, 0);
gl.uniform1f(q.u.Ganancia, recursos.ganancia || 1);
gl.uniform1f(q.u.Nitida, nitida);
gl.uniform4f(q.u.Marco, v.x * fx, v.y * fy, v.escala * fx, v.lejos);
gl.uniform4fv(q.u.Lienzo, lienzo);
gl.drawArrays(gl.POINTS, 0, p.n);
gl.disableVertexAttribArray(1);
gl.disableVertexAttribArray(2);
}
gl.bindTexture(gl.TEXTURE_2D, recursos.vacia);
if (conLuz) {
gl.bindFramebuffer(gl.FRAMEBUFFER, recursos.marco);
gl.viewport(0, 0, ...recursos.lado);
limpiar();
if (difusa) trazar(0, [luz[0] / v.w, luz[1] / v.h], [...luz, v.tope, 1]);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
gl.viewport(0, 0, v.w, v.h);
gl.bindTexture(gl.TEXTURE_2D, recursos.textura);
}
limpiar();
if (conLuz && difusa) {
const { p: programa, u } = entrada.programas.revelar;
gl.useProgram(programa);
atributo(0, recursos.cuadro, 2);
gl.uniform1i(u.Luz, 0);
gl.uniform4fv(u.Lienzo, medidas);
gl.uniform1f(u.Ganancia, recursos.ganancia);
gl.uniform1f(u.Exposicion, 1);
gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
trazar(1, [1, 1], medidas);
gl.bindTexture(gl.TEXTURE_2D, null);
}
function sitio(c, momento) {
const h = c.huella, ultimo = h.length - 1;
if (ultimo < 0) return c.x;
if (momento <= h[0][0]) return h[0].slice(1);
if (momento >= h[ultimo][0]) {
const f = acotar((momento - h[ultimo][0]) / Math.max(1e-30, sim.tiempo - h[ultimo][0]), 0, 1);
return c.x.map((q, k) => h[ultimo][k + 1] + (q - h[ultimo][k + 1]) * f);
}
let a = 0, b = ultimo;
while (b - a > 1) { const m = (a + b) >> 1; if (h[m][0] <= momento) a = m; else b = m; }
const f = (momento - h[a][0]) / (h[b][0] - h[a][0]);
return [1, 2, 3].map(k => h[a][k] + (h[b][k] - h[a][k]) * f);
}
function pintarCaminos(cuerpos, v) {
const orbitas = sim.orbitas();
let n = 0;
function cinta(puntos, rgb, ancho, luz) {
const total = puntos.length;
if (total < 2) return;
if (7 * (n + 2 * total + 2) > lineas.length) { const mas = new Float32Array(2 * lineas.length + 14 * total + 14); mas.set(lineas); lineas = mas; }
puntos.forEach((p, i) => {
const a = puntos[Math.max(0, i - 1)], b = puntos[Math.min(total - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
const dx = -(b[1] - a[1]) / l * ancho, dy = (b[0] - a[0]) / l * ancho, brillo = p[4] ? luz(i / (total - 1)) : 0;
const poner = (lado, q) => { lineas.set([p[0] + dx * lado, p[1] + dy * lado, lado, rgb[0] * q, rgb[1] * q, rgb[2] * q, q], 7 * n++); };
if (!i) poner(-1, 0);
poner(-1, brillo);
poner(1, brillo);
if (i === total - 1) poner(1, 0);
});
}
cuerpos.forEach((c, i) => {
const r = orbitas[i], { tinte } = estiloDe(c);
if (c.id === seguido) return;
if (r && r.a > 0 && r.e < 0.999) {
const [P, Q] = ejes(r.i, r.nodo, r.periastro), b = r.a * Math.sqrt((1 - r.e) * (1 + r.e)), anillo = [];
for (const [coseno, seno] of VUELTA) {
const px = r.a * (coseno - r.e), py = b * seno;
anillo.push(v.punto([0, 1, 2].map(j => P[j] * px + Q[j] * py + r.centro.x[j])));
}
cinta(anillo, tinte, 0.9 * v.densidad, () => 0.16);
}
const recorrido = c.huella.map(([momento, ...p]) => v.punto(p, v.centrado ? sitio(v.centrado, momento) : undefined));
cinta([...recorrido, v.punto(c.x)], tinte, 1.5 * v.densidad, f => 0.85 * f ** 1.6);
});
if (!n) return;
const { p, u } = entrada.programas.lineas;
gl.useProgram(p);
gl.bindBuffer(gl.ARRAY_BUFFER, recursos.lineas);
gl.bufferData(gl.ARRAY_BUFFER, lineas.subarray(0, 7 * n), gl.DYNAMIC_DRAW);
atributo(0, recursos.lineas, 3, 28, 0);
atributo(1, recursos.lineas, 4, 28, 12);
gl.uniform4f(u.Lienzo, v.w, v.h, v.tope, v.densidad);
gl.drawArrays(gl.TRIANGLE_STRIP, 0, n);
gl.disableVertexAttribArray(1);
}
function estiloDe(c) {
const previo = estilos.get(c.id);
if (previo && previo.datos === c.datos && previo.masa === c.masa) return previo;
const nuevo = { ...apariencia(c), datos: c.datos, masa: c.masa, semilla: 40 * azar(c.id)() };
estilos.set(c.id, nuevo);
return nuevo;
}
function minimo(c, clase) {
const rsol = c.radio * sim.U.km / RADIO_SOL_KM;
if (clase === 2) return 5;
return clase === 0 ? acotar(4.6 + 1.7 * Math.log10(rsol || Math.max(0.1, c.masa) ** 0.8), 2.6, 9) : acotar(4.2 + 1.9 * Math.log10((rsol || 0.01) / 0.02), 2.2, 6.5);
}
function pintarCuerpos(cuerpos, v) {
const { p: programa, u } = entrada.programas.cuerpos;
gl.useProgram(programa);
atributo(0, recursos.cuadro, 2);
gl.uniform4f(u.Lienzo, v.w, v.h, v.tope, v.densidad);
const sol = cuerpos.reduce((a, b) => estiloDe(b).clase === 0 && (!a || b.masa > a.masa) ? b : a, null);
const puestos = cuerpos.map(c => [c, v.punto(c.x)]).filter(([, p]) => p[4]).sort((a, b) => a[1][2] - b[1][2]);
for (const [c, p] of puestos) {
const { clase, tinte, bandas, semilla } = estiloDe(c);
let real = c.radio * (clase === 2 ? 2.598 : 1);
if (exponente < 1 && real) real = alcance * (real / alcance) ** exponente * (clase === 2 ? 1 : 0.2);
const radio = Math.max(real * v.escala * p[3], minimo(c, clase) * v.densidad), cuadro = radio * (clase === 0 ? 7 : clase === 2 ? 4 : 1.15) + 2;
let luz = [0.5, 0.5, 0.7];
if (sol && sol !== c) {
const s = sol.x.map((q, k) => q - c.x[k]), l = Math.hypot(...s) || 1;
luz = v.ejes.map(e => (e[0] * s[0] + e[1] * s[1] + e[2] * s[2]) / l);
}
gl.uniform4f(u.Cuerpo, p[0], p[1], radio, cuadro);
gl.uniform4f(u.Clase, clase, semilla, bandas, 0.35 + 0.65 * Math.min(1, 4 * (sim.caido ?? 1)));
gl.uniform3fv(u.Tinte, tinte);
gl.uniform3fv(u.Sol, luz);
gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
}
function poner(o) {
actual = o;
identidad = { tipo: o.tipo, id: idDe(o) };
}
function renovar(o) {
const nueva = simulacion.iniciar(o);
poner(o);
sim = nueva;
estilos.clear();
if (seguido !== null && !foco()) seguido = null;
espera = avisados = 0;
medirCompresion();
}
function empezar(o) {
seguido = null;
velocidad = 1;
renovar(o);
restablecer();
}
function ensenar() {
if (control.api.enPausa && sim.limites) sim.avanzar(sim.sugerido - sim.tiempo);
alcance = medida();
}
function restablecer() {
[cabeceo, guinada] = sim.vista || VISTA[actual.tipo];
const { alto, giro } = actual.aspecto || {};
if (Number.isFinite(alto)) cabeceo = acotar(alto, -1.5707, 1.5707);
if (Number.isFinite(giro)) guinada = giro;
}
function avisar() {
const lista = sim.eventos, turno = control.revision;
if (lista !== listaAvisada) { listaAvisada = lista; avisados = 0; }
while (avisados < lista.length) {
canvas.dispatchEvent(new vista.CustomEvent('alondra:suceso', { detail: lista[avisados++] }));
if (!vivo() || control.revision !== turno || sim.eventos !== lista) break;
}
}
function reempezar() {
sim.comenzar();
espera = avisados = 0;
alcance = medida();
}
function avanzar(dt) {
const { limites } = sim, paso = dt * velocidad;
if (limites && paso > 0 && sim.tiempo >= limites[1]) {
espera += dt;
if (espera > ESPERA_FINAL) reempezar();
return;
}
if (paso) sim.avanzar(paso * sim.ritmo, PRESUPUESTO);
if (seguido !== null && !foco()) seguido = null;
alcance += (medida() - alcance) * (1 - Math.exp(-2.5 * dt));
avisar();
}
function liberar() {
if (recursos) {
for (const b of ['x', 'tinte', 'capa', 'lineas', 'cuadro']) gl.deleteBuffer(recursos[b]);
for (const t of ['vacia', 'textura']) gl.deleteTexture(recursos[t]);
gl.deleteFramebuffer(recursos.marco);
}
if (entrada && --entrada.usos === 0 && cache.get(gl) === entrada) { cache.delete(gl); borrar(gl, entrada); }
if (recuperacion?.esperas < 2 && !recuperacion.usos && cache.get(gl) === recuperacion) { cache.delete(gl); borrar(gl, recuperacion); }
entrada = recursos = recuperacion = null;
}
const control = crearControl(canvas, gl, ajustes, {
pixeles: 2.4e6, densidad: 2, minimos: [0.4, 0.4], franja: 3e5, completo: true,
get ampliacion() { return CERCANIA[actual.tipo]; },
inicial: () => 1, listo: () => listo, animar: () => velocidad !== 0,
avanzar, pintar, restablecer,
girar(x, y) { guinada = (guinada - x) % TAU; cabeceo = acotar(cabeceo + y, -1.5707, 1.5707); },
camara: () => ({ guinada, cabeceo, sim, velocidad, seguido, alcance, avisados, listaAvisada }),
perder() { listo = false; if (cache.get(gl) === entrada) cache.delete(gl); entrada = recursos = null; },
async recuperar(vigente) {
const tarea = preparar(canvas, actual);
recuperacion = cache.get(gl);
if (!await tarea || !vigente()) return false;
try { listo = instalar(); } catch { listo = false; }
if (listo) recuperacion = null; else liberar();
return listo;
},
liberar
});
try {
if (!instalar()) { control.api.destruir(); return null; }
const previa = ajustes.estado?.camara;
if (previa?.sim) {
poner(objeto);
({ guinada, cabeceo, sim, velocidad, seguido, alcance, avisados, listaAvisada } = previa);
if (sim.cambiar(objeto)) medirCompresion();
else { renovar(objeto); ensenar(); }
} else {
empezar(objeto);
ensenar();
}
listo = true;
control.iniciar();
} catch {
control.api.destruir();
return null;
}
const vivo = () => !control.destruido && listo && !gl.isContextLost();
function aplicar(o) {
const momento = actual.datos.tiempo_ma;
if (!sim.cambiar(o)) return false;
poner(o);
const siguen = new Set(sim.cuerpos.map(c => c.id));
for (const id of estilos.keys()) if (!siguen.has(id)) estilos.delete(id);
sim.avanzar(0);
if (seguido !== null && !foco()) seguido = null;
medirCompresion();
if (control.api.enPausa && o.datos.tiempo_ma !== momento) ensenar();
else if (control.api.enPausa) alcance = medida();
return true;
}
return Object.defineProperties(control.api, Object.getOwnPropertyDescriptors({
actualizar(o) {
if (!vivo() || o.tipo !== actual.tipo || !aplicar(o)) return false;
control.invalidar();
return true;
},
admite: o => !sim.admite || sim.admite(o),
cambiar(o, mismo = false) {
if (!vivo() || !simulacion.esSimulado(o)) return false;
const diferente = o.tipo !== actual.tipo || (!mismo && !mismoObjeto(identidad, o));
if (diferente) { empezar(o); ensenar(); }
else if (!aplicar(o)) { renovar(o); ensenar(); }
control.reiniciar(diferente);
return true;
},
curvar() {},
correr(veces) { velocidad = veces; espera = 0; control.invalidar(); },
ir(t) {
const [a, b] = sim.limites || [-Infinity, Infinity], destino = acotar(t, a, b);
const escala = Math.max(Number.isFinite(a) ? Math.abs(a) : 0, Number.isFinite(b) ? Math.abs(b) : 0);
const llego = (margen = 0) => {
const tiempo = sim.tiempo;
return Number.isFinite(tiempo) && Math.abs(destino - tiempo) <= 8 * Number.EPSILON * Math.max(margen, Math.abs(destino), Math.abs(tiempo));
};
for (let k = 0; k < MAX_TRAMOS_IR && (!k || !llego()); k++) {
const antes = sim.tiempo;
sim.avanzar(destino - sim.tiempo);
if (sim.tiempo === antes) break;
}
if (seguido !== null && !foco()) seguido = null;
espera = 0;
alcance = medida();
const llegado = llego(escala);
control.invalidar();
avisar();
return llegado;
},
reempezar() { reempezar(); control.invalidar(); },
seguir(id) {
if (id !== null && !sim.cuerpos.some(c => c.id === id && c.tipo !== 'galaxia')) return false;
seguido = id;
alcance = medida();
control.invalidar();
return true;
},
get simulacion() { return sim; },
get velocidad() { return velocidad; },
get seguido() { return seguido; }
}));
}
module.exports = { crear, preparar, olvidar, apariencia, clave: () => 'universo' };
return module.exports;
})({ exports: {} }, pedir);

piezas['./textos.js'] = (function (module, require) {
'use strict';
const MENSAJES = {
'estrella-activa': [
'ilustrativo',
'Vista dramatizada: el contraste, las regiones activas y las erupciones son inventados.',
'Dramatized view: the contrast, active regions and eruptions are invented.'
],
'estrella-activa-caliente': [
'ilustrativo',
'Vista dramatizada: el contraste es inventado. No se dibujan regiones activas ni erupciones, porque no se esperan en una estrella tan caliente.',
'Dramatized view: the contrast is invented. No active regions or eruptions are drawn, because none are expected in such a hot star.'
],
'estrella-natural': [
'ilustrativo',
'El color se calcula con la temperatura y se realza. Las zonas de gas, el halo y las erupciones son inventados.',
'The color is computed from the temperature and enhanced. The gas patches, the halo and the eruptions are invented.'
],
'estrella-natural-caliente': [
'ilustrativo',
'El color se calcula con la temperatura y se realza. El resplandor es ilustrativo.',
'The color is computed from the temperature and enhanced. The glow is illustrative.'
],
'estrella-disco': [
'calculado',
'El disco se calcula con los datos de la estrella, sin corona ni erupciones.',
'The disk is computed from the data of the star, with no corona or eruptions.'
],
'radio-calculado': [
'calculado',
'El radio se calcula con la temperatura y la luminosidad.',
'The radius is computed from the temperature and luminosity.'
],
'gravedad-calculada': [
'calculado',
'La gravedad se calcula con la masa y el radio.',
'The gravity is computed from the mass and radius.'
],
'ilustrativo': [
'ilustrativo',
'Recreación a partir de datos, no una fotografía: colores y movimiento ilustrativos.',
'Recreation based on data, not a photograph: colors and motion are illustrative.'
],
'curvatura': [
'calculado',
'La curvatura de la luz se calcula; el entorno y los colores son ilustrativos.',
'The bending of light is computed; the surroundings and colors are illustrative.'
],
'sin-curvatura': [
'ilustrativo',
'Esquema sin la curvatura de la luz: así no se vería en la realidad.',
'Diagram without the bending of light: it would not really look like this.'
],
'ajuste-propio': [
'ilustrativo',
'Aspecto ajustado a mano en los datos del objeto.',
'Appearance set by hand in the data of the object.'
],
'campo-inclinado': [
'ilustrativo',
'La inclinación del campo magnético es inventada.',
'The tilt of the magnetic field is invented.'
],
'haces': [
'ilustrativo',
'La inclinación y el ancho de los haces son inventados.',
'The tilt and width of the beams are invented.'
],
'sin-frenado': [
'supuesto',
'Sin el frenado del giro no se sabe cuánta energía pierde: no se dibuja nube.',
'Without its spin-down rate, its energy loss is unknown: no nebula is drawn.'
],
'magnetar': [
'ilustrativo',
'Las grietas, las ráfagas y la inclinación son inventadas.',
'The cracks, the bursts and the tilt are invented.'
],
'sin-disco': [
'supuesto',
'Sin disco: los datos no indican que esté tragando gas. Así, casi no se ve: solo desvía la luz de las estrellas del fondo.',
'No disk: the data do not show that it is accreting gas. It is nearly invisible: it only bends the light of background stars.'
],
'disco': [
'ilustrativo',
'El tamaño y la inclinación del disco son inventados.',
'The size and tilt of the disk are invented.'
],
'cuasar': [
'ilustrativo',
'El disco y el viento de gas son inventados. No se dibuja chorro: los datos no dicen si lo tiene.',
'The disk and the gas wind are invented. No jet is drawn: the data do not say whether it has one.'
],
'gas': [
'ilustrativo',
'La forma del gas es inventada.',
'The shape of the gas is invented.'
],
'nubes': [
'ilustrativo',
'Las bandas de nubes son inventadas.',
'The cloud bands are invented.'
],
'sin-temperatura': [
'supuesto',
'Sin temperatura en los datos: el color es supuesto.',
'No temperature in the data: the color is assumed.'
],
'pulso': [
'ilustrativo',
'Cuánto se hincha es inventado.',
'How much it swells is invented.'
],
'achatamiento-calculado': [
'calculado',
'El achatamiento se calcula con la masa, el radio y la velocidad de giro.',
'The flattening is computed from the mass, the radius and the rotation speed.'
],
'mareas': [
'calculado',
'La forma de cada estrella se calcula con las dos masas: la gravedad de la otra la estira.',
'The shape of each star is computed from both masses: the gravity of the other one stretches it.'
],
'contacto-supuesto': [
'supuesto',
'Falta algún radio: cuánto se funden las dos estrellas es supuesto.',
'A radius is missing: how much the two stars overlap is assumed.'
],
'achatamiento': [
'supuesto',
'El achatamiento es supuesto.',
'The flattening is assumed.'
],
'nube': [
'ilustrativo',
'La forma de la nube de gas es inventada.',
'The shape of the gas cloud is invented.'
],
'nebulosa': [
'ilustrativo',
'La forma y la inclinación de la nebulosa son inventadas.',
'The shape and tilt of the nebula are invented.'
],
'anillos': [
'ilustrativo',
'Los anillos del disco son inventados y no se dibuja chorro.',
'The rings of the disk are invented, and no jet is drawn.'
],
'onda': [
'calculado',
'El giro y el número de vueltas salen de las masas; el dibujo de la onda es ilustrativo.',
'The rotation and number of orbits come from the masses; the drawn wave is illustrative.'
],
'masa-final': [
'supuesto',
'La masa final se supone un 5 % menor que la suma.',
'The final mass is assumed to be 5% less than the sum.'
],
'fusion': [
'ilustrativo',
'El tamaño de los cuerpos y la nube de la explosión son inventados.',
'The size of the bodies and the explosion cloud are invented.'
],
'temperatura-por-masa': [
'supuesto',
'Falta alguna temperatura: ese color se supone por la masa.',
'A temperature is missing: that color is assumed from the mass.'
],
'compacta-supuesta': [
'supuesto',
'La estrella que recibe el gas se supone compacta y su tamaño está ampliado.',
'The star receiving the gas is assumed to be compact, and its size is enlarged.'
],
'compacta-ampliada': [
'ilustrativo',
'La estrella que recibe el gas se amplía para que se vea.',
'The star receiving the gas is enlarged so that it can be seen.'
],
'companera-sin-temperatura': [
'supuesto',
'Sin la temperatura de la estrella que pierde gas, su color es supuesto.',
'Without the temperature of the star losing gas, its color is assumed.'
],
'separadas': [
'supuesto',
'Se dibujan como dos estrellas que no intercambian gas: los datos no indican otra cosa.',
'Drawn as two stars that do not exchange gas: the data do not indicate otherwise.'
],
'radio-por-masa': [
'supuesto',
'Cuando falta un radio, se estima a partir de la masa.',
'A missing radius is estimated from the mass.'
],
'estrellas-ampliadas': [
'ilustrativo',
'Las estrellas se amplían para que se vean; la distancia entre ellas es mucho mayor.',
'The stars are enlarged so that they can be seen; the distance between them is much greater.'
],
'sim-sistema': [
'calculado',
'Las órbitas salen de la gravedad entre todos los cuerpos, con la masa de cada uno. No son dibujos que se repiten.',
'The orbits come from the gravity among all the bodies, using the mass of each one. They are not looping drawings.'
],
'tamanos-ampliados': [
'ilustrativo',
'Los cuerpos se dibujan mucho más grandes de lo que se verían a la escala de sus órbitas. El aspecto de los planetas es ilustrativo.',
'The bodies are drawn much larger than they would look at the scale of their orbits. The look of the planets is illustrative.'
],
'distancias-comprimidas': [
'ilustrativo',
'Las distancias se comprimen para que quepan las órbitas pequeñas y las grandes: las de fuera están más lejos de lo que parece.',
'The distances are compressed so that small and large orbits fit together: the outer ones are farther away than they look.'
],
'relatividad': [
'calculado',
'La gravedad incluye la primera corrección de la relatividad general, que hace girar poco a poco las órbitas.',
'Gravity includes the first correction from general relativity, which slowly rotates the orbits.'
],
'posicion-supuesta': [
'supuesto',
'Los datos no dicen en qué punto de su órbita está algún cuerpo: se le da uno cualquiera.',
'The data does not say where some body is along its orbit: an arbitrary point is used.'
],
'sin-masa': [
'supuesto',
'Algún cuerpo no trae masa: sigue la gravedad de los demás, pero no los atrae.',
'Some body has no mass: it follows the gravity of the others but does not pull on them.'
],
'cinturon': [
'supuesto',
'El cinturón usa 2200 piedras repartidas al azar entre los dos bordes. Responden a la gravedad, pero no son objetos conocidos.',
'The belt uses 2200 rocks placed at random between its two edges. They respond to gravity, but they are not known objects.'
],
'sim-cumulo': [
'calculado',
'En un cúmulo abierto, cada estrella atrae a todas las demás. Los acercamientos muy estrechos se suavizan.',
'In an open cluster, every star attracts all the others. Very close encounters are softened.'
],
'sim-globular': [
'calculado',
'En un cúmulo globular, las estrellas se mueven en el potencial medio del cúmulo.',
'In a globular cluster, the stars move in the cluster’s mean potential.'
],
'tragada': [
'calculado',
'La estrella pasa a menos de dos radios del horizonte: el agujero la captura y no queda gas que regrese. Se supone un agujero sin giro, y la caída final es aproximada.',
'The star passes within two horizon radii: the black hole captures it and no gas is left to return. The hole is assumed not to spin, and the final plunge is approximate.'
],
'edad-supuesta': [
'supuesto',
'Sin edad, se supone de 100 millones de años para un cúmulo abierto y de 12 000 millones para uno globular. Cambia qué estrellas brillan más y su color.',
'Without an age, 100 million years is assumed for an open cluster and 12 billion for a globular one. It changes which stars shine brightest and their color.'
],
'cumulo-muestra': [
'supuesto',
'Las estrellas son una muestra inventada con la masa y el tamaño del cúmulo, repartidas según el modelo de Plummer. No son sus estrellas reales.',
'The stars are an invented sample with the mass and size of the cluster, laid out with the Plummer model. They are not its real stars.'
],
'sim-galaxia': [
'supuesto',
'Las estrellas siguen una curva de giro fija, pero se colocan al azar: su lugar es inventado.',
'The stars follow a fixed rotation curve, but are placed at random: their positions are invented.'
],
'galaxia-polvo': [
'ilustrativo',
'El polvo y las zonas rosadas son inventados.',
'The dust and pink regions are invented.'
],
'rotacion-por-masa': [
'supuesto',
'Sin velocidad de giro en los datos, se estima con la masa y el radio.',
'Without a rotation speed in the data, it is estimated from the mass and radius.'
],
'brazos': [
'calculado',
'Los brazos son zonas donde las órbitas se juntan: las estrellas entran y salen de ellos. Su número y su inclinación vienen de los datos.',
'The arms are places where the orbits crowd together: stars move in and out of them. Their number and pitch come from the data.'
],
'brazos-supuestos': [
'supuesto',
'Los brazos son zonas donde las órbitas se juntan: las estrellas entran y salen de ellos. Falta su número, su inclinación o el largo de la barra, y se suponen.',
'The arms are places where the orbits crowd together: stars move in and out of them. Their number, their pitch or the length of the bar is missing, and is assumed.'
],
'radio-por-escala': [
'calculado',
'El radio visible se calcula como 3.5 veces la escala del disco.',
'The visible radius is computed as 3.5 times the disk scale length.'
],
'sim-colision': [
'calculado',
'Los dos halos se atraen y se frenan al cruzarse, y arrastran 19 200 estrellas de prueba sin masa propia. Las colas de marea salen del cálculo. El primer paso es fiable; el momento de la fusión puede errar en un 50 %.',
'The two halos attract and slow each other as they cross, carrying 19,200 test stars with no mass of their own. The tidal tails come out of the calculation. The first passage is reliable; the merger time can be off by 50%.'
],
'galaxia-ilustrativa': [
'supuesto',
'Las estrellas de cada disco se reparten al azar y sus colores son ilustrativos. No se calculan el gas ni el nacimiento de estrellas.',
'The stars in each disk are placed at random and their colors are illustrative. Gas and star formation are not computed.'
],
'halo-supuesto': [
'supuesto',
'Sin la velocidad de giro no se sabe cómo se reparte la masa: se supone un halo algo menor que el disco visible.',
'Without the rotation speed, the layout of the mass is unknown: a halo slightly smaller than the visible disk is assumed.'
],
'sim-marea': [
'calculado',
'Al cruzar el radio de marea, cada porción de la estrella sigue su propia órbita alrededor del agujero negro: parte regresa y parte escapa.',
'Once it crosses the tidal radius, each piece of the star follows its own orbit around the black hole: some returns and some escapes.'
],
'marea-disco': [
'ilustrativo',
'El disco que forma el gas al regresar es ilustrativo, y las distancias se comprimen para que quepan el agujero y la corriente.',
'The disk formed by the returning gas is illustrative, and the distances are compressed so that both the hole and the stream fit.'
],
'tiempo-variable': [
'ilustrativo',
'El tiempo corre cada vez más rápido: el paso junto al agujero dura horas y el regreso del gas, semanas.',
'Time runs faster and faster: the passage by the hole takes hours and the return of the gas takes weeks.'
],
'penetracion-supuesta': [
'supuesto',
'No se sabe a qué distancia pasó la estrella: se supone que justo en el radio de marea.',
'The closest distance of the star is unknown: it is assumed to be exactly the tidal radius.'
],
'penetracion-minima': [
'advertencia',
'Con una penetración menor que 1, el paso más cercano queda fuera del radio de marea. El modelo usa 1 como mínimo para calcular el acercamiento y decidir si el agujero negro captura a la estrella.',
'With a penetration below 1, the closest approach is outside the tidal radius. The model uses a minimum of 1 to calculate the approach and determine whether the black hole captures the star.'
],
'id-impreciso': [
'advertencia',
'Un identificador llegó como número y perdió precisión. Envíalo como texto para conservar todos sus caracteres.',
'An identifier arrived as a number and lost precision. Send it as text to preserve all its characters.'
],
'fuera-de-rango': [
'advertencia',
'Estos datos tienen un valor que ningún astro puede tener y se tomaron como si faltaran:',
'These data have a value that no astronomical object can have and were treated as missing:'
],
'cuerpos-omitidos': [
'supuesto',
'Cuerpos omitidos por el límite de 64:',
'Bodies omitted because of the 64-body limit:'
],
'error-lienzo': [
null,
'El primer argumento debe ser un elemento canvas de una página.',
'The first argument must be a canvas element in a page.'
],
'error-tipo': [
null,
'Tipo de objeto desconocido:',
'Unknown type of object:'
],
'error-datos': [
null,
'Faltan datos para dibujar el objeto:',
'Missing data to draw the object:'
],
'error-webgl': [
null,
'Este navegador no pudo preparar la recreación con WebGL.',
'This browser could not prepare the WebGL rendering.'
],
'error-webgl-contexto': [
null,
'No hay un contexto WebGL disponible.',
'No WebGL context is available.'
],
'error-webgl-precision': [
null,
'WebGL no admite precisión alta en los fragmentos.',
'WebGL does not support high precision in fragment shaders.'
],
'error-webgl-sombreador': [
null,
'WebGL no pudo preparar el sombreador.',
'WebGL could not prepare the shader.'
],
'error-destruida': [
null,
'La escena ya se destruyó.',
'The scene has already been destroyed.'
]
};
const FRASES = Object.fromEntries(Object.entries(MENSAJES).map(([clave, [, es, en]]) => [clave, [es, en]]));
const IDIOMAS = ['es', 'en'];
const frase = (clave, idioma) => Object.hasOwn(FRASES, clave) ? FRASES[clave][Math.max(0, IDIOMAS.indexOf(idioma))] : '';
const claseAviso = clave => Object.hasOwn(MENSAJES, clave) ? MENSAJES[clave][0] : null;
module.exports = { FRASES, IDIOMAS, frase, claseAviso };
return module.exports;
})({ exports: {} }, pedir);

piezas['./entrada.js'] = (function (module, require) {
'use strict';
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
function falloTipo(tipo, idioma, admitidos = TIPOS) {
const e = fallo('tipo', idioma);
const escrito = typeof tipo === 'string' ? JSON.stringify(tipo) : tipo === null ? 'null' : typeof tipo;
e.message += ` ${escrito}. ${idioma === 'en' ? 'Use one of' : 'Usa uno de'}: ${admitidos.join(', ')}.`;
return e;
}
function etiqueta(valor) {
try { return Object.prototype.toString.call(valor); } catch { return '[object Object]'; }
}
function copiaFija(valor, hechas = new Map()) {
if (!valor || typeof valor !== 'object') return valor;
if (hechas.has(valor)) return hechas.get(valor);
if (!Array.isArray(valor) && etiqueta(valor) !== '[object Object]') return valor;
const copia = Array.isArray(valor) ? [] : {}, leidas = new Set();
hechas.set(valor, copia);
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
const GIROS = ['inclinacion_gr', 'periastro_gr', 'inclinacion2_gr', 'periastro2_gr'];
const AL_DIBUJAR = {
pulsante: (_, aspecto) => aspecto?.motor === 'cuerpo' && aspecto.modo === 1 ? ['teff_min_k', 'teff_max_k'] : [],
cumulo: () => ['estrellas'],
colision: () => [...GIROS, 'tiempo_ma'],
galaxia: subtipo => subtipo === 'eliptica' ? ['elipticidad']
: ['bulbo', ...(subtipo === 'espiral' || subtipo === 'barrada' ? ['brazos', 'paso_gr'] : []), ...(subtipo === 'barrada' ? ['barra_kpc'] : [])]
};
const describir = (objeto, opciones) => recordando(() => describirSin(objeto, opciones));
function describirSin(objeto, opciones, sim) {
const { idioma = 'es', vista = 'activa', curvatura = true } = opciones ?? {};
const avisos = [];
const avisar = (clave, detalle) => avisos.push({ clave, texto: frase(clave, idioma) + (detalle ? ' ' + detalle : ''), clase: claseAviso(clave) });
const o = normalizar(objeto, avisar), datos = o.datos;
const consultados = new Set();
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
r.ritmo = escenas.ritmo(o) || (giro && { clase: 'giro', segundos: giro.segundos, factor: 1 / giro.factor });
}
for (const clave of AL_DIBUJAR[o.tipo]?.(r.subtipo, aspecto) ?? []) consultados.add(clave);
}
r.recibidos = Object.keys(datos).filter(clave => consultados.has(clave) && !Object.hasOwn(r.calculados, clave));
return r;
}
const enUso = new WeakMap();
function fundir(base, cambios) {
const o = aspectos.fundir(base, cambios);
if (o.tipo !== 'sistema') return o;
const { impreciso, fuera } = aspectos.notasDe(o), perdido = { impreciso, fuera };
if ('cuerpos' in cambios) o.cuerpos = simulacion.fundirCuerpos(base.cuerpos, cambios.cuerpos, perdido);
if ('relatividad' in cambios) o.relatividad = cambios.relatividad;
return aspectos.anotar(o, perdido);
}
async function crear(lienzo, objeto, opciones) {
opciones ??= {};
const idioma = IDIOMAS.includes(opciones.idioma) ? opciones.idioma : 'es';
if (!lienzo || typeof lienzo.getContext !== 'function' || !lienzo.ownerDocument || !lienzo.ownerDocument.defaultView) throw fallo('lienzo', idioma);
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
if (sinContexto()) throw fallo('webgl', idioma, { motivo: 'contexto' });
control?.interrumpir();
pedido?.resolver?.(false);
return new Promise((resolver, rechazar) => {
pedido = { o, nuevo, mismo: false, resolver, rechazar };
traer(pedido);
});
}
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
function reanudar() { if (pedido?.mismo) traer(pedido); }
function objetoFijo() {
if (actual && ensenado?.de !== actual) {
const copia = aspectos.anotar(copiaFija(actual), aspectos.notasDe(actual));
if (actual.tipo === 'sistema') conOmitidos(copia.cuerpos, omitidosDe(actual.cuerpos));
ensenado = { de: actual, copia };
}
return actual && ensenado.copia;
}
function reemplazar() {
for (const otra of [...uso.escenas]) {
if (otra === destruir) return;
otra();
}
}
function instalar({ o, nuevo, mismo }) {
reemplazar();
const motor = motorDe(o), datos = paraMotor(o);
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
function actualizar(cambios, opciones) {
let { duracion = DURACION } = opciones ?? {};
const base = pedido?.o ?? actual;
if (destruida || !base || !cambios || typeof cambios !== 'object') return false;
const o = fundir(base, cambios);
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
if (pedido && mismoPrograma(pedido.o, o)) pedido.o = o;
else {
pedido = { o, nuevo: origen, mismo: true };
reanudar();
}
return true;
}
if (control.admite && !control.admite(paraMotor(o))) return false;
pedido = null;
const desde = mostrado;
actual = o;
control.transitar(t => {
const paso = t < 1 ? aspectos.intermedio(desde, o, t) : o;
if (control.actualizar(paraMotor(paso))) mostrado = paso;
else if (esSimulado(o) && actual === o) actual = mostrado;
}, duracion);
return true;
}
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
const ritmoVigente = () => enSimulacion() && (actual === mostrado
|| (actual.tipo === 'sistema' && control.simulacion.cuerpos.some(c => actual.cuerpos.some(q => q.id === c.id))));
try {
await poner(objeto);
} catch (error) {
destruir();
throw error;
}
if (destruida) throw fallo('destruida', idioma);
return {
cambiar: nuevo => poner(nuevo),
actualizar,
destruir,
pausar(si = true) {
if (destruida) return;
pausa = Boolean(si);
if (control) control.pausar(pausa);
},
congelar(si = true) {
if (destruida) return;
congelada = Boolean(si);
if (control) control.congelar(congelada);
if (!congelada) reanudar();
},
girar(x, y) { if (control) control.girar(x, y); },
ajustar(nombre) {
if (destruida || !calidadValida(nombre) || (control && !control.ajustar(nombre))) return false;
calidad = nombre;
return true;
},
acercar(factor) { return control?.acercar(factor) ?? ultimaAmpliacion; },
restablecer() { control?.restablecer(); },
encuadrar(zona) {
if (!control || !control.encuadrar(zona)) return false;
marco = zona || null;
return true;
},
ver(nombre) {
if (destruida || !VISTAS.includes(nombre)) return false;
vista = nombre;
if (control && actual && esEstrella(actual)) control.ver(nombre);
return true;
},
curvar(si = true) {
if (destruida) return;
curvatura = Boolean(si);
if (control && actual && !esEstrella(actual)) control.curvar(curvatura);
},
correr(veces) {
if (!enSimulacion() || !Number.isFinite(veces)) return false;
control.correr(veces);
return true;
},
ir(momento) {
if (!enSimulacion() || !(momento === undefined || Number.isFinite(momento))) return false;
if (momento !== undefined) return control.ir(momento);
control.reempezar();
return true;
},
seguir(id) { return enSimulacion() && control.seguir(id == null ? null : String(id)); },
get simulacion() { return enSimulacion() ? simulacion.exponer(control.simulacion, { velocidad: control.velocidad, seguido: control.seguido }) : null; },
capturar(ancho, alto, zona, copiar) {
return Boolean(control) && control.capturar(ancho, alto, zona, copiar);
},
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
function simular(objeto, opciones) {
const { idioma = 'es' } = opciones ?? {};
let o = normalizar(objeto);
if (!esSimulado(o)) throw falloTipo(o.tipo, idioma, simulacion.TIPOS);
const faltan = simulacion.faltan(o);
if (faltan.length) throw falloDatos(o, faltan, idioma);
const sim = simulacion.iniciar(o);
return Object.defineProperties({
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
partes: { estrella, aspectos, escenas, compactos, fisica, simulacion, universo }
};
return module.exports;
})({ exports: {} }, pedir);

return piezas['./entrada.js'];
})();
export default Alondra;
export const { VERSION, TIPOS, SUBTIPOS, crear, describir, simular, frase, faltan, partes } = Alondra;
