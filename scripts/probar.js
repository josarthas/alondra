'use strict';
// Todas las pruebas que no necesitan navegador ni red. Falla si alguna falla.
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const pasos = [['scripts/construir.js', '--comprobar'], ['scripts/esquema.js', '--comprobar'],
  ...fs.readdirSync(path.join(RAIZ, 'pruebas')).filter(n => n.endsWith('.test.js')).sort().map(n => ['pruebas/' + n])];
const correr = paso => new Promise(listo => {
  const proceso = spawn(process.execPath, paso, { cwd: RAIZ }), r = { status: null, stdout: '', stderr: '' };
  for (const salida of ['stdout', 'stderr']) proceso[salida].setEncoding('utf8').on('data', texto => { r[salida] += texto; });
  proceso.on('error', error => listo({ ...r, error }));
  proceso.on('close', (status, signal) => listo({ ...r, status, signal }));
});
(async () => {
  let fallos = 0;
  // Todas a la vez: ninguna escribe nada ni depende de otra. Se cuentan en orden.
  const resultados = pasos.map(correr);
  for (const [i, paso] of pasos.entries()) {
    const r = await resultados[i];
    // Sin «status»: no arrancó o el sistema la interrumpió.
    const mal = r.status !== 0;
    if (mal) fallos++;
    console.log(`${mal ? 'FALLA' : 'ok   '} ${paso.join(' ')}${mal ? `\n${r.error || r.signal || ''}\n${r.stdout}${r.stderr}` : ''}`);
  }
  console.log(fallos ? `${fallos} de ${pasos.length} fallaron.` : `${pasos.length} comprobaciones aprobadas.`);
  process.exitCode = fallos ? 1 : 0;
})();
