'use strict';
// Pruebas de las escenas y sus sombreadores: pulsantes, protecciones contra cero y ramas de ahorro en WebGL 1.
const assert = require('node:assert/strict');
const test = require('node:test');
const { partes } = require('../alondra.js');

const cerca = (v, e, t, que) => assert.ok(Math.abs(v - e) <= t, `${que}: se esperaba ${e}, se obtuvo ${v}`);
const nombres = new Proxy({}, { get: (_, k) => k });

// Ejecuta escenas.pintar() con un WebGL mínimo y devuelve los uniformes escritos.
function uniformesDe(objeto, fase) {
  const o = partes.aspectos.normalizar(objeto);
  const tintes = partes.escenas.colores(o, partes.fisica.colorTemperatura);
  const escritos = {};
  const gl = {
    uniform1f(k, v) { escritos[k] = v; },
    uniform2fv(k, v) { escritos[k] = [...v]; },
    uniform3fv(k, v) { escritos[k] = [...v]; },
    uniform4fv(k, v) { escritos[k] = [...v]; },
    uniformMatrix3fv(k, _, v) { escritos[k] = [...v]; },
    uniform4f(k, ...v) { escritos[k] = v; }
  };
  partes.escenas.pintar(gl, nombres, o, 0, tintes, true, fase);
  assert.ok(escritos.Modo, 'pintar() no escribió uModo');
  return escritos;
}
const modoDe = (objeto, fase) => uniformesDe(objeto, fase).Modo;

for (const [campo, valor, teffA, teffB] of [
  ['teff_min_k', '4400', 5300, 0.72 * 4400],
  ['teff_max_k', 5300, 5300, 4400]
]) {
  test(`una pulsante deduce el otro color a partir de ${campo}`, () => {
    const o = partes.aspectos.normalizar({ tipo: 'pulsante', datos: { periodo_pulso_d: 10, [campo]: valor } });
    const tintes = partes.escenas.colores(o, t => t);
    cerca(tintes.a, teffA, 1e-9, 'temperatura del color A');
    cerca(tintes.b, teffB, 1e-9, 'temperatura del color B');
    assert.ok(!partes.aspectos.de(o).supuestos.includes('sin-temperatura'));
  });
}
test('una pulsante sin temperaturas avisa del supuesto', () => {
  const o = partes.aspectos.normalizar({ tipo: 'pulsante', datos: { periodo_pulso_d: 10 } });
  assert.ok(partes.aspectos.de(o).supuestos.includes('sin-temperatura'));
});

// Obtiene el código GLSL del sombreador de fragmentos tal como lo compila el motor.
async function sombreadorDe(objeto, escritos) {
  let fragmento = '';
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, HIGH_FLOAT: 3, LINK_STATUS: 4,
    isContextLost: () => false, getExtension: () => null,
    getShaderPrecisionFormat: () => ({ precision: 23 }),
    createShader: tipo => ({ tipo }), createProgram: () => ({}),
    shaderSource(s, fuente) { if (s.tipo === 2) fragmento = fuente; },
    compileShader() {}, attachShader() {}, detachShader() {}, bindAttribLocation() {},
    linkProgram() {}, deleteShader() {}, deleteProgram() {},
    getProgramParameter: () => true
  };
  if (escritos) Object.assign(gl, {
    drawingBufferWidth: 600, drawingBufferHeight: 600,
    createBuffer: () => ({}), getUniformLocation: (_, clave) => clave,
    bindBuffer() {}, bufferData() {}, enableVertexAttribArray() {}, vertexAttribPointer() {},
    useProgram() {}, viewport() {}, drawArrays() {}, deleteBuffer() {},
    uniform1f(k, v) { escritos[k] = [v]; },
    uniform2fv(k, v) { escritos[k] = [...v]; },
    uniform3f(k, ...v) { escritos[k] = v; },
    uniform3fv(k, v) { escritos[k] = [...v]; },
    uniform4f(k, ...v) { escritos[k] = v; },
    uniform4fv(k, v) { escritos[k] = [...v]; },
    uniformMatrix3fv(k, _, v) { escritos[k] = [...v]; }
  });
  const canvas = { getContext: () => gl, addEventListener() {}, removeEventListener() {} };
  let dibujar;
  if (escritos) {
    const vista = Object.assign(new EventTarget(), {
      requestAnimationFrame(fn) { dibujar = fn; return 1; },
      cancelAnimationFrame() {},
      IntersectionObserver: class { observe() {} disconnect() {} }
    });
    Object.assign(canvas, { ownerDocument: Object.assign(new EventTarget(), { defaultView: vista }), clientWidth: 600, clientHeight: 600 });
  }
  assert.equal(await partes.compactos.preparar(canvas, objeto), true, objeto.tipo);
  if (escritos) {
    const escena = partes.compactos.crear(canvas, objeto, { movimiento: false });
    assert.ok(escena, objeto.tipo);
    try { dibujar(0); } finally { escena.destruir(); }
    assert.ok(escritos.uMarco, objeto.tipo);
  }
  partes.compactos.olvidar(canvas);
  assert.ok(fragmento.length > 0, `sin sombreador para ${objeto.tipo}`);
  return fragmento;
}

// Comprueba equilibrio de llaves y paréntesis en GLSL.
function equilibrado(codigo, nombre) {
  let llaves = 0, parentesis = 0;
  for (const c of codigo) {
    if (c === '{') llaves++; else if (c === '}') llaves--;
    else if (c === '(') parentesis++; else if (c === ')') parentesis--;
    assert.ok(llaves >= 0 && parentesis >= 0, `${nombre}: cierre sin apertura`);
  }
  assert.equal(llaves, 0, `${nombre}: llaves sin cerrar (${llaves})`);
  assert.equal(parentesis, 0, `${nombre}: paréntesis sin cerrar (${parentesis})`);
}

// Extrae el bloque de una función GLSL a partir de su firma.
function funcion(codigo, firma) {
  const inicio = codigo.indexOf(firma);
  assert.ok(inicio >= 0, `no se encontró ${firma}`);
  let i = codigo.indexOf('{', inicio), nivel = 0;
  assert.ok(i >= 0, `sin cuerpo para ${firma}`);
  for (let j = i; j < codigo.length; j++) {
    if (codigo[j] === '{') nivel++;
    else if (codigo[j] === '}' && --nivel === 0) return codigo.slice(i, j + 1);
  }
  assert.fail(`bloque sin cerrar en ${firma}`);
}

// ---- Pulsante: radios ordenados, amplitud acotada y fase coherente.
const FASES = [0, 0.1, 0.25, 0.5, 0.75, 0.9];
const mira = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_min_rsol: 332, radio_max_rsol: 402, teff_min_k: 2918, teff_max_k: 3192 } };
const invertida = { tipo: 'pulsante', datos: { ...mira.datos, radio_min_rsol: 402, radio_max_rsol: 332 } };
const ampMira = (402 - 332) / (402 + 332);

test('una pareja de masas muy dispares se dibuja con valores finitos', () => {
  // Las tres razones donde medir la gravedad cruzaba el centro de la estrella menor, y dos extremas.
  for (const [mayor, menor] of [[3.333e11, 1], [7.75e11, 1], [1e12, 1], [1e12, 1e-12], [1e16, 1e-20]]) {
    for (const [masa_msol, masa2_msol] of [[mayor, menor], [menor, mayor]]) {
      const forma = uniformesDe({ tipo: 'doble', subtipo: 'transferencia', datos: { masa_msol, masa2_msol, periodo_orbital_d: 100 } }, 0).Forma;
      assert.ok(forma.every(Number.isFinite) && forma[1] > 0, `razón ${masa_msol / masa2_msol}: ${forma}`);
    }
  }
});

test('la pareja más dispar que se dibuja llena su lóbulo', () => {
  // Una estrella que cede gas a un agujero como el del centro de la galaxia: debe llegar hasta donde nace el chorro.
  for (const masa_msol of [1e4, 4.3e6, 1e12]) {
    const forma = uniformesDe({ tipo: 'doble', subtipo: 'transferencia', datos: { masa_msol, masa2_msol: 1, periodo_orbital_d: 100 } }, 0);
    assert.ok(forma.Superficies[3] > 0.02, `razón ${masa_msol}: ${forma.Superficies}`);
  }
});

test('la marcha de Roche alcanza el limbo sin pintar la esfera envolvente', () => {
  const { roche, espejo, alcance } = partes.fisica;
  const superficie = funcion(partes.escenas.GLSL.binaria, 'float superficie(');
  const escala = superficie.match(/float escala = max\(1\.0, nivel \* alcance \/ \(([\d.]+) \* masa\)\);/);
  const f = Math.fround;
  // Rayo paralelo a z, en el plano x del centro de la estrella. Ahí el limbo está en z = 0.
  function marcha(masa, otra, nivel, radio, y, factor) {
    const y2 = f(y * y), h = f(f(radio * radio) - y2);
    let t = f(4 - Math.sqrt(h));
    const fin = f(4 + Math.sqrt(h));
    for (let i = 1; i <= 72 && t <= fin; i++) {
      const z = f(4 - t), r2 = f(y2 + f(z * z)), r = f(Math.sqrt(r2));
      const ajena = f(otra / f(Math.sqrt(f(1 + r2))));
      const potencial = f(f(ajena + f(masa / r)) + f(0.5 * f(f(otra * otra) + f(z * z))));
      const falta = f(f(1 - f(potencial / nivel)) * factor);
      if (falta < 0.0006) return i;
      t = f(t + Math.max(0.001, f(f(0.95 * r) * falta)));
    }
    return 0;
  }
  for (const masa_msol of [1, 1.2, 1000, 10000]) {
    const r = roche(masa_msol, 1);
    const { Superficies: [n1, n2, a1, a2] } = uniformesDe({ tipo: 'doble', subtipo: 'contacto', datos: { masa_msol, masa2_msol: 1, periodo_orbital_d: 100 } }, 0);
    for (const [lado, nivel, radio] of [[espejo(r), n1, a1], [r, n2, a2]]) {
      const limbo = alcance(lado, nivel, 0, 0);
      const masa = f(lado.m2), otra = f(lado.m1), referencia = f(nivel), limite = f(radio);
      const factor = escala ? f(Math.max(1, f(f(referencia * limite) / f(Number(escala[1]) * masa)))) : 1;
      const pasos = y => marcha(masa, otra, referencia, limite, y, factor);
      assert.ok(pasos(limbo), `limbo perdido en ${lado.m1 / lado.m2}:1`);
      assert.equal(pasos(1.01 * limbo), 0, `radio inflado en ${lado.m1 / lado.m2}:1`);
      if (masa_msol <= 1.2) assert.equal(factor, 1, 'mismo número de pasos para masas similares');
    }
  }
  assert.ok(escala);
  assert.match(superficie, /float f = \(1\.0 - potencial\(x\)\.w \/ nivel\) \* escala;/);
});

cerca(modoDe(mira, 0.25)[1], 1 + ampMira, 1e-12, 'Mira en su máximo');
cerca(modoDe(mira, 0.75)[1], 1 - ampMira, 1e-12, 'Mira en su mínimo');
for (const fase of FASES) {
  const a = uniformesDe(mira, fase), b = uniformesDe(invertida, fase);
  assert.deepEqual(b, a, `radios invertidos en fase ${fase}`);
}
// Un ajuste a mano sin la forma debida se ignora; uno correcto se respeta.
{
  const de = aspecto => partes.aspectos.de(partes.aspectos.normalizar({ tipo: 'fusion', subtipo: 'estrellas', aspecto })), normal = de();
  for (const radios of [null, 3, 'x', [], [1], [NaN, 1]]) assert.deepEqual(de({ radios }).radios, normal.radios, JSON.stringify(radios));
  for (const vueltas of [null, 'x', NaN]) assert.equal(de({ vueltas }).vueltas, normal.vueltas);
  assert.deepEqual(de({ radios: [0.4, 0.3] }).radios, [0.4, 0.3]);
}
{
  const fusion = { tipo: 'fusion', subtipo: 'estrellas' };
  const pintar = aspecto => uniformesDe({ ...fusion, aspecto }, 0);
  const normal = pintar();
  const a = Float32Array.of(0.25, 0.5, 0.75);
  assert.deepEqual(pintar({ a }).TinteA, [...a], 'conserva el tinte en arreglo tipado');
  for (const radios of [[, 0.6], Float32Array.of(0.5, Infinity), [0.5, 0.6, 0.7]]) {
    assert.deepEqual(pintar({ radios }).Radios, normal.Radios, 'ignora radios con forma inválida');
  }
}
// Radios que no saturan el límite de gigante (entre ~50 y ~316 R☉): intercambiar el par no cambia ningún uniforme ni el aspecto.
const media = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_min_rsol: 100, radio_max_rsol: 200 } };
const mediaInvertida = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_min_rsol: 200, radio_max_rsol: 100 } };
const aspectoMedia = partes.aspectos.de(partes.aspectos.normalizar(media));
assert.ok(aspectoMedia.forma[1] > 2.2 && aspectoMedia.forma[1] < 6.5, 'los radios de prueba no deben saturar gigante');
assert.deepEqual(partes.aspectos.de(partes.aspectos.normalizar(mediaInvertida)), aspectoMedia, 'aspecto igual al intercambiar radios sin saturar');
for (const fase of FASES) {
  assert.deepEqual(uniformesDe(mediaInvertida, fase), uniformesDe(media, fase), `uniformes iguales al intercambiar radios en fase ${fase}`);
}
// Si falta uno de los dos radios, conserva el comportamiento actual: radio_max_rsol o radio_rsol para el aspecto, pulso por defecto.
const soloMax = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_max_rsol: 200 } };
const soloMin = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_min_rsol: 200 } };
const sinRadios = { tipo: 'pulsante', datos: { periodo_pulso_d: 332 } };
const conRadio = { tipo: 'pulsante', datos: { periodo_pulso_d: 332, radio_min_rsol: 100, radio_rsol: 200 } };
const aspectoSoloMax = partes.aspectos.de(partes.aspectos.normalizar(soloMax));
assert.deepEqual(aspectoSoloMax.forma, aspectoMedia.forma, 'solo radio_max_rsol conserva forma');
assert.equal(aspectoSoloMax.brillo, aspectoMedia.brillo, 'solo radio_max_rsol conserva brillo');
assert.ok(aspectoSoloMax.supuestos.includes('pulso'), 'solo radio_max_rsol avisa pulso supuesto');
cerca(modoDe(soloMax, 0.25)[1], 1.06, 1e-12, 'solo radio_max_rsol usa pulso por defecto');
assert.deepEqual(partes.aspectos.de(partes.aspectos.normalizar(soloMin)), partes.aspectos.de(partes.aspectos.normalizar(sinRadios)), 'solo radio_min_rsol conserva aspecto sin radios');
cerca(modoDe(soloMin, 0.25)[1], 1.06, 1e-12, 'solo radio_min_rsol usa pulso por defecto');
const aspectoConRadio = partes.aspectos.de(partes.aspectos.normalizar(conRadio));
assert.deepEqual(aspectoConRadio.forma, aspectoSoloMax.forma, 'radio_rsol sin radio_max_rsol conserva forma');
assert.equal(aspectoConRadio.brillo, aspectoSoloMax.brillo, 'radio_rsol sin radio_max_rsol conserva brillo');
assert.ok(aspectoConRadio.supuestos.includes('pulso'), 'radio_rsol sin radio_max_rsol avisa pulso supuesto');
cerca(modoDe(conRadio, 0.25)[1], 1.06, 1e-12, 'radio_rsol sin radio_max_rsol usa pulso por defecto');
// Coherencia de fase: el radio alcanza su máximo en 0.25 y su mínimo en 0.75, y el calor llega antes del máximo.
assert.ok(modoDe(invertida, 0.25)[1] > modoDe(invertida, 0.75)[1], 'fase de tamaño invertida');
assert.ok(modoDe(invertida, 0)[2] > modoDe(invertida, 0.5)[2], 'fase de calor');

// Casos extremos (invertidos, directos y con cociente casi 1): el radio nunca cae por debajo de 0.4.
for (const datos of [
  { periodo_pulso_d: 100, radio_min_rsol: 1000, radio_max_rsol: 1 },
  { periodo_pulso_d: 100, radio_min_rsol: 1, radio_max_rsol: 1000 },
  { periodo_pulso_d: 100, radio_min_rsol: 1e-8, radio_max_rsol: 1e6 }
]) {
  const o = { tipo: 'pulsante', datos };
  for (const fase of FASES) {
    const [, radio, calor, brillo] = modoDe(o, fase);
    assert.ok(Number.isFinite(radio) && radio >= 0.4, `radio mínimo roto (${radio}) en fase ${fase}`);
    assert.ok(Number.isFinite(calor) && Number.isFinite(brillo), 'calor o brillo no finito');
  }
  assert.ok(modoDe(o, 0.25)[1] > modoDe(o, 0.75)[1], 'máximo en 0.25 en caso extremo');
}
for (const fase of FASES) {
  cerca(
    modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 100, radio_min_rsol: 1000, radio_max_rsol: 1 } }, fase)[1],
    modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 100, radio_min_rsol: 1, radio_max_rsol: 1000 } }, fase)[1],
    1e-12, `extremo invertido vs directo en fase ${fase}`
  );
  cerca(modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 100, radio_min_rsol: 300, radio_max_rsol: 300 } }, fase)[1], 1, 1e-12, 'radios iguales');
  cerca(modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 10 }, aspecto: { pulso: -0.8 } }, fase)[1], 1, 1e-12, 'pulso negativo');
}
assert.ok(modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 10 }, aspecto: { pulso: 2 } }, 0.75)[1] >= 0.4, 'pulso excesivo acotado');
assert.ok(modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 10 }, aspecto: { pulso: 2 } }, 0.25)[1] > modoDe({ tipo: 'pulsante', datos: { periodo_pulso_d: 10 }, aspecto: { pulso: 2 } }, 0.75)[1], 'fase con pulso excesivo');

(async () => {
  const muestras = {
    agujero: { tipo: 'agujero', datos: { masa_msol: 10, luminosidad_lsol: 1e5 } },
    neutrones: { tipo: 'pulsar', datos: { periodo_s: 0.033, periodo_derivada: 4e-13 } },
    enana: { tipo: 'enana', datos: { teff_k: 12000, planeta_radios: 7 } },
    supernova: { tipo: 'supernova', datos: { velocidad_kms: 3000 } },
    cuerpo: mira,
    gas: { tipo: 'joven', datos: { disco_ua: 60 } },
    binaria: { tipo: 'doble', datos: { masa_msol: 1.2, masa2_msol: 0.8, periodo_orbital_d: 2 } },
    fusion: { tipo: 'fusion', datos: { masa_msol: 36, masa2_msol: 29, masa_final_msol: 62 } }
  };
  const glsl = {};
  for (const [nombre, o] of Object.entries(muestras)) {
    glsl[nombre] = await sombreadorDe(o);
    equilibrado(glsl[nombre], nombre);
    // WebGL 1 (GLSL ES 1.00): sin derivadas, texturas ni construcciones de GLSL ES 3.00.
    assert.doesNotMatch(glsl[nombre], /\b(texture2D|textureCube|dFdx|dFdy|fwidth|texelFetch|uint|switch)\b|#version\s+300/, `${nombre}: construcción no esperada`);
  }

  // ---- Protecciones contra cero en GLSL.
  assert.match(glsl.cuerpo, /\/\s*max\(uModo\.y\s*,/, 'CUERPO debe proteger el divisor uModo.y');
  assert.match(glsl.cuerpo, /if\s*\(\s*mu\s*>\s*0\.0\s*\)\s*borde\s*=\s*pow\(\s*mu\s*,\s*0\.6\s*\)/, 'CUERPO debe proteger pow(mu, 0.6)');

  const disco = funcion(glsl.gas, 'vec4 disco(vec3 x)').replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
  const guardaDisco = disco.match(/if\s*\(\s*(?:r\s*>\s*1\.08\s*\|\|\s*)?r\s*<=\s*max\(\s*uForma\.y\s*,\s*([0-9.eE+-]+)\s*\)\s*\)\s*return\s+vec4\(\s*0\.0\s*\)\s*;/);
  const primerPow = disco.indexOf('pow(');
  const primerAtan = disco.indexOf('atan(');
  assert.ok(guardaDisco && Number(guardaDisco[1]) > 0, 'disco() debe tener una guarda sin debilitar para el centro vacío');
  assert.ok(guardaDisco.index > 0 && guardaDisco.index < primerPow && guardaDisco.index < primerAtan, 'disco() debe salir antes de pow y atan en el centro vacío');

  const lobulos = funcion(glsl.gas, 'vec4 lobulos(vec3 x)');
  assert.doesNotMatch(lobulos, /0\.62\s*\*\s*pow\(\s*y\s*,\s*0\.82\s*\)/, 'lobulos() no debe evaluar pow(y, 0.82) con y == 0');
  assert.match(lobulos, /if\s*\(\s*r\s*>\s*0\.10\s*&&\s*r\s*<\s*0\.78\s*\)[\s\S]*normalize\(\s*x\.xz\s*\+\s*0\.0001\s*\)/, 'lobulos() debe proteger normalize(x.xz + 0.0001)');

  const bulto = funcion(glsl.fusion, 'float bulto(vec3 c)');
  assert.doesNotMatch(bulto, /atan\(\s*c\.z\s*,\s*c\.x\s*\+\s*0\.00001\s*\)/, 'bulto() no debe depender de x + 0.00001');
  assert.ok(bulto.indexOf('return 1.0;') > 0 && bulto.indexOf('return 1.0;') < bulto.indexOf('atan('), 'bulto() debe salir antes de atan en el eje');

  const seguir = funcion(glsl.fusion, 'float seguir(');
  assert.match(seguir, /max\(\s*length\(\s*a\s*\)\s*,/, 'seguir() debe proteger ra');
  assert.match(seguir, /max\(\s*length\(\s*b\s*\)\s*,/, 'seguir() debe proteger rb');

  assert.doesNotMatch(glsl.enana, /-normalize\(\s*x\s*\)/, 'ENANA debe proteger normalize(x) en el planeta');
  assert.match(glsl.enana, /if \(tp < -b \|\| cerca > 1\.0\) \{\s*tapada = true;\s*delante = tp < -b;\s*fin = tp;/,
    'todo planeta que tapa debe cortar el dipolo en tp, aunque no esté delante del centro');
  assert.match(glsl.binaria, /if\s*\(\s*e\s*<\s*1\.0\s*\)\s*f\s*=\s*pow\(\s*1\.0\s*-\s*e\s*,\s*1\.6\s*\)/, 'BINARIA debe proteger pow(1.0 - e, 1.6)');
  assert.match(glsl.agujero, /pow\(\s*max\(\s*c\s*,/, 'salida() debe proteger pow(0.0, 1.0 / 2.2)');

  // ---- Ramas de ahorro de cálculo.
  assert.match(glsl.agujero, /float\s+banda\s*=\s*smoothstep\(0\.5,\s*1\.0,\s*cono\)\s*\*\s*\(1\.0\s*-\s*smoothstep\(1\.6,\s*2\.8,\s*cono\)\);[\s\S]*if\s*\(\s*banda\s*>\s*0\.0\s*\)\s*\{[\s\S]*flujo\(/, 'AGUJERO debe omitir flujo() si el factor del cono es cero');
  assert.match(glsl.neutrones, /if\s*\(\s*uRasgos\.z\s*\*\s*ext\s*\*\s*anillo\s*>\s*1\.0e-5\s*\)\s*\{[\s\S]*flujo\([\s\S]*\}[\s\S]*float\s+tubo\s*=/, 'NEUTRONES debe omitir flujo() cuando el anillo no aporta, conservando tubo');
  assert.match(glsl.binaria, /if\s*\(\s*uGas\.z\s*>\s*0\.0\s*\)\s*\{[\s\S]*for\s*\(\s*int\s+i\s*=\s*0;\s*i\s*<\s*11;\s*i\+\+\s*\)/, 'BINARIA debe omitir el bucle del chorro cuando uGas.z == 0.0');

  console.log('Pruebas de escenas y sombreadores aprobadas.');
})().catch(error => { console.error(error); process.exitCode = 1; });
