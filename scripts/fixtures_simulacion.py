"""Genera referencias de gravedad a partir de sus ecuaciones, sin copiar el código de JavaScript."""

import argparse
import json
import sys
from decimal import Decimal as D, localcontext
from itertools import combinations
from pathlib import Path


SALIDA = Path(__file__).resolve().parents[1] / "fixtures" / "simulacion.json"
PI = D("3.1415926535897932384626433832795028841971693993751058209749445923078164")
CONSTANTES = {
    "gm_sol_km3_s2": D("1.32712440018e11"),
    "ua_km": D("149597870.7"),
    "pc_km": D("30856776000000"),
    "c_km_s": D("299792.458"),
    "dia_s": D(86400),
    "anio_juliano_s": D(31557600),
    "ma_s": D(31557600000000),
    "r_sol_km": D(695700),
    "m_tierra_msol": D("3.0034896e-6"),
}
GM = CONSTANTES["gm_sol_km3_s2"]
UA = CONSTANTES["ua_km"]
PC = CONSTANTES["pc_km"]
C = CONSTANTES["c_km_s"]
DIA = CONSTANTES["dia_s"]
ANIO = CONSTANTES["anio_juliano_s"]
MA = CONSTANTES["ma_s"]
R_SOL = CONSTANTES["r_sol_km"]
M_TIERRA = CONSTANTES["m_tierra_msol"]
REFINAMIENTOS = ((36, D("2e-17")), (52, D("2e-21")))


def constantes():
    kpc = 1000 * PC
    return {
        **CONSTANTES,
        "g_km3_por_msol_s2": GM,
        "g_ua_km2_por_msol_s2": GM / UA,
        "g_pc_km2_por_msol_s2": GM / PC,
        "g_kpc_km2_por_msol_s2": GM / kpc,
        "g_kpc3_por_msol_ma2": GM * MA**2 / kpc**3,
        "g_adimensional_ocho_y_pitagorico": 1,
    }


def seno_coseno(angulo):
    seno, coseno = angulo, D(1)
    termino_seno, termino_coseno = seno, coseno
    cuadrado_negativo = -angulo**2
    for n in range(1, 100):
        termino_seno *= cuadrado_negativo / ((2 * n) * (2 * n + 1))
        termino_coseno *= cuadrado_negativo / ((2 * n - 1) * (2 * n))
        siguiente = seno + termino_seno, coseno + termino_coseno
        if siguiente == (seno, coseno):
            return siguiente
        seno, coseno = siguiente
    raise ArithmeticError("La serie trigonométrica no convergió.")


def reducir_grados(grados):
    reducidos = (D(grados) + 180) % 360
    return reducidos + 180 if reducidos < 0 else reducidos - 180


def seno_coseno_grados(grados):
    reducidos = reducir_grados(grados)
    cuadrante, resto = divmod(reducidos, 90)
    if resto == 0:
        seno, coseno = ((0, 1), (1, 0), (0, -1), (-1, 0))[int(cuadrante) % 4]
        return D(seno), D(coseno)
    return seno_coseno(reducidos * PI / 180)


def biseccion(funcion, inferior, superior, umbral):
    if not funcion(inferior) <= 0 <= funcion(superior):
        raise ArithmeticError("La raíz no quedó acotada.")
    while superior - inferior > umbral:
        medio = (inferior + superior) / 2
        if funcion(medio) > 0:
            superior = medio
        else:
            inferior = medio
    return (inferior + superior) / 2


def cuadratura(funcion, a, b, umbral):
    """Romberg con subdivisión diádica y extrapolación en potencias de h²."""
    ancho = b - a
    anterior = [ancho * (funcion(a) + funcion(b)) / 2]
    for nivel in range(1, 17):
        paneles = 2**nivel
        paso = ancho / paneles
        fila = [anterior[0] / 2 + paso * sum(
            funcion(a + i * paso) for i in range(1, paneles, 2)
        )]
        for orden, valor in enumerate(anterior, 1):
            fila.append(fila[-1] + (fila[-1] - valor) / (4**orden - 1))
        if abs(fila[-1] - anterior[-1]) <= umbral:
            return fila[-1]
        anterior = fila
    raise ArithmeticError("La cuadratura de Romberg no convergió.")


def punto_medio(derivada, tiempo, estado, paso, subpasos, pendiente):
    h = paso / subpasos
    previo = estado
    actual = tuple(y + h * dy for y, dy in zip(estado, pendiente))
    for i in range(1, subpasos):
        previo, actual = actual, tuple(
            y + 2 * h * dy for y, dy in zip(previo, derivada(tiempo + i * h, actual))
        )
    return tuple((y + z + h * dy) / 2 for y, z, dy in zip(
        actual, previo, derivada(tiempo + paso, actual)
    ))


def extrapolar_paso(derivada, tiempo, estado, paso, pendiente):
    anterior = []
    for subpasos in (2, 4, 6, 8, 10, 12):
        fila = [punto_medio(derivada, tiempo, estado, paso, subpasos, pendiente)]
        for orden, estimado in enumerate(anterior, 1):
            divisor = (D(subpasos) / (subpasos - 2 * orden))**2 - 1
            fila.append(tuple(y + (y - z) / divisor for y, z in zip(fila[-1], estimado)))
        anterior = fila
    error = max(abs(y - z) / max(1, abs(x), abs(y)) for x, y, z in zip(
        estado, fila[-1], fila[-2]
    ))
    return fila[-1], error


def integrar(derivada, estado, inicio, fin, umbral):
    """Punto medio modificado extrapolado a orden 12, con paso adaptativo."""
    sentido = 1 if inicio <= fin else -1
    paso = abs(fin - inicio) / 16
    exponente = D(1) / 11
    tiempo = inicio
    pendiente = derivada(tiempo, estado)
    for _ in range(50000):
        if tiempo == fin:
            return estado
        objetivo = min(fin, tiempo + paso) if sentido > 0 else max(fin, tiempo - paso)
        if objetivo == tiempo:
            raise ArithmeticError("El paso quedó por debajo de la resolución temporal.")
        candidato, error = extrapolar_paso(derivada, tiempo, estado, objetivo - tiempo, pendiente)
        if error <= umbral:
            tiempo, estado = objetivo, candidato
            pendiente = derivada(tiempo, estado)
        factor = D("2.5") if not error else D("0.85") * (umbral / error)**exponente
        paso *= min(D("2.5"), max(D("0.2"), factor))
    raise ArithmeticError("La integración superó el límite de pasos.")


def kepler(entrada, umbral):
    a, e = entrada["a_ua"], entrada["e"]
    media_grados = reducir_grados(entrada["anomalia_media_grados"])
    if media_grados in (0, -180):
        s, c = seno_coseno_grados(media_grados)
    else:
        media = media_grados * PI / 180
        exc = biseccion(lambda x: x - e * seno_coseno(x)[0] - media, -PI, PI, umbral)
        s, c = seno_coseno(exc)
    semimenor_relativo = (1 - e**2).sqrt()
    mu = GM * sum(entrada["masas_msol"])
    velocidad = (mu / (a * UA)).sqrt() / (1 - e * c)
    si, ci = seno_coseno_grados(entrada["i_grados"])
    sn, cn = seno_coseno_grados(entrada["nodo_grados"])
    sa, ca = seno_coseno_grados(entrada["argumento_periastro_grados"])
    # Las columnas son los ejes perifocales rotados Rz(nodo) Rx(i) Rz(argumento).
    rotacion = ((cn * ca - sn * sa * ci, -cn * sa - sn * ca * ci),
                (sn * ca + cn * sa * ci, -sn * sa + cn * ca * ci),
                (sa * si, ca * si))
    return {
        "posicion_ua": [a * (p * (c - e) + q * semimenor_relativo * s) for p, q in rotacion],
        "velocidad_km_s": [velocidad * (-p * s + q * semimenor_relativo * c) for p, q in rotacion],
    }


def varios_cuerpos(entrada, umbral):
    masas = entrada["masas"]
    g = entrada["g"]
    posiciones = entrada["posiciones"]
    pares = tuple(combinations(range(len(masas)), 2))
    componentes = 2 * len(masas)
    inicial = tuple(D(valor) for grupo in (posiciones, entrada["velocidades"])
                    for vector in grupo for valor in vector)

    def derivada(_tiempo, estado):
        aceleraciones = [D(0)] * componentes
        for i, j in pares:
            dx, dy = (estado[2 * j + k] - estado[2 * i + k] for k in range(2))
            distancia2 = dx**2 + dy**2
            factor = g / (distancia2 * distancia2.sqrt())
            for k, componente in enumerate((dx * factor, dy * factor)):
                aceleraciones[2 * i + k] += masas[j] * componente
                aceleraciones[2 * j + k] -= masas[i] * componente
        return estado[componentes:] + tuple(aceleraciones)

    def energia(estado):
        cinetica = sum(masa * (vx**2 + vy**2) / 2 for masa, vx, vy in zip(
            masas, estado[componentes::2], estado[componentes + 1::2]
        ))
        potencial = -sum(g * masas[i] * masas[j] / sum(
            (estado[2 * i + k] - estado[2 * j + k])**2 for k in range(2)
        ).sqrt() for i, j in pares)
        return cinetica + potencial

    final = integrar(derivada, inicial, D(0), D(entrada["tiempo"]), umbral)
    return {
        "posiciones": [final[i:i + 2] for i in range(0, componentes, 2)],
        "velocidades": [final[i:i + 2] for i in range(componentes, len(final), 2)],
        "energia_inicial": energia(inicial),
        "energia_final": energia(final),
    }


def precesion(entrada, umbral):
    a_ua = entrada.get("a_ua")
    if a_ua is None:
        a_ua = entrada["a_segundos_arco"] * PI / 648000 * entrada["distancia_kpc"] * 1000 * PC / UA
    a = a_ua * UA
    e = entrada["e"]
    mu = GM * entrada["masa_total_msol"]
    nu = entrada["nu"]
    epsilon = mu / (a * C**2)
    primer_orden = 6 * PI * epsilon / (1 - e**2)

    def derivada(_angulo, estado):
        # r en a, u y w en sqrt(GM/a), tiempo en sqrt(a³/GM).
        # u = dr/dt, w = r dφ/dt. Se usa φ como variable independiente.
        r, u, w, _tiempo = estado
        factor = epsilon / r**2
        radial = -1 / r**2 + factor * (
            (4 + 2 * nu) / r - (1 + 3 * nu) * (u**2 + w**2)
            + (D("1.5") * nu + 4 - 2 * nu) * u**2
        )
        tangencial = factor * (4 - 2 * nu) * u * w
        dt_dangulo = r / w
        return (dt_dangulo * u, dt_dangulo * (w**2 / r + radial),
                dt_dangulo * (tangencial - u * w / r), dt_dangulo)

    inicial = (1 - e, D(0), ((1 + e) / (1 - e)).sqrt(), D(0))
    # El siguiente periastro está cerca de 2π. Se resuelve u = 0 con Newton
    # reintegrando cada corrección angular y comprobando que sea un mínimo.
    vuelta = 2 * PI
    exceso_angular = D(0)
    final = integrar(derivada, inicial, D(0), vuelta, umbral)
    for _ in range(12):
        pendiente = derivada(vuelta + exceso_angular, final)[1]
        if pendiente <= 0:
            raise ArithmeticError("El cruce 1PN no corresponde a un periastro.")
        correccion = -final[1] / pendiente
        if abs(correccion) <= umbral:
            break
        final = integrar(derivada, final, exceso_angular, exceso_angular + correccion, umbral)
        exceso_angular += correccion
    else:
        raise ArithmeticError("El periastro 1PN no convergió.")

    if entrada["objeto"] == "Mercurio":
        escala_tiempo = (a**3 / mu).sqrt()
        por_siglo = 648000 / PI * 100 * ANIO / escala_tiempo
        return {
            "primer_orden_segundos_arco_siglo": primer_orden * por_siglo / vuelta,
            "integrado_1pn_segundos_arco_siglo": exceso_angular * por_siglo / final[3],
        }
    return {"a_ua": a_ua, "primer_orden_minutos_arco_orbita": primer_orden * 10800 / PI,
            "integrado_1pn_minutos_arco_orbita": exceso_angular * 10800 / PI}


def propiedades_hernquist(r, masa, a, umbral):
    x = r / a
    mu = masa * GM / (1000 * PC)
    densidad = masa / (2 * PI * a**3 * x * (1 + x)**3)
    # Jeans, con dispersión nula al infinito. u = 1/(1 + r'/a).
    integral = cuadratura(lambda u: u**4 / (1 - u), D(0), 1 / (1 + x), umbral)
    dispersion = (mu / a * x * (1 + x)**3 * integral).sqrt()
    return {
        "masa_interior_msol": masa * (r / (r + a))**2,
        "velocidad_circular_km_s": (mu * r).sqrt() / (r + a),
        "velocidad_escape_km_s": (2 * mu / (r + a)).sqrt(),
        "densidad_msol_kpc3": densidad,
        "dispersion_radial_km_s": dispersion,
    }


def hernquist(entrada, umbral):
    return propiedades_hernquist(entrada["r_kpc"], entrada["masa_msol"], entrada["a_kpc"], umbral)


def escala_hernquist(entrada, _umbral):
    r = entrada["r_kpc"]
    mu = entrada["masa_msol"] * GM / (1000 * PC)
    return {"a_kpc": (mu * r).sqrt() / entrada["velocidad_circular_km_s"] - r}


def centros_ligados(entrada, umbral):
    factor = MA / (1000 * PC)
    mu = GM / (1000 * PC) * factor**2 * sum(entrada["masas_msol"])
    a = sum(entrada["escalas_kpc"])
    r = entrada["separacion_kpc"]
    vr = entrada["velocidad_radial_km_s"] * factor
    vt = entrada["velocidad_tangencial_km_s"] * factor
    energia = (vr**2 + vt**2) / 2 - mu / (r + a)
    h2 = (r * vt)**2
    peri = biseccion(lambda x: (2 * energia + 2 * mu / (x + a)) * x**2 - h2,
                     D(0), r, umbral)
    # r' = peri + (r - peri)s². Se factoriza v_r² para quitar la raíz singular.
    def integrando(s):
        rp = peri + (r - peri) * s**2
        cociente = h2 * (rp + peri) / (rp * peri)**2 - 2 * mu / ((rp + a) * (peri + a))
        return 1 / cociente.sqrt()

    tiempo = 2 * (r - peri).sqrt() * cuadratura(integrando, D(0), D(1), umbral)
    return {"primer_pericentro_kpc": peri, "tiempo_primer_pericentro_ma": tiempo}


def centros_parabolicos(entrada, umbral):
    factor = MA / (1000 * PC)
    mu = GM / (1000 * PC) * factor**2 * sum(entrada["masas_msol"])
    a = sum(entrada["escalas_kpc"])
    peri = entrada["pericentro_kpc"]
    rapidez = (2 * mu / (peri + a)).sqrt()
    h2 = (peri * rapidez)**2

    def derivada(_tiempo, estado):
        r, vr = estado
        return vr, h2 / r**3 - mu / (r + a)**2

    r, _ = integrar(derivada, (peri, D(0)), D(0), D(entrada["tiempo_despues_ma"]), umbral)
    return {"rapidez_pericentro_km_s": rapidez / factor, "separacion_kpc": r}


def friccion(entrada, umbral):
    halo = propiedades_hernquist(entrada["r_kpc"], entrada["masa_halo_msol"], entrada["a_kpc"], umbral)
    rapidez = entrada["rapidez_km_s"]
    x = rapidez / (D(2).sqrt() * halo["dispersion_radial_km_s"])
    # El corchete de Chandrasekhar es 4/√π por la integral de t² exp(-t²).
    integral = cuadratura(lambda t: t**2 * (-t**2).exp(), D(0), x, umbral)
    corchete = 4 * integral / PI.sqrt()
    g = GM / (1000 * PC)
    a_km2_s2_kpc = 4 * PI * g**2 * entrada["masa_secundaria_msol"] * halo["densidad_msol_kpc3"]
    a_km2_s2_kpc *= entrada["ln_lambda"] * corchete / rapidez**2
    return {"magnitud_aceleracion_kpc_ma2": a_km2_s2_kpc * (MA / (1000 * PC))**2}


def marea(entrada, _umbral):
    masa_agujero = D(10)**entrada["log10_masa_agujero_msol"]
    radio = entrada["radio_estrella_rsol"] * R_SOL
    radio_marea = radio * (masa_agujero / entrada["masa_estrella_msol"])**(D(1) / 3)
    mu = GM * masa_agujero
    dispersion = mu * radio / radio_marea**2
    semieje = mu / (2 * dispersion)
    return {"radio_marea_rsol": radio_marea / R_SOL, "dispersion_energia_km2_s2": dispersion,
            "periodo_mas_ligado_dias": 2 * PI * (semieje**3 / mu).sqrt() / DIA,
            "horizonte_rsol": 2 * mu / (C**2 * R_SOL)}


def plummer(entrada, _umbral):
    masa = D(entrada["masa_msol"])
    a = entrada["radio_plummer_pc"]
    g = GM / PC
    potencial = -3 * PI * g * masa**2 / (32 * a)
    energia = potencial / 2
    cruce = g * masa**2 * masa.sqrt() / ((-2 * energia) * (-2 * energia).sqrt())
    return {"radio_media_masa_pc": a / (D(2)**(D(2) / 3) - 1).sqrt(),
            "velocidad_rms_km_s": (-potencial / masa).sqrt(),
            "energia_potencial_msol_km2_s2": potencial, "energia_total_msol_km2_s2": energia,
            "tiempo_cruce_ma": cruce * PC / MA}


def hojas(valor):
    if isinstance(valor, (list, tuple)):
        for elemento in valor:
            yield from hojas(elemento)
    else:
        yield valor


def caso(nombre, entrada, solucion, tolerancias, descripcion):
    resultados = []
    for precision, umbral in REFINAMIENTOS:
        with localcontext(prec=precision):
            resultados.append(solucion(entrada, umbral))
    grueso, fino = resultados
    tolerancia = dict(zip(fino, map(D, tolerancias), strict=True))
    diferencias = {}
    for campo, valor in fino.items():
        diferencia = max(abs(x - y) + abs(y - D.from_float(float(y)))
                         for x, y in zip(hojas(grueso[campo]), hojas(valor), strict=True))
        if diferencia > tolerancia[campo] / 100:
            raise ArithmeticError(f"{nombre}.{campo}: {diferencia:.3E} supera 1 % de la tolerancia.")
        diferencias[campo] = diferencia
    return {"nombre": nombre, "entrada": entrada, "esperado": fino, "tolerancia": tolerancia,
            "metodo": {"descripcion": descripcion,
                       "refinamiento": "36 → 52 cifras decimales; umbral numérico 2e-17 → 2e-21 "
                                       "cuando hay integración, cuadratura o búsqueda de raíces.",
                       "criterio": "Tolerancia absoluta en las unidades de salida, por componente. "
                                   "Se reporta el máximo de |grueso − fino| más el redondeo a binario64 "
                                   "para cada componente, como estimación de convergencia.",
                       "diferencia_absoluta_maxima": diferencias}}


def construir_casos():
    for indice, elementos in enumerate((
        ("1", "0", 0, 0, 0, "0", (1, M_TIERRA)),
        ("1.4", "0.0167", 23, 47, 111, "123.4", (1, M_TIERRA)),
        ("0.6", "0.41", 90, 120, 0, "180", (D("0.8"), D("0.2"))),
        ("8.2", "0.73", 117, 205, 36, "254.5", (D("2.1"), D("0.4"))),
        ("27", "0.93", 180, 0, 0, "720", (D("1.2"), D("0.0001"))),
        ("44", "0.9761", 162, 278, 304, "359.88", (D("1.3"), D("0.007"))),
    ), 1):
        a, e, i, nodo, argumento, media, masas = elementos
        yield caso(f"kepler_{indice}", {"a_ua": D(a), "e": D(e), "i_grados": i, "nodo_grados": nodo,
                                       "argumento_periastro_grados": argumento,
                                       "anomalia_media_grados": D(media), "masas_msol": masas},
                   kepler, ("1e-10", "1e-9"),
                   "Elementos elípticos de prueba. Bisección de E − e sen(E) = M y rotación "
                   "perifocal activa Rz(nodo) Rx(i) Rz(argumento). Estado del segundo cuerpo "
                   "respecto del primero, con μ = G(m₁ + m₂), x hacia el nodo de referencia y z al polo.")

    x, y = D("0.97000436"), D("0.24308753")
    vx, vy = D("0.93240737"), D("0.86473146")
    mitad_opuesta = (-vx / 2, -vy / 2)
    periodo = D("6.32591398")
    ocho = {"g": 1, "masas": [1, 1, 1], "posiciones": [(-x, y), (x, -y), (0, 0)],
            "velocidades": [mitad_opuesta, mitad_opuesta, (vx, vy)], "periodo_nominal": periodo}
    metodo_n = "Gravedad newtoniana por pares, con punto medio modificado extrapolado a orden 12 y paso adaptativo."
    for nombre, divisor in (("ocho_t_tercio", 3), ("ocho_t", 1)):
        yield caso(nombre, {**ocho, "tiempo": periodo / divisor}, varios_cuerpos,
                   ("1e-9", "1e-9", "1e-10", "1e-10"),
                   metodo_n + " Unidades adimensionales. Se usan condiciones iniciales redondeadas a ocho decimales.")
    # Los encuentros cercanos amplifican el redondeo: cambiar el último bit en binario64 mueve el estado hasta 5e-8
    # y la energía hasta 1.2e-8.
    yield caso("tres_cuerpos_pitagorico", {"g": 1, "masas": [3, 4, 5],
               "posiciones": [(1, 3), (-2, -1), (1, -1)], "velocidades": [(0, 0)] * 3, "tiempo": 10},
               varios_cuerpos, ("1e-7", "1e-7", "1e-10", "5e-8"),
               metodo_n + " Unidades adimensionales. E = energía cinética más potencial de los tres pares.")

    metodo_1pn = ("Primer orden: 6πGM/[a(1 − e²)c²]. Integración adaptativa de orden 12 de la "
                  "aceleración 1PN armónica en componentes polares, usando el ángulo como variable independiente. "
                  "Se parte de un periastro osculador newtoniano y se busca el siguiente mínimo radial. "
                  "Se supone masa de prueba (ν = 0). ")
    yield caso("precesion_mercurio", {"objeto": "Mercurio", "a_ua": D("0.38709927"),
               "e": D("0.20563593"), "masa_total_msol": 1, "nu": D(0)}, precesion,
               ("1e-7", "1e-7"), metodo_1pn + "Se usan 100 años julianos y el periodo radial de cada modelo.")
    yield caso("precesion_s2", {"objeto": "S2", "a_segundos_arco": D("0.1255"), "distancia_kpc": D("8.32"),
               "e": D("0.8839"), "masa_total_msol": 4280000, "nu": D(0)}, precesion,
               ("1e-8", "1e-8", "1e-8"), metodo_1pn + "El semieje se obtiene por la aproximación de ángulo pequeño.")

    halo = {"masa_msol": 1500000000000, "a_kpc": D(20)}
    for r in (2, 8, 20, 60, 200):
        yield caso(f"hernquist_r{r}", {**halo, "r_kpc": D(r)}, hernquist,
                   ("1e-2", "1e-8", "1e-8", "1e-4", "1e-8"),
                   "Perfil y potencial esférico de Hernquist. Dispersión radial isótropa mediante "
                   "cuadratura de Romberg de la integral de Jeans hasta infinito, con presión nula en el límite.")
    yield caso("hernquist_escala", {"masa_msol": halo["masa_msol"], "r_kpc": D("6.6"),
               "velocidad_circular_km_s": D(239)}, escala_hernquist, ("1e-9",),
               "Despeje de a en v_c² = GMr/(r + a)².")

    yield caso("centros_primer_pericentro", {"masas_msol": [halo["masa_msol"]] * 2,
               "escalas_kpc": [halo["a_kpc"]] * 2, "separacion_kpc": D(770),
               "velocidad_radial_km_s": D("-109.3"), "velocidad_tangencial_km_s": D(17)},
               centros_ligados, ("1e-8", "1e-7"),
               "Estado relativo sin fricción. Potencial −G(m₁ + m₂)/(r + a₁ + a₂). "
               "Energía y momento angular conservados. Primer punto de retorno por bisección "
               "y tiempo por cuadratura de Romberg de dr/|v_r|, con sustitución cuadrática en el extremo.")
    yield caso("centros_parabolicos", {"masas_msol": [330000000000] * 2, "escalas_kpc": [10, 10],
               "pericentro_kpc": D("14.8"), "tiempo_despues_ma": 300}, centros_parabolicos, ("1e-8", "1e-8"),
               "Estado relativo sin fricción. Energía específica cero para el potencial suavizado. "
               "Rapidez tangencial en el periastro y propagación radial adaptativa de orden 12.")

    for r, v in ((2, 5), (8, 100), (20, 250), (60, 450)):
        yield caso(f"friccion_r{r}_v{v}", {"masa_halo_msol": halo["masa_msol"], "a_kpc": halo["a_kpc"],
                   "r_kpc": D(r), "rapidez_km_s": D(v), "masa_secundaria_msol": 150000000000, "ln_lambda": 2},
                   friccion, ("1e-11",), "Combinaciones de prueba. Magnitud de Chandrasekhar con σ de Jeans local. "
                   "Se integra el corchete como (4/√π)∫₀ˣ t² exp(−t²) dt. La dirección es opuesta a la velocidad.")

    yield caso("marea", {"log10_masa_agujero_msol": D("6.20"), "masa_estrella_msol": D("0.64"),
               "radio_estrella_rsol": D("0.70")}, marea, ("1e-8", "1e-6", "1e-8", "1e-9"),
               "Radio de marea R(M/m)^(1/3) y dispersión específica Δε = GMR/rₜ². "
               "Periodo kepleriano del gas con energía específica −Δε. Horizonte de Schwarzschild (giro nulo).")
    yield caso("plummer", {"masa_msol": 870, "radio_plummer_pc": 2}, plummer,
               ("1e-9", "1e-9", "1e-7", "1e-7", "1e-8"),
               "Esfera de Plummer en equilibrio virial. Inversión de M(<r) = M/2, U = −3πGM²/(32a), "
               "v_rms = √(−U/M) y energía total E = U/2 en la definición del tiempo de cruce.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--comprobar", action="store_true", help="Valida el JSON sin escribirlo.")
    args = parser.parse_args()
    with localcontext(prec=REFINAMIENTOS[-1][0]):
        casos = list(construir_casos())
        datos = {"constantes": constantes(), "casos": casos}
        razon = max(diferencia / referencia["tolerancia"][campo] for referencia in casos
                    for campo, diferencia in referencia["metodo"]["diferencia_absoluta_maxima"].items())
    contenido = (json.dumps(datos, indent=2, ensure_ascii=False, allow_nan=False, default=float) + "\n").encode("utf-8")
    if args.comprobar:
        try:
            coincide = SALIDA.read_bytes() == contenido
        except FileNotFoundError:
            coincide = False
        if not coincide:
            print("fixtures/simulacion.json falta o difiere del resultado calculado.", file=sys.stderr)
            return 1
        accion = "Verificado"
    else:
        SALIDA.write_bytes(contenido)
        accion = "Generado"
    print(f"{accion} fixtures/simulacion.json: {len(casos)} casos; "
          f"máxima diferencia / tolerancia = {razon:.3E}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
