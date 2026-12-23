'use strict';
// Sombreadores de las escenas: cuerpo, gas, binaria y fusión. Se compilan con COMUN, de glsl-compactos.js, delante.
const { FILAMENTOS } = require('./glsl-compactos.js');
const N_CHORRO = 12;   // puntos con los que se dibuja el chorro de gas de una doble

// Cámara, cielo y piezas que comparten las cuatro escenas.
const BASE = `
  uniform vec3 uTinteC;
  uniform vec4 uModo;
  uniform vec4 uForma;
  uniform vec4 uGas;

  float cuadrado(float v) { return v * v; }   // pow() no admite bases negativas
${FILAMENTOS}  // Primer cruce con una esfera; -1 si no hay.
  float esfera(vec3 o, vec3 d, float r) {
    float b = dot(o, d), h = b * b - dot(o, o) + r * r;
    if (h < 0.0) return -1.0;
    float t = -b - sqrt(h);
    return t > 0.0 ? t : -1.0;
  }
  // Chorros gemelos a lo largo del eje y, sin recorrer el rayo: se usa su punto más cercano al eje.
  float chorros(vec3 o, vec3 d, float ancho, float largo, float nudos) {
    float q = max(1.0 - d.y * d.y, 0.0004);
    float t = (o.y * d.y - dot(o, d)) / q;
    vec3 x = o + t * d;
    float y = abs(x.y), w = max(ancho, 0.001) * (0.25 + y);
    float golpe = mix(1.0, 0.25 + 1.6 * cuadrado(cuadrado(0.5 + 0.5 * sin(nudos * y - 2.2 * uTiempo))), step(0.5, nudos));
    return step(0.0, t) * exp(-dot(x.xz, x.xz) / (w * w)) * golpe * smoothstep(0.02, 0.12, y) * (1.0 - smoothstep(0.55 * largo, largo, y));
  }
  void rayo(out vec3 o, out vec3 d) {
    vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
    d = uCamara * normalize(vec3(p, -2.1));
    o = uCamara * vec3(0.0, 0.0, uDistancia);
  }
`;

// Una sola superficie. uModo.x: 0 enana marrón, 1 estrella que pulsa, 2 estrella aplastada con disco.
const CUERPO = BASE + `
  uniform mat3 uMagnetico;
  void main() {
    vec3 o, d;
    rayo(o, d);
    vec3 escala = vec3(1.0, max(uForma.x, 0.001), 1.0) / max(uModo.y, 0.001);
    vec3 oe = o * escala, de = d * escala;
    float A = dot(de, de), B = dot(oe, de), h = B * B - A * (dot(oe, oe) - 1.0);
    vec3 luz = cielo(d);
    float corte = 1.0e6;
    float lejos = max(0.0, length((o - dot(o, d) * d) * escala) - 1.0);
    vec3 medio = mix(uTinteB, uTinteA, uModo.z);
    if (h > 0.0) {
      corte = (-B - sqrt(h)) / A;
      vec3 u = oe + corte * de;
      vec3 n = normalize(u * escala);
      float mu = max(0.0, -dot(n, d));
      vec3 q = u * uMagnetico, detras = luz;
      if (uModo.x < 0.5) {
        // Bandas de nubes que se deforman con remolinos; por los huecos sale luz de capas más calientes.
        vec3 w = vec3(fbm(q * vec3(2.2, 5.0, 2.2) + 9.0), fbm(q * vec3(2.2, 5.0, 2.2) + 27.0), 0.0) - 0.5;
        float banda = 0.5 + 0.5 * sin(uForma.y * (q.y + 0.22 * w.x) + 2.0 * w.y);
        float nube = fbm(vec3(q.x * 3.0, q.y * 9.0, q.z * 3.0) + 2.6 * w + vec3(0.05 * uTiempo, 0.0, 14.0));
        float hueco = smoothstep(0.30, 1.02, 0.36 * banda + 0.75 * nube + 0.22 * fbm(q * vec3(9.0, 26.0, 9.0) + 5.0 * w));
        float borde = 0.0;
        if (mu > 0.0) borde = pow(mu, 0.6);
        luz = mix(uTinteB, uTinteA, hueco) * (0.28 + 1.5 * hueco * uForma.z + 0.25 * banda) * (0.22 + 0.78 * borde);
      } else if (uModo.x < 1.5) {
        // Celdas enormes de gas: en una gigante caben muy pocas en toda la superficie.
        vec3 w = vec3(ruido(q * uForma.y + 5.0), ruido(q * uForma.y + 21.0), ruido(q * uForma.y + 43.0)) - 0.5;
        float celda = fbm(q * uForma.y + 1.6 * w + vec3(0.0, 0.07 * uTiempo, 11.0));
        float hebra = cresta(q * uForma.y * 2.6 + 2.0 * w + vec3(0.06 * uTiempo, 0.0, 3.0));
        float calor = clamp(0.5 + uForma.z * (1.5 * (celda - 0.5) - 0.35 * pow(hebra, 5.0)), 0.0, 1.0);
        vec3 color = mix(uTinteB, uTinteA, clamp(0.55 * uModo.z + 0.75 * calor - 0.12, 0.0, 1.0));
        luz = uModo.w * color * mix(color, vec3(1.0), 0.3) * (0.45 + 1.25 * calor) * (0.30 + 0.70 * mu) * 1.9;
      } else {
        // El ecuador queda más lejos del centro y por eso está más frío que los polos.
        float polo = smoothstep(0.0, 0.95, abs(u.y));
        luz = mix(uTinteB, uTinteA, polo) * mix(0.75, 2.1, polo) * (0.35 + 0.65 * mu) * (0.96 + 0.08 * fbm(q * 5.0));
      }
      luz = mix(detras + uModo.w * medio * uForma.w, luz, cubre(mu, pixelEn(uDistancia)));
    } else {
      luz += uModo.w * medio * (uForma.w * exp(-16.0 * lejos) + 0.35 * uForma.w * exp(-4.0 * lejos));
    }
    if (uGas.x > 0.0 && abs(d.y) > 0.0005) {
      // Disco de gas muy delgado en el ecuador.
      float t = -o.y / d.y;
      vec3 x = o + t * d;
      float r = length(x.xz);
      if (t > 0.0 && t < corte && r > 1.0) {
        float a = atan(x.z, x.x) + 0.5 * uTiempo / (r * sqrt(r));
        float gas = uGas.x * exp(-(r - 1.0) / max(uGas.y, 0.001)) * (1.0 - smoothstep(1.8, 2.7, r)) * (0.75 + 0.5 * ruido(vec3(3.0 * cos(a), 3.0 * sin(a), 7.0 * r)));
        luz = luz * (1.0 - 0.35 * gas) + gas * uTinteC;
      }
    }
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

// Gas y polvo. uModo.x: 0 disco, 1 capa con forma de huevo, 2 dos lóbulos, 3 nudos, 4 espiral de polvo.
const GAS = BASE + `
  uniform vec4 uHuecos;   // radios de los anillos oscuros

  float hueco(float r, float centro) {
    float c = (r - centro) / (0.022 + 0.10 * centro);
    return centro > 0.0 ? exp(-c * c) : 0.0;
  }
  // rgb: luz que emite; a: cuánta tapa.
  vec4 disco(vec3 x) {
    float r = length(x.xz);
    // En el centro vacío smoothstep(uForma.y, ...) vale cero; salir antes evita atan(0, 0) y pow(0, 1.2).
    if (r > 1.08 || r <= max(uForma.y, 0.0001)) return vec4(0.0);
    float alto = 0.008 + 0.05 * pow(r, 1.2);
    float a = atan(x.z, x.x) + 0.10 * uTiempo / (0.12 + r * sqrt(r));
    float grano = ruido(vec3(4.0 * r * cos(a), 4.0 * r * sin(a), 15.0 * r));
    float anillos = 1.0 - uForma.x * min(1.0, hueco(r, uHuecos.x) + hueco(r, uHuecos.y) + hueco(r, uHuecos.z) + hueco(r, uHuecos.w));
    anillos *= 0.88 + 0.12 * sin(64.0 * r + 2.0 * grano);
    float denso = exp(-0.5 * x.y * x.y / (alto * alto)) * anillos * smoothstep(uForma.y, uForma.y + 0.03, r) * (1.0 - smoothstep(0.82, 1.06, r)) * (0.7 + 0.6 * grano);
    vec3 color = mix(uTinteB, uTinteA, exp(-3.2 * r));
    return vec4(color * denso * (1.1 + uForma.z * 0.35 / (0.05 + r * r)), 11.0 * denso);
  }
  vec4 capa(vec3 x) {
    vec3 e = vec3(x.x, x.y * uForma.x, x.z);
    float r = length(e);
    if (r > 1.45) return vec4(0.0);
    vec3 n = e / max(r, 0.001);
    float borde = 0.80 + uGas.w * (ruido(n * 2.6 + 4.0) - 0.5);
    float cintura = mix(1.0, 1.0 - 0.82 * n.y * n.y, uForma.y);
    float f = abs(r - borde) < 0.3 || r > borde ? filamentos(x, uGas.x, uGas.y) : 0.0;
    // Radios oscuros y claros que apuntan hacia fuera.
    float radios = pow(cresta(n * 13.0 + 2.0), 3.0);
    float pared = exp(-cuadrado((r - borde) / 0.10)) * (0.25 + 1.5 * f + 0.4 * radios);
    float dentro = (1.0 - smoothstep(borde - 0.22, borde, r)) * (0.10 + 0.30 * smoothstep(0.1, 0.7, r));
    float halo = uForma.z * smoothstep(borde, borde + 0.06, r) * (1.0 - smoothstep(1.0, 1.42, r)) * (0.10 + 0.9 * radios * f);
    vec3 color = mix(uTinteA, uTinteB, smoothstep(borde - 0.16, borde + 0.05, r));
    color = mix(color, uTinteC, (1.0 - smoothstep(0.30, borde - 0.10, r)));
    return vec4(cintura * (1.5 * pared * color + 0.75 * dentro * mix(uTinteC, uTinteA, smoothstep(0.35, 0.75, r)) + halo * uTinteB), 0.0);
  }
  vec4 lobulos(vec3 x) {
    float y = abs(x.y), r = length(x.xz);
    float y82 = 0.0;
    if (uForma.x >= 0.5 && y > 0.0) y82 = pow(y, 0.82);
    // Fuera de la pared del gas no hay nada que calcular.
    if (uForma.x < 0.5 ? abs(length(vec3(x.x, y - 0.50, x.z)) - 0.475) > 0.13 && y > 0.10
      : r > 0.22 + 0.62 * y82 + 0.17 * y || y > 1.3) return vec4(0.0);
    vec3 nudo = x * uGas.x + 12.0;
    float f = filamentos(x, uGas.x, uGas.y);
    if (uForma.x < 0.5) {
      // Dos burbujas unidas por la cintura.
      vec3 c = vec3(x.x, y - 0.50, x.z);
      float s = length(c) + 0.05 * (fbm(nudo) - 0.5) + 0.03 * cresta(nudo * 2.0);
      float grano = fbm(nudo * 1.7 + 5.0), surco = pow(cresta(nudo * 0.9 + 3.0 * vec3(grano)), 4.0);
      float pared = exp(-cuadrado((s - 0.475) / 0.028)) * (0.25 + 1.2 * f);
      float claro = smoothstep(0.30, 0.70, grano) * (1.0 - 0.75 * surco);
      float falda = 0.0;
      // Solo en el anillo donde la falda aporta: evita normalize(0) en (-0.0001, -0.0001).
      if (r > 0.10 && r < 0.78) {
        falda = exp(-x.y * x.y / 0.0012) * smoothstep(0.10, 0.2, r) * (1.0 - smoothstep(0.35, 0.78, r)) * pow(cresta(vec3(normalize(x.xz + 0.0001) * 7.0, 2.0)), 3.0);
      }
      vec3 color = mix(0.5 * uTinteB, uTinteA * uTinteA, claro) * (0.45 + 2.6 * exp(-3.2 * length(x)));
      return vec4(pared * color * 4.2 + falda * 1.4 * uTinteC, 13.0 * pared);
    }
    // Alas abiertas, rotas en el extremo.
    float ala = 0.05 + 0.62 * y82 + 0.16 * (fbm(nudo * 0.6) - 0.5);
    float pared = exp(-cuadrado((r - ala) / (0.028 + 0.075 * y)));
    float dentro = (1.0 - smoothstep(0.5 * ala, ala, r)) * 0.16;
    float fin = smoothstep(0.03, 0.10, y) * (1.0 - smoothstep(0.62, 1.15, y + 0.3 * (ruido(nudo) - 0.5)));
    float banda = exp(-x.y * x.y / 0.0016) * (1.0 - smoothstep(0.10, 0.26, r));
    vec3 color = mix(uTinteA, uTinteB, smoothstep(0.1, 0.85, y + 0.5 * (f - 0.3)));
    return vec4(fin * (pared * (0.12 + 1.9 * f) + dentro * (0.4 + f)) * color * 2.4 + fin * 0.5 * exp(-7.0 * y) * (1.0 - smoothstep(0.6 * ala, ala, r)) * uTinteC, 30.0 * banda);
  }
  vec4 nudos(vec3 x) {
    float r = length(x);
    if (r > 1.25 || r < 0.10) return vec4(0.0);
    vec3 n = x / r;
    float zona = smoothstep(uForma.x - 0.18, uForma.x + 0.08, r) * (1.0 - smoothstep(0.90, 1.2, r + 0.25 * (ruido(n * 4.0) - 0.5)));
    if (zona < 0.004) return vec4(0.0);
    // Nudos sueltos: cada casilla del cielo del objeto guarda uno, a su propia distancia y con una cola hacia dentro.
    float nudo = 0.0;
    for (int k = 0; k < 2; k++) {
      vec3 q = n * uGas.x * (1.0 + 0.7 * float(k)) + 9.0 * float(k);
      vec3 s = azar(floor(q) + 5.0);
      float lado = length(fract(q) - 0.3 - 0.4 * azar(floor(q) + 40.0));
      float fuera = r - mix(uForma.x, 0.98, s.y);
      float largo = fuera > 0.0 ? 0.035 : max(uForma.y, 0.001);   // no menos que el paso del rayo, o salen púas
      nudo += step(0.35, s.x) * (0.4 + 1.6 * s.z * s.z) * exp(-lado * lado * 26.0) * exp(-fuera * fuera / (largo * largo));
    }
    float f = uForma.w > 0.6 ? filamentos(x, 4.5, uGas.y) : 0.3 * ruido(x * 5.0 + 8.0);
    float mancha = smoothstep(0.30, 0.68, ruido(n * 3.0 + 14.0));
    vec3 color = mix(uTinteB, uTinteA, clamp(0.5 * nudo + 0.8 * f, 0.0, 1.0));
    return vec4(zona * (uForma.z * nudo * (0.4 + mancha) + uForma.w * f * (0.2 + mancha) + 0.02) * color, 0.0);
  }
  vec4 espiral(vec3 x) {
    float r = length(x.xz);
    if (r > 1.1 || r < 0.035) return vec4(0.0);
    float vuelta = atan(x.z, x.x) / 6.2831853 + uForma.x * r - uModo.y;
    float f = fract(vuelta);
    float grano = fbm(vec3(x.xz * 9.0, 4.0));
    float brazo = smoothstep(0.0, 0.10, f) * (1.0 - smoothstep(0.20, 0.62, f + 0.25 * (grano - 0.5)));
    float alto = 0.012 + 0.10 * r;
    float denso = brazo * exp(-0.5 * x.y * x.y / (alto * alto)) * (1.0 - smoothstep(0.6, 1.08, r)) * smoothstep(0.035, 0.08, r);
    return vec4(mix(uTinteB, uTinteA, exp(-3.5 * r)) * denso * (0.5 + 1.0 * grano) * (1.3 + 0.25 / (0.06 + r)), 4.0 * denso);
  }

  void main() {
    vec3 o, d;
    rayo(o, d);
    float b = dot(o, d), cerca = max(0.0, dot(o, o) - b * b);
    vec3 luz = vec3(0.0);
    float pasa = 1.0, antesDelCentro = 1.0;
    float radio = uModo.x < 0.5 || uModo.x > 3.5 ? 1.1 : uModo.x < 1.5 ? 1.45 / clamp(uForma.x, 0.5, 1.0) : uModo.x > 2.5 ? 1.25 : uForma.x < 0.5 ? 1.06 : 1.5;
    float medio = radio * radio - cerca;
    float a = 0.0, z = 0.0;
    if (medio > 0.0) {
      a = -b - sqrt(medio);
      z = -b + sqrt(medio);
      if (uModo.x < 0.5 || uModo.x > 3.5) {
        // Objetos planos: solo se recorre la rebanada donde hay polvo.
        float grueso = uModo.x < 0.5 ? 0.17 : 0.32;
        float inv = 1.0 / (abs(d.y) < 0.0001 ? 0.0001 : d.y);
        float t1 = (-grueso - o.y) * inv, t2 = (grueso - o.y) * inv;
        a = max(a, min(t1, t2));
        z = min(z, max(t1, t2));
      }
    }
    if (z > a) {
      float paso = (z - a) / 52.0;
      float t = a + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
      for (int i = 0; i < 52; i++) {
        vec3 x = o + t * d;
        vec4 m = uModo.x < 0.5 ? disco(x) : uModo.x < 1.5 ? capa(x) : uModo.x < 2.5 ? lobulos(x) : uModo.x < 3.5 ? nudos(x) : espiral(x);
        luz += pasa * m.rgb * paso * uGas.z;
        pasa *= exp(-m.a * paso);
        if (t < -b) antesDelCentro = pasa;
        if (pasa < 0.01) break;
        t += paso;
      }
    } else if (a > -b) antesDelCentro = 1.0;
    // Estrella central: un punto con su resplandor.
    luz += antesDelCentro * uModo.z * (3.0 * exp(-cerca * 5200.0) + 0.5 * exp(-cerca * 420.0) + 0.05 * exp(-cerca * 30.0)) * uTinteC;
    if (uModo.w > 0.0) luz += uModo.w * chorros(o, d, uForma.w, 1.75, 17.0) * mix(vec3(1.0, 0.42, 0.34), vec3(0.55, 0.75, 1.0), 0.35);
    luz += pasa * cielo(d);
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

// Dos estrellas en órbita. La forma sale del potencial de Roche, con la separación como unidad.
const BINARIA = BASE + `
  uniform vec4 uRoche;       // masa 1, masa 2, gravedad de referencia de la estrella 1, posición de L1
  uniform vec4 uSuperficies; // potencial en la superficie de cada estrella (0: la 1 es un punto redondo) y radio que la encierra
  uniform vec4 uAcretor;     // radio de la estrella 1, radio del disco, resplandor, estallido
  uniform vec2 uCurva[${N_CHORRO}];

  vec4 potencial(vec3 x) {   // gradiente y valor
    vec3 a = x + vec3(uRoche.y, 0.0, 0.0), b = x - vec3(uRoche.x, 0.0, 0.0);
    float ra = max(length(a), 0.004), rb = max(length(b), 0.004);
    vec3 g = -uRoche.x * a / (ra * ra * ra) - uRoche.y * b / (rb * rb * rb) + vec3(x.x, 0.0, x.z);
    return vec4(g, uRoche.x / ra + uRoche.y / rb + 0.5 * dot(x.xz, x.xz));
  }
  // Primer cruce del rayo con la superficie de una estrella; -1 si no hay. Se busca solo en su lado de L1.
  float superficie(vec3 o, vec3 d, vec3 centro, float nivel, float alcance, float lado) {
    vec3 a = o - centro;
    float b = dot(a, d), h = b * b - dot(a, a) + alcance * alcance;
    if (h < 0.0) return -1.0;
    float t = max(0.0, -b - sqrt(h)), fin = -b + sqrt(h);
    float falta = lado * (o.x - uRoche.w), ritmo = lado * d.x;
    if (abs(ritmo) > 0.00001) {
      if (ritmo > 0.0) t = max(t, -falta / ritmo); else fin = min(fin, -falta / ritmo);
    } else if (falta < 0.0) return -1.0;
    float masa = lado < 0.0 ? uRoche.x : uRoche.y;
    // En una pareja dispar, el aporte propio en el borde fija la escala del error y el paso.
    float escala = max(1.0, nivel * alcance / (3.0 * masa));
    for (int i = 0; i < 72; i++) {
      if (t > fin) return -1.0;
      vec3 x = o + t * d;
      float f = (1.0 - potencial(x).w / nivel) * escala;
      if (f < 0.0006) return t;
      // El potencial cae con la distancia al centro: este paso se acerca sin atravesar la superficie.
      t += max(0.001, 0.95 * length(x - centro) * f);
    }
    return -1.0;
  }
  void main() {
    vec3 o, d;
    rayo(o, d);
    vec3 luz = cielo(d);
    // Se gira el rayo, no las estrellas: así el potencial queda quieto.
    float s = sin(uModo.y), c = cos(uModo.y);
    o = vec3(c * o.x - s * o.z, o.y, s * o.x + c * o.z);
    d = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
    o.x += uForma.x;
    vec3 centro1 = vec3(-uRoche.y, 0.0, 0.0), centro2 = vec3(uRoche.x, 0.0, 0.0);
    bool contacto = uModo.x < 0.5, forma = uSuperficies.x > 0.0;
    float corte = 1.0e6;

    float t1 = forma ? superficie(o, d, centro1, uSuperficies.x, uSuperficies.z, -1.0) : -1.0;
    float t2 = superficie(o, d, centro2, uSuperficies.y, uSuperficies.w, 1.0);
    if (max(t1, t2) > 0.0) {
      bool una = t1 > 0.0 && (t2 < 0.0 || t1 < t2);
      corte = una ? t1 : t2;
      vec3 x = o + corte * d;
      vec3 g = potencial(x).xyz;
      float fuerza = length(g), radio = una ? uAcretor.x : uModo.z;
      vec3 n = -g / max(fuerza, 0.0001);
      n = dot(n, d) > 0.0 ? -n : n;
      float mu = max(0.0, -dot(n, d));
      // Donde la gravedad es menor, la superficie es más fría: se oscurece hacia el cuello.
      float oscuro = pow(clamp(fuerza / (una ? uRoche.z : uForma.y), 0.02, 1.4), 0.45);
      vec3 q = (x - (una ? centro1 : centro2)) * max(uForma.z, 1.4 / radio) + (una ? 9.0 : 0.0);
      float gas = fbm(q + 17.0 + vec3(0.0, 0.10 * uTiempo, 0.0));
      vec3 base = mix(uTinteB, uTinteA, contacto ? smoothstep(-0.08, 0.08, x.x - uRoche.w) : una ? 0.0 : 1.0);
      float grano = fbm(2.6 * q + 2.0 * gas + vec3(0.06 * uTiempo, 0.0, 41.0));
      vec3 detras = luz;
      luz = base * mix(base, vec3(1.0), 0.35 * mu) * oscuro * (0.22 + 0.78 * mu) * (0.55 + 0.75 * gas + 0.9 * uForma.w * (grano - 0.35) + 0.25 * (1.0 - uForma.w)) * 2.1;
      if (!contacto) {
        // La cara que mira a la otra estrella recibe su calor.
        vec3 hacia = normalize((una ? centro2 : centro1) - x);
        luz += (una ? uModo.w : uGas.y) * max(0.0, dot(n, hacia)) * mix(una ? uTinteA : uTinteB, base, 0.35) * (0.5 + 0.5 * mu);
      }
      luz = mix(detras + 0.30 * base, luz, cubre(mu, pixelEn(uDistancia) / radio));
    } else {
      // Resplandor suave alrededor de cada estrella grande.
      vec3 g2 = o - centro2, g1 = o - centro1;
      luz += 0.30 * uTinteA * exp(-9.0 * max(0.0, length(g2 - dot(g2, d) * d) - 0.95 * uModo.z));
      if (forma) luz += 0.30 * uTinteB * exp(-9.0 * max(0.0, length(g1 - dot(g1, d) * d) - 0.95 * uAcretor.x));
    }
    if (!contacto) {
      vec3 oa = o - centro1;
      float ba = dot(oa, d);
      float te = forma ? -1.0 : esfera(oa, d, uAcretor.x);
      // Disco y chorro de gas, en el plano de la órbita.
      float tp = abs(d.y) > 0.0005 ? -o.y / d.y : -1.0;
      vec3 x = o + tp * d;
      float r = length(x.xz - centro1.xz);
      vec4 plano = vec4(0.0);
      if (tp > 0.0 && tp < corte) {
        if (uGas.x > 0.0 && r < uAcretor.y && r > uAcretor.x) {
          float f = r / uAcretor.y;
          float textura = 0.0;
          // Dos capas que se relevan para que el giro no enrolle el dibujo.
          for (int k = 0; k < 2; k++) {
            float m = fract(uTiempo / 9.0 + 0.5 * float(k));
            float w = atan(x.z, x.x - centro1.x) + 9.0 * m * 0.45 / (0.12 + f * sqrt(f));
            textura += (1.0 - abs(2.0 * m - 1.0)) * ruido(vec3(3.0 * cos(w), 3.0 * sin(w), 9.0 * f + 7.0 * float(k)) + 20.0);
          }
          float calor = pow(clamp(0.16 / (f + 0.05), 0.0, 1.0), 0.75);
          vec3 color = mix(uTinteC, uTinteB, smoothstep(0.12, 0.75, calor));
          float borde = 1.0 - smoothstep(0.88, 1.0, f);
          plano = vec4(color * (0.22 + 2.6 * calor) * (0.45 + 1.1 * textura) * borde * uGas.x, 0.85 * borde * min(1.0, 2.0 * uGas.x));
        }
        if (uGas.z > 0.0) {
          float cerca = 99.0;
          for (int i = 0; i < ${N_CHORRO - 1}; i++) {
            vec2 u = uCurva[i], v = uCurva[i + 1] - u;
            float k = clamp(dot(x.xz - u, v) / max(dot(v, v), 0.00001), 0.0, 1.0);
            cerca = min(cerca, length(x.xz - u - k * v) / (0.014 + 0.012 * (1.0 - (float(i) + k) / 11.0)));
          }
          float hilo = uGas.z * exp(-cerca * cerca) * (0.8 + 0.4 * ruido(vec3(x.xz * 22.0, 3.0 * uTiempo)));
          plano.rgb += hilo * mix(uTinteC, uTinteA, 0.4) * 1.5;
          plano.a = max(plano.a, 0.6 * hilo);
        }
      }
      float ea = length(oa - ba * d);
      bool visible = -ba < corte;
      if (te > 0.0 && te < corte) {
        vec3 n = (oa + te * d) / uAcretor.x;
        float mu = max(0.0, -dot(n, d));
        float grano = fbm(9.0 * n + 2.0 * fbm(n * 4.0 + 9.0) + vec3(0.06 * uTiempo, 0.0, 9.0));
        vec3 cuerpo = uTinteB * mix(uTinteB, vec3(1.0), 0.35 * mu) * (0.22 + 0.78 * mu) * (0.65 + 0.8 * grano) * 2.4;
        cuerpo = mix(luz + (0.3 + uAcretor.z) * uTinteB, cuerpo, cubre(mu, pixelEn(uDistancia) / uAcretor.x));
        luz = tp > 0.0 && tp < te ? mix(cuerpo, vec3(0.0), plano.a) + plano.rgb : cuerpo;
      } else {
        luz = luz * (1.0 - plano.a) + plano.rgb;
        if (visible && !forma) luz += uAcretor.z * (0.9 * exp(-max(0.0, ea - uAcretor.x) * 60.0) + 0.16 * exp(-max(0.0, ea - uAcretor.x) * 11.0)) * uTinteB;
      }
      if (uGas.w > 0.0) luz += uGas.w * chorros(oa, d, 0.035, 0.9, 13.0) * vec3(0.5, 0.65, 1.0);
      if (uAcretor.w > 0.0) {
        // Estallido de la nova: cáscara que crece y se apaga.
        float e = uAcretor.w;
        float R = 0.05 + 1.7 * (1.0 - exp(-2.4 * e));
        float f = 0.0;
        if (e < 1.0) f = pow(1.0 - e, 1.6);
        luz += f * (2.6 * exp(-9.0 * e) + 0.2) * exp(-2.2 * ea) * vec3(1.0, 0.93, 0.85);
        float z = R * R - ea * ea;
        if (z > 0.0) {
          float largo = sqrt(z) - sqrt(max(0.0, 0.90 * R * R - ea * ea));
          vec3 n = normalize(oa + (-ba - sqrt(z)) * d);
          luz += f * 1.3 * largo / R * (0.3 + 1.2 * pow(cresta(n * 5.0 + ruido(n * 7.0)), 2.0)) * mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.28, 0.2), e);
        }
      }
    }
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

// Fusiones y estallidos. uModo.x: 0 estrellas de neutrones, 1 agujeros negros, 2 estrellas normales, 3 rayos gamma.
const FUSION = BASE + `
  uniform vec4 uCuerpos;  // x, z de cada cuerpo
  uniform vec4 uRadios;   // radio de cada cuerpo, avance tras el choque, deformación

  uniform float uLente;   // 1: la luz se curva; 0: esquema con rayos rectos

  // Temblor del agujero recién formado: dos bultos que giran en el plano de la órbita.
  float bulto(vec3 c) {
    float p2 = dot(c.xz, c.xz);
    // Sin temblor o sobre el eje y no aporta; salir antes evita atan(0, 0).
    if (uRadios.w == 0.0 || p2 < 1.0e-10) return 1.0;
    return 1.0 + uRadios.w * sin(2.0 * atan(c.z, c.x) + 9.0 * uTiempo) * p2 / max(dot(c, c), 0.0001);
  }
  // Sigue el rayo paso a paso con la gravedad de los dos agujeros sumada.
  // Con uno solo es la trayectoria exacta de un agujero sin rotación; con dos, una aproximación.
  // d sale como dirección final; devuelve lo hondo que llegó (1: cayó dentro).
  float seguir(vec3 c1, vec3 c2, vec3 x, inout vec3 d) {
    float hondo = 0.0;
    for (int i = 0; i < 110; i++) {
      vec3 a = x - c1, b = x - c2;
      float ra = max(length(a), 0.0001), rb = max(length(b), 0.0001), sa = uRadios.x * bulto(a), sb = uRadios.y * bulto(b);
      float pozo = sa / ra + sb / rb;
      hondo = max(hondo, pozo);
      if (pozo > 1.0) return 1.0;
      if (dot(x, d) > 0.0 && dot(x, x) > 40.0) break;
      float paso = clamp(0.15 * min(ra - 0.75 * sa, rb - 0.75 * sb), 0.006, 0.9);
      vec3 ha = cross(a, d), hb = cross(b, d);
      d -= paso * 1.5 * (sa * dot(ha, ha) * a / (ra * ra * ra * ra * ra) + sb * dot(hb, hb) * b / (rb * rb * rb * rb * rb));
      x += paso * d;
    }
    d = normalize(d);
    return min(hondo, 0.999);
  }
  // Bola negra con el borde marcado. Devuelve la distancia hasta ella.
  float bola(vec3 o, vec3 d, vec3 centro, float r, inout vec3 luz, float halo) {
    vec3 c = o - centro;
    float b = dot(c, d);
    vec3 pc = c - b * d;
    float borde = max(r * bulto(pc), 0.0001), lejos = length(pc) / borde;
    if (r <= 0.0 || b > 0.0) return 1.0e6;
    if (lejos < 1.0) luz = vec3(0.55, 0.78, 1.0) * 0.9 * smoothstep(0.90, 0.99, lejos);
    else luz += halo * vec3(0.55, 0.78, 1.0) * 0.5 * exp(-(lejos - 1.0) * 22.0);
    return lejos < 1.0 ? -b - sqrt(max(0.0, borde * borde - dot(pc, pc))) : 1.0e6;
  }
  // Plano de la órbita: rastro de cada agujero y las ondas que se alejan.
  vec3 esquema(vec3 x, vec3 c1, vec3 c2) {
    float r = length(x.xz), a = r > 0.0001 ? atan(x.z, x.x) : 0.0;
    vec3 luz = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      vec3 c = k == 0 ? c1 : c2;
      float rc = length(c);
      if (rc < 0.02) continue;
      float atras = mod(a - atan(c.z, c.x), 6.2831853);
      luz += (k == 0 ? vec3(1.0, 0.62, 0.25) : vec3(0.35, 0.75, 1.0)) * 1.1 * exp(-0.55 * atras) * exp(-cuadrado((r - rc * (1.0 + 0.012 * atras)) / 0.011));
    }
    float onda = cos(2.0 * (a - uModo.w) - 8.0 * r);
    float cresta = smoothstep(0.55, 1.0, onda);
    return luz + uModo.z * 28.0 * vec3(0.30, 0.55, 0.85) * 0.22 * (cresta + 0.12) * smoothstep(0.45, 0.9, r) * exp(-0.55 * r);
  }
  vec3 fondo(vec3 d) {
    // Franja de estrellas y polvo inventada, para que se note cómo se dobla la luz.
    float franja = exp(-cuadrado((d.y * 0.86 + d.x * 0.42 - 0.02) / 0.30));
    float nube = fbm(d * 5.0 + 3.0), polvo = fbm(d * 8.0 + 21.0);
    vec3 luz = cielo(d) * 1.3 + cielo(d.zxy * 1.31) * franja;
    return luz + franja * (0.05 + 0.50 * nube * nube) * (1.0 - 0.75 * smoothstep(0.45, 0.65, polvo)) * mix(vec3(0.46, 0.40, 0.55), vec3(0.75, 0.58, 0.42), nube);
  }
  vec4 cuerpo(vec3 o, vec3 d, vec3 centro, float r, float brillo) {
    vec3 c = o - centro;
    float t = r > 0.0 ? esfera(c, d, r) : -1.0;
    if (t > 0.0) {
      vec3 n = (c + t * d) / r;
      float mu = max(0.0, -dot(n, d));
      return vec4(brillo * uTinteA * (0.35 + 0.65 * mu) * (0.6 + 0.8 * fbm(n * 4.0 + vec3(0.0, 0.2 * uTiempo, 9.0))), t);
    }
    return vec4(0.0, 0.0, 0.0, -1.0);
  }
  vec3 brilloDe(vec3 o, vec3 d, vec3 centro, float r, float nitidez) {
    vec3 c = o - centro;
    float b = dot(c, d);
    return r > 0.0 && b < 0.0 ? uTinteA * exp(-nitidez * max(0.0, length(c - b * d) - r)) : vec3(0.0);
  }

  void main() {
    vec3 o, d;
    rayo(o, d);
    vec3 c1 = vec3(uCuerpos.x, 0.0, uCuerpos.y), c2 = vec3(uCuerpos.z, 0.0, uCuerpos.w);
    float e = uRadios.z;
    float b = dot(o, d), cerca = max(0.0, dot(o, o) - b * b), rb = sqrt(cerca);
    vec3 luz;

    if (uModo.x > 0.5 && uModo.x < 1.5) {
      if (uLente < 0.5) {
        luz = 0.5 * cielo(d);
        float tp = abs(d.y) > 0.0005 ? -o.y / d.y : -1.0;
        vec3 plano = tp > 0.0 ? esquema(o + tp * d, c1, c2) * (1.0 - smoothstep(3.0, 6.0, length(o + tp * d))) : vec3(0.0);
        // Primero la más lejana, para que la cercana la tape.
        bool antes = dot(c1, o) < dot(c2, o);
        // Al juntarse, las dos bolas crecen hasta el horizonte común y terminan siendo la misma.
        float unidos = 1.0 - smoothstep(0.0, 1.1 * (uRadios.x + uRadios.y), length(c1 - c2));
        float r1 = uRadios.x + unidos * uRadios.y, r2 = uRadios.y > 0.0 ? uRadios.y + unidos * uRadios.x : 0.0;
        // El resplandor de la segunda se apaga al unirse, para no sumarlo dos veces.
        float corte = bola(o, d, antes ? c1 : c2, antes ? r1 : r2, luz, antes ? 1.0 : 1.0 - unidos);
        corte = min(corte, bola(o, d, antes ? c2 : c1, antes ? r2 : r1, luz, antes ? 1.0 - unidos : 1.0));
        if (tp < corte) luz += plano;
        gl_FragColor = vec4(salida(luz), 1.0);
        return;
      }
      vec3 v = d;
      float hondo = seguir(c1, c2, o, v);
      // Ondas en el espacio, exageradísimas: en la realidad no se verían.
      vec3 pc = o - b * d;
      float onda = uModo.z * sin(8.0 * rb - uModo.y) * exp(-0.7 * rb) * smoothstep(0.25, 0.7, rb);
      v = normalize(v + onda * pc / max(rb, 0.05));
      float aro = cuadrado(cuadrado(smoothstep(0.56, 0.67, hondo)));
      luz = hondo >= 1.0 ? vec3(0.0) : 2.6 * fondo(v) * (1.0 + 2.2 * onda) + aro * 0.22 * vec3(0.8, 0.85, 1.0);
      gl_FragColor = vec4(salida(luz), 1.0);
      return;
    }

    luz = cielo(d);
    float corte = 1.0e6;
    float nitidez = uModo.x < 0.5 ? 16.0 : 7.0;
    vec4 u = cuerpo(o, d, c1, uRadios.x, uForma.x), w = cuerpo(o, d, c2, uRadios.y, uForma.x);
    if (u.w > 0.0) { luz = u.rgb; corte = u.w; }
    if (w.w > 0.0 && w.w < corte) { luz = w.rgb; corte = w.w; }
    if (corte > 1.0e5) luz += uForma.y * (brilloDe(o, d, c1, uRadios.x, nitidez) + brilloDe(o, d, c2, uRadios.y, nitidez));

    if (e > 0.0) {
      float apaga = 1.0 - smoothstep(0.80, 1.0, e);
      float R = uForma.z * (0.10 + 1.0 - exp(-2.6 * e));
      luz += apaga * (5.0 * exp(-22.0 * e) + 0.9 * exp(-5.0 * e)) * exp(-3.0 * rb) * vec3(0.85, 0.92, 1.0);
      float medio = R * R - cerca;
      if (medio > 0.0 && uForma.w > 0.0) {
        float z = sqrt(medio), paso = 2.0 * z / 56.0;
        float t = -b - z + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
        vec3 nube = vec3(0.0);
        float pasa = 1.0;
        for (int i = 0; i < 56; i++) {
          vec3 x = (o + t * d) / R;
          float r = length(x);
          vec3 n = x / max(r, 0.001);
          float f = filamentos(x, 3.6, 3.0);
          float polar = smoothstep(0.45, 0.85, abs(n.y));
          float gas = (1.0 - smoothstep(0.72, 1.0, r + 0.25 * (ruido(n * 5.0 + 3.0) - 0.5))) * smoothstep(0.05, 0.6, r);
          // Polos: gas ligero y azul que se enfría pronto. Ecuador: gas denso y rojo que dura más.
          float vivo = mix(exp(-1.2 * e), exp(-5.0 * e), polar);
          vec3 color = mix(uTinteB, uTinteC, polar * uGas.x);
          float denso = gas * (0.10 + 2.2 * f);
          nube += pasa * paso / R * denso * vivo * color * 5.0;
          pasa *= exp(-uGas.y * denso * paso / R);
          t += paso;
        }
        luz = luz * mix(1.0, pasa, apaga) + apaga * uForma.w * nube;
      }
      if (uGas.z > 0.0) {
        float avance = min(1.0, 5.0 * e);
        luz += apaga * uGas.z * chorros(o, d, uGas.w, 0.1 + 2.1 * avance, 0.0) * vec3(0.75, 0.85, 1.0) * (0.35 + 1.6 * exp(-3.0 * e));
      }
    }
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

module.exports = { N_CHORRO, GLSL: { cuerpo: CUERPO, gas: GAS, binaria: BINARIA, fusion: FUSION } };
