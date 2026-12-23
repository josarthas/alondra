'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const { campos, reales, sinEfecto, nombre: PAQUETE } = window.DATOS;
  const T = {
    es: {
      tipos: { estrella: 'Estrella', pulsar: 'Púlsar', magnetar: 'Magnetar', agujero: 'Agujero negro', cuasar: 'Cuásar', enana: 'Enana blanca', marron: 'Enana marrón', joven: 'Estrella en formación', pulsante: 'Estrella pulsante', doble: 'Estrella doble', nova: 'Nova', supernova: 'Supernova', extrema: 'Estrella extrema', planetaria: 'Nebulosa planetaria', fusion: 'Fusión', sistema: 'Sistema de cuerpos', cumulo: 'Cúmulo de estrellas', galaxia: 'Galaxia', colision: 'Choque de galaxias', disrupcion: 'Estrella destrozada' },
      pausar: 'Pausar', seguir: 'Reanudar', alejar: 'Alejar', acercar: 'Acercar', copiar: 'Copiar código', copiado: 'Copiado', noCopia: 'Selecciona y copia', preparando: 'Preparando la imagen…',
      vista: 'Vista', activa: 'Activa, dramatizada', natural: 'Natural', disco: 'Solo el disco', calidad: 'Calidad', auto: 'Automática', baja: 'Baja', media: 'Media', alta: 'Alta', curvatura: 'Curvar la luz', simular: 'Simular datos en vivo',
      modificado: 'Modificado. Publicado: ', fuente: 'Fuente: ', quieto: ' No cambia la imagen.', recibidos: 'Datos que recibió', calculado: 'Calculado', supuesto: 'Supuesto, porque falta el dato', ilustrativo: 'Inventado para la imagen', advertencia: 'Advertencias', ritmo: 'Tiempo',
      rapido: n => `La imagen va ${n} veces más rápido que la realidad.`, lento: n => `La imagen va ${n} veces más lento que la realidad.`, real: 'La imagen va a la velocidad real.',
      sinFoto: 'El navegador no pudo crear la imagen.',
      velocidad: 'Velocidad', atras: 'Hacia atrás', detenido: 'Detenido', empezar: 'Volver a empezar', centro: 'Centro', todo: 'Todo el sistema', masa: 'Masa de ', tiempo: 'Tiempo',
      unidades: { d: 'días', a: 'años', ma: 'millones de años' }
    },
    en: {
      tipos: { estrella: 'Star', pulsar: 'Pulsar', magnetar: 'Magnetar', agujero: 'Black hole', cuasar: 'Quasar', enana: 'White dwarf', marron: 'Brown dwarf', joven: 'Forming star', pulsante: 'Pulsating star', doble: 'Binary star', nova: 'Nova', supernova: 'Supernova', extrema: 'Extreme star', planetaria: 'Planetary nebula', fusion: 'Merger', sistema: 'System of bodies', cumulo: 'Star cluster', galaxia: 'Galaxy', colision: 'Galaxy collision', disrupcion: 'Disrupted star' },
      pausar: 'Pause', seguir: 'Resume', alejar: 'Zoom out', acercar: 'Zoom in', copiar: 'Copy code', copiado: 'Copied', noCopia: 'Select and copy', preparando: 'Preparing the image…',
      vista: 'View', activa: 'Active, dramatized', natural: 'Natural', disco: 'Disk only', calidad: 'Quality', auto: 'Automatic', baja: 'Low', media: 'Medium', alta: 'High', curvatura: 'Bend the light', simular: 'Simulate live data',
      modificado: 'Changed. Published: ', fuente: 'Source: ', quieto: ' Does not change the image.', recibidos: 'Data it received', calculado: 'Computed', supuesto: 'Assumed, because the data is missing', ilustrativo: 'Invented for the image', advertencia: 'Warnings', ritmo: 'Time',
      rapido: n => `The image runs ${n} times faster than reality.`, lento: n => `The image runs ${n} times slower than reality.`, real: 'The image runs at real speed.',
      sinFoto: 'The browser could not create the image.',
      velocidad: 'Speed', atras: 'Backwards', detenido: 'Stopped', empezar: 'Start over', centro: 'Center', todo: 'Whole system', masa: 'Mass of ', tiempo: 'Time',
      unidades: { d: 'days', a: 'years', ma: 'million years' }
    }
  };
  // Lo que calcula describir() y no está entre los campos de entrada.
  const CALCULADOS = {
    horizonte_km: { es: 'Radio del horizonte', en: 'Horizon radius', simbolo: 'km' }, frenado_erg_s: { es: 'Energía que pierde al frenarse', en: 'Spin-down power', simbolo: 'erg/s' },
    lobulo_rsol: { es: 'Radio de su lóbulo de Roche', en: 'Radius of its Roche lobe', simbolo: 'R☉' }, lobulo2_rsol: { es: 'Lóbulo de Roche de la compañera', en: 'Roche lobe of the companion', simbolo: 'R☉' },
    orbital_kms: { es: 'Velocidad en la órbita', en: 'Orbital speed', simbolo: 'km/s' }, orbital2_kms: { es: 'Velocidad de la compañera', en: 'Companion speed', simbolo: 'km/s' }, gravedad_tierras: { es: 'Gravedad', en: 'Gravity', simbolo: 'g⊕' }, pico_lsol: { es: 'Luminosidad máxima', en: 'Peak luminosity', simbolo: 'L☉' },
    dispersion_kms: { es: 'Velocidad típica de las estrellas', en: 'Typical speed of the stars', simbolo: 'km/s' }, cruce_ma: { es: 'Tiempo en cruzarlo', en: 'Crossing time', simbolo: 'Ma' },
    vuelta_ma: { es: 'Una vuelta a media distancia', en: 'One turn at half the radius', simbolo: 'Ma' }, encuentro_ma: { es: 'Primer paso', en: 'First passage', simbolo: 'Ma' },
    fusion_ma: { es: 'Fusión, después del primer paso', en: 'Merger, after the first passage', simbolo: 'Ma' }, radio_marea_rsol: { es: 'Radio de marea', en: 'Tidal radius', simbolo: 'R☉' },
    regreso_d: { es: 'Regreso del primer gas', en: 'Return of the first gas', simbolo: 'd' }
  };
  // En un choque, estos dos campos significan algo distinto al rótulo general.
  const COLISION = {
    velocidad_kms: { es: 'Velocidad en el primer paso', en: 'Speed at first passage', simbolo: 'km/s' },
    fusion_ma: { es: 'Fusión, desde el momento de los datos', en: 'Merger, from the moment of the data', simbolo: 'Ma' }
  };
  // Unidades de masa de un cuerpo, y cuántas masas solares vale cada una.
  const TITULO = { es: document.title, en: 'Alondra: sky objects in 3D from their data' };
  const MASAS = [['masa_msol', 'M☉'], ['masa_mjup', 'M♃'], ['masa_mtierra', 'M⊕']];
  const VELOCIDADES = [-4, -1, 0, 0.25, 1, 4, 16];
  const VISTAS = ['activa', 'natural', 'disco'], CALIDADES = ['auto', 'baja', 'media', 'alta'];
  const lienzo = $('lienzo'), cajaEscena = document.querySelector('.escena'), nodoReloj = $('reloj'), cajaTiempo = $('tiempo-barra'), barraTiempo = $('linea-tiempo');
  let idioma = document.documentElement.lang === 'en' ? 'en' : 'es', idiomaEscena = null, escena = null, abriendo = null, base = null, objeto = null, formato = 'html';
  let vista = 'activa', curvatura = true, calidad = 'auto', turno = 0, listo = false, simulacion = 0, barras = {}, velocidad = 1, centro = null, pausado = null, arrastrando = false;
  const simulado = () => objeto && Alondra.partes.simulacion.esSimulado(objeto);

  const t = k => T[idioma][k];
  function nodo(etiqueta, propiedades = {}, ...hijos) {
    const e = Object.assign(document.createElement(etiqueta), propiedades);
    e.append(...hijos);
    return e;
  }
  const grande = n => n !== 0 && (Math.abs(n) >= 1e7 || Math.abs(n) < 1e-3);
  const redondo = v => Number(Number(v).toPrecision(3));
  // Para el código y los campos: notación de JavaScript, que se puede volver a leer.
  const cifra = v => grande(v) ? v.toExponential().replace('e+', 'e') : String(v);
  // Para leer.
  function bonita(v) {
    const n = redondo(v), region = idioma === 'es' ? 'es-MX' : 'en';
    if (!grande(n)) return n.toLocaleString(region, { maximumSignificantDigits: 3 });
    const [m, e] = n.toExponential().split('e');
    return `${Number(m).toLocaleString(region)} × 10${[...String(Number(e))].map(c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`;
  }

  // ---- Controles de los datos
  function control(k) {
    const c = campos[k], publicado = base.datos[k], fuente = reales.fuentes[base.fuentes[k]], log = c.escala === 'log';
    const aBarra = v => log ? Math.log10(v) : v, deBarra = v => redondo(log ? 10 ** v : v);
    const simbolo = k === 'disco_ua' && idioma === 'es' ? 'ua' : c.simbolo;
    // Sin efecto en la imagen: se puede escribir, pero no lleva barra.
    const quieto = sinEfecto[base.id].includes(k);
    // El teclado decimal de teléfonos no trae signo negativo ni exponente.
    const sinDecimal = c.rango[0] < 0 || grande(publicado) || grande(objeto.datos[k]) || c.rango.some(grande);
    const numero = nodo('input', { type: 'text', ...(sinDecimal ? {} : { inputMode: 'decimal' }), id: 'n-' + k, value: cifra(objeto.datos[k]), spellcheck: false });
    const nota = nodo('small'), partes = [nodo('label', { htmlFor: numero.id, textContent: c[idioma] }), numero, nodo('span', { className: 'unidad', textContent: simbolo })];
    let barra = null;
    const decir = v => {
      if (barra) barra.setAttribute('aria-valuetext', `${cifra(v)} ${simbolo}`);
      nota.replaceChildren((v === publicado ? '' : t('modificado') + cifra(publicado) + '. ') + t('fuente'), nodo('a', { href: fuente.url, textContent: fuente.texto, rel: 'noopener' }), quieto ? '.' + t('quieto') : '');
    };
    const poner = v => {
      objeto = { ...objeto, datos: { ...objeto.datos, [k]: v } };
      decir(v);
      textos();
      // Los datos pasan a la escena en marcha. Si aún se prepara, o no se puede dibujar con ellos, dibujar() lo resuelve o lo dice.
      if (listo && escena.actualizar({ [k]: v })) { avisar(''); actualizarReloj(); } else dibujar();
    };
    if (!quieto) {
      // El valor publicado siempre cabe en la barra.
      const min = Math.min(aBarra(c.rango[0]), aBarra(publicado)), max = Math.max(aBarra(c.rango[1]), aBarra(publicado));
      barra = nodo('input', { type: 'range', min, max, step: 'any', value: aBarra(objeto.datos[k]) });
      barra.setAttribute('aria-label', c[idioma]);
      barra.addEventListener('input', () => {
        const v = deBarra(Number(barra.value));
        numero.value = cifra(v);
        numero.removeAttribute('aria-invalid');
        poner(v);
      });
      conTeclas(barra, min, max);
      partes.push(barra);
      barras[k] = { min, max, centro: aBarra(publicado), mover(v) { barra.value = v; barra.dispatchEvent(new Event('input')); } };
    }
    numero.addEventListener('input', () => {
      const texto = numero.value.trim().replace(',', '.'), v = Number(texto);
      if (texto === '' || !Number.isFinite(v) || (v <= 0 && c.rango[0] > 0)) { numero.setAttribute('aria-invalid', 'true'); return; }
      numero.removeAttribute('aria-invalid');
      if (barra) barra.value = aBarra(v);
      poner(v);
    });
    decir(objeto.datos[k]);
    return nodo('div', { className: 'dato' }, ...partes, nota);
  }
  // Con «any» las flechas casi no mueven una barra: aquí avanzan un cuarentavo.
  function conTeclas(barra, min, max) {
    barra.addEventListener('keydown', e => {
      const paso = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[e.key];
      if (!paso) return;
      e.preventDefault();
      const a = min ?? Number(barra.min), b = max ?? Number(barra.max);
      barra.value = Math.min(b, Math.max(a, Number(barra.value) + paso * (b - a) / 40));
      barra.dispatchEvent(new Event('input'));
    });
  }
  // La masa de cada cuerpo de un sistema, con su barra: cambiarla cambia las órbitas en marcha.
  function controlCuerpo(c, i) {
    const publicado = base.cuerpos[i], [k, simbolo] = MASAS.find(([m]) => c[m] > 0) || [];
    if (!k) return null;
    const aBarra = Math.log10, deBarra = v => redondo(10 ** v), centro = aBarra(publicado[k]);
    const conExp = grande(publicado[k]) || grande(c[k]) || grande(10 ** (centro - 2)) || grande(10 ** (centro + 2));
    const nombre = c.nombre ? c.nombre[idioma] : c.id, numero = nodo('input', { type: 'text', ...(conExp ? {} : { inputMode: 'decimal' }), id: 'n-' + c.id, value: cifra(c[k]), spellcheck: false });
    const barra = nodo('input', { type: 'range', min: centro - 2, max: centro + 2, step: 'any', value: aBarra(c[k]) });
    barra.setAttribute('aria-label', t('masa') + nombre);
    const nota = nodo('small');
    const poner = v => {
      objeto = { ...objeto, cuerpos: objeto.cuerpos.map(x => x.id === c.id ? { ...x, [k]: v } : x) };
      nota.textContent = v === publicado[k] ? '' : t('modificado') + cifra(publicado[k]) + '.';
      // El lector de pantalla dice la masa, no su logaritmo.
      barra.setAttribute('aria-valuetext', `${cifra(v)} ${simbolo}`);
      textos();
      if (listo && escena.actualizar({ cuerpos: { [c.id]: { [k]: v } } })) avisar(''); else dibujar();
    };
    barra.addEventListener('input', () => { const v = deBarra(Number(barra.value)); numero.value = cifra(v); numero.removeAttribute('aria-invalid'); poner(v); });
    conTeclas(barra, centro - 2, centro + 2);
    barra.setAttribute('aria-valuetext', `${cifra(c[k])} ${simbolo}`);
    numero.addEventListener('input', () => {
      const v = Number(numero.value.trim().replace(',', '.'));
      if (!(v > 0) || !Number.isFinite(v)) { numero.setAttribute('aria-invalid', 'true'); return; }
      numero.removeAttribute('aria-invalid');
      barra.value = aBarra(v);
      poner(v);
    });
    barras[c.id] = { min: centro - 2, max: centro + 2, centro, mover(v) { barra.value = v; barra.dispatchEvent(new Event('input')); } };
    return nodo('div', { className: 'dato' }, nodo('label', { htmlFor: numero.id, textContent: t('masa') + nombre }), numero, nodo('span', { className: 'unidad', textContent: simbolo }), barra, nota);
  }
  // Una fuente de mentira: cada segundo cambia un dato cerca de su valor publicado, como lo haría una base.
  function simular(si) {
    clearInterval(simulacion);
    simulacion = si ? setInterval(() => {
      const lista = Object.values(barras);
      if (!lista.length || document.hidden) return;
      const b = lista[Math.floor(Math.random() * lista.length)];
      b.mover(Math.min(b.max, Math.max(b.min, b.centro + (Math.random() - 0.5) * 0.3 * (b.max - b.min))));
    }, 1000) : 0;
  }
  const controles = () => (barras = {}, $('datos')).replaceChildren(...Object.keys(objeto.datos).filter(k => campos[k].valor === 'numero').map(control),
    ...(objeto.cuerpos || []).map(controlCuerpo).filter(Boolean));

  // ---- Opciones de dibujo
  const conCurvatura = () => Alondra.describir(objeto).avisos.some(a => a.clave === 'curvatura');
  function opciones() {
    const lista = (valores, valor, alCambiar) => {
      const s = nodo('select', {}, ...valores.map(v => new Option(t(v), v)));
      s.value = valor;
      s.addEventListener('change', () => { alCambiar(s.value); textos(); });
      return s;
    };
    const hijos = [];
    if (objeto.tipo === 'estrella') hijos.push(nodo('label', {}, t('vista'), lista(VISTAS, vista, v => { vista = v; if (escena) escena.ver(v); })));
    if (conCurvatura()) {
      const c = nodo('input', { type: 'checkbox', checked: curvatura });
      c.addEventListener('change', () => { curvatura = c.checked; if (escena) escena.curvar(curvatura); textos(); });
      hijos.push(nodo('label', {}, c, t('curvatura')));
    }
    if (simulado()) {
      const rapidez = nodo('select', {}, ...VELOCIDADES.map(v => new Option(v === 0 ? t('detenido') : `${v < 0 ? t('atras') + ' ' : ''}× ${Math.abs(v).toLocaleString(idioma === 'es' ? 'es-MX' : 'en')}`, v)));
      rapidez.value = velocidad;
      rapidez.addEventListener('change', () => { velocidad = Number(rapidez.value); if (listo) escena.correr(velocidad); textos(); });
      hijos.push(nodo('label', {}, t('velocidad'), rapidez));
      const otra = nodo('button', { type: 'button', textContent: t('empezar') });
      otra.addEventListener('click', () => { if (listo) { escena.ir(); actualizarReloj(); } });
      hijos.push(otra);
      if (objeto.cuerpos) {
        const sitio = nodo('select', {}, new Option(t('todo'), ''), ...objeto.cuerpos.map(c => new Option(c.nombre ? c.nombre[idioma] : c.id, c.id)));
        sitio.value = centro || '';
        sitio.addEventListener('change', () => { centro = sitio.value || null; if (listo) escena.seguir(centro); textos(); });
        hijos.push(nodo('label', {}, t('centro'), sitio));
      }
    }
    hijos.push(nodo('label', {}, t('calidad'), lista(CALIDADES, calidad, v => { calidad = v; if (escena) escena.ajustar(v); })));
    if (Object.keys(barras).length) {
      const c = nodo('input', { type: 'checkbox', checked: Boolean(simulacion) });
      c.addEventListener('change', () => simular(c.checked));
      hijos.push(nodo('label', {}, c, t('simular')));
    }
    $('opciones').replaceChildren(...hijos);
  }

  // ---- Código y origen de cada cosa
  function textos() {
    const ajustes = [];
    if (idioma === 'en') ajustes.push("idioma: 'en'");
    if (objeto.tipo === 'estrella' && vista !== 'activa') ajustes.push(`vista: '${vista}'`);
    if (!curvatura && conCurvatura()) ajustes.push('curvatura: false');
    if (calidad !== 'auto') ajustes.push(`calidad: '${calidad}'`);
    const extras = [];
    if (simulado() && velocidad !== 1) extras.push(`escena.correr(${velocidad});`);
    if (simulado() && centro) extras.push(`escena.seguir('${centro}');`);
    const esm = formato === 'esm', codigo = $('codigo'), filas = Object.entries(objeto.datos);
    codigo.replaceChildren(esm ? `import { crear } from '${PAQUETE}';\n\nconst lienzo = document.querySelector('canvas');\n${extras.length ? 'const escena = ' : ''}await crear(lienzo, {\n`
      : '<canvas id="cielo" style="width:100%;height:400px;background:#000"></canvas>\n<script src="alondra.js"></script>\n<script>\nAlondra.crear(document.getElementById(\'cielo\'), {\n');
    codigo.append(`  tipo: '${objeto.tipo}',\n${objeto.subtipo ? `  subtipo: '${objeto.subtipo}',\n` : ''}  id: '${objeto.id}',\n  datos: {\n`);
    filas.forEach(([k, v], i) => {
      const valor = typeof v === 'string' ? `'${v}'` : cifra(v);
      codigo.append(`    ${k}: `, v === base.datos[k] ? valor : nodo('mark', { textContent: valor }), i < filas.length - 1 ? ',\n' : '\n');
    });
    if (objeto.cuerpos) {
      codigo.append('  },\n  cuerpos: [\n');
      objeto.cuerpos.forEach((c, i) => {
        const { nombre, ...resto } = c, cambio = JSON.stringify(c) !== JSON.stringify(base.cuerpos[i]);
        const texto = '{ ' + Object.entries(resto).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : cifra(v)}`).join(', ') + ' }';
        codigo.append('    ', cambio ? nodo('mark', { textContent: texto }) : texto, i < objeto.cuerpos.length - 1 ? ',\n' : '\n');
      });
      codigo.append('  ]\n');
    } else codigo.append('  }\n');
    const cierre = `}${ajustes.length ? `, { ${ajustes.join(', ')} }` : ''})`;
    if (extras.length) {
      if (esm) codigo.append(`${cierre};\n`, nodo('mark', { textContent: extras.join('\n') }));
      else codigo.append(`${cierre}.then(escena => {\n`, nodo('mark', { textContent: extras.map(l => '  ' + l).join('\n') }), '\n});\n</script>');
    } else codigo.append(`${cierre};${esm ? '' : '\n</script>'}`);

    const d = Alondra.describir(objeto, { idioma, vista, curvatura }), bloques = [];
    const bloque = (titulo, lineas) => { if (lineas.length) bloques.push(nodo('h3', { textContent: titulo }), nodo('ul', {}, ...lineas.map(x => nodo('li', { textContent: x })))); };
    const campo = k => {
      if (objeto.tipo === 'colision') {
        if (k === 'velocidad_kms') return COLISION.velocidad_kms;
        if (k === 'fusion_ma' && Object.hasOwn(d.calculados, 'encuentro_ma')) return COLISION.fusion_ma;
      }
      return campos[k] || CALCULADOS[k] || { es: k, en: k, simbolo: '' };
    };
    const avisos = clase => d.avisos.filter(a => a.clase === clase).map(a => a.texto);
    bloque(t('advertencia'), avisos('advertencia'));
    bloque(t('recibidos'), d.recibidos.length ? [d.recibidos.map(k => campo(k)[idioma]).join('; ') + '.'] : []);
    bloque(t('calculado'), [...Object.entries(d.calculados).map(([k, v]) => `${campo(k)[idioma]}: ${bonita(v)} ${campo(k).simbolo}`), ...avisos('calculado')]);
    bloque(t('supuesto'), avisos('supuesto'));
    bloque(t('ilustrativo'), avisos('ilustrativo'));
    const f = d.ritmo && d.ritmo.factor;
    // En los giros, «factor» es menor que 1 cuando la imagen va más lento que la realidad.
    if (f) bloque(t('ritmo'), [Math.abs(f - 1) < 0.01 ? t('real') : f > 1 ? t('rapido')(bonita(f)) : t('lento')(bonita(1 / f))]);
    $('origen').replaceChildren(...bloques);

    // Los controles toman el color que la propia biblioteca calcula para esa temperatura.
    const teff = objeto.datos.teff_k || objeto.datos.teff2_k || objeto.datos.teff_min_k || (objeto.cuerpos && objeto.cuerpos[0].teff_k) || 5000;
    const rgb = Alondra.partes.estrella.colorTemperatura(teff).map(c => Math.round(255 * Math.max(0.35, c) ** (1 / 2.2)));
    document.documentElement.style.setProperty('--estrella', `rgb(${rgb.join(' ')})`);
  }

  // ---- Escena
  const avisar = texto => { $('aviso-escena').textContent = texto; };
  function rotular() {
    lienzo.setAttribute('aria-label', `${base.nombre[idioma]}, ${t('tipos')[base.tipo].toLowerCase()}, ${idioma === 'es' ? 'en' : 'in'} 3D`);
    $('pausa').textContent = (escena ? escena.enPausa : pausado) ? t('seguir') : t('pausar');
    $('copiar').textContent = t('copiar');
    $('menos').setAttribute('aria-label', t('alejar'));
    $('mas').setAttribute('aria-label', t('acercar'));
    for (const b of document.querySelectorAll('#lista button')) b.setAttribute('aria-current', String(b.dataset.id === base.id));
  }
  async function dibujar() {
    listo = false;
    actualizarReloj();
    const mio = ++turno, demora = setTimeout(() => { if (mio === turno) avisar(t('preparando')); }, 250);
    try {
      let recien = false;
      // Espera cualquier apertura en curso antes de abrir o cambiar la escena, para que una anterior
      // que resuelva tarde no destruya ni pise el último pedido.
      while (mio === turno) {
        while (abriendo || !escena || idiomaEscena !== idioma) {
          if (abriendo) {
            try { await abriendo; } catch { /* Un fallo anterior no impide intentar el pedido nuevo. */ }
            if (mio !== turno) return;
          } else {
            const pedidoIdioma = idioma;
            const tarea = (async () => {
              const nueva = await Alondra.crear(lienzo, objeto, { idioma: pedidoIdioma, vista, curvatura, calidad, ...(pausado !== null && { movimiento: !pausado }) });
              escena = nueva;
              idiomaEscena = pedidoIdioma;
              if (pausado !== null) escena.pausar(pausado);
            })().finally(() => {
              if (abriendo === tarea) abriendo = null;
            });
            abriendo = tarea;
            await tarea;
            if (mio !== turno) return;
            recien = true;
          }
        }
        if (!recien) {
          let ok;
          try {
            ok = await escena.cambiar(objeto);
          } catch (error) {
            if (mio !== turno) return;
            // Si una apertura anterior falló tras destruir la escena previa, se abre otra.
            if (error && error.codigo === 'destruida') { escena = null; idiomaEscena = null; continue; }
            throw error;
          }
          if (mio !== turno) return;
          if (!ok) {
            if (!abriendo) { escena = null; idiomaEscena = null; }
            continue;
          }
        }
        break;
      }
      if (mio !== turno) return;
      if (escena.vista !== vista) escena.ver(vista);
      if (escena.curvatura !== curvatura) escena.curvar(curvatura);
      if (escena.calidad !== calidad) escena.ajustar(calidad);
      if (pausado !== null && escena.enPausa !== pausado) escena.pausar(pausado);
      if (simulado()) { escena.correr(velocidad); escena.seguir(centro); }
      avisar('');
      listo = true;
      actualizarReloj();
    } catch (error) {
      if (mio === turno) avisar(error.message || String(error));
    } finally { clearTimeout(demora); }
    if (mio === turno) rotular();
  }
  // Lo que se eligió mientras WebGL estaba perdido se dibuja al recuperarlo.
  lienzo.addEventListener('alondra:lista', () => { if (!listo) dibujar(); });
  // Si se pierde antes de abrir la primera escena, nadie más pide recuperarlo ni avisa: se vuelve a intentar.
  lienzo.addEventListener('webglcontextlost', e => e.preventDefault());
  lienzo.addEventListener('webglcontextrestored', () => { if (!escena) dibujar(); });
  function elegir(id) {
    simular(false);
    arrastrando = false;
    base = reales.objetos.find(o => o.id === id);
    objeto = { id: base.id, tipo: base.tipo, ...(base.subtipo && { subtipo: base.subtipo }), datos: { ...base.datos }, ...(base.cuerpos && { cuerpos: base.cuerpos.map(c => ({ ...c })) }) };
    velocidad = 1;
    centro = null;
    $('objeto').value = id;
    controles();
    opciones();
    textos();
    rotular();
    dibujar();
  }

  // ---- Lista, galería y fuentes
  const orden = Alondra.TIPOS.flatMap(tipo => reales.objetos.filter(o => o.tipo === tipo));
  function listas() {
    document.title = TITULO[idioma];
    document.querySelector('.barra nav').setAttribute('aria-label', idioma === 'es' ? 'Principal' : 'Main');
    $('objeto').replaceChildren(...Alondra.TIPOS.map(tipo => nodo('optgroup', { label: t('tipos')[tipo] },
      ...orden.filter(o => o.tipo === tipo).map(o => new Option(o.nombre[idioma], o.id)))));
    $('lista').replaceChildren(...orden.map(o => {
      const b = nodo('button', { type: 'button' },
        nodo('img', { loading: 'lazy', width: 320, height: 320, alt: '', src: `miniaturas/${o.id}.webp` }),
        nodo('span', { className: 'nombre', textContent: o.nombre[idioma] }), nodo('span', { className: 'clase', textContent: t('tipos')[o.tipo] }));
      b.dataset.id = o.id;
      b.addEventListener('click', () => {
        elegir(o.id);
        history.replaceState(null, '', '#' + o.id);
        $('visor').scrollIntoView();
        lienzo.focus({ preventScroll: true });
      });
      return nodo('li', {}, b);
    }));
    $('lista-fuentes').replaceChildren(...Object.entries(reales.fuentes).map(([k, f]) => nodo('li', {}, nodo('a', { href: f.url, textContent: f.texto, rel: 'noopener' }),
      ': ' + orden.filter(o => Object.values(o.fuentes).includes(k)).map(o => o.nombre[idioma]).join(', '))));
    const dia = new Date(reales.recuperado + 'T12:00:00Z'), formatoDia = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    $('recuperado').textContent = dia.toLocaleDateString('es-MX', formatoDia);
    $('recuperado-en').textContent = dia.toLocaleDateString('en', formatoDia);
    $('idioma').textContent = idioma === 'es' ? 'English' : 'Español';
  }

  $('datos').addEventListener('submit', e => e.preventDefault());
  $('objeto').addEventListener('change', e => elegir(e.target.value));
  $('pausa').addEventListener('click', () => { pausado = !(escena ? escena.enPausa : pausado); if (escena) escena.pausar(pausado); rotular(); });
  $('mas').addEventListener('click', () => { if (escena) escena.acercar(1.25); });
  $('menos').addEventListener('click', () => { if (escena) escena.acercar(0.8); });
  $('restablecer').addEventListener('click', () => { if (escena) escena.restablecer(); });
  $('foto').addEventListener('click', () => {
    const foto = escena && escena.imagen(1920, 1920, '#000');
    if (!foto) { avisar(t('sinFoto')); return; }
    const archivo = `alondra-${escena.objeto.id}.png`;
    foto.toBlob(b => {
      const a = nodo('a', { href: URL.createObjectURL(b), download: archivo });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  });
  $('copiar').addEventListener('click', async () => {
    let bien = true;
    try { await navigator.clipboard.writeText($('codigo').textContent); } catch { bien = false; }
    $('copiar').textContent = t(bien ? 'copiado' : 'noCopia');
    setTimeout(() => { $('copiar').textContent = t('copiar'); }, 1800);
  });
  const formatos = [...document.querySelectorAll('[data-formato]')];
  for (const b of formatos) b.addEventListener('click', () => {
    formato = b.dataset.formato;
    for (const otro of formatos) otro.setAttribute('aria-pressed', String(otro === b));
    textos();
  });
  $('idioma').addEventListener('click', () => {
    idioma = document.documentElement.lang = idioma === 'es' ? 'en' : 'es';
    listas();
    $('objeto').value = base.id;
    controles();
    opciones();
    textos();
    rotular();
    actualizarReloj();
    if (listo) avisar('');
    else dibujar();
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', rotular);
  // El reloj de la simulación, en sus unidades. Solo toca la página cuando cambia lo que dice.
  // Más de dos años en días se leen mejor en años.
  function valorTiempo(s) {
    const u = s.unidades.tiempo, anios = u !== 'ma' && Math.abs(s.tiempo) > 730, valor = anios ? s.tiempo / 365.25 : s.tiempo;
    const nombre = t('unidades')[u === 'ma' ? 'ma' : anios ? 'a' : 'd'];
    const cifras = { maximumFractionDigits: Math.abs(valor) < 10 ? 2 : 0 };
    return `${valor.toLocaleString(idioma === 'es' ? 'es-MX' : 'en', cifras)} ${nombre}`;
  }
  const textoReloj = s => `${t('tiempo')}: ${valorTiempo(s)}`;
  function actualizarReloj() {
    const s = listo && simulado() && escena.simulacion, texto = s ? textoReloj(s) : '';
    if (nodoReloj.textContent !== texto) nodoReloj.textContent = texto;
    nodoReloj.hidden = !texto;
    const limites = s && s.limites;
    cajaTiempo.hidden = !limites;
    cajaEscena.classList.toggle('con-tiempo', Boolean(limites));
    if (limites) {
      const [a, b] = limites, textoValor = valorTiempo(s);
      if (barraTiempo.min !== String(a)) barraTiempo.min = a;
      if (barraTiempo.max !== String(b)) barraTiempo.max = b;
      if (!arrastrando) barraTiempo.value = s.tiempo;
      if (barraTiempo.getAttribute('aria-valuetext') !== textoValor) barraTiempo.setAttribute('aria-valuetext', textoValor);
    }
    return s;
  }
  conTeclas(barraTiempo);
  barraTiempo.addEventListener('pointerdown', () => { arrastrando = true; });
  const soltarTiempo = () => {
    if (!arrastrando) return;
    arrastrando = false;
    actualizarReloj();
  };
  window.addEventListener('pointerup', soltarTiempo);
  window.addEventListener('pointercancel', soltarTiempo);
  barraTiempo.addEventListener('change', soltarTiempo);
  barraTiempo.addEventListener('input', () => {
    if (!listo || !simulado()) return;
    const ok = escena.ir(Number(barraTiempo.value)), s = escena.simulacion;
    if (!s) return;
    // Si ir() se quedó a medias, la barra muestra el tiempo al que llegó realmente.
    if (!ok) barraTiempo.value = s.tiempo;
    const textoValor = valorTiempo(s), texto = textoReloj(s);
    if (nodoReloj.textContent !== texto) nodoReloj.textContent = texto;
    if (barraTiempo.getAttribute('aria-valuetext') !== textoValor) barraTiempo.setAttribute('aria-valuetext', textoValor);
  });
  (function reloj() {
    const s = actualizarReloj();
    // Con el tiempo detenido basta mirar de vez en cuando.
    if (s && s.velocidad && !escena.enPausa) requestAnimationFrame(reloj); else setTimeout(reloj, 250);
  })();

  listas();
  const pedido = location.hash.slice(1);
  elegir(reales.objetos.some(o => o.id === pedido) ? pedido : 'betelgeuse');
})();
