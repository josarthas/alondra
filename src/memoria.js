'use strict';
// Memoria de cálculos caros mientras dura una sola llamada, como describir, que pide lo mismo varias veces.
// Al terminar se olvida todo: si el objeto cambia entre llamadas, la siguiente lo calcula de nuevo.
let activa = null;

function recordando(tarea) {
  if (activa) return tarea();
  activa = new Map();
  try { return tarea(); } finally { activa = null; }
}
// Sin una llamada en curso, calcula sin guardar.
function recordado(tipo, clave, calcular) {
  if (!activa) return calcular();
  if (!activa.has(tipo)) activa.set(tipo, new Map());
  const guardados = activa.get(tipo);
  if (!guardados.has(clave)) guardados.set(clave, calcular());
  return guardados.get(clave);
}

module.exports = { recordando, recordado };
