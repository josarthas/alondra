'use strict';
// Sombreadores de las simulaciones: puntos de luz, luz difusa con polvo, cintas de las órbitas y cuerpos.
const azar = require('./azar.js');
const PRECISION = 'precision highp float;';

// capa 0: punto nítido. 1: luz difusa. 2: polvo, que se acumula en el canal alfa y después oscurece.
const PUNTOS_V = `${PRECISION}
attribute vec4 aX;
attribute vec4 aTinte;
attribute float aCapa;
uniform mat3 uCamara;
uniform vec3 uCentro;
uniform vec4 uMarco;
uniform vec4 uLienzo;
uniform vec2 uCompresion;
uniform float uNitida;
varying vec4 vColor;
varying float vGrande;
void main() {
  bool nitida = aCapa < 0.5;
  vec3 p = aX.xyz - uCentro;
  float comprime = uCompresion.x < 1.0 ? pow(max(length(p) / uCompresion.y, 1e-5), uCompresion.x - 1.0) : 1.0;
  p = (p * comprime) * uCamara;
  float cerca = uMarco.w / max(uMarco.w - p.z, 1e-6);
  vColor = vec4(0.0);
  vGrande = smoothstep(2.2, 5.0, aTinte.w);
  gl_PointSize = 1.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (nitida == (uNitida > 0.5) && p.z < 0.9 * uMarco.w && aX.w > 0.0) {
    gl_Position = vec4((uMarco.xy + p.xy * cerca * uMarco.z) / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0);
    float lado = nitida ? 2.6 * aTinte.w * uLienzo.w : 2.0 * aTinte.w * min(comprime, 4.0) * cerca * uMarco.z;
    float justo = clamp(lado, nitida ? 1.6 : 2.0, uLienzo.z);
    gl_PointSize = justo;
    float luz = aX.w * min(1.0, lado * lado / (justo * justo));
    vColor = aCapa > 1.5 ? vec4(0.0, 0.0, 0.0, luz) : vec4(aTinte.rgb * luz, 0.0);
  }
}`;
const PUNTOS_F = `${PRECISION}
uniform float uNitida, uGanancia;
uniform sampler2D uLuz;
uniform vec4 uLienzo;
varying vec4 vColor;
varying float vGrande;
void main() {
  vec2 q = 2.0 * gl_PointCoord - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  if (uNitida < 0.5) gl_FragColor = vColor * uGanancia * (exp(-3.2 * d) - 0.0408);
  else {
    // Las brillantes llevan un núcleo pequeño y un resplandor; las débiles son un punto.
    vec3 c = vColor.rgb * mix(1.25 * (exp(-5.0 * d) - 0.0067), 1.6 * exp(-26.0 * d) + 0.3 * (exp(-5.0 * d) - 0.0067), vGrande);
    c *= 0.2 + 0.8 * exp(-vec3(0.75, 1.0, 1.35) * texture2D(uLuz, gl_FragCoord.xy / uLienzo.xy).a / uGanancia);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }
}`;

const RECTANGULO_V = 'attribute vec2 aX;void main(){gl_Position=vec4(aX,0.0,1.0);}';
// Reúne la luz difusa y la lleva al rango de la pantalla. El polvo enrojece y oscurece lo que tiene detrás; dos décimas
// de la luz quedan delante.
const REVELAR_F = `${PRECISION}
uniform sampler2D uLuz;
uniform vec4 uLienzo;
uniform float uGanancia, uExposicion;${azar}
void main() {
  vec4 l = texture2D(uLuz, gl_FragCoord.xy / uLienzo.xy) / uGanancia;
  vec3 c = l.rgb * (0.2 + 0.8 * exp(-vec3(0.75, 1.0, 1.35) * l.a)) * uExposicion;
  float m = max(c.r, max(c.g, c.b));
  // Se comprime la intensidad, no el color: así el centro no se vuelve blanco de golpe.
  if (m > 0.0) c = mix(c / m, vec3(1.0), 0.45 * (1.0 - exp(-0.35 * m))) * (1.0 - exp(-m));
  c = max(vec3(0.0), c + (azar(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0 * step(0.002, m));
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;

const LINEAS_V = `${PRECISION}
attribute vec3 aX;
attribute vec4 aTinte;
uniform vec4 uLienzo;
varying vec4 vColor;
varying float vBorde;
void main() { vColor = aTinte; vBorde = aX.z; gl_Position = vec4(aX.xy / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0); }`;
const LINEAS_F = `${PRECISION}
varying vec4 vColor;
varying float vBorde;
void main() { gl_FragColor = vColor * (1.0 - smoothstep(0.25, 1.0, abs(vBorde))); }`;

const CUERPOS_V = `${PRECISION}
attribute vec2 aX;
uniform vec4 uCuerpo, uLienzo;
varying vec2 vQ;
void main() { vQ = aX * uCuerpo.w / uCuerpo.z; gl_Position = vec4((uCuerpo.xy + aX * uCuerpo.w) / uLienzo.xy * 2.0 - 1.0, 0.0, 1.0); }`;
// Clase 0: estrella. 1: planeta iluminado. 2: agujero negro. vQ va en radios del cuerpo.
const CUERPOS_F = `${PRECISION}
uniform vec4 uCuerpo;
uniform vec4 uClase;
uniform vec3 uTinte, uSol;
varying vec2 vQ;${azar}
float ruido(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(azar(i).x, azar(i + vec3(1, 0, 0)).x, azar(i + vec3(0, 1, 0)).x, azar(i + vec3(1, 1, 0)).x);
  vec4 b = vec4(azar(i + vec3(0, 0, 1)).x, azar(i + vec3(1, 0, 1)).x, azar(i + vec3(0, 1, 1)).x, azar(i + vec3(1, 1, 1)).x);
  a = mix(a, b, f.z);
  a.xy = mix(a.xy, a.zw, f.y);
  return mix(a.x, a.y, f.x);
}
void main() {
  float r = length(vQ), pix = 1.0 / uCuerpo.z, dentro = 1.0 - smoothstep(1.0 - pix, 1.0 + pix, r), borde = uCuerpo.w / uCuerpo.z;
  vec3 n = vec3(vQ, sqrt(max(0.0, 1.0 - r * r))), c;
  float a;
  if (uClase.x < 0.5) {
    // Por dentro el resplandor no se ve, pero en el centro exacto dividiría entre cero.
    float q = max(r, 0.5);
    float halo = max(0.0, 0.55 * exp(-0.9 * (r - 1.0)) + 0.10 / (q * q) - 0.10 / (borde * borde)) * (1.0 - smoothstep(0.4 * borde, borde, r));
    c = mix(uTinte * halo, mix(uTinte, vec3(1.0), 0.55) * (0.62 + 0.45 * n.z), dentro);
    a = max(dentro, max(c.r, max(c.g, c.b)));
  } else if (uClase.x < 1.5) {
    float sol = dot(n, uSol), dia = smoothstep(-0.08, 0.35, sol);
    float t = uClase.z > 0.5 ? ruido(vec3(n.x * 1.2, n.y * 9.0, uClase.y)) : 0.5 * ruido(3.0 * n + uClase.y) + 0.5 * ruido(7.0 * n + uClase.y);
    c = uTinte * (0.72 + 0.55 * t) * (0.2 + 0.95 * dia * (0.35 + 0.65 * max(0.0, sol))) * dentro;
    a = dentro;
  } else {
    float anillo = exp(-pow(abs(r - 1.06) * 9.0, 2.0)) + 0.35 * exp(-2.2 * max(0.0, r - 1.06)) * step(1.0, r);
    c = uTinte * anillo * uClase.w * (1.0 - smoothstep(0.5 * borde, borde, r));
    a = max(dentro, max(c.r, max(c.g, c.b)));
  }
  gl_FragColor = vec4(min(c, vec3(1.0)), min(a, 1.0));
}`;

module.exports = {
  puntos: [PUNTOS_V, PUNTOS_F, ['aX', 'aTinte', 'aCapa']], revelar: [RECTANGULO_V, REVELAR_F, ['aX']],
  lineas: [LINEAS_V, LINEAS_F, ['aX', 'aTinte']], cuerpos: [CUERPOS_V, CUERPOS_F, ['aX']]
};
