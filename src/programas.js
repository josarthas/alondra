'use strict';
// Compilación de los sombreadores, común a los tres motores. Con KHR_parallel_shader_compile no bloquea la página.
const ESPERA_MAXIMA_MS = 30000, SONDEO_MS = 16;
// Sombreadores unidos a cada programa hasta que se confirma el enlace; entonces se separan y se liberan.
const unidos = new WeakMap();

// Lanza la compilación de cada programa de la lista: { vertice, fragmento, atributos }. Devuelve los programas en el
// mismo orden, o null si no se pudo: sin precisión alta en los fragmentos, sin contexto o sin memoria.
// Con «sincrono», también null si un sombreador no compiló; sin él no se pregunta, para no bloquear.
function lanzar(gl, fuentes, { sincrono = false } = {}) {
  if (gl.isContextLost() || !precisionAlta(gl)) return null;
  // Si algo falla a medias, se borra lo que ya se había creado. Los sombreadores se marcan para borrarse siempre:
  // unidos a un programa, se liberan cuando se separan de él o cuando se borra.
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

// Espera a que el navegador termine de compilarlos, sin bloquear. Da true si ya se puede preguntar si enlazaron;
// null si el navegador no sabe avisar, y hay que preguntarlo de forma síncrona;
// y false si el contexto se perdió, si ya no hacen falta («vigentes» da false) o si pasó el límite.
// «listos» da true si una escena ya los confirmó al dibujar: entonces no hace falta seguir esperando.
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
        // Primero se pregunta: en una pestaña oculta el aviso pudo llegar pasado el límite.
        if (programas.every(p => gl.getProgramParameter(p, extension.COMPLETION_STATUS_KHR))) { resolver(true); return; }
        if (Date.now() < limite) { setTimeout(sondear, Math.min(SONDEO_MS, limite - Date.now())); return; }
      } catch { /* El contexto ya no puede completar los programas. */ }
      resolver(false);
    }
    try { setTimeout(sondear, 0); } catch { resolver(false); }
  });
}

// Si el programa enlazó. Pregunta de forma síncrona: solo después de esperar, o cuando ya hace falta dibujar.
// Enlazado, ya no necesita sus sombreadores.
function enlazado(gl, programa) {
  try { if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return false; } catch { return false; }
  const sombreadores = unidos.get(programa) || [];
  unidos.delete(programa);
  // Si no se pueden separar, se liberan con el programa: el enlace no cambia por eso.
  try { for (const s of sombreadores) gl.detachShader(programa, s); } catch { /* sin consecuencia */ }
  return true;
}

const precisionAlta = gl => Boolean(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision);
module.exports = { lanzar, esperar, enlazado, precisionAlta };
