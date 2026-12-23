'use strict';
// Los tres motores piden el mismo contexto de WebGL: así pueden turnarse en un solo lienzo.
module.exports = lienzo => {
  try {
    return lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  } catch { return null; }
};
