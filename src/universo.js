'use strict';
// Motor que dibuja las simulaciones. Comparte con los otros dos el control del lienzo, el giro y las capturas.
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
// Altura y giro del punto de vista, en radianes, y cuánto deja acercarse cada tipo.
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
    // Cuántas escenas esperan a que compilen. Al terminar, cada una los toma.
    e.esperas = 1;
    cache.set(gl, e);
    e.dejarDeVigilar = vigilarPreparacion(canvas, () => { if (cache.get(gl) === e) cache.delete(gl); });
    const vigente = () => cache.get(gl) === e;
    // Pasado el límite de espera, o sin aviso del navegador, se pregunta si enlazaron; si no, se borran.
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

// Cómo se ve un cuerpo: clase, color y si tiene bandas, según lo que digan sus datos.
const TONOS = [[0.78, 0.70, 0.62], [0.93, 0.80, 0.58], [0.42, 0.62, 0.92], [0.90, 0.48, 0.32], [0.66, 0.76, 0.80]];
function apariencia(c) {
  const d = c.datos, m = c.masa, u = azar(c.id)();
  if (c.tipo === 'agujero') return { clase: 2, tinte: [1, 0.72, 0.42], bandas: 0 };
  const apagado = c.tipo === 'planeta' || c.tipo === 'luna';
  // Sin temperatura, la de una estrella de la secuencia principal con esa masa; si la masa no es de estrella, un blanco neutro.
  if (c.tipo === 'estrella' || (!apagado && (m > 0.07 || d.teff_k > 2200)))
    return { clase: 0, tinte: color(positivo(d.teff_k) ? d.teff_k : m > 0.07 ? acotar(T_SOL * m ** 0.54, 2600, 40000) : 7000), bandas: 0 };
  // Los planetas grandes llevan bandas. Salvo en los muy calientes, el tono es ilustrativo y depende del identificador.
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
    // Los que falten se notan aquí; los que sí se crearon los suelta «liberar».
    if (!['x', 'tinte', 'capa', 'lineas', 'cuadro', 'vacia'].every(k => recursos[k])) return false;
    // Un píxel sin luz ni polvo, para cuando no hay capa que leer: sin textura, el polvo valdría 1 y lo oscurecería todo.
    gl.bindTexture(gl.TEXTURE_2D, recursos.vacia);
    texturaSimple();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, recursos.cuadro);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    // Con números de media precisión la luz se suma sin escalones. Sin ellos se usa el formato común, con menos rango.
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
  // Imagen aparte para la luz difusa y el polvo.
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
  // Distancia que llena la vista: todo el sistema o, si se sigue a un cuerpo con lunas, la más lejana de ellas.
  function medida() {
    if (seguido === null || !sim.orbitas) return sim.alcance;
    const cuerpos = sim.cuerpos, lunas = sim.orbitas().filter((r, i) => r && r.a > 0 && cuerpos[i].datos.alrededor && r.rodea === seguido).map(r => r.a * (1 + r.e));
    return lunas.length ? Math.max(...lunas) : sim.alcance;
  }
  // Si unas órbitas son mucho mayores que otras, las distancias se comprimen para verlas todas.
  function medirCompresion() {
    const propia = actual.aspecto?.distancias;
    exponente = Number.isFinite(propia) ? acotar(propia, 0.2, 1) : actual.tipo === 'sistema' ? simulacion.compresion(sim) : sim.compresion || 1;
  }

  // Punto de vista y tamaño del dibujo, comunes a puntos, líneas y cuerpos.
  function proyeccion(x, y, lado, foto) {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const css = foto ? Math.min(w, h) : Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
    const centrado = foco(), centro = centrado ? centrado.x : [0, 0, 0], escala = 0.45 * lado / alcance, lejos = 5 * alcance;
    const [sy, cy, sp, cp] = [Math.sin(guinada), Math.cos(guinada), Math.sin(cabeceo), Math.cos(cabeceo)];
    // Derecha, arriba y hacia el observador; el plano de las órbitas es xy.
    const D = [cy, sy, 0], A = [-sy * sp, cy * sp, cp], O = [sy * cp, -cy * cp, sp];
    return {
      x, y, w, h, centrado, centro, escala, lejos, ejes: [D, A, O],
      tope: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1],
      // Píxeles del lienzo por píxel de pantalla; en un recuadro pequeño los puntos también encogen.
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
    // Los otros motores esperan encontrar solo el primer atributo en uso.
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

  // Dónde estaba el cuerpo al que se sigue en un momento pasado.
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
  // Cada órbita prevista, tenue, y la huella del camino ya recorrido, que se apaga.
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
        // Un vértice repetido en cada extremo separa una cinta de la siguiente.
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
        // La elipse directamente con la anomalía excéntrica, sin resolver Kepler en cada punto.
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
  // Nadie se ve más pequeño que esto, aunque a esta escala no llegue a un píxel.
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
      // La sombra de un agujero negro sin rotación mide 2.6 veces su horizonte.
      let real = c.radio * (clase === 2 ? 2.598 : 1);
      if (exponente < 1 && real) real = alcance * (real / alcance) ** exponente * (clase === 2 ? 1 : 0.2);
      const radio = Math.max(real * v.escala * p[3], minimo(c, clase) * v.densidad), cuadro = radio * (clase === 0 ? 7 : clase === 2 ? 4 : 1.15) + 2;
      let luz = [0.5, 0.5, 0.7];
      if (sol && sol !== c) {
        const s = sol.x.map((q, k) => q - c.x[k]), l = Math.hypot(...s) || 1;
        luz = v.ejes.map(e => (e[0] * s[0] + e[1] * s[1] + e[2] * s[2]) / l);
      }
      gl.uniform4f(u.Cuerpo, p[0], p[1], radio, cuadro);
      // Un agujero al que todavía no llega gas apenas se distingue.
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
  // Otra simulación desde sus datos, sin mover el punto de vista.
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
  // En una imagen fija se enseña un momento con más que ver que el principio.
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

  // Suelta lo creado, también si la instalación se quedó a medias.
  function liberar() {
    if (recursos) {
      for (const b of ['x', 'tinte', 'capa', 'lineas', 'cuadro']) gl.deleteBuffer(recursos[b]);
      for (const t of ['vacia', 'textura']) gl.deleteTexture(recursos[t]);
      gl.deleteFramebuffer(recursos.marco);
    }
    if (entrada && --entrada.usos === 0 && cache.get(gl) === entrada) { cache.delete(gl); borrar(gl, entrada); }
    // Destruida a media recuperación, sobran los programas que preparaba, salvo que otra escena los espere.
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
    // Si por la escena pasan muchos cuerpos distintos, no se guarda el aspecto de los que se fueron.
    const siguen = new Set(sim.cuerpos.map(c => c.id));
    for (const id of estilos.keys()) if (!siguen.has(id)) estilos.delete(id);
    // En pausa nadie hace avanzar la simulación: se pone al día aquí mismo.
    sim.avanzar(0);
    if (seguido !== null && !foco()) seguido = null;
    medirCompresion();
    // En una imagen fija, el momento pedido manda.
    if (control.api.enPausa && o.datos.tiempo_ma !== momento) ensenar();
    else if (control.api.enPausa) alcance = medida();
    return true;
  }
  return Object.defineProperties(control.api, Object.getOwnPropertyDescriptors({
    // Otros datos de la misma simulación, que sigue donde iba.
    actualizar(o) {
      if (!vivo() || o.tipo !== actual.tipo || !aplicar(o)) return false;
      control.invalidar();
      return true;
    },
    // Si la simulación, como está en este momento, aceptaría esos datos. No cambia nada.
    admite: o => !sim.admite || sim.admite(o),
    cambiar(o, mismo = false) {
      if (!vivo() || !simulacion.esSimulado(o)) return false;
      const diferente = o.tipo !== actual.tipo || (!mismo && !mismoObjeto(identidad, o));
      if (diferente) { empezar(o); ensenar(); }
      // Si donde van ahora los cuerpos no cabe el objeto nuevo, empieza desde sus datos.
      else if (!aplicar(o)) { renovar(o); ensenar(); }
      control.reiniciar(diferente);
      return true;
    },
    curvar() {},
    // Cuántas veces más deprisa que el ritmo propio; con un número negativo el tiempo va hacia atrás.
    correr(veces) { velocidad = veces; espera = 0; control.invalidar(); },
    ir(t) {
      const [a, b] = sim.limites || [-Infinity, Infinity], destino = acotar(t, a, b);
      // En un reloj acotado, el redondeo cerca de cero también depende de dónde empieza y acaba.
      const escala = Math.max(Number.isFinite(a) ? Math.abs(a) : 0, Number.isFinite(b) ? Math.abs(b) : 0);
      const llego = (margen = 0) => {
        const tiempo = sim.tiempo;
        return Number.isFinite(tiempo) && Math.abs(destino - tiempo) <= 8 * Number.EPSILON * Math.max(margen, Math.abs(destino), Math.abs(tiempo));
      };
      // Un viaje largo se hace por tramos. Uno, al menos: así se olvida un avance que quedó a medias.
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
