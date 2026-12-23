'use strict';
// Arma la página en _sitio/, lista para GitHub Pages o para abrirla con doble clic.
//   node scripts/sitio.js                 arma la página
//   node scripts/sitio.js --miniaturas    vuelve a dibujar la galería (necesita Chrome)
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const RAIZ = path.join(__dirname, '..'), SITIO = path.join(RAIZ, 'sitio'), SALIDA = path.join(RAIZ, '_sitio');
const paquete = require('../package.json'), { campos } = require('../esquema/campos.json'), reales = require('../ejemplos/reales.json');

async function miniaturas() {
  const { abrir, servir } = require('./navegador.js'), carpeta = path.join(SITIO, 'miniaturas');
  fs.mkdirSync(carpeta, { recursive: true });
  const servidor = await servir(RAIZ), n = await abrir(), sinEfecto = {};
  try {
    await n.ir(servidor.url + 'pruebas/lienzo.html');
    for (const { nombre, fuentes, nota, ...objeto } of reales.objetos) {
      const { id, datos } = objeto;
      const imagen = await n.evaluar(`(async () => {
        const c = document.createElement('canvas');
        c.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:320px';
        document.body.append(c);
        const e = await Alondra.crear(c, ${JSON.stringify(objeto)}, { movimiento: false });
        // Al triple de tamaño y reducida: bordes limpios.
        const grande = e.imagen(960, 960, '#000'), m = document.createElement('canvas');
        m.width = m.height = 320;
        const x = m.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(grande, 0, 0, 320, 320);
        e.destruir();
        c.remove();
        return m.toDataURL('image/webp', 0.82);
      })()`);
      fs.writeFileSync(path.join(carpeta, id + '.webp'), Buffer.from(imagen.split(',')[1], 'base64'));
      // Datos que se pueden mover sin que cambie la imagen ni su ritmo: la página lo avisa.
      // Primero se compara el cuadro inicial y el ritmo; los candidatos que siguen iguales se
      // prueban en otros momentos del ciclo (0.25 y 0.6 del periodo en objetos periódicos, o dos
      // instantes de la simulación) para atrapar datos que solo actúan en parte del ciclo, como
      // radio_min_rsol en Mira o masa_final_msol tras el choque en GW150914.
      sinEfecto[id] = await n.evaluar(`(async () => {
        const c = document.createElement('canvas'), rangos = ${JSON.stringify(Object.fromEntries(Object.keys(datos).map(k => [k, campos[k].rango || []])))}, base = ${JSON.stringify(objeto)};
        c.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px';
        document.body.append(c);
        // Reloj controlado de cuadros: avanza ciclos largos sin esperar en tiempo real, usando solo API pública.
        const rafReal = requestAnimationFrame, cafReal = cancelAnimationFrame, cola = new Map();
        let reloj = 1000, sigId = 1, e = null;
        window.requestAnimationFrame = fn => { const n = sigId++; cola.set(n, fn); return n; };
        window.cancelAnimationFrame = n => { cola.delete(n); };
        const pruebas = k => {
          const v = base.datos[k];
          return [...new Set([0.4 * v, 2.5 * v, ...rangos[k]])].filter(x => x !== v);
        };
        try {
          e = await Alondra.crear(c, base, { movimiento: false, calidad: 'baja' });
          const foto = () => e.imagen(200, 200, '#000').toDataURL();
          const ritmoBase = JSON.stringify(Alondra.describir(base).ritmo);
          const antesInicial = foto();
          let pendientes = [];
          for (const [k, v] of Object.entries(base.datos)) {
            if (typeof v !== 'number') continue;
            let cambia = false;
            for (const nuevo of pruebas(k)) {
              const o = { ...base, datos: { ...base.datos, [k]: nuevo } };
              if (Alondra.faltan(o).length > 0 || JSON.stringify(Alondra.describir(o).ritmo) !== ritmoBase) { cambia = true; break; }
              await e.cambiar(o);
              if (foto() !== antesInicial) { cambia = true; break; }
            }
            if (!cambia) pendientes.push(k);
          }
          if (pendientes.length && e.simulacion) {
            const s = e.simulacion, r = s.ritmo || 1;
            const momentos = s.limites
              ? [s.limites[0] + 0.15 * (s.limites[1] - s.limites[0]), s.limites[0] + 0.85 * (s.limites[1] - s.limites[0])]
              : [s.tiempo + 2 * r, s.tiempo + 6 * r];
            for (const t of momentos) {
              if (!pendientes.length) break;
              await e.cambiar(base);
              e.ir();
              e.ir(t);
              const antes = foto(), siguen = [];
              for (const k of pendientes) {
                let cambia = false;
                for (const nuevo of pruebas(k)) {
                  const o = { ...base, datos: { ...base.datos, [k]: nuevo } };
                  await e.cambiar(o);
                  e.ir();
                  e.ir(t);
                  if (foto() !== antes) { cambia = true; break; }
                }
                if (!cambia) siguen.push(k);
              }
              pendientes = siguen;
            }
          } else if (pendientes.length) {
            const ciclo = Alondra.describir(base).ritmo?.segundos;
            if (ciclo > 0) {
              // Durante el avance basta un lienzo chico; e.imagen() captura siempre a 200 × 200.
              c.style.width = c.style.height = '32px';
              window.dispatchEvent(new Event('resize'));
              const pasoMs = 65;
              const avanzar = segundos => {
                e.pausar(false);
                // El primer cuadro en marcha fija el origen del reloj; los demás avanzan pasoMs.
                const cuadros = Math.ceil(segundos * 1000 / pasoMs) + 1;
                for (let i = 0; i < cuadros; i++) {
                  reloj += pasoMs;
                  const lista = [...cola.entries()];
                  cola.clear();
                  for (const [, fn] of lista) fn(reloj);
                }
                e.pausar(true);
              };
              let recorrido = 0;
              // 0.25 cae en el máximo de una pulsación sinusoidal; 0.6 entra en la segunda mitad
              // de una fusión (después del choque en 0.5) o de una órbita.
              for (const fraccion of [0.25, 0.6]) {
                if (!pendientes.length) break;
                await e.cambiar(base);
                avanzar((fraccion - recorrido) * ciclo);
                recorrido = fraccion;
                const antes = foto(), siguen = [];
                for (const k of pendientes) {
                  let cambia = false;
                  for (const nuevo of pruebas(k)) {
                    const o = { ...base, datos: { ...base.datos, [k]: nuevo } };
                    await e.cambiar(o);
                    if (foto() !== antes) { cambia = true; break; }
                  }
                  if (!cambia) siguen.push(k);
                }
                pendientes = siguen;
              }
            }
          }
          return pendientes;
        } finally {
          if (e) e.destruir();
          c.remove();
          window.requestAnimationFrame = rafReal;
          window.cancelAnimationFrame = cafReal;
        }
      })()`);
    }
    fs.writeFileSync(path.join(SITIO, 'sin-efecto.json'), JSON.stringify(sinEfecto, null, 1) + '\n');
  } finally {
    await n.cerrar();
    servidor.cerrar();
  }
  console.log(`${reales.objetos.length} miniaturas.`);
}

function armar() {
  const motor = fs.readFileSync(path.join(RAIZ, 'alondra.js'));
  for (const { id } of reales.objetos) {
    if (!fs.existsSync(path.join(SITIO, 'miniaturas', id + '.webp'))) throw new Error(`Falta la miniatura de ${id}: node scripts/sitio.js --miniaturas`);
  }
  fs.rmSync(SALIDA, { recursive: true, force: true });
  fs.mkdirSync(path.join(SALIDA, 'ejemplos'), { recursive: true });
  const valores = {
    VERSION: paquete.version, NOMBRE: paquete.name, REPO: paquete.repository.url.replace(/^git\+|\.git$/g, ''), PESO: Math.round(zlib.gzipSync(motor).length / 1024),
    ESTADO: paquete.private
      ? '<span lang="es">Versión candidata: el paquete todavía no está en npm. Mientras tanto, descarga el archivo.</span><span lang="en">Release candidate: the package is not on npm yet. Meanwhile, download the file.</span>'
      : '<span lang="es">Elige la forma que prefieras.</span><span lang="en">Pick whichever way you prefer.</span>'
  };
  const html = fs.readFileSync(path.join(SITIO, 'index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in valores)) throw new Error('Falta el valor de ' + k);
    return valores[k];
  });
  fs.writeFileSync(path.join(SALIDA, 'index.html'), html);
  for (const n of ['estilo.css', 'sitio.js']) fs.copyFileSync(path.join(SITIO, n), path.join(SALIDA, n));
  fs.cpSync(path.join(SITIO, 'miniaturas'), path.join(SALIDA, 'miniaturas'), { recursive: true });
  for (const n of ['alondra.js', 'alondra.mjs', 'ejemplos/index.html', 'ejemplos/objetos.js']) fs.copyFileSync(path.join(RAIZ, n), path.join(SALIDA, n));
  fs.writeFileSync(path.join(SALIDA, 'datos.js'), `window.DATOS = ${JSON.stringify({ nombre: paquete.name, campos, reales, sinEfecto: require('../sitio/sin-efecto.json') })};\n`);
  fs.writeFileSync(path.join(SALIDA, '.nojekyll'), '');
  console.log(`Página armada en ${path.relative(process.cwd(), SALIDA)}.`);
}

(async () => {
  if (process.argv.includes('--miniaturas')) await miniaturas();
  armar();
})().catch(e => { console.error(e); process.exitCode = 1; });
