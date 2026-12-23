'use strict';
// Sombreador de las estrellas. Recibe las constantes que comparte con la tabla de colores de estrella.js.
const AZAR = require('./azar.js');
module.exports = ({ REGIONES, LOG_T_MIN, RANGO_LOG_T, MUESTRAS, CONTRASTE_GRANULOS }) => `
    precision highp float;
    uniform vec2 uCentro;
    uniform float uRadio;
    uniform float uBorde;   // radios a los que se apaga toda la luz
    uniform float uLogTeff;
    uniform float uRangoLuz;
    uniform float uLuzCentro;
    uniform vec3 uColorCentro;
    uniform float uCeldas;
    uniform float uContraste;
    uniform vec2 uFase;
    // Intensidades: brillo, corona con haces y envoltura difusa.
    uniform vec3 uExterior;
    // Vista activa: x la enciende, y es la actividad magnética, z la frecuencia del moteado.
    uniform vec3 uActiva;
    uniform float uTiempo;
    uniform vec3 uTinte;
    uniform vec4 uRegion[${REGIONES.length}];
    uniform vec4 uArco[${REGIONES.length}];
    uniform mat3 uOrientacion;
    uniform sampler2D uPlanck;

    float coordenadaTabla(float logT) {
      float fraccion = clamp((logT - ${LOG_T_MIN}) / ${RANGO_LOG_T}, 0.0, 1.0);
      return (fraccion * ${MUESTRAS - 1}.0 + 0.5) / ${MUESTRAS}.0;
    }

    float muestraLuz(float indice) {
      vec2 bytes = texture2D(uPlanck, vec2((indice + 0.5) / ${MUESTRAS}.0, 0.75)).rg;
      return dot(bytes, vec2(256.0, 1.0)) * (uRangoLuz / 257.0);
    }

    float logLuz(float u) {
      float indice = u * ${MUESTRAS}.0 - 0.5;
      float base = floor(indice);
      // Se interpolan intensidades decodificadas, incluso al cambiar el byte alto.
      return mix(muestraLuz(base), muestraLuz(base + 1.0), fract(indice));
    }

    ${AZAR}

    float granulo(vec3 p) {
      vec3 celda = floor(p);
      vec3 local = fract(p);
      float primera = 4.0;
      float segunda = 4.0;
      float propia = 0.5;
      for (int z = -1; z <= 1; z++) {
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec3 vecina = vec3(float(x), float(y), float(z));
            vec3 semilla = azar(celda + vecina);
            vec3 deriva = (semilla.yzx - 0.5) * uFase.x + (semilla.zxy - 0.5) * uFase.y;
            // Desplazamiento casi completo: con menos, las celdas se alinean con la rejilla.
            vec3 d = vecina + 0.07 + 0.86 * semilla + 0.1 * deriva - local;
            float distancia = dot(d, d);
            segunda = min(segunda, max(primera, distancia));
            if (distancia < primera) {
              primera = distancia;
              propia = semilla.x;
            }
          }
        }
      }
      float margen = sqrt(segunda) - sqrt(primera);
      // Centro brillante con intensidad propia y borde oscuro difuso.
      return (1.2 + 0.8 * propia) * smoothstep(-0.12, 0.5, margen) - 1.0;
    }

    float ruido(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      vec2 e = vec2(0.0, 1.0);
      return mix(
        mix(mix(azar(i).x, azar(i + e.yxx).x, f.x), mix(azar(i + e.xyx).x, azar(i + e.yyx).x, f.x), f.y),
        mix(mix(azar(i + e.xxy).x, azar(i + e.yxy).x, f.x), mix(azar(i + e.xyy).x, azar(i + e.yyy).x, f.x), f.y),
        f.z);
    }

    // Luz fuera del disco. Nivel y forma son ilustrativos; el color es el de la estrella,
    // porque el brillo y la corona blanca son luz suya dispersada.
    float exterior(vec2 p, float r) {
      float d = max(0.0, r - 1.0);
      float luz = uExterior.x * (0.11 * exp(-11.0 * d) + 0.03 * exp(-3.2 * d));
      if (uExterior.y + uExterior.z > 0.0) {
        float haces = 0.0;
        float bruma = 0.0;
        // Tres puntos de la línea de visión: los haces cambian con volumen al girar.
        for (int k = -1; k <= 1; k++) {
          vec3 punto = vec3(p, float(k) * 0.6 * r);
          vec3 n = uOrientacion * (punto / max(length(punto), 0.00001));
          float peso = k == 0 ? 0.5 : 0.25;
          float ancho = smoothstep(0.38, 0.78, ruido(n * 2.6 + vec3(7.3, 31.1, 17.7)));
          haces += peso * ancho * (0.4 + 1.2 * ruido(n * 13.0 + vec3(41.7, 11.9, 5.3)));
          bruma += peso * ruido(n * 1.8 + vec3(23.1, 3.7, 47.9));
        }
        float q = max(r, 1.0);
        luz += uExterior.y * (0.10 * pow(q, -9.0) * (0.5 + haces) + 0.17 * pow(q, -3.5) * haces);
        luz += uExterior.z * 0.075 * pow(q, -4.5) * (0.5 + bruma);
      }
      return luz * (1.0 - smoothstep(0.66 * uBorde, 0.985 * uBorde, r));
    }

    vec3 srgb(vec3 rgb) {
      return mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055,
        step(vec3(0.0031308), rgb));
    }

    float fbm(vec3 q) {
      float suma = 0.0;
      float peso = 0.53;
      for (int i = 0; i < 4; i++) {
        suma += peso * ruido(q);
        q = q.yzx * 2.03 + vec3(11.3, 5.7, 23.9);
        peso *= 0.5;
      }
      return suma;
    }

    // De brasa oscura a blanco incandescente, pasando por el tinte de la estrella.
    vec3 paleta(float i) {
      vec3 c = i * mix(uTinte * uTinte, uTinte, smoothstep(0.1, 0.75, i));
      c = mix(c, i * mix(uTinte, vec3(1.0), 0.8), smoothstep(0.75, 1.9, i));
      return 1.0 - exp(-1.7 * c);
    }

    float cercania(vec3 n, float dureza) {
      float suma = 0.0;
      for (int i = 0; i < ${REGIONES.length}; i++) {
        suma += (0.55 + 0.6 * uRegion[i].w) * exp(-dureza * (1.0 - dot(n, uRegion[i].xyz)));
      }
      return suma * uActiva.y;
    }

    // Arcos de plasma: semielipses en 3D proyectadas. Devuelve lo que queda delante y detrás
    // de la superficie; lo de detrás solo se ve fuera del disco.
    vec2 arcos(vec2 p, float r) {
      vec2 suma = vec2(0.0);
      float superficie = sqrt(max(0.0, 1.0 - r * r));
      for (int i = 0; i < ${REGIONES.length}; i++) {
        if (uRegion[i].w < 0.004) continue;
        vec3 c = uRegion[i].xyz * uOrientacion;
        vec3 t = uArco[i].xyz * uOrientacion;
        float h = uArco[i].w;
        vec2 a = 1.15 * h * c.xy;
        vec2 b = 0.62 * h * t.xy;
        vec2 q = p - 0.985 * c.xy;
        float det = b.x * a.y - b.y * a.x;
        // De canto, el arco mide menos de un píxel y se vería como una línea punteada.
        float canto = smoothstep(0.10, 0.34, abs(det) / (0.713 * h * h));
        det = det < 0.0 ? min(det, -0.00002) : max(det, 0.00002);
        vec2 gx = vec2(a.y, -a.x) / det;
        vec2 gy = vec2(-b.y, b.x) / det;
        vec2 e = vec2(dot(q, gx), dot(q, gy));
        float rho = length(e);
        float z = c.z + h * (0.62 * e.x * t.z + 1.15 * e.y * c.z);
        if (e.y > -0.05 && rho < 1.6 && rho > 0.05) {
          float pendiente = max(length(e.x * gx + e.y * gy) / rho, 0.001);
          float ancho = 0.006 + 0.022 * h;
          float nudo = ruido(vec3(e * 3.2 + vec2(0.0, -0.5 * uTiempo), float(i) * 7.1));
          // El plasma se deshilacha hacia la cima: evita un anillo perfecto.
          float hebra = ruido(vec3(e * 9.0 + vec2(0.0, -1.1 * uTiempo), float(i) * 3.7));
          float ondas = (0.12 + 0.3 * clamp(e.y, 0.0, 1.0)) * (nudo - 0.5) + 0.09 * (hebra - 0.5);
          float brillo = 0.0;
          for (int k = 0; k < 4; k++) {
            float d = (rho - 1.0 + 0.15 * float(k) + ondas * (1.0 + 0.35 * float(k))) / pendiente / ancho;
            brillo += exp(-d * d) * (0.85 - 0.16 * float(k));
          }
          float aporte = canto * uRegion[i].w * brillo * smoothstep(0.15, 0.75, 0.6 * nudo + 0.4 * hebra) * 1.5 * smoothstep(-0.05, 0.12, e.y)
            * (1.0 - 0.45 * clamp(e.y, 0.0, 1.0));
          suma += z > superficie ? vec2(aporte, 0.0) : vec2(0.0, aporte);
        }
      }
      return suma * uActiva.y;
    }

    // Recreación dramatizada, inspirada en imágenes ultravioleta del Sol (SDO, 304 y 171 Å).
    vec4 activa(vec2 p, float r, float disco) {
      vec2 arco = uActiva.y > 0.0 ? arcos(p, r) : vec2(0.0);
      vec3 dentro = vec3(0.0);
      vec3 fuera = vec3(0.0);
      if (disco > 0.0) {
        float mu = sqrt(max(0.0, 1.0 - r * r));
        vec3 n = uOrientacion * vec3(p, mu);
        vec3 lento = vec3(0.0, 0.02, 0.013) * uTiempo;
        vec3 q = n * uActiva.z;
        vec3 giro = vec3(ruido(q * 0.45 + lento), ruido(q * 0.45 + 31.7 - lento), ruido(q * 0.45 + 67.1)) - 0.5;
        float moteado = fbm(q + 2.4 * giro + 2.0 * lento);
        float grande = ruido(n * 2.3 + vec3(5.1, 17.3, 9.7));
        float region = cercania(n, 38.0);
        float nucleo = cercania(n, 260.0);
        float i = 0.50 + (0.25 + 0.95 * uActiva.y) * (moteado - 0.47) + 0.22 * (grande - 0.5);
        // Red brillante: crestas finas, más intensas cerca de las regiones activas.
        float cresta = 1.0 - abs(2.0 * fbm(q * 0.8 + 3.0 * giro + 41.0) - 1.0);
        i += uActiva.y * smoothstep(0.80, 1.0, cresta) * (0.22 + 0.9 * region);
        // Filamentos oscuros y alargados.
        float f = abs(ruido(n * vec3(2.6, 4.4, 2.6) + 1.3 * giro + 83.0) - 0.5);
        i *= 1.0 - 0.45 * uActiva.y * (1.0 - smoothstep(0.0, 0.075, f)) * smoothstep(0.45, 0.65, grande) * (1.0 - min(1.0, region));
        i += region * (0.05 + 0.85 * moteado) + nucleo * (0.1 + 1.2 * moteado);
        // En ultravioleta el borde brilla: la línea de visión cruza más atmósfera.
        i += 0.5 * (1.0 - mu) * (1.0 - mu) * (1.0 - mu);
        dentro = srgb(paleta(max(0.04, i) + 0.9 * arco.x));
      }
      if (disco < 1.0) {
        float d = max(0.0, r - 1.0);
        float i = 1.1 * exterior(p, r) + 0.42 * exp(-34.0 * d);
        if (uActiva.y > 0.0) {
          vec3 n = uOrientacion * vec3(p / r, 0.0);
          float region = cercania(n, 22.0);
          float alto = 0.03 + 0.07 * ruido(n * 5.0 + 19.0) + 0.11 * region;
          float llama = fbm(n * 10.0 + vec3(13.0 * d - 0.28 * uTiempo));
          i += uActiva.y * smoothstep(0.36, 0.72, llama) * exp(-d / alto) * (0.55 + 0.5 * region);
        }
        i += 0.95 * (arco.x + arco.y) * (1.0 - smoothstep(uBorde - 0.62, 0.985 * uBorde, r));
        float trama = (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
        fuera = srgb(paleta(i));
        fuera = max(fuera + trama * step(0.004, fuera), 0.0);
      }
      vec3 luz = mix(fuera, dentro, disco);
      return vec4(luz, max(disco, max(luz.r, max(luz.g, luz.b))));
    }

    void main() {
      vec2 p = (gl_FragCoord.xy - uCentro) / uRadio;
      float r = length(p);
      if (r >= uBorde) {
        gl_FragColor = vec4(0.0);
        return;
      }

      float pixel = 1.0 / uRadio;
      float disco = 1.0 - smoothstep(1.0 - 0.6 * pixel, 1.0 + 0.6 * pixel, r);
      if (uActiva.x > 0.0) {
        gl_FragColor = activa(p, r, disco);
        return;
      }
      vec3 luz = vec3(0.0);
      float alfa = disco;
      // Erupciones menores: inventadas, rosadas como las protuberancias solares en un eclipse.
      vec2 arco = uExterior.x * uActiva.y > 0.0 ? arcos(p, r) : vec2(0.0);
      vec3 plasma = mix(uColorCentro, vec3(1.0, 0.22, 0.13), 0.7);
      if (disco < 1.0) {
        // Una trama de medio nivel evita escalones en los degradados tenues.
        float trama = (azar(vec3(gl_FragCoord.xy, 3.0)).x - 0.5) / 255.0;
        // La luz exterior no debe superar al borde del disco, muy oscuro en estrellas frías.
        float limbo = 0.912 * exp(logLuz(coordenadaTabla(uLogTeff + 0.25 * log(0.5))) - uLuzCentro) + 0.11;
        // Deslumbramiento pegado al borde, para que el disco no termine en un filo duro.
        float resplandor = exterior(p, r) + uExterior.x * (0.34 * exp(-22.0 * max(0.0, r - 1.0)) + 0.07 * exp(-5.0 * max(0.0, r - 1.0)))
          * (1.0 - smoothstep(0.66 * uBorde, 0.985 * uBorde, r));
        vec3 fuera = srgb(pow(uColorCentro, vec3(1.7)) * limbo * (1.0 - exp(-resplandor / limbo)) + plasma * (1.0 - exp(-1.3 * (arco.x + arco.y))));
        fuera = max(fuera + trama * step(0.004, fuera), 0.0) * (1.0 - disco);
        luz = fuera;
        // Alfa premultiplicado: la luz se suma al fondo casi sin taparlo.
        alfa += max(fuera.r, max(fuera.g, fuera.b));
      }

      if (disco > 0.0) {
        float mu = sqrt(max(0.0, 1.0 - r * r));
        float fluctuacion = 0.0;
        vec3 normal = vec3(p, mu);
        // Vista natural: celdas grandes de gas que sube caliente y baja frío por los bordes. Cada una
        // tiene su temperatura. El reparto es inventado; el color y el brillo salen de la temperatura.
        float gas = 0.0;
        if (uExterior.x * uContraste > 0.0) {
          vec3 q = uOrientacion * normal;
          vec3 deriva = vec3(0.0, 0.05, 0.035) * uTiempo;
          vec3 giro = vec3(ruido(q * 9.0 + deriva), ruido(q * 9.0 + 31.7 - deriva), ruido(q * 9.0 + 67.1 + deriva)) - 0.5;
          float grandes = granulo(q * 8.0 + 1.5 * giro + 37.4);
          float hebras = fbm(q * 21.0 + 2.2 * giro - 2.0 * deriva) - 0.5;
          float masas = ruido(q * 2.4 + 0.3 * deriva + 11.0) - 0.5;
          gas = (uContraste / ${CONTRASTE_GRANULOS}) * (0.040 * grandes + 0.17 * hebras + 0.05 * masas);
        }
        if (uContraste > 0.0 && mu > 0.12) {
          // Se inclina la rejilla para que sus ejes no coincidan con los polos ni con la vista.
          vec3 girada = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * (uOrientacion * normal);
          vec3 punto = girada * (0.5 * uCeldas) + vec3(16.17, 53.83, 91.19);
          fluctuacion = uContraste * smoothstep(0.12, 0.48, mu) * granulo(punto);
        }
        fluctuacion = clamp(fluctuacion + gas, -0.2, 0.16);
        // Atmósfera gris de Eddington: se consulta Planck con la temperatura local.
        float logT = uLogTeff + 0.25 * log(0.75 * (mu + 2.0 / 3.0)) + log(1.0 + fluctuacion);
        float u = coordenadaTabla(logT);
        float brillo = (uExterior.x > 0.0 ? 0.74 : 0.76) * exp(logLuz(u) - uLuzCentro);
        // Al natural se realza la diferencia de color entre zonas, también la del borde, más frío.
        float tono = uExterior.x > 0.0 ? coordenadaTabla(logT + 1.1 * log(1.0 + fluctuacion) - 0.10 * (1.0 - mu)) : u;
        vec3 color = texture2D(uPlanck, vec2(tono, 0.25)).rgb;
        // Lo más brillante deslumbra y tira a blanco; hacia el borde queda el color propio.
        if (uExterior.x > 0.0) color = mix(pow(color, vec3(1.45)), vec3(1.0), mix(0.8, 0.42, min(1.0, uContraste / ${CONTRASTE_GRANULOS})) * smoothstep(0.55, 1.25, brillo) * mu);
        // El resplandor también cae sobre el disco: más exposición y un borde menos recortado.
        brillo = brillo * (1.0 + 0.2 * uExterior.x) + uExterior.x * (0.11 * exp(-9.0 * max(0.0, 1.0 - r)) + 0.16 * exp(-30.0 * max(0.0, 1.0 - r)));
        // El hombro de exposición comprime solo los realces y conserva el tono.
        float exceso = max(brillo - 0.8, 0.0);
        brillo = min(brillo, 0.8) + 0.2 * exceso / (0.2 + exceso);
        luz += srgb(min(color * brillo + 0.12 * arco.x * plasma, 1.0)) * disco;
      }
      gl_FragColor = vec4(luz, alfa);
    }
  `;
