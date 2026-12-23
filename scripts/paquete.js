'use strict';
// Empaqueta, revisa el contenido e instala el archivo en proyectos nuevos: CommonJS, ESM, TypeScript y HTML.
// Usa la red solo para bajar TypeScript a una carpeta temporal. Sin Chrome se puede omitir el HTML con --sin-navegador.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process'), { pathToFileURL } = require('node:url');
const RAIZ = path.join(__dirname, '..'), TYPESCRIPT = 'typescript@5.9.3';
const trabajo = fs.mkdtempSync(path.join(os.tmpdir(), 'alondra-paquete-'));
// npm es un script: se ejecuta con el mismo Node para no depender de la consola de cada sistema.
const NPM = [process.env.npm_execpath, path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
  path.join(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')].find(r => r && r.endsWith('npm-cli.js') && fs.existsSync(r));
if (!NPM) throw new Error('No se encontró npm junto a Node');
// Al ensayar con «npm publish --dry-run», npm hereda esa opción a estas órdenes y no crearían el paquete.
const { npm_config_dry_run: _, ...entornoNpm } = process.env;
const npm = (args, cwd) => execFileSync(process.execPath, [NPM, ...args], { cwd, env: entornoNpm, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const nodo = (args, cwd) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }).trim();

(async () => {
  const [seco] = JSON.parse(npm(['pack', '--dry-run', '--json'], RAIZ));
  const archivos = seco.files.map(f => f.path).sort();
  assert.deepEqual(archivos, ['CHANGELOG.md', 'LICENCIAS.md', 'LICENSE', 'README.en.md', 'README.md', 'alondra.d.mts', 'alondra.d.ts',
    'alondra.js', 'alondra.mjs', 'docs/API.en.md', 'docs/API.md', 'esquema/campos.json', 'esquema/objeto.schema.json', 'package.json']);
  // Lo que enlazan los documentos del paquete está dentro, o lleva una dirección completa.
  for (const nombre of archivos.filter(n => n.endsWith('.md'))) {
    for (const [, enlace] of fs.readFileSync(path.join(RAIZ, nombre), 'utf8').matchAll(/\]\((?!https?:|#)([^)#]+)/g)) assert.ok(archivos.includes(enlace), `${nombre} enlaza ${enlace}, que no va en el paquete`);
  }
  console.log(`ok    contenido: ${archivos.length} archivos, ${Math.round(seco.size / 1024)} KB; abierto, ${Math.round(seco.unpackedSize / 1024)} KB`);
  const [{ filename }] = JSON.parse(npm(['pack', '--json', '--pack-destination', trabajo], RAIZ));
  const { version } = require('../package.json');

  const proyecto = (nombre, contenido, extra = {}) => {
    const carpeta = path.join(trabajo, nombre);
    fs.mkdirSync(carpeta);
    fs.writeFileSync(path.join(carpeta, 'package.json'), JSON.stringify({ name: 'prueba-' + nombre, version: '1.0.0', private: true, ...extra }));
    for (const [k, v] of Object.entries(contenido)) fs.writeFileSync(path.join(carpeta, k), v);
    npm(['install', '--no-audit', '--no-fund', '--ignore-scripts', path.join(trabajo, filename)], carpeta);
    return carpeta;
  };

  const cjs = proyecto('cjs', { 'a.js': `const A = require('alondra'); const c = require('alondra/esquema/campos.json');
    if (!c.campos.teff_k || !A.describir({ tipo: 'agujero', datos: { masa_msol: 10 } }).avisos.length) throw 1; console.log(A.VERSION);` });
  assert.equal(nodo(['a.js'], cjs), version);
  assert.deepEqual(fs.readdirSync(path.join(cjs, 'node_modules')).filter(n => !n.startsWith('.')), ['alondra']);
  console.log('ok    CommonJS, sin dependencias');

  const esm = proyecto('esm', { 'a.js': `import Alondra, { crear, describir, VERSION } from 'alondra';
    if (Alondra.crear !== crear || describir({ tipo: 'pulsar', datos: {} }).faltan[0] !== 'periodo_s') throw 1; console.log(VERSION);` }, { type: 'module' });
  assert.equal(nodo(['a.js'], esm), version);
  console.log('ok    ESM');

  const tipado = `import Alondra, { crear, describir, type Escena, type Objeto } from 'alondra';
const pulsar: Objeto = { tipo: 'pulsar', datos: { periodo_s: '0.033', periodo_derivada: 4.2e-13 } };
export async function f(c: HTMLCanvasElement): Promise<Escena> {
  const e = await crear(c, pulsar, { calidad: 'media', idioma: 'en' });
  const si: boolean = await e.cambiar({ tipo: 'estrella', datos: { teff_k: 5772, radio_rsol: 1, masa_msol: 1 } });
  e.acercar(si ? 1.2 : 1); e.restablecer();
  for (const a of describir(pulsar).avisos) console.log(a.clase, a.texto);
  return e;
}
// @ts-expect-error el tipo no existe
Alondra.faltan({ tipo: 'cometa', datos: {} });
Alondra.faltan({ tipo: 'estrella', id: null, subtipo: null, datos: { source_id: '9123456789012345679', gaia_id: 9123456789012345679n, hip: null, teff_k: null } });
// @ts-expect-error un identificador como número perdería cifras
Alondra.faltan({ tipo: 'estrella', datos: { gaia_id: 12345 } });
// @ts-expect-error una temperatura no puede ser un booleano
Alondra.faltan({ tipo: 'enana', datos: { teff_k: true } });
// @ts-expect-error el tipo no existe, aunque traiga cuerpos
Alondra.faltan({ tipo: 'cometa', cuerpos: [] });
// @ts-expect-error falta el tipo
Alondra.faltan({ datos: {}, cuerpos: [] });
// @ts-expect-error un sistema necesita cuerpos
Alondra.faltan({ tipo: 'sistema', datos: {} });
// @ts-expect-error solo datos le falta a una estrella
Alondra.faltan({ tipo: 'estrella' });
Alondra.simular({ tipo: 'sistema', cuerpos: [{ masa_msol: 1 }, { masa_mtierra: 1, semieje_ua: 1 }] }).avanzar(1);
const id = 9123456789012345679n;
const sistema = Alondra.simular({ tipo: 'sistema', cuerpos: [{ id, masa_msol: 1 }, { alrededor: id, semieje_ua: 1 }] });
const idSimulado: string = sistema.cuerpos[0].id;
Alondra.simular({ tipo: 'cumulo', subtipo: 'abierto', datos: { masa_msol: 800, radio_pc: '2' }, columna_extra: 3 });
Alondra.faltan({ tipo: 'nova' });
export async function g(c: HTMLCanvasElement): Promise<void> {
  const e = await crear(c, pulsar, null);
  e.seguir(id);
  const idObjeto: string | undefined = e.objeto?.id;
  if (e.objeto?.tipo === 'sistema') {
    const idCuerpo: string = e.objeto.cuerpos[0].id;
    const alrededor: string | undefined = e.objeto.cuerpos[0].alrededor;
  }
  if (!e.objeto) return;
  await e.cambiar(e.objeto);
  await e.cambiar({ ...e.objeto, id: 'otro' });
  if (e.objeto.tipo === 'sistema') {
    const sim = Alondra.simular(e.objeto);
    for (const { tipo, tiempo, queda, absorbido } of sim.eventos) {
      const suceso: ['choque', number, string, string] = [tipo, tiempo, queda, absorbido];
      console.log(suceso);
    }
  }
  e.actualizar({ masa_msol: 2 }, null);
  // @ts-expect-error lo que se dibuja no se modifica desde fuera
  e.objeto.id = 'otro';
  // @ts-expect-error tampoco sus datos
  if (e.objeto.tipo === 'agujero') e.objeto.datos.masa_msol = 3;
}
// @ts-expect-error un púlsar no se simula
Alondra.simular({ tipo: 'pulsar', datos: { periodo_s: 0.033 } });
// Todo lo que exporta partes.fisica está declarado.
export const fisica: Array<keyof typeof Alondra.partes.fisica> = ${JSON.stringify(Object.keys(require(path.join(RAIZ, 'alondra.js')).partes.fisica))};
`;
  const ts = proyecto('ts', { 'a.mts': tipado, 'b.cts': `import Alondra = require('alondra');\nconst v: string = Alondra.VERSION;\nexport = v;\n`, 'c.ts': tipado }, { type: 'module' });
  npm(['install', '--no-audit', '--no-fund', '--no-save', TYPESCRIPT], ts);
  const base = ['node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--target', 'es2022', '--lib', 'es2022,dom'];
  const compilar = args => { try { nodo([...base, ...args], ts); } catch (e) { throw new Error(e.stdout || e.message); } };
  compilar(['--module', 'node16', '--moduleResolution', 'node16', 'a.mts', 'b.cts']);
  compilar(['--module', 'esnext', '--moduleResolution', 'bundler', 'c.ts']);
  console.log(`ok    TypeScript estricto (${TYPESCRIPT}): node16 y bundler`);

  if (process.argv.includes('--sin-navegador')) console.log('--    HTML: omitido');
  else {
    const html = proyecto('html', { 'index.html': `<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><canvas id="c" style="width:300px;height:300px"></canvas>
<script src="node_modules/alondra/alondra.js"></script><script>
window.lista = Alondra.crear(document.getElementById('c'), { tipo: 'pulsar', datos: { periodo_s: 0.033 } }).then(e => {
  const f = e.imagen(64, 64, '#000').getContext('2d').getImageData(0, 0, 64, 64).data; return f.some((v, i) => i % 4 < 3 && v > 40); });</script>` });
    const { abrir } = require('./navegador.js'), n = await abrir();
    try {
      await n.ir(pathToFileURL(path.join(html, 'index.html')).href);
      assert.equal(await n.evaluar('window.lista'), true);
      assert.deepEqual(n.errores, []);
    } finally { await n.cerrar(); }
    console.log('ok    HTML directo con file://, dibujado en Chrome');
  }
  console.log(`Paquete ${filename} validado.`);
})().catch(e => { console.error(e.stderr || e); process.exitCode = 1; }).finally(() => fs.rmSync(trabajo, { recursive: true, force: true, maxRetries: 5 }));
