# Fixtures de física de Alondra

Hay dos archivos: `fisica.json`, con las funciones de estrellas y parejas, y `simulacion.json`, con las simulaciones.

Los casos de `fisica.json` están calculados de forma independiente en Python (`scripts/fixtures.py`) a partir de las definiciones físicas del contrato. Sirven para validar la implementación actual en JavaScript y una futura implementación en Godot.

## Formato de `fisica.json`

```json
{
  "version": 1,
  "descripcion": "…",
  "casos": [
    {
      "id": "identificador_unico",
      "funcion": "nombreFuncion",
      "entrada": ["argumentos posicionales"],
      "esperado": "valor, null, arreglo u objeto (completo o parcial)",
      "tolerancia": { "relativa": 1e-12, "absoluta": 1e-12 },
      "clase": "analitico | numerico",
      "nota": "descripción breve del caso"
    }
  ]
}
```

- Cuando `esperado` es un objeto con claves, se compara de manera parcial (solo se verifican sus claves; útil para `roche`, que en JS también devuelve la función `omega`).
- Cuando `esperado` es un objeto vacío `{}`, se espera un resultado sin claves derivadas (como en `derivar` con datos insuficientes).
- Tolerancia numérica: `abs(actual - esperado) <= absoluta + relativa * abs(esperado)`.

## Funciones, unidades y constantes

| Función | Módulo fuente | Entrada / Salida y unidades |
|---|---|---|
| `completar(datos)` | `src/fisica.js` | `teff_k` (K), `logg_cgs` ($\log_{10} g$ en $\mathrm{cm/s^2}$), `radio_rsol` ($R_\odot$), `luminosidad_lsol` ($L_\odot$), `masa_msol` ($M_\odot$). |
| `granulos(completo)` | `src/fisica.js` | Conteo adimensional de gránulos convectivos (`0` si faltan datos válidos). |
| `atmosfera(completo)` | `src/fisica.js` | `'ninguna'` ($T_\text{eff} > 8100\ \mathrm{K}$), `'envoltura'` ($\log g < 3.5$ y $T_\text{eff} < 4600\ \mathrm{K}$), `'corona'` o `null`. |
| `colorTemperatura(T)` | `src/fisica.js` | `T` en K; devuelve `[R, G, B]` en sRGB lineal normalizado a pico `1` (`[0, 0, 0]` si `T <= 0`). |
| `derivar(datos, tipo)` | `src/fisica.js` | `periodo_s` (s), `periodo_derivada` (s/s), `frecuencia_hz` (Hz), `frecuencia_derivada` (Hz/s), `campo_g` (G), `edad_anios` (años julianos), `frenado_erg_s` y `pico_erg_s` (erg/s), `pico_lsol` ($L_\odot$), `paralaje_mas` y `diametro_mas` (mas), `distancia_pc` y `radio_pc` (pc), `radio_arcmin` (arcmin), `velocidad_kms` (km/s), `expansion_pct` (%/año), `radio_km` y `horizonte_km` (km), `gravedad_tierras` ($g_\oplus$), `separacion_rsol` ($R_\odot$). |
| `giro(periodo)` | `src/fisica.js` | `periodo` en s; devuelve `{ segundos, factor }` o `null` si `periodo <= 0`. |
| `separacion(masa_total, dias)` | `src/fisica.js` | `masa_total` en $M_\odot$, `dias` en días; salida en $R_\odot$. |
| `roche(m1, m2)` | `src/fisica.js` | Masas positivas; devuelve `m1`, `m2`, `l1`, `potencial1`, `potencial2` adimensionales (masa total `1`, separación `1`). |
| `lobulo(m1, m2)` | `src/fisica.js` | Radio efectivo del lóbulo de Roche de la componente 2 (Eggleton 1983), en unidades de la separación. |
| `periodoOrbital(masa_total, radios)` | `src/fisica.js` | `masa_total` en $M_\odot$, `radios` en $R_\odot$; salida en días. |
| `orbita(datos)` | `src/fisica.js` | `masa_msol` y `masa2_msol` ($M_\odot$), `periodo_orbital_d` (días) o `separacion_rsol` ($R_\odot$), y si se conocen `radio_rsol` y `radio2_rsol`. Devuelve separación, periodo, lóbulos ($R_\odot$), velocidades (km/s) y `llenado`, o `null`. |
| `superficie(m1, m2, radio)` | `src/fisica.js` | Potencial adimensional en la superficie de la componente 2; `radio` en separaciones. |
| `achatamiento(masa, radio, velocidad)` | `src/fisica.js` | $M_\odot$, $R_\odot$ y km/s; razón entre el radio ecuatorial y el polar, `1.5` como máximo. |
| `acercamiento(m1, m2)` | `src/fisica.js` | Distancia mínima del gas a la componente 1, en separaciones. |
| `contacto(m1, m2, radio, radio2)` | `src/fisica.js` | Radios en separaciones; cuánto se funden, de `0` a `1`. |

Constantes del contrato:

- Estelares: `T_SOL = 5772` K, `LOGG_SOL = 4.438`, `GRANULOS_SOL = 1000`.
- Planck / CIE 1931 (ajuste de Wyman, Sloan y Shirley 2013, $\lambda \in [360, 830]$ nm paso 5 nm): $c_2 = 1.438776877 \times 10^7\ \mathrm{nm\cdot K}$ y matriz estándar CIE XYZ → sRGB lineal (D65).
- Compactos y órbitas: `RS_SOL_KM = 2.95325`, `UA_KM = 149597870.7`, `RADIO_SOL_KM = 695700`, `215.032` $R_\odot/\mathrm{UA}$ en `separacion`, `ANIO_S = 31557600` (365.25 días), `PC_KM = 3.0856776e13`, `206264806` mas/rad, `LUZ_SOL_ERG = 3.828e33`, `GRAVEDAD_SOL = 27.94`, `INERCIA = 1e45` $\mathrm{g\cdot cm^2}$, coeficiente dipolar `3.2e19`, `PERIODO_MIN = 1.2` s (tope rápido `2.4` s, tope lento `24` s para `periodo > 60` s).

## `simulacion.json`

Tiene `constantes` y `casos`: órbitas de Kepler, problemas de tres cuerpos, precesión relativista, halos de Hernquist, fricción dinámica, marea y esfera de Plummer. Cada caso lleva `nombre`, `entrada`, `esperado`, `tolerancia` por magnitud y `metodo`, que dice cómo se calculó. La unidad va en el nombre de cada campo. Lo genera `scripts/fixtures_simulacion.py` y lo usa `pruebas/simulacion.test.js`.

## Regenerar y comprobar

```text
python scripts/fixtures.py
python scripts/fixtures.py --comprobar
python scripts/fixtures_simulacion.py
python scripts/fixtures_simulacion.py --comprobar
node pruebas/fixtures.test.js
node pruebas/simulacion.test.js
```

## Uso desde GDScript (Godot)

- Lee `fisica.json` con `FileAccess.get_file_as_string(...)` y decodifícalo con `JSON.parse_string(texto)`.
- `JSON.parse_string` devuelve `float` de 64 bits para cualquier número JSON (incluidos valores sin punto decimal como `1` o `5772`). Evita convertir a `int` antes de comparar y ten en cuenta que, si pasas colores a `Color` o vectores 3D de Godot (32 bits), las componentes pasan a precisión simple (`~1e-6`).
- Los identificadores (`id`, `funcion`, `clase` y eventuales `source_id`) llegan como `String`; consérvalos siempre como `String`.
- Al comparar un `Dictionary` esperado: si está vacío (`esperado.is_empty()`), exige `actual.is_empty()`; en caso contrario, recorre únicamente las claves de `esperado` y aplica `abs(actual - esperado) <= tolerancia["absoluta"] + tolerancia["relativa"] * abs(esperado)`.
