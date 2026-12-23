'use strict';
// Abre un Chrome sin ventana y lo maneja por su protocolo de depuración, sin dependencias.
// Necesita Node 22 (WebSocket incluido) y Chrome o Chromium; con CHROME se indica otra ruta.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');

const RUTAS = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

// Servidor solo para esta máquina, limitado a una carpeta.
function servir(carpeta) {
  const raiz = path.resolve(carpeta);
  const servidor = http.createServer((pedido, respuesta) => {
    let ruta = path.join(raiz, decodeURIComponent(new URL(pedido.url, 'http://local').pathname));
    if (ruta !== raiz && !ruta.startsWith(raiz + path.sep)) { respuesta.writeHead(403).end(); return; }
    if (fs.existsSync(ruta) && fs.statSync(ruta).isDirectory()) ruta = path.join(ruta, 'index.html');
    if (!fs.existsSync(ruta)) { respuesta.writeHead(404).end(); return; }
    respuesta.writeHead(200, { 'content-type': (TIPOS[path.extname(ruta)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' });
    fs.createReadStream(ruta).pipe(respuesta);
  });
  return new Promise(listo => servidor.listen(0, '127.0.0.1', () => listo({
    url: `http://127.0.0.1:${servidor.address().port}/`,
    cerrar: () => { servidor.closeAllConnections(); servidor.close(); }
  })));
}

async function abrir({ ancho = 1280, alto = 800, argumentos = [] } = {}) {
  const ejecutable = RUTAS.find(r => fs.existsSync(r));
  if (!ejecutable) throw new Error('No se encontró Chrome. Indica su ruta en la variable CHROME.');
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'alondra-navegador-'));
  const proceso = spawn(ejecutable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking', '--hide-scrollbars', '--enable-unsafe-swiftshader',
    ...argumentos, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const terminado = new Promise(listo => proceso.once('exit', listo));
  const cerrarProceso = async () => {
    proceso.kill();
    await terminado;
    try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* El sistema lo borra después. */ }
  };
  try {
    const direccion = await new Promise((listo, falla) => {
      let texto = '';
      const limite = setTimeout(() => falla(new Error('Chrome no abrió el puerto de depuración')), 30000);
      proceso.stderr.on('data', parte => {
        texto += parte;
        const hallado = texto.match(/ws:\/\/\S+/);
        if (hallado) { clearTimeout(limite); listo(hallado[0]); }
      });
      proceso.once('exit', c => { clearTimeout(limite); falla(new Error(`Chrome se cerró al abrir (${c}): ${texto.slice(-400)}`)); });
    });
    const paginas = await (await fetch(`http://${new URL(direccion).host}/json`)).json();
    const enchufe = new WebSocket(paginas.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((listo, falla) => { enchufe.onopen = listo; enchufe.onerror = () => falla(new Error('Sin conexión con Chrome')); });
    let n = 0;
    const esperas = new Map(), oyentes = new Set(), errores = [];
    enchufe.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        const { listo, falla } = esperas.get(m.id);
        esperas.delete(m.id);
        if (m.error) falla(new Error(m.error.message)); else listo(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Network.loadingFailed' && !m.params.canceled) errores.push('Red: ' + m.params.errorText);
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) errores.push(`${m.params.response.status} ${m.params.response.url}`);
      for (const oyente of [...oyentes]) oyente(m);
    };
    enchufe.onclose = () => { for (const { falla } of esperas.values()) falla(new Error('Chrome se desconectó')); };
    const pedir = (method, params = {}) => new Promise((listo, falla) => {
      esperas.set(++n, { listo, falla });
      enchufe.send(JSON.stringify({ id: n, method, params }));
    });
    const tamano = (width, height, movil = false, deviceScaleFactor = 1) => pedir('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: movil });
    await Promise.all([pedir('Page.enable'), pedir('Runtime.enable'), pedir('Network.enable')]);
    await tamano(ancho, alto);
    return {
      pedir, errores, tamano,
      async ir(url) {
        const cargada = new Promise(listo => {
          const oyente = m => { if (m.method === 'Page.loadEventFired') { oyentes.delete(oyente); listo(); } };
          oyentes.add(oyente);
        });
        const { errorText } = await pedir('Page.navigate', { url });
        if (errorText) throw new Error(errorText);
        await cargada;
      },
      // Evalúa una expresión, espera su promesa y devuelve el valor.
      async evaluar(expression) {
        const r = await pedir('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async foto(ruta) {
        const { data } = await pedir('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(ruta, Buffer.from(data, 'base64'));
      },
      async cerrar() { enchufe.onclose = null; enchufe.close(); await cerrarProceso(); }
    };
  } catch (error) {
    await cerrarProceso();
    throw error;
  }
}

module.exports = { abrir, servir };
