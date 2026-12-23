"""Generador independiente de casos de prueba (fixtures) para la física de Alondra.

  python scripts/fixtures.py             genera fixtures/fisica.json
  python scripts/fixtures.py --comprobar verifica sin escribir; falla si difiere

Usa solo la biblioteca estándar de Python 3.10+ y calcula cada magnitud a partir
de su definición física, sin consultar ni ejecutar la implementación en JavaScript.
"""

from __future__ import annotations

import argparse
import json
import math
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "fixtures" / "fisica.json"

# Constantes físicas y de representación que forman parte del contrato de Alondra.
T_SOL = 5772.0
LOGG_SOL = 4.438
GRANULOS_SOL = 1000.0
C2_NM_K = 1.438776877e7  # hc / k_B en nm * K

RS_SOL_KM = 2.95325      # 2 G M_sol / c^2 en km
C_KMS = 299792.458
UA_KM = 149597870.7
RADIO_SOL_KM = 695700.0
UA_EN_RSOL = 215.032     # UA_KM / RADIO_SOL_KM redondeado en escenas.js
ANIO_JULIANO_D = 365.25
ANIO_S = 31557600.0      # 365.25 * 86400 s
PC_KM = 3.0856776e13
MAS_POR_RAD = 206264806.0
LUZ_SOL_ERG = 3.828e33
GRAVEDAD_SOL_TIERRAS = 27.94
INERCIA_NS = 1e45        # g * cm^2
COEF_DIPOLO_G = 3.2e19   # B = 3.2e19 * sqrt(P * P_punto) en G
PERIODO_GIRO_MIN_S = 1.2
PERIODO_GIRO_MAX_S = 60.0
GIRO_RAPIDO_S = 2.4
GIRO_LENTO_S = 24.0


def _es_numero(valor: object) -> bool:
    return isinstance(valor, (int, float)) and not isinstance(valor, bool) and math.isfinite(valor)


def _positivo(valor: object) -> bool:
    return _es_numero(valor) and valor > 0


def _limpiar_cero(valor: object) -> object:
    if isinstance(valor, float):
        return 0.0 if valor == 0.0 else valor
    if isinstance(valor, list):
        return [_limpiar_cero(x) for x in valor]
    if isinstance(valor, dict):
        return {k: _limpiar_cero(v) for k, v in valor.items()}
    return valor


# --- Funciones físicas de src/estrella.js ---

def completar(datos: dict | None) -> dict:
    """Completa parámetros estelares (teff_k, logg_cgs, radio_rsol) con Stefan-Boltzmann y gravedad."""
    origen = datos if isinstance(datos, dict) else {}
    teff_k = float(origen["teff_k"]) if _positivo(origen.get("teff_k")) else None
    logg_cgs = float(origen["logg_cgs"]) if _es_numero(origen.get("logg_cgs")) else None
    radio_rsol = float(origen["radio_rsol"]) if _positivo(origen.get("radio_rsol")) else None

    faltan: list[str] = []
    derivados: list[str] = []

    if radio_rsol is None and teff_k is not None and _positivo(origen.get("luminosidad_lsol")):
        lum = float(origen["luminosidad_lsol"])
        # L / L_sol = (R / R_sol)^2 * (T_eff / T_sol)^4
        radio = math.sqrt(lum) * (T_SOL / teff_k) ** 2
        if _positivo(radio):
            radio_rsol = radio
            derivados.append("radio_rsol")

    if logg_cgs is None and radio_rsol is not None and _positivo(origen.get("masa_msol")):
        masa = float(origen["masa_msol"])
        # g / g_sol = (M / M_sol) / (R / R_sol)^2
        logg_cgs = LOGG_SOL + math.log10(masa) - 2.0 * math.log10(radio_rsol)
        derivados.append("logg_cgs")

    if teff_k is None:
        faltan.append("teff_k")
    if logg_cgs is None:
        faltan.append("logg_cgs")
    if radio_rsol is None:
        faltan.append("radio_rsol")

    return {
        "ok": len(faltan) == 0,
        "faltan": faltan,
        "derivados": derivados,
        "teff_k": teff_k,
        "logg_cgs": logg_cgs,
        "radio_rsol": radio_rsol,
    }


def granulos(completo: dict | None) -> float:
    """Cantidad característica de gránulos convectivos en la superficie estelar."""
    if not isinstance(completo, dict):
        return 0.0
    teff = completo.get("teff_k")
    logg = completo.get("logg_cgs")
    radio = completo.get("radio_rsol")
    if not (_positivo(teff) and _positivo(radio) and _es_numero(logg)):
        return 0.0
    # La altura de escala H ~ T / g; el conteo escala como R / H relativo al Sol.
    return GRANULOS_SOL * (T_SOL / float(teff)) * (10.0 ** (float(logg) - LOGG_SOL)) * float(radio)


def atmosfera(completo: dict | None) -> str | None:
    """Clasifica la atmósfera exterior: 'ninguna', 'envoltura' o 'corona'."""
    if not isinstance(completo, dict) or not completo.get("ok"):
        return None
    teff = float(completo["teff_k"])
    logg = float(completo["logg_cgs"])
    if teff > 8100.0:
        return "ninguna"
    if logg < 3.5 and teff < 4600.0:
        return "envoltura"
    return "corona"


def _gauss_asimetrica(lam: float, centro: float, izquierda: float, derecha: float) -> float:
    escala = izquierda if lam < centro else derecha
    d = (lam - centro) * escala
    return math.exp(-0.5 * d * d)


def color_temperatura(temperatura: object) -> list[float]:
    """Color sRGB lineal normalizado de un cuerpo negro por la ley de Planck y CIE 1931 (Wyman et al. 2013)."""
    if not _positivo(temperatura):
        return [0.0, 0.0, 0.0]
    temp = float(temperatura)

    # Extremo rojo (830 nm) usado para escalar la ley de Planck y evitar subdesbordamiento.
    lam_rojo = 830.0
    exp_rojo = C2_NM_K / lam_rojo
    a_rojo = exp_rojo / temp
    log_base = -a_rojo if a_rojo > 50.0 else -math.log(math.expm1(a_rojo))

    x_sum = 0.0
    y_sum = 0.0
    z_sum = 0.0

    for lam_int in range(360, 835, 5):
        lam = float(lam_int)
        # Ajuste analítico por tramos CIE 1931 2° de Wyman, Sloan y Shirley (2013).
        x_bar = (
            0.362 * _gauss_asimetrica(lam, 442.0, 0.0624, 0.0374)
            + 1.056 * _gauss_asimetrica(lam, 599.8, 0.0264, 0.0323)
            - 0.065 * _gauss_asimetrica(lam, 501.1, 0.0490, 0.0382)
        )
        y_fit = (
            0.821 * _gauss_asimetrica(lam, 568.8, 0.0213, 0.0247)
            + 0.286 * _gauss_asimetrica(lam, 530.9, 0.0613, 0.0322)
        )
        y_bar = min(y_fit, x_bar / 2.75) if lam > 680.0 else y_fit
        z_bar = (
            1.217 * _gauss_asimetrica(lam, 437.0, 0.0845, 0.0278)
            + 0.681 * _gauss_asimetrica(lam, 459.0, 0.0385, 0.0725)
        )

        trapecio = 0.5 if lam_int in (360, 830) else 1.0
        espectro_base = trapecio * (560.0 / lam) ** 5

        a = (C2_NM_K / lam) / temp
        if a_rojo > 50.0:
            planck_rel = math.exp(-(a - a_rojo))
        elif a > 50.0:
            planck_rel = math.exp(-a - log_base)
        else:
            planck_rel = math.expm1(a_rojo) / math.expm1(a)

        peso = espectro_base * planck_rel
        x_sum += x_bar * peso
        y_sum += y_bar * peso
        z_sum += z_bar * peso

    # Matriz CIE XYZ -> sRGB lineal (D65, IEC 61966-2-1), recortando fuera de gama.
    rgb = [
        max(0.0, 3.2406 * x_sum - 1.5372 * y_sum - 0.4986 * z_sum),
        max(0.0, -0.9689 * x_sum + 1.8758 * y_sum + 0.0415 * z_sum),
        max(0.0, 0.0557 * x_sum - 0.2040 * y_sum + 1.0570 * z_sum),
    ]
    pico = max(rgb)
    return [c / pico for c in rgb]


# --- Funciones físicas de src/escenas.js ---

def separacion(masa_total: float, dias: float) -> float:
    """Separación orbital media en radios solares por la tercera ley de Kepler."""
    factor = float(masa_total) * (float(dias) / ANIO_JULIANO_D) ** 2
    return UA_EN_RSOL * (factor ** (1.0 / 3.0))


def periodo_orbital(masa_total: float, separacion_rsol: float) -> float:
    """Periodo en días a partir de la tercera ley de Kepler."""
    separacion_ua = separacion_rsol / UA_EN_RSOL
    return ANIO_JULIANO_D * math.sqrt(separacion_ua ** 3 / masa_total)


def _fuerza_roche(x: float, mu1: float, mu2: float) -> float:
    dx1 = x + mu2
    dx2 = x - mu1
    return -mu1 * math.copysign(1.0, dx1) / (dx1 * dx1) - mu2 * math.copysign(1.0, dx2) / (dx2 * dx2) + x


def _dfuerza_roche(x: float, mu1: float, mu2: float) -> float:
    return 2.0 * mu1 / (abs(x + mu2) ** 3) + 2.0 * mu2 / (abs(x - mu1) ** 3) + 1.0


def _newton_acotado(a: float, b: float, mu1: float, mu2: float) -> float:
    """Resuelve fuerza_roche(x) = 0 en (a, b) con Newton-Raphson protegido por bisección."""
    fa = _fuerza_roche(a, mu1, mu2)
    fb = _fuerza_roche(b, mu1, mu2)
    if fa * fb > 0.0:
        raise ValueError(f"El intervalo [{a}, {b}] no encierra una raíz ({fa}, {fb})")
    x = 0.5 * (a + b)
    for _ in range(100):
        fx = _fuerza_roche(x, mu1, mu2)
        if abs(fx) <= 1e-15 or abs(b - a) <= 1e-15 * (1.0 + abs(x)):
            return x
        if fa * fx <= 0.0:
            b, fb = x, fx
        else:
            a, fa = x, fx
        dfx = _dfuerza_roche(x, mu1, mu2)
        candidato = x - fx / dfx if dfx > 0.0 else 0.5 * (a + b)
        if not (a < candidato < b) or not math.isfinite(candidato):
            x = 0.5 * (a + b)
        else:
            x = candidato
    return 0.5 * (a + b)


def roche(masa1: float, masa2: float) -> dict[str, float]:
    """Puntos críticos L1 y L2 y potenciales del problema restringido circular de tres cuerpos."""
    total = float(masa1) + float(masa2)
    mu1 = float(masa1) / total
    mu2 = 1.0 - mu1

    def omega(x: float, z: float = 0.0) -> float:
        return mu1 / math.hypot(x + mu2, z) + mu2 / math.hypot(x - mu1, z) + 0.5 * (x * x + z * z)

    l1 = _newton_acotado(-mu2 + 1e-7, mu1 - 1e-7, mu1, mu2)
    exterior = (
        _newton_acotado(mu1 + 1e-7, 3.0, mu1, mu2)
        if mu2 <= mu1
        else _newton_acotado(-3.0, -mu2 - 1e-7, mu1, mu2)
    )
    return {
        "m1": mu1,
        "m2": mu2,
        "l1": l1,
        "potencial1": omega(l1),
        "potencial2": omega(exterior),
    }


# --- Funciones físicas de src/aspectos.js ---

def lobulo(m1: float, m2: float) -> float:
    """Radio efectivo del lóbulo de Roche de la componente 2 (fórmula de Eggleton 1983)."""
    q_cbrt = (float(m2) / float(m1)) ** (1.0 / 3.0)
    q_23 = q_cbrt * q_cbrt
    return 0.49 * q_23 / (0.6 * q_23 + math.log(1.0 + q_cbrt))


def orbita(datos: dict | None) -> dict[str, float] | None:
    """Geometría y velocidades de una binaria circular, con llenados si hay radios."""
    if not isinstance(datos, dict) or not (_positivo(datos.get("masa_msol")) and _positivo(datos.get("masa2_msol"))):
        return None
    masa1 = float(datos["masa_msol"])
    masa2 = float(datos["masa2_msol"])
    total = masa1 + masa2
    if _positivo(datos.get("periodo_orbital_d")):
        periodo = float(datos["periodo_orbital_d"])
        distancia = separacion(total, periodo)
    elif _positivo(datos.get("separacion_rsol")):
        distancia = float(datos["separacion_rsol"])
        periodo = periodo_orbital(total, distancia)
    else:
        return None

    velocidad_relativa = math.tau * distancia * RADIO_SOL_KM / (periodo * 86400.0)
    resultado = {
        "separacion_rsol": distancia,
        "periodo_orbital_d": periodo,
        "lobulo_rsol": distancia * lobulo(masa2, masa1),
        "lobulo2_rsol": distancia * lobulo(masa1, masa2),
        "orbital_kms": velocidad_relativa * (masa2 / total),
        "orbital2_kms": velocidad_relativa * (masa1 / total),
    }
    for radio, limite, llenado in (
        ("radio_rsol", "lobulo_rsol", "llenado"),
        ("radio2_rsol", "lobulo2_rsol", "llenado2"),
    ):
        if _positivo(datos.get(radio)):
            resultado[llenado] = float(datos[radio]) / resultado[limite]
    return resultado


class _SuperficieRoche:
    """Integra el volumen radial alrededor de la estrella 2."""

    def __init__(self, masa1: float, masa2: float, resolucion: int):
        critica = roche(masa1, masa2)
        self.m1 = critica["m1"]
        self.m2 = critica["m2"]
        self.distancia_l1 = self.m1 - critica["l1"]
        self.omega_l1 = critica["potencial1"]

        # Cuadratura de punto medio en u = cos(theta) con eje polar x y en phi.
        # Las simetrías en y y z reducen phi al primer cuadrante.
        n_phi = resolucion // 2
        senos_cuadrados = [math.sin((j + 0.5) * math.pi / (2 * n_phi)) ** 2 for j in range(n_phi)]
        self.direcciones = []
        for i in range(resolucion):
            u = -1.0 + (i + 0.5) * 2.0 / resolucion
            for seno2 in senos_cuadrados:
                self.direcciones.append((2.0 * u, 1.0 - (1.0 - u * u) * seno2))
        self.radio_lobulo = self._radio_cubico(self.omega_l1) ** (1.0 / 3.0)

    def _radio_cubico(self, omega: float) -> float:
        """Devuelve 3 V / (4 pi), el promedio angular de la distancia radial al cubo."""
        m1, m2 = self.m1, self.m2
        suma = 0.0
        # El potencial a radio fijo es máximo hacia la estrella 1. Hasta L1,
        # la derivada radial en esa dirección acota por arriba a las demás.
        # Cada rayo decrece y cruza la equipotencial dentro de este intervalo.
        for doble_u, proyeccion_centrifuga in self.direcciones:
            inferior, superior = 0.0, self.distancia_l1
            for _ in range(32):
                r = (inferior + superior) * 0.5
                r2 = r * r
                potencial = (
                    m1 / math.sqrt(1.0 + doble_u * r + r2)
                    + m2 / r
                    + 0.5 * (m1 * m1 + m1 * doble_u * r + proyeccion_centrifuga * r2)
                )
                if potencial > omega:
                    inferior = r
                else:
                    superior = r
            suma += ((inferior + superior) * 0.5) ** 3
        return suma / len(self.direcciones)

    def superficie(self, radio: float) -> float:
        """Busca el potencial con el volumen pedido y satura en L1."""
        if radio >= self.radio_lobulo:
            return self.omega_l1
        inferior = self.omega_l1
        # A este potencial, todos los rayos cruzan a un radio <= al pedido.
        superior = self.m1 / (1.0 - radio) + self.m2 / radio + 0.5 * (self.m1 - radio) ** 2
        radio_cubico = radio ** 3
        for _ in range(30):
            omega = (inferior + superior) * 0.5
            if self._radio_cubico(omega) > radio_cubico:
                inferior = omega
            else:
                superior = omega
        return (inferior + superior) * 0.5


def achatamiento(masa: float, radio: float, velocidad: float) -> float | None:
    """Razón Re/Rp del modelo de Roche para una estrella en rotación rígida."""
    if not all(_positivo(valor) for valor in (masa, radio, velocidad)):
        return None
    # Se evalúa v² Re / (2 G M) en logaritmos para admitir escalas extremas.
    log_incremento = (
        2.0 * (math.log(velocidad) - math.log(C_KMS))
        + math.log(radio) - math.log(masa) + math.log(RADIO_SOL_KM / RS_SOL_KM)
    )
    return 1.0 + math.exp(min(log_incremento, math.log(0.5)))


PASO_ACERCAMIENTO = 0.0005
RESOLUCION_CONTACTO = 48


def acercamiento(masa1: float, masa2: float, *, paso: float = PASO_ACERCAMIENTO) -> float:
    """Distancia a la primaria en el primer periastro de la corriente balística."""
    critica = roche(masa1, masa2)
    m1, m2 = critica["m1"], critica["m2"]

    def derivadas(estado: tuple[float, ...]) -> tuple[float, ...]:
        x, z, vx, vz = estado
        dx1, dx2 = x + m2, x - m1
        gravedad1 = m1 / (dx1 * dx1 + z * z) ** 1.5
        gravedad2 = m2 / (dx2 * dx2 + z * z) ** 1.5
        return (
            vx,
            vz,
            x - dx1 * gravedad1 - dx2 * gravedad2 - 2.0 * vz,
            z * (1.0 - gravedad1 - gravedad2) + 2.0 * vx,
        )

    def avanzar(estado: tuple[float, ...], dt: float) -> tuple[float, ...]:
        k1 = derivadas(estado)
        k2 = derivadas(tuple(v + 0.5 * dt * k for v, k in zip(estado, k1)))
        k3 = derivadas(tuple(v + 0.5 * dt * k for v, k in zip(estado, k2)))
        k4 = derivadas(tuple(v + dt * k for v, k in zip(estado, k3)))
        return tuple(
            v + (dt / 6.0) * (a + 2.0 * b + 2.0 * c + d)
            for v, a, b, c, d in zip(estado, k1, k2, k3, k4)
        )

    def producto_radial(estado: tuple[float, ...]) -> float:
        x, z, vx, vz = estado
        return (x + m2) * vx + z * vz

    estado = (critica["l1"] - 0.01, 0.0, -0.02, 0.0)
    for _ in range(math.ceil(20.0 / paso)):
        siguiente = avanzar(estado, paso)
        if producto_radial(siguiente) >= 0.0:
            # Primer cambio de signo de d(r²)/dt. Refina el evento con pasos parciales de RK4.
            inferior, superior = 0.0, paso
            for _ in range(24):
                dt = 0.5 * (inferior + superior)
                if producto_radial(avanzar(estado, dt)) < 0.0:
                    inferior = dt
                else:
                    superior = dt
            x, z, _, _ = avanzar(estado, 0.5 * (inferior + superior))
            return math.hypot(x + m2, z)
        estado = siguiente
    raise ValueError(f"No se alcanzó el primer periastro para masas {masa1}:{masa2}.")


def contacto(masa1: float, masa2: float, radio: float, radio2: float, *,
             resolucion: int = RESOLUCION_CONTACTO) -> float:
    """Fracción de contacto por el volumen común, cortado en el plano de L1."""
    critica = roche(masa1, masa2)
    m1, m2 = critica["m1"], critica["m2"]
    l1 = critica["l1"]
    omega_l1, omega_l2 = critica["potencial1"], critica["potencial2"]
    exterior1 = _newton_acotado(-3.0, -m2 - 1e-7, m1, m2)
    exterior2 = _newton_acotado(m1 + 1e-7, 3.0, m1, m2)

    def extremo(centro: float, exterior: float, omega: float) -> float:
        interior = centro
        for _ in range(32):
            x = 0.5 * (interior + exterior)
            potencial = m1 / abs(x + m2) + m2 / abs(x - m1) + 0.5 * x * x
            if potencial > omega:
                interior = x
            else:
                exterior = x
        return 0.5 * (interior + exterior)

    # Cuadratura de punto medio en x y en el primer cuadrante del plano yz.
    n_phi = resolucion // 2
    proyecciones = [math.cos((j + 0.5) * math.pi / (2 * n_phi)) ** 2 for j in range(n_phi)]

    def radio_cubico_total(fraccion: float) -> float:
        """Devuelve 3 V / (4 pi) por integración de áreas transversales."""
        omega = omega_l1 - fraccion * (omega_l1 - omega_l2)
        izquierda = extremo(-m2, exterior1, omega)
        derecha = extremo(m1, exterior2, omega)
        integral = 0.0
        for inicio, fin in ((izquierda, l1), (l1, derecha)):
            dx = (fin - inicio) / resolucion
            for i in range(resolucion):
                x = inicio + (i + 0.5) * dx
                d1_2, d2_2 = (x + m2) ** 2, (x - m1) ** 2
                objetivo = omega - 0.5 * x * x

                # s = y² + z². El potencial es convexo en s y llega a su
                # mínimo más temprano en la dirección ecuatorial (z).
                inferior, superior = 0.0, 1.0
                for _ in range(24):
                    s = 0.5 * (inferior + superior)
                    gravedad = m1 / (d1_2 + s) ** 1.5 + m2 / (d2_2 + s) ** 1.5
                    if gravedad > 1.0:
                        inferior = s
                    else:
                        superior = s
                limite = 0.5 * (inferior + superior)
                potencial_ecuatorial = (
                    m1 / math.sqrt(d1_2 + limite) + m2 / math.sqrt(d2_2 + limite) + 0.5 * limite
                )
                if potencial_ecuatorial > objetivo:
                    raise ValueError(f"No se acotó la sección de contacto en x = {x:.8g}.")

                # La primera raíz de la equipotencial delimita el cuerpo.
                # El área de esta sección es pi por el promedio angular de s.
                suma = 0.0
                for proyeccion in proyecciones:
                    inferior, superior = 0.0, limite
                    for _ in range(24):
                        s = 0.5 * (inferior + superior)
                        potencial = (
                            m1 / math.sqrt(d1_2 + s) + m2 / math.sqrt(d2_2 + s)
                            + 0.5 * proyeccion * s
                        )
                        if potencial > objetivo:
                            inferior = s
                        else:
                            superior = s
                    suma += 0.5 * (inferior + superior)
                integral += dx * suma / n_phi
        return 0.75 * integral

    pedido = radio ** 3 + radio2 ** 3
    if pedido <= radio_cubico_total(0.0):
        return 0.0
    if pedido >= radio_cubico_total(1.0):
        return 1.0
    inferior, superior = 0.0, 1.0
    for _ in range(16):
        fraccion = 0.5 * (inferior + superior)
        if radio_cubico_total(fraccion) < pedido:
            inferior = fraccion
        else:
            superior = fraccion
    return 0.5 * (inferior + superior)


# --- Funciones físicas de src/compactos.js ---

def derivar(datos: dict | None, tipo: str | None = None) -> dict[str, float]:
    """Deriva magnitudes astrofísicas a partir de datos medidos sin inventar lo faltante."""
    d = datos if isinstance(datos, dict) else {}
    r: dict[str, float] = {}

    periodo = (
        float(d["periodo_s"])
        if _positivo(d.get("periodo_s"))
        else (1.0 / float(d["frecuencia_hz"]) if _positivo(d.get("frecuencia_hz")) else None)
    )
    frenado = None
    if _positivo(d.get("periodo_derivada")):
        frenado = float(d["periodo_derivada"])
    elif _positivo(d.get("frecuencia_hz")) and _es_numero(d.get("frecuencia_derivada")) and float(d["frecuencia_derivada"]) < 0.0:
        frenado = -float(d["frecuencia_derivada"]) / (float(d["frecuencia_hz"]) ** 2)

    if periodo is not None and not _positivo(d.get("periodo_s")):
        r["periodo_s"] = periodo

    if periodo is not None and frenado is not None:
        if not _positivo(d.get("campo_g")):
            r["campo_g"] = COEF_DIPOLO_G * math.sqrt(periodo * frenado)
        if not _positivo(d.get("edad_anios")):
            r["edad_anios"] = periodo / (2.0 * frenado) / ANIO_S
        r["frenado_erg_s"] = 4.0 * (math.pi ** 2) * INERCIA_NS * frenado / (periodo ** 3)

    if not _positivo(d.get("distancia_pc")) and _positivo(d.get("paralaje_mas")):
        r["distancia_pc"] = 1000.0 / float(d["paralaje_mas"])

    parsecs = float(d["distancia_pc"]) if _positivo(d.get("distancia_pc")) else r.get("distancia_pc")

    if tipo in ("doble", "nova") and _positivo(d.get("masa_msol")) and _positivo(d.get("masa2_msol")) and _positivo(d.get("periodo_orbital_d")):
        r["separacion_rsol"] = separacion(float(d["masa_msol"]) + float(d["masa2_msol"]), float(d["periodo_orbital_d"]))

    if _positivo(d.get("diametro_mas")) and parsecs and not _positivo(d.get("radio_rsol")):
        r["radio_rsol"] = float(d["diametro_mas"]) / 2.0 / MAS_POR_RAD * parsecs * PC_KM / RADIO_SOL_KM

    radio = None
    if not tipo or tipo == "enana":
        if _positivo(d.get("radio_km")):
            radio = float(d["radio_km"])
        elif _positivo(d.get("radio_rsol")):
            radio = RADIO_SOL_KM * float(d["radio_rsol"])

    if radio is not None and not _positivo(d.get("radio_km")):
        r["radio_km"] = radio

    if _positivo(d.get("masa_msol")):
        masa = float(d["masa_msol"])
        if radio is not None:
            r["gravedad_tierras"] = GRAVEDAD_SOL_TIERRAS * masa / ((radio / RADIO_SOL_KM) ** 2)
        elif not tipo or tipo in ("agujero", "cuasar"):
            r["horizonte_km"] = RS_SOL_KM * masa

    if _positivo(d.get("pico_erg_s")):
        r["pico_lsol"] = float(d["pico_erg_s"]) / LUZ_SOL_ERG

    if not _positivo(d.get("radio_pc")):
        if _positivo(d.get("radio_arcmin")) and parsecs:
            r["radio_pc"] = parsecs * math.tan(float(d["radio_arcmin"]) * math.pi / 10800.0)
        elif _positivo(d.get("expansion_pct")) and _positivo(d.get("velocidad_kms")):
            r["radio_pc"] = float(d["velocidad_kms"]) * ANIO_S / (float(d["expansion_pct"]) / 100.0) / PC_KM

    return r


def giro(periodo: object) -> dict[str, float] | None:
    """Periodo visual en segundos y factor de escala temporal respecto al giro real."""
    if not _positivo(periodo):
        return None
    p = float(periodo)
    if p > PERIODO_GIRO_MAX_S:
        return {"segundos": GIRO_LENTO_S, "factor": GIRO_LENTO_S / p}
    if p >= PERIODO_GIRO_MIN_S:
        return {"segundos": p, "factor": 1.0}
    return {"segundos": GIRO_RAPIDO_S, "factor": GIRO_RAPIDO_S / p}


# --- Construcción de casos ---

TOL_ANALITICO = {"relativa": 1e-12, "absoluta": 1e-12}
TOL_COLOR = {"relativa": 0.0, "absoluta": 1e-6}
TOL_ROCHE = {"relativa": 1e-11, "absoluta": 1e-11}
TOL_SUPERFICIE = {"relativa": 2e-3, "absoluta": 0.0}
TOL_ACERCAMIENTO = {"relativa": 2e-2, "absoluta": 0.0}
TOL_CONTACTO = {"relativa": 0.0, "absoluta": 0.015}


def _caso(
    ident: str,
    funcion: str,
    entrada: list,
    esperado: object,
    tolerancia: dict[str, float],
    clase: str,
    nota: str,
) -> dict:
    return {
        "id": ident,
        "funcion": funcion,
        "entrada": entrada,
        "esperado": _limpiar_cero(esperado),
        "tolerancia": tolerancia,
        "clase": clase,
        "nota": nota,
    }


def _casos_superficie(informar_resolucion: bool) -> list[dict]:
    grupos = [
        ((1, 1), [
            ("superficie_iguales_pequena", 0.05, "Masas iguales y radio muy pequeño frente a la separación."),
            ("superficie_iguales_cerca_lobulo", 0.34, "Masas iguales, cerca del 90 % del radio equivalente del lóbulo."),
        ]),
        ((3.17, 0.7), [
            ("superficie_secundaria_ligera", 0.12, "Secundaria menos masiva bien contenida en su lóbulo."),
            ("superficie_secundaria_cerca_lobulo", 0.23, "Secundaria menos masiva cerca del 90 % del lóbulo."),
            ("superficie_desborda_lobulo", 0.30, "El radio rebasa el lóbulo y el potencial se satura en L1."),
        ]),
        ((10, 1), [
            ("superficie_razon_10_a_1", 0.185, "Secundaria diez veces menos masiva, cerca del 90 % del lóbulo."),
        ]),
        ((1, 10), [
            ("superficie_razon_1_a_10", 0.52, "Secundaria diez veces más masiva, cerca del 90 % del lóbulo."),
        ]),
    ]
    casos = []
    resolucion = 32
    mayor_cambio = mayor_cambio_relativo = mayor_diferencia_eggleton = 0.0
    for (masa1, masa2), entradas in grupos:
        gruesa = _SuperficieRoche(masa1, masa2, resolucion)
        fina = _SuperficieRoche(masa1, masa2, 2 * resolucion)
        diferencia_eggleton = abs(fina.radio_lobulo / lobulo(masa1, masa2) - 1.0)
        if diferencia_eggleton > 0.015:
            raise ValueError(f"Lóbulo de {masa1}:{masa2} difiere de Eggleton en {diferencia_eggleton:.3%}.")
        mayor_diferencia_eggleton = max(mayor_diferencia_eggleton, diferencia_eggleton)

        for ident, radio, nota in entradas:
            esperado = fina.superficie(radio)
            cambio = abs(esperado - gruesa.superficie(radio))
            cambio_relativo = cambio / abs(esperado)
            if max(cambio, cambio_relativo) >= 2e-4:
                raise ValueError(f"{ident} no converge: cambio absoluto {cambio:.3g}, relativo {cambio_relativo:.3g}.")
            mayor_cambio = max(mayor_cambio, cambio)
            mayor_cambio_relativo = max(mayor_cambio_relativo, cambio_relativo)
            casos.append(_caso(ident, "superficie", [masa1, masa2, radio], esperado, TOL_SUPERFICIE, "numerico", nota))

    if informar_resolucion:
        print(f"Malla {resolucion}x{resolucion // 2} a {2 * resolucion}x{resolucion}: "
              f"cambio máximo en Omega absoluto {mayor_cambio:.3g}, relativo {mayor_cambio_relativo:.3g}; "
              f"diferencia máxima del radio del lóbulo frente a Eggleton {mayor_diferencia_eggleton:.3%}.")
    return casos


def _casos_acercamiento(informar_resolucion: bool) -> list[dict]:
    entradas = [
        ("acercamiento_q_0_05", [20, 1]),
        ("acercamiento_q_0_2", [5, 1]),
        ("acercamiento_q_1", [1, 1]),
        ("acercamiento_q_2", [1, 2]),
        ("acercamiento_q_5", [1, 5]),
    ]
    if informar_resolucion:
        print(f"Acercamiento con pasos RK4 de {2 * PASO_ACERCAMIENTO:g} a {PASO_ACERCAMIENTO:g}.")

    casos = []
    for ident, entrada in entradas:
        grueso = acercamiento(*entrada, paso=2 * PASO_ACERCAMIENTO)
        esperado = acercamiento(*entrada)
        cambio = abs(esperado - grueso) / esperado
        if cambio >= 1e-4:
            raise ValueError(f"{ident} no converge: cambio relativo {cambio:.3g}.")
        q = entrada[1] / entrada[0]
        if informar_resolucion:
            ajuste = 0.0488 * q ** -0.464
            print(f"  q = {q:g}, distancia {esperado:.9f}, cambio relativo {cambio:.3g}, "
                  f"ajuste {ajuste:.9f}, diferencia frente al ajuste {esperado / ajuste - 1.0:+.2%}.")
        nota = f"Primer periastro balístico respecto a la primaria, con q = {q:g}."
        casos.append(_caso(ident, "acercamiento", entrada, esperado, TOL_ACERCAMIENTO, "numerico", nota))
    return casos


def _casos_contacto(informar_resolucion: bool) -> list[dict]:
    entradas = [
        ("contacto_iguales_leve", [1, 1, 0.385, 0.385], "Masas iguales con un cuello pequeño en L1."),
        ("contacto_iguales_profundo", [1, 1, 0.475, 0.475], "Masas iguales que casi llenan la superficie exterior."),
        ("contacto_razon_2_a_1", [2, 1, 0.459, 0.349], "Masas desiguales con una envoltura común."),
        ("contacto_bajo_lobulo_interior", [1, 1, 0.25, 0.25], "Volumen por debajo del lóbulo interior, limitado a 0."),
        ("contacto_sobre_lobulo_exterior", [1, 1, 0.60, 0.60], "Volumen por encima del lóbulo exterior, limitado a 1."),
    ]
    if informar_resolucion:
        n = RESOLUCION_CONTACTO
        print(f"Contacto con malla por mitad de {n // 2}x{n // 4} a {n}x{n // 2}.")

    casos = []
    for ident, entrada, nota in entradas:
        grueso = contacto(*entrada, resolucion=RESOLUCION_CONTACTO // 2)
        esperado = contacto(*entrada)
        cambio = abs(esperado - grueso)
        if cambio >= 0.002:
            raise ValueError(f"{ident} no converge: cambio absoluto {cambio:.3g}.")
        if informar_resolucion:
            print(f"  {ident}, fracción {esperado:.9f}, cambio absoluto {cambio:.3g}.")
        casos.append(_caso(ident, "contacto", entrada, esperado, TOL_CONTACTO, "numerico", nota))
    return casos


def construir_casos(*, informar_resolucion: bool = False) -> list[dict]:
    casos: list[dict] = []

    # 1. completar (9 casos)
    casos_completar = [
        ("completar_solar", [{"teff_k": 5772, "logg_cgs": 4.438, "radio_rsol": 1}], "Datos completos sin derivaciones."),
        ("completar_deriva_radio", [{"teff_k": 5772, "logg_cgs": 4.0, "luminosidad_lsol": 16}], "Deriva el radio por Stefan-Boltzmann."),
        ("completar_deriva_gravedad", [{"teff_k": 6000, "radio_rsol": 2, "masa_msol": 4}], "Deriva log g a partir de masa y radio."),
        ("completar_deriva_ambos", [{"teff_k": 2886, "luminosidad_lsol": 1, "masa_msol": 0.5}], "Deriva radio y después gravedad superficial."),
        ("completar_logg_negativo", [{"teff_k": 3500, "logg_cgs": -0.5, "radio_rsol": 300}], "Supergigante con log g negativo válido."),
        ("completar_sin_gravedad", [{"teff_k": 5000, "radio_rsol": 1.5}], "Sin gravedad ni masa: ok = false y falta logg_cgs."),
        ("completar_sin_teff_con_lum", [{"logg_cgs": 4.0, "luminosidad_lsol": 10, "masa_msol": 1}], "Sin temperatura no puede derivar radio ni usar masa."),
        ("completar_no_positivos", [{"teff_k": -500, "logg_cgs": 0, "radio_rsol": 0}], "logg_cgs = 0 es válido; teff_k <= 0 y radio_rsol <= 0 se descartan."),
        ("completar_nulo", [None], "Entrada nula devuelve los tres campos faltantes."),
    ]
    for ident, entrada, nota in casos_completar:
        casos.append(_caso(ident, "completar", entrada, completar(*entrada), TOL_ANALITICO, "analitico", nota))

    # 2. granulos (6 casos)
    casos_granulos = [
        ("granulos_sol", [{"ok": True, "teff_k": 5772, "logg_cgs": 4.438, "radio_rsol": 1}], "Referencia solar: 1000 gránulos."),
        ("granulos_radio_doble", [{"ok": True, "teff_k": 5772, "logg_cgs": 4.438, "radio_rsol": 2}], "Escala lineal con el radio estelar."),
        ("granulos_gigante_baja_g", [{"ok": True, "teff_k": 4000, "logg_cgs": 1.438, "radio_rsol": 50}], "Gigante fría con pocas celdas convectivas."),
        ("granulos_enana_densa", [{"ok": True, "teff_k": 3000, "logg_cgs": 5.438, "radio_rsol": 0.2}], "Enana fría de alta gravedad."),
        ("granulos_sin_radio", [{"ok": False, "teff_k": 5772, "logg_cgs": 4.438, "radio_rsol": None}], "Dato faltante devuelve 0."),
        ("granulos_nulo", [None], "Entrada nula devuelve 0."),
    ]
    for ident, entrada, nota in casos_granulos:
        casos.append(_caso(ident, "granulos", entrada, granulos(*entrada), TOL_ANALITICO, "analitico", nota))

    # 3. atmosfera (6 casos)
    casos_atmosfera = [
        ("atmosfera_corona_solar", [{"ok": True, "teff_k": 5772, "logg_cgs": 4.438, "radio_rsol": 1}], "Estrella tipo solar tiene corona."),
        ("atmosfera_envoltura_gigante", [{"ok": True, "teff_k": 4000, "logg_cgs": 2.0, "radio_rsol": 30}], "Gigante fría bajo la línea de Linsky-Haisch."),
        ("atmosfera_frontera_4600k", [{"ok": True, "teff_k": 4600, "logg_cgs": 3.4, "radio_rsol": 10}], "En 4600 K exactos la desigualdad es estricta y conserva corona."),
        ("atmosfera_caliente_ninguna", [{"ok": True, "teff_k": 12000, "logg_cgs": 4.0, "radio_rsol": 3}], "Estrella caliente sin envoltura convectiva."),
        ("atmosfera_frontera_8100k", [{"ok": True, "teff_k": 8100, "logg_cgs": 4.0, "radio_rsol": 2}], "En 8100 K exactos conserva corona."),
        ("atmosfera_incompleta", [{"ok": False, "teff_k": 5772, "logg_cgs": None, "radio_rsol": 1}], "Estrella incompleta devuelve null."),
    ]
    for ident, entrada, nota in casos_atmosfera:
        casos.append(_caso(ident, "atmosfera", entrada, atmosfera(*entrada), TOL_ANALITICO, "analitico", nota))

    # 4. colorTemperatura (8 casos)
    casos_color = [
        ("color_extrema_500k", [500], "numerico", TOL_COLOR, "Cuerpo negro muy frío dominado por el canal rojo."),
        ("color_fria_1500k", [1500], "numerico", TOL_COLOR, "Enana o gigante muy fría, rojo intenso."),
        ("color_naranja_3500k", [3500], "numerico", TOL_COLOR, "Estrella fría tipo M/K."),
        ("color_solar_5772k", [5772], "numerico", TOL_COLOR, "Temperatura efectiva del Sol."),
        ("color_blanca_6500k", [6500], "numerico", TOL_COLOR, "Estrella cercana al punto blanco D65."),
        ("color_caliente_30000k", [30000], "numerico", TOL_COLOR, "Estrella O/B azulada."),
        ("color_cero", [0], "analitico", TOL_ANALITICO, "Temperatura cero devuelve negro."),
        ("color_negativa", [-2000], "analitico", TOL_ANALITICO, "Temperatura negativa devuelve negro."),
    ]
    for ident, entrada, clase, tol, nota in casos_color:
        casos.append(_caso(ident, "colorTemperatura", entrada, color_temperatura(*entrada), tol, clase, nota))

    # 5. derivar (10 casos)
    casos_derivar = [
        ("derivar_pulsar_periodo", [{"periodo_s": 0.5, "periodo_derivada": 2e-15}, "pulsar"], "Púlsar dado por periodo y su derivada."),
        ("derivar_pulsar_frecuencia", [{"frecuencia_hz": 20, "frecuencia_derivada": -4e-12}, "pulsar"], "Púlsar dado por frecuencia y derivada negativa."),
        ("derivar_respeta_medidos", [{"periodo_s": 1.0, "periodo_derivada": 1e-14, "campo_g": 5e12, "edad_anios": 1e6, "distancia_pc": 500, "paralaje_mas": 2.0}, "pulsar"], "No sobrescribe campo, edad ni distancia ya medidos."),
        ("derivar_paralaje_y_diametro", [{"paralaje_mas": 100, "diametro_mas": 2.0}, "enana"], "Distancia por paralaje y radio angular en radios solares."),
        ("derivar_enana_gravedad", [{"masa_msol": 1.0, "radio_km": 6957}, "enana"], "Enana blanca: calcula gravedad en g terrestres y no horizonte."),
        ("derivar_agujero_horizonte", [{"masa_msol": 100}, "agujero"], "Radio de Schwarzschild de un agujero negro."),
        ("derivar_doble_separacion", [{"masa_msol": 2.0, "masa2_msol": 1.0, "periodo_orbital_d": 365.25}, "doble"], "Separación orbital para binaria; sin horizonte."),
        ("derivar_supernova_angular_pico", [{"distancia_pc": 1000, "radio_arcmin": 5.0, "pico_erg_s": 3.828e42}, "supernova"], "Radio físico en pc y luminosidad pico en L_sol."),
        ("derivar_supernova_expansion", [{"expansion_pct": 0.5, "velocidad_kms": 5000}, "supernova"], "Radio en pc a partir de expansión anual y velocidad."),
        ("derivar_no_inventa_faltantes", [{"masa_msol": 5, "periodo_s": 2}, "doble"], "Sin masa2 ni periodo orbital ni frenado, devuelve objeto vacío."),
        ("derivar_nulo", [None], "Entrada nula devuelve objeto vacío."),
    ]
    for ident, entrada, nota in casos_derivar:
        casos.append(_caso(ident, "derivar", entrada, derivar(*entrada), TOL_ANALITICO, "analitico", nota))

    # 6. giro (8 casos)
    casos_giro = [
        ("giro_cero", [0], "Periodo cero devuelve null."),
        ("giro_negativo", [-5], "Periodo negativo devuelve null."),
        ("giro_nulo", [None], "Periodo nulo devuelve null."),
        ("giro_milisegundos", [0.024], "Periodo corto (< 1.2 s) se ralentiza a 2.4 s por vuelta."),
        ("giro_frontera_min", [1.2], "Justo en 1.2 s mantiene escala 1:1."),
        ("giro_normal", [15], "Periodo intermedio mantiene escala 1:1."),
        ("giro_frontera_max", [60], "Justo en 60 s mantiene escala 1:1."),
        ("giro_lento", [120], "Periodo largo (> 60 s) se acelera a 24 s por vuelta."),
    ]
    for ident, entrada, nota in casos_giro:
        casos.append(_caso(ident, "giro", entrada, giro(*entrada), TOL_ANALITICO, "analitico", nota))

    # 7. separacion (4 casos)
    casos_separacion = [
        ("separacion_sol_tierra", [1, 365.25], "1 M_sol y 1 año juliano equivalen a 1 UA en radios solares."),
        ("separacion_octuple_masa", [8, 365.25], "Escala con la raíz cúbica de la masa total."),
        ("separacion_orbita_corta", [2, 0.5], "Binaria muy cerrada con periodo de medio día."),
        ("separacion_orbita_larga", [1.5, 3652.5], "Binaria amplia con periodo de 10 años julianos."),
    ]
    for ident, entrada, nota in casos_separacion:
        casos.append(_caso(ident, "separacion", entrada, separacion(*entrada), TOL_ANALITICO, "analitico", nota))

    # 8. roche (5 casos)
    casos_roche = [
        ("roche_masas_iguales", [1, 1], "Masas iguales: simetría exacta con L1 en x = 0 y potencial1 = 2."),
        ("roche_razon_3_a_1", [3, 1], "Primaria más masiva; L2 en el lado positivo."),
        ("roche_secundaria_masiva", [1, 4], "Secundaria más masiva; L2 cambia al lado negativo."),
        ("roche_extremo_20_a_1", [20, 1], "Razón de masas extrema 20:1."),
        ("roche_extremo_100_a_1", [100, 1], "Razón de masas extrema 100:1."),
    ]
    for ident, entrada, nota in casos_roche:
        casos.append(_caso(ident, "roche", entrada, roche(*entrada), TOL_ROCHE, "numerico", nota))

    # 9. lobulo (5 casos)
    casos_lobulo = [
        ("lobulo_masas_iguales", [1, 1], "Fórmula de Eggleton para razón de masas unitaria."),
        ("lobulo_secundaria_menor", [10, 1], "Componente 2 diez veces menos masiva que la 1."),
        ("lobulo_secundaria_mayor", [1, 10], "Componente 2 diez veces más masiva que la 1."),
        ("lobulo_extremo_pequeno", [1000, 1], "Razón extrema 1:1000."),
        ("lobulo_extremo_grande", [1, 1000], "Razón extrema 1000:1."),
    ]
    for ident, entrada, nota in casos_lobulo:
        casos.append(_caso(ident, "lobulo", entrada, lobulo(*entrada), TOL_ANALITICO, "analitico", nota))

    # 10. periodoOrbital (4 casos)
    casos_periodo = [
        ("periodo_sol_tierra", [1, 215.032], "Una masa solar y una UA dan un año juliano."),
        ("periodo_octuple_masa", [8, 215.032], "A separación fija, el periodo escala con la inversa de la raíz de la masa total."),
        ("periodo_orbita_corta", [3.87, 4.2], "Binaria de corta separación y periodo menor a un día."),
        ("periodo_orbita_larga", [1.5, 1000], "Binaria amplia con periodo de varios años."),
    ]
    for ident, entrada, nota in casos_periodo:
        casos.append(_caso(ident, "periodoOrbital", entrada, periodo_orbital(*entrada), TOL_ANALITICO, "analitico", nota))

    # 11. superficie (7 casos)
    casos.extend(_casos_superficie(informar_resolucion))

    # 12. orbita (6 casos)
    casos_orbita = [
        ("orbita_con_periodo_y_radios", [{"masa_msol": 3.17, "masa2_msol": 0.7, "periodo_orbital_d": 1.52,
                                         "radio_rsol": 2.3, "radio2_rsol": 0.7}], "Periodo y dos radios positivos, con ambos llenados."),
        ("orbita_con_separacion_sin_radios", [{"masa_msol": 1, "masa2_msol": 10, "separacion_rsol": 18}],
         "Separación dada, sin llenados cuando faltan ambos radios."),
        ("orbita_prioriza_periodo", [{"masa_msol": 2, "masa2_msol": 1, "periodo_orbital_d": 5, "separacion_rsol": 100,
                                      "radio_rsol": 0, "radio2_rsol": 2}], "El periodo tiene prioridad y solo se calcula el llenado de la secundaria."),
        ("orbita_con_periodo_no_positivo", [{"masa_msol": 1, "masa2_msol": 1, "periodo_orbital_d": -1, "separacion_rsol": 8,
                                            "radio_rsol": 1}], "Usa la separación y solo calcula el llenado de la primaria."),
        ("orbita_con_masa_no_positiva", [{"masa_msol": 1, "masa2_msol": 0, "periodo_orbital_d": 5}],
         "Una masa se anula y el resultado es null."),
        ("orbita_sin_escala", [{"masa_msol": 1, "masa2_msol": 1, "separacion_rsol": 0}],
         "Sin periodo ni separación positivos devuelve null."),
    ]
    for ident, entrada, nota in casos_orbita:
        casos.append(_caso(ident, "orbita", entrada, orbita(*entrada), TOL_ANALITICO, "analitico", nota))

    # 13. achatamiento (4 casos)
    casos_achatamiento = [
        ("achatamiento_giro_lento", [1, 1, 2], "Giro lento y razón de radios cercana a 1."),
        ("achatamiento_giro_rapido", [4, 6, 250], "Giro rápido subcrítico en una estrella extensa."),
        ("achatamiento_ruptura", [1, 1, 500], "Velocidad por encima de la ruptura, con razón limitada a 1.5."),
        ("achatamiento_velocidad_cero", [2, 3, 0], "La velocidad debe ser positiva, así que devuelve null."),
    ]
    for ident, entrada, nota in casos_achatamiento:
        casos.append(_caso(ident, "achatamiento", entrada, achatamiento(*entrada), TOL_ANALITICO, "analitico", nota))

    # 14. acercamiento (5 casos)
    casos.extend(_casos_acercamiento(informar_resolucion))

    # 15. contacto (5 casos)
    casos.extend(_casos_contacto(informar_resolucion))

    return casos


def construir_documento(*, informar_resolucion: bool = False) -> dict:
    return {
        "version": 1,
        "descripcion": "Casos de prueba de la física de Alondra calculados de forma independiente en Python para validar cualquier implementación.",
        "casos": construir_casos(informar_resolucion=informar_resolucion),
    }


def serializar(documento: dict) -> str:
    return json.dumps(documento, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def equivalentes(a: object, b: object) -> bool:
    """Igual salvo el redondeo: las últimas cifras de seno, logaritmo o potencia cambian entre sistemas."""
    if isinstance(a, dict) and isinstance(b, dict):
        return list(a) == list(b) and all(equivalentes(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(equivalentes, a, b))
    if isinstance(a, float) and isinstance(b, float):
        return math.isclose(a, b, rel_tol=1e-12, abs_tol=1e-12)
    return type(a) is type(b) and a == b


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Genera o comprueba fixtures/fisica.json.")
    parser.add_argument(
        "--comprobar",
        action="store_true",
        help="No escribe archivos; falla si fisica.json falta o difiere del cálculo actual en más que el redondeo.",
    )
    args = parser.parse_args(argv)

    texto = serializar(construir_documento(informar_resolucion=args.comprobar))
    if args.comprobar:
        if not SALIDA.exists():
            print(f"Falta {SALIDA}: ejecuta python scripts/fixtures.py", file=sys.stderr)
            return 1
        if not equivalentes(json.loads(SALIDA.read_bytes()), json.loads(texto)):
            print(f"{SALIDA} no coincide con el generador: ejecuta python scripts/fixtures.py", file=sys.stderr)
            return 1
        print(f"Fixtures al día ({SALIDA.name}).")
        return 0

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_bytes(texto.encode("utf-8"))
    print(f"Escrito {SALIDA} ({len(texto.encode('utf-8'))} bytes).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
