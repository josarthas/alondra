export type Tipo = 'estrella' | 'pulsar' | 'magnetar' | 'agujero' | 'cuasar' | 'enana' | 'marron' | 'joven'
  | 'pulsante' | 'doble' | 'nova' | 'supernova' | 'extrema' | 'planetaria' | 'fusion'
  | 'sistema' | 'cumulo' | 'galaxia' | 'colision' | 'disrupcion';
export type Vista = 'activa' | 'natural' | 'disco';
export type Idioma = 'es' | 'en';
export type Calidad = 'auto' | 'baja' | 'media' | 'alta';

type NumeroDato = number | string | null | undefined;
type Identificador = string | bigint | null;
/** Los identificadores van siempre como texto: un número de 19 cifras pierde precisión. */
type Datos = {
  [campo: string]: NumeroDato | bigint;
  [campo: `${string}_id` | `id_${string}` | `gaia${string}`]: Identificador | undefined;
  id?: Identificador;
  hip?: Identificador;
  hd?: Identificador;
  tic?: Identificador;
  kic?: Identificador;
  tyc?: Identificador;
  tmass?: Identificador;
  designacion?: Identificador;
  /** Distancia en pársecs. */
  distancia_pc?: NumeroDato;
  /** Paralaje en milisegundos de arco. */
  paralaje_mas?: NumeroDato;
};

/** Lo común a todos los objetos. Admite campos extra de la base de datos, que se ignoran. */
interface ObjetoComun<T extends Tipo> {
  tipo: T;
  /** Cambia los detalles al azar de algunos objetos; el mismo id da siempre el mismo aspecto. */
  id?: Identificador;
  subtipo?: string | null;
  /** Ajustes a mano, como objeto o JSON en texto. Sus campos pueden cambiar entre versiones. */
  aspecto?: Record<string, unknown> | string | null;
  [otro: string]: unknown;
}
interface ObjetoTipo<T extends Tipo, D extends Datos> extends ObjetoComun<T> {
  /** Los números pueden venir como texto, como los entrega una base SQL. */
  datos: D;
}
/** Los tipos que se pueden dibujar sin ningún dato. */
type TipoSinDatos = 'nova' | 'supernova' | 'extrema' | 'planetaria' | 'fusion';
interface ObjetoSinDatos<T extends Tipo, D extends Datos> extends ObjetoComun<T> { datos?: D; }

type Temperatura = {
  /** Temperatura efectiva en K. */
  teff_k?: NumeroDato;
};
type TemperaturasExtremas = {
  /** Temperatura efectiva mínima en K. */
  teff_min_k?: NumeroDato;
  /** Temperatura efectiva máxima en K. */
  teff_max_k?: NumeroDato;
};
type DatosEstelares = Temperatura & {
  /** Masa en masas solares. */
  masa_msol?: NumeroDato;
  /** Radio en radios solares. */
  radio_rsol?: NumeroDato;
  /** Luminosidad en luminosidades solares. */
  luminosidad_lsol?: NumeroDato;
};
type DatosOrbitales = {
  /** Periodo orbital en días. */
  periodo_orbital_d?: NumeroDato;
};
type DatosBinarios = DatosEstelares & DatosOrbitales & {
  /** Separación entre las dos en radios solares. Sirve en lugar del periodo. */
  separacion_rsol?: NumeroDato;
  /** Masa de la compañera en masas solares. */
  masa2_msol?: NumeroDato;
  /** Radio de la compañera en radios solares. */
  radio2_rsol?: NumeroDato;
  /** Temperatura efectiva de la compañera en K. */
  teff2_k?: NumeroDato;
};
type DatosGiro = {
  /** Periodo de giro en segundos. */
  periodo_s?: NumeroDato;
  /** Derivada del periodo en segundos por segundo. */
  periodo_derivada?: NumeroDato;
  /** Frecuencia de giro en Hz. */
  frecuencia_hz?: NumeroDato;
  /** Derivada de la frecuencia en Hz por segundo. */
  frecuencia_derivada?: NumeroDato;
  /** Campo magnético en gauss. */
  campo_g?: NumeroDato;
  /** Edad en años. */
  edad_anios?: NumeroDato;
};
type DatosExplosion = {
  /** Luminosidad máxima en erg/s. */
  pico_erg_s?: NumeroDato;
  /** Velocidad en km/s. */
  velocidad_kms?: NumeroDato;
  /** Velocidad máxima en km/s. */
  velocidad_max_kms?: NumeroDato;
};
type DatosAgujero = DatosOrbitales & DatosExplosion & {
  /** Masa en masas solares. */
  masa_msol?: NumeroDato;
  /** Luminosidad en luminosidades solares. */
  luminosidad_lsol?: NumeroDato;
  /** Tamaño angular del anillo en microsegundos de arco. */
  anillo_uas?: NumeroDato;
  /** Límite inferior del espín adimensional. */
  espin_min?: NumeroDato;
  /** Corrimiento al rojo, adimensional. */
  corrimiento?: NumeroDato;
};
type DatosExtendidos = {
  /** Radio en pársecs. */
  radio_pc?: NumeroDato;
  /** Radio angular en minutos de arco. */
  radio_arcmin?: NumeroDato;
};

/** Igual que NumeroDato; los cuerpos tienen sus propios campos, fuera de los datos. */
type NumeroDeCuerpo = NumeroDato;
/** Un cuerpo de un sistema. Masa y radio en la unidad que diga el nombre; la órbita, con semieje o periodo, o la posición y la velocidad. */
export interface Cuerpo {
  id?: string | bigint;
  nombre?: string | Record<string, string>;
  /** 'estrella', 'planeta', 'luna' o 'agujero'. Sin él se decide por la masa. */
  tipo?: string;
  /** id del cuerpo que rodea, o 'a+b' para el centro de masas de varios. Sin él, el primero de la lista. */
  alrededor?: string | bigint;
  masa_msol?: NumeroDeCuerpo; masa_mjup?: NumeroDeCuerpo; masa_mtierra?: NumeroDeCuerpo;
  /** Radio físico. Sin él, el tamaño dibujado se estima por la masa, pero para los choques cuenta como un punto: solo choca si entra en un cuerpo con radio. Un agujero negro siempre tiene uno: su horizonte. */
  radio_rsol?: NumeroDeCuerpo; radio_rjup?: NumeroDeCuerpo; radio_rtierra?: NumeroDeCuerpo; radio_km?: NumeroDeCuerpo;
  teff_k?: NumeroDeCuerpo;
  semieje_ua?: NumeroDeCuerpo; periodo_d?: NumeroDeCuerpo; excentricidad?: NumeroDeCuerpo;
  /** Ángulos en grados: inclinación, nodo ascendente, argumento del periastro y anomalía media. */
  inclinacion_gr?: NumeroDeCuerpo; nodo_gr?: NumeroDeCuerpo; periastro_gr?: NumeroDeCuerpo; anomalia_gr?: NumeroDeCuerpo;
  /** Posición en ua y velocidad en km/s, respecto del centro de masas. */
  x_ua?: NumeroDeCuerpo; y_ua?: NumeroDeCuerpo; z_ua?: NumeroDeCuerpo; vx_kms?: NumeroDeCuerpo; vy_kms?: NumeroDeCuerpo; vz_kms?: NumeroDeCuerpo;
  [otro: string]: unknown;
}
type DatosGalaxia = {
  /** Radio visible en kpc. */
  radio_kpc?: NumeroDato;
  /** Escala del disco exponencial en kpc. Sirve en lugar del radio, que se toma 3.5 veces mayor. */
  escala_kpc?: NumeroDato;
  /** Velocidad de giro del disco en km/s. */
  rotacion_kms?: NumeroDato;
  /** Masa en masas solares. En «galaxia» solo deduce la velocidad de giro cuando falta rotacion_kms. */
  masa_msol?: NumeroDato;
};

interface DatosPorTipo {
  estrella: DatosEstelares & {
    /** Logaritmo decimal de la gravedad superficial en cm/s². */
    logg_cgs?: NumeroDato;
  };
  pulsar: DatosGiro & DatosOrbitales & {
    /** Masa en masas solares. */
    masa_msol?: NumeroDato;
  };
  magnetar: DatosGiro;
  agujero: DatosAgujero;
  cuasar: DatosAgujero;
  enana: DatosEstelares & DatosGiro & DatosOrbitales & {
    /** Radio en km. */
    radio_km?: NumeroDato;
    /** Campo magnético máximo en gauss. */
    campo_max_g?: NumeroDato;
    /** Radio del planeta en radios de la enana. */
    planeta_radios?: NumeroDato;
  };
  marron: DatosEstelares & TemperaturasExtremas;
  joven: DatosEstelares & {
    /** Tamaño del disco en unidades astronómicas. */
    disco_ua?: NumeroDato;
  };
  pulsante: DatosEstelares & TemperaturasExtremas & {
    /** Periodo de pulsación en días. */
    periodo_pulso_d?: NumeroDato;
    /** Diámetro angular en milisegundos de arco. */
    diametro_mas?: NumeroDato;
    /** Radio mínimo en radios solares. Si llega mayor que radio_max_rsol se ordenan; la amplitud se acota al 60 %. */
    radio_min_rsol?: NumeroDato;
    /** Radio máximo en radios solares. Si llega menor que radio_min_rsol se ordenan; la amplitud se acota al 60 %. */
    radio_max_rsol?: NumeroDato;
  };
  doble: DatosBinarios;
  nova: DatosBinarios & DatosExplosion;
  supernova: DatosExplosion & DatosExtendidos & {
    /** Clase espectral de la supernova, por ejemplo «Ia». */
    clase?: string | null;
    /** Radio de la progenitora en radios solares. */
    radio_previo_rsol?: NumeroDato;
    /** Radio del anillo en cm. */
    anillo_cm?: NumeroDato;
    /** Expansión en porcentaje anual. */
    expansion_pct?: NumeroDato;
  };
  extrema: DatosEstelares & DatosOrbitales & {
    /** Razón entre los radios ecuatorial y polar, adimensional. */
    achatamiento?: NumeroDato;
    /** Velocidad de giro en el ecuador en km/s: con la masa y el radio, da el achatamiento. */
    velocidad_giro_kms?: NumeroDato;
  };
  planetaria: DatosEstelares & DatosExtendidos & {
    /** Temperatura efectiva mínima de la estrella central en K. */
    teff_minima_k?: NumeroDato;
  };
  fusion: DatosBinarios & DatosExplosion & {
    /** Masa total inicial en masas solares. */
    masa_total_msol?: NumeroDato;
    /** Masa final en masas solares. */
    masa_final_msol?: NumeroDato;
    /** Corrimiento al rojo, adimensional. */
    corrimiento?: NumeroDato;
    /** Límite inferior de la energía en erg. */
    energia_min_erg?: NumeroDato;
  };
  sistema: {
    /** Bordes de un cinturón de piedras sin masa, en ua. */
    cinturon_min_ua?: NumeroDato;
    cinturon_max_ua?: NumeroDato;
  };
  cumulo: DatosExtendidos & {
    /** Masa en masas solares. */
    masa_msol?: NumeroDato;
    /** Número de estrellas. */
    estrellas?: NumeroDato;
    /** Edad en años. */
    edad_anios?: NumeroDato;
  };
  galaxia: DatosGalaxia & {
    /** Número de brazos. */
    brazos?: NumeroDato;
    /** Inclinación de los brazos en grados. */
    paso_gr?: NumeroDato;
    /** Semieje de la barra en kpc. */
    barra_kpc?: NumeroDato;
    /** Parte de la luz en el bulbo, de 0 a 1. */
    bulbo?: NumeroDato;
    /** Elipticidad de una galaxia elíptica, de 0 a 1. */
    elipticidad?: NumeroDato;
  };
  colision: DatosGalaxia & {
    /** La segunda galaxia: masa, radio visible, escala del disco y giro. */
    masa2_msol?: NumeroDato;
    radio2_kpc?: NumeroDato;
    escala2_kpc?: NumeroDato;
    rotacion2_kms?: NumeroDato;
    /** Distancia del primer paso en kpc, y excentricidad de la órbita. */
    pericentro_kpc?: NumeroDato;
    excentricidad?: NumeroDato;
    /** Discos respecto del plano de la órbita, en grados. */
    inclinacion_gr?: NumeroDato;
    periastro_gr?: NumeroDato;
    inclinacion2_gr?: NumeroDato;
    periastro2_gr?: NumeroDato;
    /** En lugar del pericentro (manda si vienen ambos): separación de hoy en kpc; velocidades en km/s opcionales (sin ellas valen 0). */
    separacion_kpc?: NumeroDato;
    velocidad_radial_kms?: NumeroDato;
    velocidad_tangencial_kms?: NumeroDato;
    /** Millones de años para la imagen fija, acotado a los límites del encuentro: desde el primer paso o, con separacion_kpc, desde la separación dada (sin él, 0). */
    tiempo_ma?: NumeroDato;
  };
  disrupcion: {
    /** Masa del agujero en masas solares. */
    masa_msol?: NumeroDato;
    /** Masa y radio de la estrella. */
    masa2_msol?: NumeroDato;
    radio2_rsol?: NumeroDato;
    /** Radio de marea entre distancia de paso. Desde 1; con menos se calcula como 1, con el aviso penetracion-minima. */
    penetracion?: NumeroDato;
  };
}

/** En un sistema, los datos van en cada cuerpo: `datos` solo hace falta para el cinturón. */
interface ObjetoSistema<Cuerpos = Cuerpo[] | Record<string, Cuerpo> | string> extends ObjetoComun<'sistema'> {
  datos?: Datos & DatosPorTipo['sistema'];
  /** Hasta 64 cuerpos. Si una actualización rebasa los 64 cuerpos, describir() incluye el aviso cuerpos-omitidos; cada cuerpo deja de contarse al retirarlo con null o cuando vuelve a enviarse y cabe. */
  cuerpos: Cuerpos;
  /** Con false, sin la corrección de la relatividad general. */
  relatividad?: boolean;
}
type ObjetoDe<T extends Tipo> = T extends 'sistema' ? ObjetoSistema
  : T extends TipoSinDatos ? ObjetoSinDatos<T, Datos & DatosPorTipo[T]> : ObjetoTipo<T, Datos & DatosPorTipo[T]>;
export type Objeto = ObjetoDe<Tipo>;
type ObjetoLeido = (Exclude<Objeto, ObjetoSistema> | ObjetoSistema<(Cuerpo & { id: string; alrededor?: string })[]>) & { id?: string };
/** Lo mismo, sin poder modificarlo a ninguna profundidad. */
export type SoloLectura<T> = T extends object ? { readonly [K in keyof T]: SoloLectura<T[K]> } : T;
/** Los tipos que se pueden simular sin dibujarlos. */
export type TipoSimulado = 'sistema' | 'cumulo' | 'galaxia' | 'colision' | 'disrupcion';
export type ObjetoSimulado = ObjetoDe<TipoSimulado>;

export interface Zona { x: number; y: number; lado: number; }
export interface Opciones {
  /** Idioma de avisos y errores ('es' o 'en'). Queda fijo al crear la escena. */
  idioma?: Idioma;
  vista?: Vista;
  curvatura?: boolean;
  /** Empieza detenida con false o si el sistema pide movimiento reducido, incluso con true. */
  movimiento?: boolean;
  inclinacion?: number;
  encuadre?: Zona;
  /** Valor de CSS touch-action mientras dura la escena. Si se omite, se respeta el del CSS o, si no hay, 'pan-y'. */
  tacto?: string;
  /** Por defecto, 'auto' ajusta la densidad según el ritmo de dibujo. */
  calidad?: Calidad;
  /** Con 'girar' no acerca; con false no escucha el puntero, la rueda ni el teclado. */
  gestos?: boolean | 'girar';
}
export interface Aviso { clave: string; texto: string; clase: 'calculado' | 'supuesto' | 'ilustrativo' | 'advertencia'; }
export interface Descripcion {
  tipo: string;
  subtipo: string | null;
  faltan: string[];
  avisos: Aviso[];
  /** Datos de entrada usados en la descripción. La biblioteca desconoce si provienen de observaciones o de modelos. */
  recibidos: string[];
  calculados: Record<string, number>;
  /** factor: segundos reales por cada segundo de la imagen. Falta en las fusiones. */
  ritmo: { clase: 'giro' | 'orbita' | 'pulso' | 'fusion' | 'simulacion'; segundos: number; factor?: number } | null;
}
export interface CuerpoSimulado {
  id: string;
  nombre: string | Record<string, string> | null;
  tipo: string | null;
  masa_msol: number;
  /** En las unidades de longitud de la simulación. */
  posicion: number[];
  velocidad_kms: number[] | null;
  orbita: { semieje: number; excentricidad: number; inclinacion_gr: number; periodo: number } | null;
}
export interface Suceso {
  tipo: 'choque';
  tiempo: number;
  queda: string;
  absorbido: string;
}
/** Una simulación en marcha. Tiempo y longitud en sus unidades: 'd' y 'ua', 'ma' (millones de años) y 'pc', 'ma' y 'kpc', o 'd' y 'rsol'. */
export interface Simulacion {
  readonly unidades: { longitud: string; tiempo: string };
  readonly tiempo: number;
  /** Principio y fin, en las que tienen; null si sigue sin fin. */
  readonly limites: [number, number] | null;
  /** Unidades de tiempo por segundo de imagen. */
  readonly ritmo: number;
  /** Choques de cuerpos, con el momento en que ocurrieron. */
  readonly eventos: Suceso[];
  readonly cuerpos: CuerpoSimulado[];
  /** Posición y brillo de cada punto de luz, seguidos. Es un arreglo vivo que cambia en cada paso: cópialo si necesitas conservarlo. */
  readonly puntos: { cantidad: number; datos: Float32Array } | null;
  /** Solo en una estrella destrozada: parte del gas que ya volvió al agujero, de 0 a 1. */
  readonly regreso?: number;
}
export interface SimulacionSuelta extends Simulacion {
  avanzar(dt: number): boolean;
  reiniciar(): void;
  actualizar(cambios: Record<string, unknown>): boolean;
  /** Energía total en «sistema» y «cumulo»; null en las demás simulaciones. */
  energia(): number | null;
  /** Momento angular en «sistema» y «cumulo»; null en las demás simulaciones. */
  giro(): number[] | null;
}
export interface Fallo extends Error {
  codigo: 'lienzo' | 'tipo' | 'datos' | 'webgl' | 'destruida';
  faltan?: string[];
  /** Motivo cuando codigo es 'webgl'. 'sombreador' abarca también no poder crear los recursos de dibujo. */
  motivo?: 'contexto' | 'precision' | 'sombreador';
}
/** Escena en un lienzo. El lienzo emite alondra:perdida al perder WebGL y alondra:lista después de dibujar el primer cuadro con el contexto recuperado. */
export interface Escena {
  /** Dibuja otro objeto. Espera si actualizar() pide otro sombreador y se rechaza si falla: si falla la validación o la preparación del sombreador, sigue el objeto anterior; si falla el inicio de la nueva escena, objeto puede quedar en null. */
  cambiar(objeto: Objeto | SoloLectura<Objeto>): Promise<boolean>;
  /** Cambia solo los datos que llegan. null quita un dato; lo que no se entiende se ignora. Devuelve false, y conserva la imagen, si con ellos no se puede dibujar. */
  actualizar(cambios: Record<string, unknown>, opciones?: { /** Milisegundos hasta llegar a los datos nuevos; 250 si se omite y 0 para saltar. */ duracion?: number } | null): boolean;
  destruir(): void;
  pausar(si?: boolean): void;
  congelar(si?: boolean): void;
  girar(x: number, y: number): void;
  /** Selecciona la calidad. Devuelve false si el nombre es inválido. */
  ajustar(calidad: Calidad): boolean;
  /** Multiplica la ampliación y devuelve el resultado, entre 0.5 y 4; en las simulaciones, con límites más amplios. */
  acercar(factor: number): number;
  /** Recupera la orientación inicial y la ampliación 1. */
  restablecer(): void;
  encuadrar(zona: Zona | null): boolean;
  ver(vista: Vista): boolean;
  curvar(si?: boolean): void;
  capturar(ancho: number, alto: number, zona: Zona | null, copiar: (lienzo: HTMLCanvasElement) => void): boolean;
  /** Lienzo nuevo con la imagen, o null si no cabe o el lienzo aún no se midió. No depende del tamaño en pantalla y sirve oculto si ya se midió. */
  imagen(ancho: number, alto: number, fondo?: string): HTMLCanvasElement | null;
  describir(): Descripcion | null;
  /** Copia fija de lo que se dibuja: no se puede modificar. Para cambiar un dato, usa actualizar() o datos. */
  readonly objeto: SoloLectura<ObjetoLeido> | null;
  /** Datos actuales. Asignar uno equivale a actualizar(). */
  readonly datos: Record<string, any>;
  readonly vista: Vista;
  readonly curvatura: boolean;
  readonly enPausa: boolean;
  /** Modo de calidad seleccionado. */
  readonly calidad: Calidad;
  /** Ampliación actual. */
  readonly ampliacion: number;
  /** Simulaciones: veces su ritmo propio; negativo, hacia atrás. Vuelve a 1 al cambiar a otro objeto; se conserva con el mismo tipo e id y con actualizar(). */
  correr(veces: number): boolean;
  /** Simulaciones: va al momento acotado a sus límites y dibuja donde quedó. Devuelve false si se queda a medias. Sin número, vuelve a empezar. */
  ir(momento?: number): boolean;
  /** Sistemas: centra la vista en un cuerpo; null, en todo el sistema. */
  seguir(id: Identificador): boolean;
  readonly simulacion: (Simulacion & { velocidad: number; seguido: string | null }) | null;
}

export const VERSION: string;
export const TIPOS: readonly Tipo[];
export const SUBTIPOS: { readonly [tipo: string]: readonly string[] };
export function crear(lienzo: HTMLCanvasElement, objeto: Objeto | SoloLectura<Objeto>, opciones?: Opciones | null): Promise<Escena>;
export function describir(objeto: Objeto | SoloLectura<Objeto>, opciones?: { idioma?: Idioma; vista?: Vista; curvatura?: boolean } | null): Descripcion;
export function faltan(objeto: Objeto | SoloLectura<Objeto>): string[];
/** La física de una simulación, sin dibujarla. */
export function simular(objeto: ObjetoSimulado | SoloLectura<ObjetoSimulado>, opciones?: { idioma?: Idioma } | null): SimulacionSuelta;
export function frase(clave: string, idioma?: Idioma): string;
interface EstrellaCompleta {
  ok: boolean;
  faltan: string[];
  derivados: string[];
  teff_k: number | null;
  logg_cgs: number | null;
  radio_rsol: number | null;
}
interface PotencialRoche {
  m1: number;
  m2: number;
  l1: number;
  potencial1: number;
  potencial2: number;
  omega(x: number, z?: number): number;
}
/** Órbita circular de dos estrellas. «llenado» es el radio entre el de su lóbulo: con 1 empieza a perder gas. */
export interface Orbita {
  separacion_rsol: number;
  periodo_orbital_d: number;
  lobulo_rsol: number;
  lobulo2_rsol: number;
  orbital_kms: number;
  orbital2_kms: number;
  llenado?: number;
  llenado2?: number;
}
interface Fisica {
  positivo(valor: unknown): boolean;
  completar(datos?: Record<string, unknown> | null): EstrellaCompleta;
  granulos(estrella: EstrellaCompleta | null): number;
  atmosfera(estrella: EstrellaCompleta | null): 'ninguna' | 'envoltura' | 'corona' | null;
  integrarPlanck(temperatura: number): { rgb: number[]; logPico: number };
  colorTemperatura(temperatura: number): number[];
  tablaPlanck(): { pixeles: Uint8Array; rango: number };
  derivar(datos?: Record<string, unknown> | null, tipo?: Tipo): Record<string, number>;
  giro(periodo: number): { segundos: number; factor: number } | null;
  roche(masa1: number, masa2: number): PotencialRoche;
  caida(roche: PotencialRoche, radioDisco: number, muestras?: number): number[];
  separacion(masa: number, dias: number): number;
  lobulo(masa1: number, masa2: number): number;
  /** Las dos masas con que se dibuja una pareja: la razón entre ellas se limita a 10 000. */
  dibujables(masa1: number, masa2: number): [number, number];
  periodoOrbital(masa: number, separacion: number): number;
  orbita(datos?: Record<string, unknown> | null): Orbita | null;
  /** Potencial de Roche en la superficie de la estrella 2, con un volumen igual al de una esfera de ese radio. Radio en separaciones. */
  superficie(masa1: number, masa2: number, radio: number): number;
  /** Igual que superficie, con el potencial ya calculado. */
  superficieEn(roche: PotencialRoche, radio: number): number;
  /** Distancia del centro de la estrella 2 a la superficie de ese potencial en una dirección, sin pasar del plano de L1. En separaciones. */
  alcance(roche: PotencialRoche, potencial: number, coseno: number, vertical: number): number;
  /** Cubo del radio de la esfera con el mismo volumen que la superficie de ese potencial alrededor de la estrella 2. */
  radioCubico(roche: PotencialRoche, potencial: number): number;
  /** El mismo potencial visto desde la otra estrella: intercambia 1 y 2. */
  espejo(roche: PotencialRoche): PotencialRoche;
  /** Distancia mínima a la que pasa de la estrella 1 el gas que pierde la 2, en separaciones. */
  acercamiento(masa1: number, masa2: number): number;
  /** Cuánto se funden dos estrellas en contacto, de 0 a 1. Radios en separaciones. */
  contacto(masa1: number, masa2: number, radio: number, radio2: number): number;
  /** Radio ecuatorial entre radio polar de una estrella que gira. Masa y radio solares, velocidad en km/s. */
  achatamiento(masa: number, radio: number, velocidad: number): number | null;
  readonly T_SOL: number;
  readonly LOGG_SOL: number;
  readonly GRANULOS_SOL: number;
  readonly MUESTRAS: number;
  readonly LOG_T_MIN: number;
  readonly RANGO_LOG_T: number;
  readonly FACTOR_T_CENTRO: number;
  readonly RS_SOL_KM: number;
  readonly UA_KM: number;
  readonly PC_AL: number;
  readonly ANIO_S: number;
  readonly RADIO_SOL_KM: number;
  readonly PC_KM: number;
  readonly LUZ_SOL_ERG: number;
  readonly GRAVEDAD_SOL: number;
  readonly INERCIA: number;
  readonly RADIO_NEUTRONES_KM: number;
  readonly PERIODO_MIN: number;
  readonly RSOL_POR_UA: number;
}
/** Piezas sueltas. Solo «fisica» lleva tipos: las demás son el interior de la biblioteca y pueden cambiar en cualquier versión. */
export const partes: Record<'estrella' | 'aspectos' | 'escenas' | 'compactos' | 'simulacion' | 'universo', any> & { fisica: Fisica };

declare const Alondra: {
  VERSION: typeof VERSION;
  TIPOS: typeof TIPOS;
  SUBTIPOS: typeof SUBTIPOS;
  crear: typeof crear;
  describir: typeof describir;
  simular: typeof simular;
  frase: typeof frase;
  faltan: typeof faltan;
  partes: typeof partes;
};
export default Alondra;
