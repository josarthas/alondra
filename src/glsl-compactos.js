'use strict';
// Sombreadores de los cuerpos compactos y las supernovas. COMUN va delante de todos, también de los de glsl-escenas.js.
const AZAR = require('./azar.js');

// Gas en hebras: crestas de ruido a tres escalas. Lo usan la supernova y las escenas de gas.
const FILAMENTOS = `  float cresta(vec3 q) { return 1.0 - abs(2.0 * ruido(q) - 1.0); }
  float filamentos(vec3 x, float escala, float finura) {
    vec3 w = vec3(ruido(x * 2.3 + 3.0), ruido(x * 2.3 + 19.0), ruido(x * 2.3 + 41.0)) - 0.5;
    vec3 q = (x + 0.45 * w) * escala + 30.0;
    return pow(clamp(0.5 * cresta(q) + 0.32 * cresta(q.zxy * 2.1 + 7.0) + 0.22 * cresta(q.yzx * 4.6 + 3.0), 0.0, 1.0), finura);
  }
`;

const COMUN = `
  precision highp float;
  uniform vec3 uMarco;      // centro y lado de la escena, en píxeles
  uniform mat3 uCamara;
  uniform float uDistancia;
  uniform float uTiempo;
  uniform vec3 uTinteA;
  uniform vec3 uTinteB;

  ${AZAR}
  float ruido(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(azar(i).x, azar(i + e.yxx).x, f.x), mix(azar(i + e.xyx).x, azar(i + e.yyx).x, f.x), f.y),
      mix(mix(azar(i + e.xxy).x, azar(i + e.yxy).x, f.x), mix(azar(i + e.xyy).x, azar(i + e.yyy).x, f.x), f.y), f.z);
  }
  float fbm(vec3 q) {
    float s = 0.0, w = 0.53;
    for (int i = 0; i < 4; i++) { s += w * ruido(q); q = q.yzx * 2.03 + vec3(11.3, 5.7, 23.9); w *= 0.5; }
    return s;
  }
  // Gas que se aleja en la dirección n. Dos capas se relevan para que no se estire con el tiempo.
  float flujo(vec3 q, vec3 n, float avance) {
    float s = 0.0;
    for (int k = 0; k < 2; k++) {
      float f = fract(uTiempo / 7.0 + 0.5 * float(k));
      vec3 x = q - n * avance * f + 20.0 + 13.0 * float(k);
      s += (1.0 - abs(2.0 * f - 1.0)) * (0.6 * ruido(x) + 0.28 * ruido(x.yzx * 2.1 + 5.0) + 0.12 * ruido(x.zxy * 4.3 + 9.0));
    }
    return s;
  }
  // Dipolo: r = L sen²θ a lo largo de cada línea. Devuelve el brillo de las líneas en q.
  float dipolo(vec3 q, float r, float eje, float torsion) {
    float capa = log(r * r * r / max(eje * eje, 0.0001));
    float lat = q.y / r;
    float hilo = 0.5 + 0.5 * cos(9.0 * (atan(q.z, q.x) + torsion * lat));
    hilo *= hilo; hilo *= hilo; hilo *= hilo;
    float c1 = (capa - 0.75) / 0.10, c2 = (capa - 1.28) / 0.085, c3 = (capa - 1.75) / 0.07;
    float capas = exp(-c1 * c1) + 0.8 * exp(-c2 * c2) + 0.6 * exp(-c3 * c3);
    return (0.05 + hilo) * capas * (0.7 + 0.5 * sin(5.0 * lat - 2.5 * uTiempo));
  }
  // Estrellas de fondo inventadas, fijas en el cielo.
  vec3 cielo(vec3 d) {
    vec3 luz = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      float escala = k == 0 ? 17.0 : 34.0;
      vec3 q = d * escala + float(k) * 7.7;
      vec3 celda = floor(q);
      vec3 s = azar(celda + 3.0);
      vec3 centro = 0.25 + 0.5 * azar(celda + 71.0);
      float lejos = length(fract(q) - centro) / escala;
      float nitidez = exp(-lejos * lejos * 190000.0) + 0.10 * exp(-lejos * lejos * 60000.0);
      luz += step(0.80, s.x) * (0.3 + 2.2 * s.y * s.y * s.y) * nitidez * mix(vec3(1.0, 0.72, 0.5), vec3(0.65, 0.8, 1.0), s.z);
    }
    return luz;
  }
  // Cuánto cubre el pixel una esfera vista con inclinación mu, si su radio abarca esos radios por pixel.
  float cubre(float mu, float pixel) { return smoothstep(0.0, 1.0, mu / sqrt(2.5 * pixel)); }
  // Ancho de un pixel a la distancia del objeto, en unidades de la escena.
  float pixelEn(float lejos) { return lejos / (1.05 * uMarco.z); }
  vec3 salida(vec3 c) {
    c = 1.0 - exp(-c);
    // Evita pow(0.0, ...) en sombras negras (agujeros negros) en controladores que usan exp2(y * log2(x)).
    c = pow(max(c, 1.0e-10), vec3(1.0 / 2.2)) * step(1.0e-10, c);
    return c + (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
  }
`;

// Trayectorias de la luz en la métrica de Schwarzschild; unidad: radio del horizonte.
const AGUJERO = COMUN + `
  uniform vec4 uDisco;      // radio interior, exterior, brillo, opacidad
  uniform vec3 uFlujos;     // chorro, viento, resplandor
  uniform vec4 uCompanera;  // dirección y tamaño aparente
  uniform float uLente;     // 1: la luz se curva; 0: esquema con rayos rectos

  vec3 disco(vec3 q, float rq, float impacto, out float alfa) {
    float omega = sqrt(0.5 / (rq * rq * rq));
    float textura = 0.0;
    // Dos capas que se relevan: el giro diferencial no llega a enrollar la textura.
    for (int k = 0; k < 2; k++) {
      float f = fract(uTiempo / 14.0 + 0.5 * float(k));
      float b = omega * 14.0 * 1.6 * f;
      vec2 w = vec2(q.x * cos(b) - q.z * sin(b), q.x * sin(b) + q.z * cos(b)) / rq;
      vec3 n = vec3(1.7 * w, 1.1 * rq + 9.0 * float(k)) + 20.0;
      textura += (1.0 - abs(2.0 * f - 1.0)) * (0.7 * fbm(n) + 0.3 * ruido(n * vec3(1.5, 1.5, 4.5) + 5.0));
    }
    textura = smoothstep(0.22, 0.78, textura);
    // Corrimiento por la gravedad y por el movimiento: el lado que se acerca brilla más.
    float g = sqrt(max(0.02, 1.0 - 1.5 / rq)) / max(0.05, 1.0 + omega * impacto);
    float perfil = pow(uDisco.x / rq, 1.9) * smoothstep(uDisco.x * 0.98, uDisco.x * 1.22, rq);
    float borde = 1.0 - smoothstep(0.55 * uDisco.y, uDisco.y, rq);
    alfa = uDisco.w * borde * smoothstep(uDisco.x * 0.98, uDisco.x * 1.1, rq) * (0.35 + 0.65 * textura);
    float calor = clamp(g * pow(uDisco.x / rq, 0.6), 0.0, 1.3);
    vec3 color = mix(uTinteB, uTinteA, smoothstep(0.25, 1.05, calor));
    return 2.6 * uDisco.z * perfil * borde * (0.10 + 1.6 * textura * textura) * g * g * g * color * color;
  }

  vec3 trazar(vec3 d) {
    vec3 x = uCamara * vec3(0.0, 0.0, uDistancia);
    vec3 giro = cross(x, d);
    float h2 = dot(giro, giro);
    vec3 luz = vec3(0.0);
    float paso_luz = 1.0, hasta_borde = 1.0;
    bool dentro = false;
    for (int i = 0; i < 170; i++) {
      float r = length(x);
      if (r < 1.0) { dentro = true; break; }
      if (r > 1.15 * uDistancia && dot(x, d) > 0.0) break;
      if (paso_luz < 0.01) break;
      if (dot(x, d) < 0.0) hasta_borde = paso_luz;
      float paso = clamp(0.13 * (r - 0.75), 0.035, 0.75);
      float r2 = r * r;
      d -= uLente * paso * 1.5 * h2 * x / (r2 * r2 * r);
      vec3 y = x + paso * d;
      if (x.y * y.y < 0.0 && uDisco.z > 0.0) {
        vec3 q = mix(x, y, x.y / (x.y - y.y));
        float rq = length(q.xz);
        if (rq > uDisco.x * 0.98 && rq < uDisco.y) {
          float alfa;
          vec3 c = disco(q, rq, giro.y, alfa);
          luz += paso_luz * c;
          paso_luz *= 1.0 - alfa;
        }
      }
      float alto = abs(x.y);
      float eje = length(x.xz);
      if (uFlujos.x > 0.0 && alto > 1.0) {
        float ancho = 0.16 + 0.075 * alto;
        float nudos = 0.35 + 1.3 * smoothstep(0.3, 0.75, ruido(vec3(x.x * 0.9, 1.1 * alto - 2.4 * uTiempo, x.z * 0.9)));
        float acerca = x.y * uCamara[2].y > 0.0 ? 1.0 : 0.35;
        luz += paso_luz * paso * uFlujos.x * acerca * nudos * exp(-eje * eje / (ancho * ancho)) * smoothstep(1.0, 2.4, alto)
          / (1.0 + 0.1 * alto) * mix(uTinteA, vec3(0.45, 0.68, 1.0), 0.7);
      }
      if (uFlujos.y > 0.0 && alto > 0.4) {
        float cono = eje / (alto + 0.5);
        float banda = smoothstep(0.5, 1.0, cono) * (1.0 - smoothstep(1.6, 2.8, cono));
        if (banda > 0.0) {
          float nube = smoothstep(0.40, 0.75, flujo(0.6 * x, x / r, 2.2));
          luz += paso_luz * paso * uFlujos.y * nube * banda * exp(-0.22 * r) * 0.3 * mix(uTinteA, uTinteB, 0.6);
        }
      }
      luz += paso_luz * paso * uFlujos.z * exp(-1.6 * alto) * smoothstep(1.6, 3.2, r) / (1.0 + 0.06 * r2 * r) * 0.22 * mix(uTinteB, uTinteA, 0.5);
      x = y;
    }
    if (uLente < 0.5) {
      // Sin curvatura se marca el borde del horizonte, que de otro modo no se distinguiría.
      float lejos = sqrt(h2);
      luz += hasta_borde * vec3(0.55, 0.78, 1.0) * (dentro ? 0.8 * smoothstep(0.90, 0.99, lejos) : 0.35 * exp(-(lejos - 1.0) * 14.0));
    }
    if (!dentro) {
      vec3 n = normalize(d);
      luz += paso_luz * cielo(n);
      if (uCompanera.w > 0.0) {
        float lejos = acos(clamp(dot(n, uCompanera.xyz), -1.0, 1.0)) / uCompanera.w;
        float mu = sqrt(max(0.0, 1.0 - lejos * lejos));
        luz += paso_luz * uTinteA * ((1.0 - smoothstep(0.94, 1.0, lejos)) * (1.1 + 1.9 * mu) + 0.35 * exp(-2.2 * max(0.0, lejos - 1.0)));
      }
    }
    return luz;
  }
  vec3 direccion(vec2 q) { return uCamara * normalize(vec3(2.0 * (q - uMarco.xy) / uMarco.z, -2.1)); }

  void main() {
    vec3 d = direccion(gl_FragCoord.xy);
    vec3 luz = trazar(d);
    // Los rayos que casi orbitan el agujero forman un anillo más fino que un pixel. Ahí se promedian
    // cinco rayos, ya comprimidos, para que no salga punteado. 2.598: parámetro de impacto crítico.
    float b = length(cross(uCamara * vec3(0.0, 0.0, uDistancia), d));
    if (uLente > 0.5 && abs(b - 2.64) < 0.07 + 1.5 * pixelEn(uDistancia)) {
      vec3 suma = 1.0 - exp(-luz);
      for (int i = 0; i < 4; i++) {
        vec2 e = i == 0 ? vec2(0.375, 0.125) : i == 1 ? vec2(-0.125, 0.375) : i == 2 ? vec2(-0.375, -0.125) : vec2(0.125, -0.375);
        suma += 1.0 - exp(-trazar(direccion(gl_FragCoord.xy + e)));
      }
      luz = -log(max(1.0 - 0.2 * suma, 0.0001));
    }
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

// Estrella de neutrones; unidad: su radio. Volumen a lo largo de rayos rectos.
const NEUTRONES = COMUN + `
  uniform mat3 uMagnetico;  // del espacio al sistema del eje magnético
  uniform vec4 uRasgos;     // haces, líneas de campo, nebulosa, grietas
  uniform vec4 uLlamarada;  // dirección y fuerza
  uniform float uTorsion;

  void main() {
    vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
    vec3 d = uCamara * normalize(vec3(p, -2.1));
    vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
    float b = dot(o, d);
    float cerca = dot(o, o) - b * b;
    float fin = 2.0 * uDistancia;
    vec3 luz = vec3(0.0);
    vec3 fondo = vec3(0.0);
    if (cerca < 1.0) {
      fin = -b - sqrt(1.0 - cerca);
      vec3 n = o + fin * d;
      vec3 q = uMagnetico * n;
      float mu = max(0.0, -dot(n, d));
      float polo = exp(-9.0 * (1.0 - abs(q.y)));
      float grano = fbm(q * 5.0 + 3.0);
      float brillo = (0.5 + 0.55 * mu) * (0.7 + 0.6 * grano) + 2.6 * polo;
      fondo = brillo * mix(uTinteB, uTinteA, clamp(0.35 + 0.5 * grano + polo, 0.0, 1.0));
      if (uRasgos.w > 0.0) {
        float red = abs(fbm(q * 3.1 + 2.0 * ruido(q * 4.0)) - 0.5);
        float grieta = exp(-red * 42.0) + 0.5 * exp(-red * 13.0);
        fondo = fondo * 0.4 + uRasgos.w * grieta * (1.3 + 0.5 * sin(1.7 * uTiempo + 9.0 * grano)) * mix(uTinteA, vec3(1.0), 0.35);
      }
      fondo *= 2.2 * mix(vec3(1.0), uTinteA, 0.5);
      fondo += uLlamarada.w * 5.0 * exp(-14.0 * (1.0 - dot(q, uLlamarada.xyz))) * vec3(1.0, 0.9, 0.95);
      fondo = mix(0.6 * uTinteA, fondo, cubre(mu, pixelEn(uDistancia)));
    } else {
      fondo = cielo(d);
      float halo = sqrt(cerca) - 1.0;
      luz += uTinteA * (0.55 * exp(-5.0 * halo) + 0.07 * exp(-0.9 * halo)) * (1.0 + 1.5 * uLlamarada.w);
    }
    const float ALCANCE = 8.5;
    float medio = ALCANCE * ALCANCE - cerca;
    if (medio > 0.0) {
      float desde = max(0.0, -b - sqrt(medio));
      float hasta = min(fin, -b + sqrt(medio));
      float paso = max(0.0, hasta - desde) / 96.0;
      float t = desde + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
      for (int i = 0; i < 96; i++) {
        vec3 x = o + t * d;
        vec3 q = uMagnetico * x;
        float r = max(length(x), 1.0);
        float ext = 1.0 - smoothstep(0.6 * ALCANCE, ALCANCE, r);
        float eje = length(q.xz);
        if (uRasgos.x > 0.0) {
          float ancho = 0.10 + 0.13 * abs(q.y);
          luz += paso * ext * uRasgos.x * exp(-eje * eje / (ancho * ancho)) * step(0.5, abs(q.y)) * 1.1 / (1.0 + 0.28 * abs(q.y))
            * mix(uTinteA, vec3(0.8, 0.9, 1.0), 0.4);
        }
        if (uRasgos.y > 0.0 && eje > 0.001) {
          luz += paso * ext * uRasgos.y * dipolo(q, r, eje, uTorsion) * mix(uTinteB * uTinteB, uTinteA, 0.18) * (1.0 + 2.0 * uLlamarada.w);
        }
        if (uRasgos.z > 0.0) {
          // Viento alrededor del ecuador de giro y chorros en los polos.
          float ro = length(x.xz);
          float anillo = exp(-(ro - 5.3) * (ro - 5.3) / 1.1 - x.y * x.y / 0.28) + 0.5 * exp(-(ro - 3.1) * (ro - 3.1) / 0.12 - x.y * x.y / 0.09);
          float viento = 0.0;
          // 1e-5 en vez de 1e-3: acumulado en 96 pasos y tras gamma 1/2.2, 1e-3 superaría 1/255 en azul.
          if (uRasgos.z * ext * anillo > 1.0e-5) {
            float onda = flujo(1.2 * vec3(x.x, 1.6 * x.y, x.z), vec3(x.x, 0.0, x.z) / max(ro, 0.1), 2.4);
            viento = anillo * smoothstep(0.25, 0.75, onda) * 1.5;
          }
          float tubo = exp(-ro * ro / (0.05 + 0.012 * x.y * x.y)) * smoothstep(1.2, 2.5, abs(x.y));
          luz += paso * ext * uRasgos.z * (viento + 0.35 * tubo) * vec3(0.14, 0.36, 1.0);
        }
        if (uLlamarada.w > 0.0) {
          vec3 f = q - uLlamarada.xyz * (1.1 + 1.5 * (1.0 - uLlamarada.w));
          float nube = 0.4 + 1.2 * ruido(q * 2.6 - 2.0 * uTiempo);
          luz += paso * uLlamarada.w * 1.6 * nube * exp(-dot(f, f) / (0.25 + 1.5 * (1.0 - uLlamarada.w))) * vec3(1.0, 0.55, 0.85);
        }
        t += paso;
      }
    }
    gl_FragColor = vec4(salida(luz + fondo), 1.0);
  }
`;

// Enana blanca; unidad: su radio.
const ENANA = COMUN + `
  uniform mat3 uMagnetico;
  uniform vec4 uRasgos;     // líneas de campo, dos caras, rugosidad
  uniform vec4 uPlaneta;    // centro y radio
  uniform vec4 uCompanera;  // dirección y tamaño aparente

  void main() {
    vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
    vec3 d = uCamara * normalize(vec3(p, -2.1));
    vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
    float b = dot(o, d);
    float cerca = dot(o, o) - b * b;
    float fin = 2.0 * uDistancia;
    vec3 luz = vec3(0.0);
    vec3 fondo = vec3(0.0);
    vec3 vivo = uTinteA; // ya es luz lineal
    bool tapada = false, delante = false;
    if (uPlaneta.w > 0.0) {
      vec3 c = o - uPlaneta.xyz;
      float bp = dot(c, d);
      float h = bp * bp - dot(c, c) + uPlaneta.w * uPlaneta.w;
      if (h > 0.0 && bp < 0.0) {
        float tp = -bp - sqrt(h);
        if (tp < -b || cerca > 1.0) {
          tapada = true;
          delante = tp < -b;
          fin = tp;
          vec3 x = o + tp * d;
          vec3 n = (x - uPlaneta.xyz) / uPlaneta.w;
          // Si planeta_radios iguala la órbita (20), la superficie pasa por el origen.
          float dia = max(0.0, dot(n, -x / max(length(x), 0.0001)));
          float franjas = 0.75 + 0.35 * sin(17.0 * n.y + 2.2 * fbm(vec3(1.3 * n.x, 5.0 * n.y, 1.3 * n.z) + 4.0));
          fondo = uTinteB * franjas * (0.012 + 0.75 * dia);
        }
      }
    }
    if (!tapada) {
      if (cerca < 1.0) {
        fin = -b - sqrt(1.0 - cerca);
        vec3 q = uMagnetico * (o + fin * d);
        float mu = sqrt(1.0 - cerca);
        float grano = fbm(q * 3.4 + 3.0);
        float brillo = (0.38 + 0.62 * mu) * (1.0 + uRasgos.z * (grano - 0.5));
        vec3 tinte = vivo;
        if (uRasgos.x > 0.0) {
          brillo *= 0.75 + 0.5 * smoothstep(0.35, 0.65, fbm(q * 2.2 + 8.0));
          brillo += 1.1 * exp(-10.0 * (1.0 - abs(q.y)));
        }
        if (uRasgos.y > 0.0) {
          // Cara lisa (hidrógeno) y cara con celdas (helio); contraste inventado.
          float lado = smoothstep(-0.10, 0.10, q.x + 0.35 * (fbm(q * 2.7 + 2.0) - 0.5));
          float celdas = abs(2.0 * ruido(q * 7.5 + 1.5 * ruido(q * 5.0)) - 1.0);
          brillo *= mix(1.0 + 0.10 * sin(9.0 * q.y + 5.0 * grano), 0.34 + 0.95 * celdas, lado);
          tinte = mix(vivo, uTinteB, lado);
        }
        // Se expone para que el borde, más oscuro y con más color, se distinga del centro.
        fondo = brillo * (1.25 * tinte * tinte + 1.5 * mu * mu * mix(tinte, vec3(1.0), 0.6));
        fondo = mix(0.95 * vivo, fondo, cubre(mu, pixelEn(uDistancia)));
      } else {
        fondo = cielo(d);
        if (uCompanera.w > 0.0) {
          float lejos = acos(clamp(dot(d, uCompanera.xyz), -1.0, 1.0)) / uCompanera.w;
          fondo += uTinteB * (3.0 * (1.0 - smoothstep(0.85, 1.0, lejos)) + 1.3 * exp(-1.1 * max(0.0, lejos - 1.0)) + 0.25 / (1.0 + 0.12 * lejos * lejos));
        }
      }
    }
    if (cerca >= 1.0 && !delante) {
      float halo = sqrt(cerca) - 1.0;
      vec3 lado = normalize(o - b * d);
      float rayos = 0.65 + 0.7 * ruido(lado * 6.0 + vec3(0.0, 0.15 * uTiempo, 0.0));
      fondo += vivo * (0.95 * exp(-6.5 * halo) + 0.26 * rayos * exp(-1.9 * halo));
    }
    if (uRasgos.x > 0.0) {
      float medio = 36.0 - cerca;
      if (medio > 0.0) {
        float desde = max(0.0, -b - sqrt(medio));
        float paso = max(0.0, min(fin, -b + sqrt(medio)) - desde) / 80.0;
        float t = desde + paso * azar(vec3(gl_FragCoord.xy, 1.0)).x;
        for (int i = 0; i < 80; i++) {
          vec3 q = uMagnetico * (o + t * d);
          float r = max(length(q), 1.0);
          float eje = length(q.xz);
          if (eje > 0.001) luz += paso * (1.0 - smoothstep(3.2, 6.0, r)) * uRasgos.x * dipolo(q, r, eje, 0.0) * uTinteB;
          t += paso;
        }
      }
    }
    gl_FragColor = vec4(salida(luz + fondo), 1.0);
  }
`;

// Supernovas. Unidad: el radio de la onda de choque o, en los anillos, el del anillo central.
const SUPERNOVA = COMUN + `
  uniform vec3 uTinteC;
  uniform vec4 uModo;   // 0 resto, 1 anillos, 2 explosión; fase de la explosión; punto central
  uniform vec4 uForma;  // gas interior, borde, concentración del borde en dos lados, chorros
  uniform vec4 uGas;    // inicio de la capa, escala, finura de los filamentos, irregularidad
  const vec3 EJE = vec3(0.7071, 0.7071, 0.0);

${FILAMENTOS}
  vec3 resto(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
    vec3 luz = vec3(0.0);
    vec3 pc = o - b * d;
    float rb = sqrt(cerca);
    vec3 np = pc / max(rb, 0.001);
    float R = 1.0 + uGas.w * (0.16 * (ruido(np * 2.4 + 7.0) - 0.5) + 0.07 * (ruido(np * 8.0 + 3.0) - 0.5));
    if (rb < R) {
      // La onda de choque es una cáscara delgada: se integra exacta y por eso brilla en el borde.
      float z = sqrt(max(0.0, R * R - cerca));
      float largo = z - sqrt(max(0.0, 0.965 * R * R - cerca));
      for (int k = 0; k < 2; k++) {
        vec3 n = normalize(pc + (k == 0 ? -z : z) * d);
        float ej = abs(dot(n, EJE));
        float lados = mix(1.0, 0.05 + 1.5 * ej * ej * ej, uForma.z);
        float hebras = (0.25 + 1.5 * pow(cresta(n * vec3(7.0, 9.0, 8.0) + 1.6 * ruido(n * 5.0)), 3.0)) * (0.35 + 1.3 * smoothstep(0.3, 0.7, ruido(n * 2.7 + 5.0)));
        luz += uForma.y * largo * lados * mix(0.45, hebras, smoothstep(0.6, 0.97, rb / R)) * uTinteC;
      }
    }
    float alcance = uForma.w > 0.0 ? 1.5 : 1.0;
    float medio = alcance * alcance - cerca;
    if (medio <= 0.0) return luz;
    float mitad = sqrt(medio);
    float paso = 2.0 * mitad / 80.0;
    float t = -b - mitad + paso * azarInicial;
    for (int i = 0; i < 80; i++) {
      vec3 x = o + t * d;
      float r = length(x);
      vec3 n = x / max(r, 0.001);
      float s = r / R;
      float capa = smoothstep(uGas.x - 0.12, uGas.x + 0.10, s) * (1.0 - smoothstep(0.86, 0.97, s));
      if (capa > 0.001) {
        // El gas está a trozos; donde no hay, no se calculan los filamentos.
        float trozo = smoothstep(0.40, 0.72, 0.65 * ruido(x * 3.1 + 23.0) + 0.35 * ruido(x * 8.0 + 61.0));
        float f = trozo > 0.0 ? trozo * filamentos(x, uGas.y, uGas.z) : 0.0;
        float mezcla = smoothstep(0.30, 0.80, 0.5 * ruido(x * 2.6 + 11.0) + 0.5 * ruido(x * 11.0 + 3.0));
        float onda = 0.8 + 0.35 * sin(9.0 * r - 0.9 * uTiempo + 6.0 * mezcla);
        luz += paso * uForma.x * capa * (0.006 + f * 1.5) * onda * mix(uTinteA * uTinteA, uTinteB * uTinteB, mezcla);
      }
      if (uForma.w > 0.0 && r > 0.7) {
        float cono = smoothstep(0.90, 0.99, abs(dot(n, EJE)));
        luz += paso * uForma.w * cono * smoothstep(0.75, 1.0, r) * (1.0 - smoothstep(1.05, 1.5, r))
          * pow(cresta(n * 15.0 + 0.7 * ruido(x * 5.0)), 3.0) * (0.4 + ruido(x * 9.0)) * mix(uTinteB, uTinteC, 0.3);
      }
      t += paso;
    }
    return luz;
  }

  vec3 anillos(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
    vec3 luz = vec3(0.0);
    float medio = 7.3 - cerca;
    if (medio <= 0.0) return luz;
    float mitad = sqrt(medio);
    float paso = 2.0 * mitad / 100.0;
    float t = -b - mitad + paso * azarInicial;
    for (int i = 0; i < 100; i++) {
      vec3 x = o + t * d;
      float ro = length(x.xz);
      vec2 c = vec2(ro - 1.0, x.y);
      float central = exp(-dot(c, c) / 0.0042);
      if (central > 0.001) {
        float a = atan(x.z, x.x + 0.0001);
        float perla = 0.5 + 0.5 * cos(26.0 * a + 2.0 * sin(3.0 * a));
        float late = 0.75 + 0.5 * sin(1.1 * uTiempo + 5.0 * sin(7.0 * floor(26.0 * a / 6.2832 + 0.5)));
        luz += paso * central * (2.2 + 16.0 * perla * perla * perla * late) * uTinteA;
      }
      // Los anillos exteriores distan del centro unas 2.5 veces el radio del interior.
      vec2 e = vec2(ro - 1.85, abs(x.y) - 1.65);
      luz += paso * 1.7 * exp(-dot(e, e) / 0.0036) * (0.6 + 0.7 * ruido(x * 4.0)) * uTinteB;
      luz += paso * 0.16 * exp(-(ro - 1.15) * (ro - 1.15) / 0.06 - x.y * x.y / 0.05) * uTinteC;
      vec3 q = x / vec3(0.34, 0.52, 0.34);
      float r = length(q);
      if (r < 1.3) {
        float f = filamentos(x * 1.8, 4.0, 2.5);
        luz += paso * 7.0 * (1.0 - smoothstep(0.45, 1.25, r)) * (0.10 + f) * (0.3 + 0.9 * smoothstep(0.1, 0.8, r)) * mix(uTinteC, uTinteB, 0.45);
      }
      t += paso;
    }
    return luz;
  }

  vec3 explosion(vec3 o, vec3 d, float b, float cerca, float azarInicial) {
    vec3 luz = vec3(0.0);
    float rb = sqrt(cerca);
    float fase = uModo.y;
    float antes = 1.0 - smoothstep(0.135, 0.145, fase);
    if (antes > 0.0) {
      // La supergigante roja, justo antes de explotar.
      float R = 0.20 * (1.0 + 0.03 * sin(4.0 * uTiempo)) * (1.0 - 0.5 * smoothstep(0.115, 0.14, fase));
      float visible = antes * smoothstep(0.0, 0.05, fase);
      if (rb < R) {
        float z = sqrt(max(0.0, R * R - cerca));
        vec3 n = (o - (b + z) * d) / R;
        float mu = z / R;
        luz += visible * 2.6 * (0.3 + 0.7 * mu) * (0.45 + fbm(n * 2.6 + vec3(0.0, 0.1 * uTiempo, 5.0))) * vec3(1.0, 0.30, 0.07);
      } else luz += visible * vec3(1.0, 0.26, 0.06) * (0.6 * exp(-14.0 * (rb - R)) + 0.12 * exp(-4.0 * (rb - R)));
    }
    if (fase <= 0.135) return luz;
    float e = (fase - 0.135) / 0.865;
    float R = 0.12 + 1.25 * (1.0 - exp(-2.7 * e));
    float apaga = 1.0 - smoothstep(0.86, 1.0, e);
    float fuerza = apaga * (0.34 + 1.9 * exp(-5.5 * e));
    luz += apaga * (2.6 * exp(-26.0 * e) + 0.35 * exp(-3.0 * e)) * exp(-2.6 * rb) * vec3(0.8, 0.9, 1.0);
    luz += apaga * (4.0 * exp(-7.0 * e) + 0.25) * exp(-rb * rb / (0.012 + 0.03 * R * R)) * vec3(1.0, 0.92, 0.8);
    if (rb < R) {
      float z = sqrt(max(0.0, R * R - cerca));
      float largo = (z - sqrt(max(0.0, 0.97 * R * R - cerca))) / R;
      for (int k = 0; k < 2; k++) {
        vec3 n = normalize(o + (-b + (k == 0 ? -z : z)) * d);
        luz += fuerza * 0.55 * largo * (0.25 + cresta(n * 6.0 + ruido(n * 4.0))) * mix(vec3(0.45, 0.7, 1.0), vec3(0.5, 0.55, 1.0), e);
      }
      float paso = 2.0 * z / 72.0;
      float t = -b - z + paso * azarInicial;
      for (int i = 0; i < 72; i++) {
        // Expansión uniforme: el dibujo crece con R sin deformarse.
        vec3 x = (o + t * d) / R;
        float r = length(x);
        vec3 n = x / max(r, 0.001);
        float f = filamentos(x, 4.2, 5.0);
        float dedos = cresta(n * 8.0 + 4.0);
        float borde = 0.70 + 0.28 * dedos;
        float gas = (1.0 - smoothstep(borde - 0.18, borde, r)) * (0.05 + 0.95 * smoothstep(0.2, 0.75, r));
        float calor = clamp(1.25 - 0.75 * r - 0.95 * e + 0.5 * f, 0.0, 1.0);
        vec3 color = mix(uTinteB, uTinteA, smoothstep(0.1, 0.6, calor));
        color = mix(color, uTinteC, smoothstep(0.6, 1.0, calor));
        luz += paso / R * fuerza * 2.6 * gas * (0.03 + 2.6 * f) * color * color;
        t += paso;
      }
    }
    return luz;
  }

  void main() {
    vec2 p = 2.0 * (gl_FragCoord.xy - uMarco.xy) / uMarco.z;
    vec3 d = uCamara * normalize(vec3(p, -2.1));
    vec3 o = uCamara * vec3(0.0, 0.0, uDistancia);
    float b = dot(o, d);
    float cerca = max(0.0, dot(o, o) - b * b);
    float inicio = azar(vec3(gl_FragCoord.xy, 1.0)).x;
    vec3 luz = cielo(d);
    if (uModo.x < 0.5) luz += resto(o, d, b, cerca, inicio);
    else if (uModo.x < 1.5) luz += anillos(o, d, b, cerca, inicio);
    else luz += explosion(o, d, b, cerca, inicio);
    luz += uModo.z * (1.6 * exp(-cerca * 9000.0) + 0.25 * exp(-cerca * 700.0)) * vec3(0.85, 0.93, 1.0);
    gl_FragColor = vec4(salida(luz), 1.0);
  }
`;

module.exports = { COMUN, FILAMENTOS, AGUJERO, NEUTRONES, ENANA, SUPERNOVA };
