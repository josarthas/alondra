'use strict';
// En un Chrome real: compila y dibuja todos los objetos, y prueba gestos, calidad, pérdida de WebGL y tamaño de teléfono.
//   node pruebas/navegador.js
const assert = require('node:assert/strict'), path = require('node:path');
const { abrir, servir } = require('../scripts/navegador.js'), reales = require('../ejemplos/reales.json');

(async () => {
  const servidor = await servir(path.join(__dirname, '..')), n = await abrir({ ancho: 900, alto: 700 });
  const aprobada = texto => console.log('ok    ' + texto);
  try {
    await n.ir(servidor.url + 'pruebas/lienzo.html');
    const equipo = await n.evaluar(`(async () => {
      const c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:400px';
      document.body.append(c);
      window.c = c;
      window.espera = ms => new Promise(r => setTimeout(r, ms));
      // Promedio, variedad y bordes de una imagen de 200 × 200.
      window.medida = () => {
        const d = e.imagen(200, 200, '#000').getContext('2d').getImageData(0, 0, 200, 200).data;
        let suma = 0, maximo = 0, encendidos = 0, ancho = [200, 0];
        for (let i = 0; i < d.length; i += 4) {
          const v = d[i] + d[i + 1] + d[i + 2];
          suma += v; maximo = Math.max(maximo, v);
          if (v > 150) { encendidos++; const x = i / 4 % 200; ancho = [Math.min(ancho[0], x), Math.max(ancho[1], x)]; }
        }
        return { media: suma / 40000, maximo, encendidos, ancho: ancho[1] - ancho[0] };
      };
      window.e = await Alondra.crear(c, { tipo: 'estrella', datos: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 } }, { movimiento: false });
      const gl = c.getContext('webgl'), x = gl.getExtension('WEBGL_debug_renderer_info');
      const { antialias, depth } = gl.getContextAttributes();
      return { motor: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'sin nombre', antialias, depth };
    })()`);
    console.log('--    ' + equipo.motor);
    assert.deepEqual([equipo.antialias, equipo.depth], [false, false]);

    for (const { nombre, fuentes, nota, ...objeto } of [...reales.objetos, { id: 'extra', tipo: 'fusion', datos: { masa_msol: 1.4, masa2_msol: 1.3 } }]) {
      const { id } = objeto, m = await n.evaluar(`e.cambiar(${JSON.stringify(objeto)}).then(si => si && medida())`);
      assert.ok(m && m.maximo > 200, `${id} no se ve: ${JSON.stringify(m)}`);
      assert.ok(m.media < 600, `${id} sale quemado: ${JSON.stringify(m)}`);
    }
    assert.equal(new Set(reales.objetos.map(o => o.tipo)).size, 20);
    aprobada(`${reales.objetos.length + 1} objetos dibujados, de los 20 tipos`);

    const zoom = await n.evaluar(`(async () => {
      await e.cambiar({ tipo: 'estrella', id: 'a', datos: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 } });
      e.ver('disco');
      const antes = medida().ancho, amplia = e.acercar(0.5), lejos = medida().ancho;
      e.acercar(1000); const tope = e.ampliacion; e.restablecer();
      return { antes, amplia, lejos, tope, despues: medida().ancho };
    })()`);
    assert.equal(zoom.amplia, 0.5);
    assert.equal(zoom.tope, 4);
    assert.ok(Math.abs(zoom.lejos / zoom.antes - 0.5) < 0.06, JSON.stringify(zoom));
    assert.equal(zoom.despues, zoom.antes);
    aprobada('acercar, límites y restablecer');

    const tactil = await n.evaluar(`(async () => {
      const p = (tipo, id, x, y) => c.dispatchEvent(new PointerEvent(tipo, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: tipo === 'pointermove' ? -1 : 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      p('pointerdown', 1, 200, 200); p('pointerdown', 2, 280, 200);
      p('pointermove', 2, 360, 200); const a = e.ampliacion;
      p('pointerup', 1, 200, 200); p('pointermove', 2, 365, 200); p('pointerup', 2, 365, 200);
      const r = (ctrlKey) => { const ev = new WheelEvent('wheel', { deltaY: -100, ctrlKey, bubbles: true, cancelable: true }); c.dispatchEvent(ev); return ev.defaultPrevented; };
      e.restablecer();
      return { a, despues: e.ampliacion, sola: r(false), conCtrl: r(true), zoom: e.ampliacion };
    })()`);
    assert.ok(tactil.a > 1.5 && tactil.a < 2.5, JSON.stringify(tactil));
    assert.deepEqual([tactil.despues, tactil.sola, tactil.conCtrl, tactil.zoom > 1], [1, false, true, true]);
    aprobada('pellizco y rueda; la rueda sola no se atrapa');

    const calidades = await n.evaluar(`(async () => {
      e.restablecer();
      const r = {};
      for (const q of ['baja', 'media', 'alta', 'auto']) { if (!e.ajustar(q)) throw new Error(q); await espera(150); r[q] = c.width; }
      return { ...r, mala: e.ajustar('enorme') };
    })()`);
    assert.ok(calidades.baja < calidades.media && calidades.media <= calidades.alta && calidades.mala === false, JSON.stringify(calidades));
    aprobada(`calidad: ${calidades.baja}, ${calidades.media} y ${calidades.alta} px de ancho`);

    // Las simulaciones: el tiempo corre, se salta, se sigue a un cuerpo y los datos cambian con la simulación en marcha.
    const solar = reales.objetos.find(o => o.id === 'sistema-solar'), ratones = reales.objetos.find(o => o.id === 'ratones');
    const simula = await n.evaluar(`(async () => {
      const r = {}, solar = ${JSON.stringify({ id: solar.id, tipo: solar.tipo, datos: solar.datos, cuerpos: solar.cuerpos })};
      await e.cambiar(solar);
      e.pausar(false);
      const t0 = e.simulacion.tiempo;
      await espera(400);
      r.corre = e.simulacion.tiempo - t0;
      e.correr(-4);
      const t1 = e.simulacion.tiempo;
      await espera(400);
      r.atras = e.simulacion.tiempo - t1;
      r.velocidad = e.simulacion.velocidad;
      e.correr(0);
      r.sigue = e.seguir('tierra') && e.simulacion.seguido;
      r.nadie = e.seguir('no-existe');
      const tierra = () => e.simulacion.cuerpos.find(c => c.id === 'tierra');
      const periodo = tierra().orbita.periodo;
      r.masa = e.actualizar({ cuerpos: { sol: { masa_msol: 4 } } });
      r.periodo = tierra().orbita.periodo / periodo;
      r.sinSol = e.actualizar({ cuerpos: { sol: { masa_msol: null } } });
      r.sol = e.simulacion.cuerpos[0].masa_msol;
      e.acercar(1000);
      r.tope = e.ampliacion;
      e.restablecer();
      r.seguido = e.simulacion.seguido;
      r.visto = medida().maximo;
      await e.cambiar(${JSON.stringify({ id: ratones.id, tipo: ratones.tipo, datos: ratones.datos })});
      e.pausar(true);
      const [a, b] = e.simulacion.limites;
      e.ir(b);
      r.fin = e.simulacion.tiempo === b;
      r.fusion = medida();
      e.ir(1e9);
      r.acotado = e.simulacion.tiempo === b;
      e.ir();
      r.principio = e.simulacion.tiempo === a;
      r.lejos = medida();
      r.puntos = e.simulacion.puntos.cantidad;
      // Con la imagen quieta, pedir otro momento la lleva a él.
      e.actualizar({ tiempo_ma: 300 });
      r.momento = e.simulacion.tiempo;
      return r;
    })()`);
    const detalleSim = JSON.stringify(simula);
    assert.ok(simula.corre > 0 && simula.atras < 0 && simula.velocidad === -4, detalleSim);
    assert.ok(simula.sigue === 'tierra' && simula.nadie === false, detalleSim);
    // La Tierra conserva su velocidad cuando el Sol pasa de golpe a cuatro masas: por la vis viva, a = r / (2 - 1/4)
    // y el año dura (1/1.75)^1.5 / 2 = 0.216 del anterior. La excentricidad de 0.0167 lo mueve unas centésimas.
    assert.ok(simula.masa && Math.abs(simula.periodo / 0.216 - 1) < 0.05, detalleSim);
    assert.ok(simula.sinSol === false && simula.sol === 4, detalleSim);
    // restablecer() devuelve la orientación y la ampliación, pero sigue al mismo cuerpo.
    assert.ok(simula.tope > 4 && simula.seguido === 'tierra' && simula.visto > 200, detalleSim);
    assert.ok(simula.fin && simula.acotado && simula.principio && simula.fusion.maximo > 200 && simula.lejos.maximo > 200, detalleSim);
    assert.ok(simula.puntos > 1000 && Math.abs(simula.momento - 300) < 1e-6, detalleSim);
    aprobada('simulaciones: correr, hacia atrás, ir, seguir, límites y masas en marcha');

    const puntos = await n.evaluar(`(async () => {
      const lienzo = () => { const k = document.createElement('canvas'); k.style.cssText = 'position:fixed;left:0;top:0;width:301px;height:301px'; document.body.append(k); return k; };
      const luces = (s, L) => [...s.imagen(L, L, '#000').getContext('2d').getImageData(0, 0, L, L).data];
      const r = { centros: [] }, a = lienzo();
      let s = await Alondra.crear(a, { tipo: 'sistema', id: 'x', cuerpos: [{ id: 'sol', masa_msol: 1, teff_k: 5772 }, { id: 'p', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 1 }] }, { movimiento: false });
      s.seguir('sol');
      // Con lado impar, el centro de la estrella cae en el centro de un píxel.
      for (const L of [200, 201, 301, 401]) { const d = luces(s, L), h = L >> 1; r.centros.push(d[4 * (h * L + h)], d[4 * (h * L + h + 1)]); }
      // Ningún dibujo lee una textura que no está.
      const gl = a.getContext('webgl'), dibujar = gl.drawArrays.bind(gl);
      await s.cambiar({ tipo: 'galaxia', id: 'g', datos: { escala_kpc: 3, rotacion_kms: 220, brazos: 2 } });
      r.sinTextura = r.dibujos = 0;
      gl.drawArrays = (...p) => {
        const u = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), 'uLuz');
        if (u) { r.dibujos++; if (!gl.getParameter(gl.TEXTURE_BINDING_2D)) r.sinTextura++; }
        return dibujar(...p);
      };
      luces(s, 200); r.error = gl.getError(); s.destruir(); a.remove();
      // Un equipo que no admite la capa de luz ve las estrellas con el mismo brillo.
      const cumulo = { tipo: 'cumulo', id: 'k', datos: { masa_msol: 900, radio_pc: 3, estrellas: 300 } }, suma = [];
      for (const admite of [true, false]) {
        const b = lienzo(), g = b.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
        if (!admite) g.checkFramebufferStatus = () => 0;
        const t = await Alondra.crear(b, cumulo, { movimiento: false });
        suma.push(luces(t, 200).reduce((x, y) => x + y, 0)); t.destruir(); b.remove();
      }
      r.suma = suma;
      return r;
    })()`);
    assert.ok(puntos.centros.every(v => v > 150), JSON.stringify(puntos));
    assert.ok(puntos.dibujos > 0 && puntos.sinTextura === 0 && puntos.error === 0, JSON.stringify(puntos));
    assert.equal(puntos.suma[0], puntos.suma[1]);
    aprobada('centro de las estrellas y capa de luz, también sin ella');

    const capturas = await n.evaluar(`(async () => {
      const a = document.createElement('canvas');
      a.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px';
      document.body.append(a);
      const s = await Alondra.crear(a, { tipo: 'sistema', cuerpos: [{ id: 'sol', masa_msol: 1 }, { id: 'tierra', masa_mtierra: 1, semieje_ua: 1 }] }, { movimiento: false });
      const L = 1000, copia = document.createElement('canvas');
      copia.width = copia.height = L;
      const g = copia.getContext('2d'), pixeles = c => c.getImageData(0, 0, L, L).data;
      const resultados = [];
      let base;
      for (const lado of [200, 390, 900, 0]) {
        if (lado) a.style.width = a.style.height = lado + 'px'; else a.style.display = 'none';
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const foto = s.imagen(L, L, '#000');
        if (!foto) { resultados.push(null); continue; }
        const px = pixeles(foto.getContext('2d'));
        base ??= px;
        g.fillStyle = '#000'; g.fillRect(0, 0, L, L);
        const ok = s.capturar(L, L, null, c => g.drawImage(c, 0, 0));
        const py = pixeles(g);
        resultados.push([a.clientWidth, px.some((v, i) => i % 4 !== 3 && v > 150), px.every((v, i) => v === base[i]), ok && py.every((v, i) => v === base[i])]);
      }
      s.destruir(); a.remove();
      return resultados;
    })()`);
    assert.deepEqual(capturas, [200, 390, 900, 0].map(lado => [lado, true, true, true]));
    aprobada('capturas de simulaciones iguales con 200, 390 y 900 px CSS y con el lienzo oculto');

    for (const objeto of [{ tipo: 'estrella', id: 'a', datos: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 } }, { tipo: 'agujero', id: 'b', datos: { masa_msol: 10, luminosidad_lsol: 1e5 } },
      { tipo: 'galaxia', id: 'g', datos: { escala_kpc: 3, rotacion_kms: 220, brazos: 2 } }]) {
      const vuelta = await n.evaluar(`(async () => {
        await e.cambiar(${JSON.stringify(objeto)}); e.ver('disco'); e.acercar(0.5);
        const x = c.getContext('webgl').getExtension('WEBGL_lose_context'), antes = medida();
        const evento = k => new Promise(r => c.addEventListener('alondra:' + k, r, { once: true }));
        let p = evento('perdida'); x.loseContext(); await p;
        const fallo = await e.cambiar(${JSON.stringify(objeto)}).then(() => '', f => f.codigo);
        p = evento('lista'); await espera(50); x.restoreContext(); await p;
        await espera(300);
        return { fallo, zoom: e.ampliacion, antes: antes.encendidos, despues: medida().encendidos };
      })()`);
      assert.equal(vuelta.fallo, 'webgl');
      assert.equal(vuelta.zoom, 0.5);
      assert.ok(vuelta.despues > 0 && Math.abs(vuelta.despues / vuelta.antes - 1) < 0.1, JSON.stringify(vuelta));
    }
    aprobada('pérdida y recuperación de WebGL en los tres motores');

    // Datos en vivo: la imagen cambia poco a poco, sin promesas, y conserva lo último que se pudo dibujar.
    const vivo = await n.evaluar(`(async () => {
      const foto = () => e.imagen(200, 200, '#000').getContext('2d').getImageData(0, 0, 200, 200).data;
      const distancia = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
      const doble = { masa_msol: 3.17, masa2_msol: 0.7, radio_rsol: 2.73, radio2_rsol: 1.6, teff_k: 13000, teff2_k: 4500, periodo_orbital_d: 2.867 };
      const r = {};
      e.pausar(true);
      await e.cambiar({ tipo: 'doble', datos: doble });
      e.girar(0.6, 0); e.acercar(1.5);
      const a = foto();
      r.acepta = e.actualizar({ radio2_rsol: '3.48' }, { duracion: 0 });
      const b = foto();
      r.cambia = distancia(a, b); r.zoom = e.ampliacion; r.subtipo = e.describir().subtipo;
      r.rechaza = e.actualizar({ masa_msol: null }); r.basura = e.actualizar({ masa_msol: 'sin dato', teff_k: undefined });
      r.sigue = distancia(b, foto()); r.masa = e.datos.masa_msol;
      e.datos.masa2_msol = 2.8;
      r.asignada = e.objeto.datos.masa2_msol; r.porMasa = distancia(b, foto()); r.claves = Object.keys(e.datos).length;
      // En movimiento, el cambio pasa por estados intermedios. El original no se toca.
      await e.cambiar({ tipo: 'enana', id: 'v', datos: { teff_k: 5000 } });
      e.pausar(false); await espera(200);
      const azul = () => { const d = foto(); let x = 0, y = 0; for (let i = 0; i < d.length; i += 4) { x += d[i]; y += d[i + 2]; } return y / x; };
      const tonos = [azul()];
      e.actualizar({ teff_k: 30000 }, { duracion: 700 });
      r.datosYa = e.datos.teff_k;
      for (let i = 0; i < 12; i++) { await espera(100); tonos.push(azul()); }
      r.tonos = tonos.map(x => +x.toFixed(2));
      r.original = doble.masa2_msol;
      // Ráfaga como la de una barra o un servidor: gana el último dato.
      for (let i = 0; i < 200; i++) e.actualizar({ teff_k: 8000 + i });
      await espera(500); r.ultimo = e.datos.teff_k;
      // Un dato que pide otro sombreador.
      await e.cambiar({ tipo: 'extrema', datos: { teff_k: 15000 } });
      r.otro = [e.describir().subtipo, e.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 })];
      e.actualizar({ teff_k: 14000 });
      for (let i = 0; i < 80 && e.datos.velocidad_giro_kms !== 300; i++) await espera(50);
      r.otro.push(e.describir().subtipo, e.datos.teff_k, medida().maximo > 200);
      // Una estrella sin identificador no cambia de cara al mover un dato.
      e.pausar(true);
      await e.cambiar({ tipo: 'estrella', datos: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 } });
      const sol = foto(); e.actualizar({ teff_k: 5780 }, { duracion: 0 }); r.sol = distancia(sol, foto());
      // Con el contexto perdido, los datos se guardan y se ven al volver.
      const x = c.getContext('webgl').getExtension('WEBGL_lose_context'), evento = k => new Promise(r => c.addEventListener('alondra:' + k, r, { once: true }));
      await e.cambiar({ tipo: 'enana', id: 'v', datos: { teff_k: 5000 } });
      const rojo = azul(); let p = evento('perdida'); x.loseContext(); await p;
      r.perdida = e.actualizar({ teff_k: 30000 }); p = evento('lista'); await espera(50); x.restoreContext(); await p; await espera(300);
      r.vuelve = azul() / rojo;
      // Perdido el contexto, un dato que pide otro sombreador también espera.
      await e.cambiar({ tipo: 'extrema', datos: { teff_k: 15000 } });
      const y = c.getContext('webgl').getExtension('WEBGL_lose_context');
      p = evento('perdida'); y.loseContext(); await p;
      r.espera = [e.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 }), e.actualizar({ teff_k: 14000 })];
      p = evento('lista'); await espera(50); y.restoreContext(); await p;
      for (let i = 0; i < 80 && e.datos.teff_k !== 14000; i++) await espera(50);
      r.espera.push(e.describir().subtipo, e.datos.teff_k, medida().maximo > 200);
      // Congelada, la imagen no cambia; al soltarla llega a los datos nuevos.
      await e.cambiar({ tipo: 'enana', id: 'v', datos: { teff_k: 5000 } });
      e.pausar(false);
      e.actualizar({ teff_k: 30000 }, { duracion: 600 }); await espera(150); e.congelar(true);
      const quieta = foto(); await espera(250); r.congelada = distancia(quieta, foto());
      e.actualizar({ teff_k: 20000 }, { duracion: 0 }); r.congelada += distancia(quieta, foto());
      e.congelar(false); await espera(200); r.suelta = distancia(quieta, foto());
      // El tiempo congelada no cuenta para el cambio que iba a medias.
      await e.cambiar({ tipo: 'enana', id: 'w', datos: { teff_k: 4000 } });
      e.actualizar({ teff_k: 30000 }, { duracion: 4000 }); await espera(200); e.congelar(true); await espera(4200);
      const media = foto(); e.congelar(false); await espera(120); r.reanuda = distancia(media, foto());
      await espera(4200); r.llega = distancia(media, foto());
      // Congelada, el cambio de sombreador también espera.
      await e.cambiar({ tipo: 'extrema', datos: { teff_k: 15000 } });
      e.congelar(true); const capa = foto();
      r.aparte = [e.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 })];
      await espera(400); r.otroQuieto = distancia(capa, foto()); r.aparte.push(e.describir().subtipo);
      e.congelar(false); for (let i = 0; i < 80 && e.describir().subtipo !== 'achatada'; i++) await espera(50);
      r.aparte.push(e.describir().subtipo);
      // Se pierde WebGL mientras se prepara el otro sombreador y llegan más datos.
      r.medias = [];
      for (const compilado of [false, true]) {
      await e.cambiar({ tipo: 'extrema', id: 'z' + compilado, datos: { teff_k: 15000 } });
      const z = c.getContext('webgl').getExtension('WEBGL_lose_context');
      if (!compilado) { p = evento('perdida'); z.loseContext(); await p; p = evento('lista'); await espera(50); z.restoreContext(); await p; }
      e.actualizar({ masa_msol: 6, radio_rsol: 9.16, velocidad_giro_kms: 300 }); e.actualizar({ teff_k: 14000 });
      p = evento('perdida'); z.loseContext(); await p; e.actualizar({ teff_k: 13000 });
      // Un cambio rechazado no borra lo que ya esperaba.
      r.medias.push(await e.cambiar({ tipo: 'enana', datos: { teff_k: 9000 } }).catch(x => x.codigo));
      p = evento('lista'); await espera(50); z.restoreContext(); await p;
      for (let i = 0; i < 80 && e.datos.teff_k !== 13000; i++) await espera(50);
      r.medias.push(e.describir().subtipo, e.datos.teff_k, medida().maximo > 200);
      }
      return r;
    })()`);
    const detalle = JSON.stringify(vivo);
    // Con los mismos valores, la tarjeta gráfica puede redondear distinto unos pocos píxeles: hasta 0.00006 medido.
    const igual = x => x < 0.001;
    assert.deepEqual([vivo.acepta, vivo.zoom, vivo.subtipo, vivo.rechaza, vivo.basura, igual(vivo.sigue), vivo.masa, vivo.asignada, vivo.claves, vivo.original],
      [true, 1.5, 'transferencia', false, true, true, 3.17, 2.8, 7, 0.7], detalle);
    assert.ok(vivo.cambia > 0.5 && vivo.porMasa > 0.5 && vivo.sol < 1, detalle);
    assert.equal(vivo.datosYa, 30000);
    assert.ok(new Set(vivo.tonos).size >= 4 && vivo.tonos.every((v, i, t) => !i || v >= t[i - 1] - 0.03), detalle);
    assert.equal(vivo.ultimo, 8199);
    assert.deepEqual(vivo.otro, ['capa', true, 'achatada', 14000, true], detalle);
    assert.ok(vivo.perdida && vivo.vuelve > 1.3, detalle);
    assert.deepEqual(vivo.espera, [true, true, 'achatada', 14000, true], detalle);
    assert.ok(igual(vivo.congelada) && vivo.suelta > 1, detalle);
    assert.ok(vivo.reanuda < 0.4 * vivo.llega && vivo.llega > 1, detalle);
    assert.deepEqual(vivo.aparte, [true, 'capa', 'achatada'], detalle);
    assert.ok(igual(vivo.otroQuieto), detalle);
    assert.deepEqual(vivo.medias, ['webgl', 'achatada', 13000, true, 'webgl', 'achatada', 13000, true], detalle);
    aprobada('datos en vivo: cambio gradual, ráfaga, dato ausente, otro sombreador y pérdida de WebGL');

    await n.evaluar(`(async () => { for (let i = 0; i < 30; i++) { e.destruir(); e = await Alondra.crear(c, { tipo: i % 2 ? 'pulsar' : 'enana', datos: { periodo_s: 0.03, teff_k: 12000 } }); } })()`);
    assert.equal(await n.evaluar(`(async () => { const m = medida().maximo; e.destruir(); e.girar(1, 1); e.acercar(2); e.pausar(); e.restablecer(); return m > 200 && c.style.touchAction === '' && !c.hasAttribute('tabindex'); })()`), true);
    aprobada('30 escenas seguidas en un lienzo; destruir lo deja como estaba');

    await n.tamano(390, 844, true, 3);
    await n.ir(servidor.url + 'pruebas/lienzo.html');
    const movil = await n.evaluar(`(async () => { const x = document.createElement('canvas'); x.style.cssText = 'width:390px;height:600px'; document.body.replaceChildren(x);
      const s = await Alondra.crear(x, { tipo: 'cuasar', datos: { masa_msol: 1e9, luminosidad_lsol: 1e13 } }); await new Promise(r => setTimeout(r, 400)); return [x.width / 390, document.documentElement.scrollWidth]; })()`);
    assert.ok(movil[0] > 0.4 && movil[0] <= 2 && movil[1] <= 390, JSON.stringify(movil));
    aprobada('tamaño de teléfono');
    assert.deepEqual(n.errores, []);
    aprobada('sin errores en la consola');
  } finally {
    await n.cerrar();
    servidor.cerrar();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
