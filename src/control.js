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

// Una preparación sin escena también debe invalidarse si se pierde el contexto.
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
  // Los motores por separado solo giran: quien los usa así suele tener su propio acercamiento.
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

  // El refresco más corto visto es el de la pantalla: si ya es de 24 Hz, ese ritmo no es lentitud.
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
  // Lleva un cambio poco a poco: llama a «paso» con un avance de 0 a 1 antes de cada cuadro.
  // Sin una duración positiva y finita, en pausa o con la página oculta, se aplica de una vez. Sin WebGL, o congelada, espera.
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
    // Quien dibuja puntos y líneas no necesita el rectángulo que llena el lienzo.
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
    // La captura aplica los cambios instantáneos pendientes y los que quedan fuera de la vista.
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
    // Acercarse mucho no debe volver imperceptible el giro.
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
        // Fuera de la vista no habrá cuadro: el cambio ya está hecho y se verá al volver.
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
