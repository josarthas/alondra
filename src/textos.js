'use strict';
// Cada mensaje tiene su clase de aviso, texto en español y texto en inglés.
const MENSAJES = {
  'estrella-activa': [
    'ilustrativo',
    'Vista dramatizada: el contraste, las regiones activas y las erupciones son inventados.',
    'Dramatized view: the contrast, active regions and eruptions are invented.'
  ],
  'estrella-activa-caliente': [
    'ilustrativo',
    'Vista dramatizada: el contraste es inventado. No se dibujan regiones activas ni erupciones, porque no se esperan en una estrella tan caliente.',
    'Dramatized view: the contrast is invented. No active regions or eruptions are drawn, because none are expected in such a hot star.'
  ],
  'estrella-natural': [
    'ilustrativo',
    'El color se calcula con la temperatura y se realza. Las zonas de gas, el halo y las erupciones son inventados.',
    'The color is computed from the temperature and enhanced. The gas patches, the halo and the eruptions are invented.'
  ],
  'estrella-natural-caliente': [
    'ilustrativo',
    'El color se calcula con la temperatura y se realza. El resplandor es ilustrativo.',
    'The color is computed from the temperature and enhanced. The glow is illustrative.'
  ],
  'estrella-disco': [
    'calculado',
    'El disco se calcula con los datos de la estrella, sin corona ni erupciones.',
    'The disk is computed from the data of the star, with no corona or eruptions.'
  ],
  'radio-calculado': [
    'calculado',
    'El radio se calcula con la temperatura y la luminosidad.',
    'The radius is computed from the temperature and luminosity.'
  ],
  'gravedad-calculada': [
    'calculado',
    'La gravedad se calcula con la masa y el radio.',
    'The gravity is computed from the mass and radius.'
  ],
  'ilustrativo': [
    'ilustrativo',
    'Recreación a partir de datos, no una fotografía: colores y movimiento ilustrativos.',
    'Recreation based on data, not a photograph: colors and motion are illustrative.'
  ],
  'curvatura': [
    'calculado',
    'La curvatura de la luz se calcula; el entorno y los colores son ilustrativos.',
    'The bending of light is computed; the surroundings and colors are illustrative.'
  ],
  'sin-curvatura': [
    'ilustrativo',
    'Esquema sin la curvatura de la luz: así no se vería en la realidad.',
    'Diagram without the bending of light: it would not really look like this.'
  ],
  'ajuste-propio': [
    'ilustrativo',
    'Aspecto ajustado a mano en los datos del objeto.',
    'Appearance set by hand in the data of the object.'
  ],
  'campo-inclinado': [
    'ilustrativo',
    'La inclinación del campo magnético es inventada.',
    'The tilt of the magnetic field is invented.'
  ],
  'haces': [
    'ilustrativo',
    'La inclinación y el ancho de los haces son inventados.',
    'The tilt and width of the beams are invented.'
  ],
  'sin-frenado': [
    'supuesto',
    'Sin el frenado del giro no se sabe cuánta energía pierde: no se dibuja nube.',
    'Without its spin-down rate, its energy loss is unknown: no nebula is drawn.'
  ],
  'magnetar': [
    'ilustrativo',
    'Las grietas, las ráfagas y la inclinación son inventadas.',
    'The cracks, the bursts and the tilt are invented.'
  ],
  'sin-disco': [
    'supuesto',
    'Sin disco: los datos no indican que esté tragando gas. Así, casi no se ve: solo desvía la luz de las estrellas del fondo.',
    'No disk: the data do not show that it is accreting gas. It is nearly invisible: it only bends the light of background stars.'
  ],
  'disco': [
    'ilustrativo',
    'El tamaño y la inclinación del disco son inventados.',
    'The size and tilt of the disk are invented.'
  ],
  'cuasar': [
    'ilustrativo',
    'El disco y el viento de gas son inventados. No se dibuja chorro: los datos no dicen si lo tiene.',
    'The disk and the gas wind are invented. No jet is drawn: the data do not say whether it has one.'
  ],
  'gas': [
    'ilustrativo',
    'La forma del gas es inventada.',
    'The shape of the gas is invented.'
  ],
  'nubes': [
    'ilustrativo',
    'Las bandas de nubes son inventadas.',
    'The cloud bands are invented.'
  ],
  'sin-temperatura': [
    'supuesto',
    'Sin temperatura en los datos: el color es supuesto.',
    'No temperature in the data: the color is assumed.'
  ],
  'pulso': [
    'ilustrativo',
    'Cuánto se hincha es inventado.',
    'How much it swells is invented.'
  ],
  'achatamiento-calculado': [
    'calculado',
    'El achatamiento se calcula con la masa, el radio y la velocidad de giro.',
    'The flattening is computed from the mass, the radius and the rotation speed.'
  ],
  'mareas': [
    'calculado',
    'La forma de cada estrella se calcula con las dos masas: la gravedad de la otra la estira.',
    'The shape of each star is computed from both masses: the gravity of the other one stretches it.'
  ],
  'contacto-supuesto': [
    'supuesto',
    'Falta algún radio: cuánto se funden las dos estrellas es supuesto.',
    'A radius is missing: how much the two stars overlap is assumed.'
  ],
  'achatamiento': [
    'supuesto',
    'El achatamiento es supuesto.',
    'The flattening is assumed.'
  ],
  'nube': [
    'ilustrativo',
    'La forma de la nube de gas es inventada.',
    'The shape of the gas cloud is invented.'
  ],
  'nebulosa': [
    'ilustrativo',
    'La forma y la inclinación de la nebulosa son inventadas.',
    'The shape and tilt of the nebula are invented.'
  ],
  'anillos': [
    'ilustrativo',
    'Los anillos del disco son inventados y no se dibuja chorro.',
    'The rings of the disk are invented, and no jet is drawn.'
  ],
  'onda': [
    'calculado',
    'El giro y el número de vueltas salen de las masas; el dibujo de la onda es ilustrativo.',
    'The rotation and number of orbits come from the masses; the drawn wave is illustrative.'
  ],
  'masa-final': [
    'supuesto',
    'La masa final se supone un 5 % menor que la suma.',
    'The final mass is assumed to be 5% less than the sum.'
  ],
  'fusion': [
    'ilustrativo',
    'El tamaño de los cuerpos y la nube de la explosión son inventados.',
    'The size of the bodies and the explosion cloud are invented.'
  ],
  'temperatura-por-masa': [
    'supuesto',
    'Falta alguna temperatura: ese color se supone por la masa.',
    'A temperature is missing: that color is assumed from the mass.'
  ],
  'compacta-supuesta': [
    'supuesto',
    'La estrella que recibe el gas se supone compacta y su tamaño está ampliado.',
    'The star receiving the gas is assumed to be compact, and its size is enlarged.'
  ],
  'compacta-ampliada': [
    'ilustrativo',
    'La estrella que recibe el gas se amplía para que se vea.',
    'The star receiving the gas is enlarged so that it can be seen.'
  ],
  'companera-sin-temperatura': [
    'supuesto',
    'Sin la temperatura de la estrella que pierde gas, su color es supuesto.',
    'Without the temperature of the star losing gas, its color is assumed.'
  ],
  'separadas': [
    'supuesto',
    'Se dibujan como dos estrellas que no intercambian gas: los datos no indican otra cosa.',
    'Drawn as two stars that do not exchange gas: the data do not indicate otherwise.'
  ],
  'radio-por-masa': [
    'supuesto',
    'Cuando falta un radio, se estima a partir de la masa.',
    'A missing radius is estimated from the mass.'
  ],
  'estrellas-ampliadas': [
    'ilustrativo',
    'Las estrellas se amplían para que se vean; la distancia entre ellas es mucho mayor.',
    'The stars are enlarged so that they can be seen; the distance between them is much greater.'
  ],
  'sim-sistema': [
    'calculado',
    'Las órbitas salen de la gravedad entre todos los cuerpos, con la masa de cada uno. No son dibujos que se repiten.',
    'The orbits come from the gravity among all the bodies, using the mass of each one. They are not looping drawings.'
  ],
  'tamanos-ampliados': [
    'ilustrativo',
    'Los cuerpos se dibujan mucho más grandes de lo que se verían a la escala de sus órbitas. El aspecto de los planetas es ilustrativo.',
    'The bodies are drawn much larger than they would look at the scale of their orbits. The look of the planets is illustrative.'
  ],
  'distancias-comprimidas': [
    'ilustrativo',
    'Las distancias se comprimen para que quepan las órbitas pequeñas y las grandes: las de fuera están más lejos de lo que parece.',
    'The distances are compressed so that small and large orbits fit together: the outer ones are farther away than they look.'
  ],
  'relatividad': [
    'calculado',
    'La gravedad incluye la primera corrección de la relatividad general, que hace girar poco a poco las órbitas.',
    'Gravity includes the first correction from general relativity, which slowly rotates the orbits.'
  ],
  'posicion-supuesta': [
    'supuesto',
    'Los datos no dicen en qué punto de su órbita está algún cuerpo: se le da uno cualquiera.',
    'The data does not say where some body is along its orbit: an arbitrary point is used.'
  ],
  'sin-masa': [
    'supuesto',
    'Algún cuerpo no trae masa: sigue la gravedad de los demás, pero no los atrae.',
    'Some body has no mass: it follows the gravity of the others but does not pull on them.'
  ],
  'cinturon': [
    'supuesto',
    'El cinturón usa 2200 piedras repartidas al azar entre los dos bordes. Responden a la gravedad, pero no son objetos conocidos.',
    'The belt uses 2200 rocks placed at random between its two edges. They respond to gravity, but they are not known objects.'
  ],
  'sim-cumulo': [
    'calculado',
    'En un cúmulo abierto, cada estrella atrae a todas las demás. Los acercamientos muy estrechos se suavizan.',
    'In an open cluster, every star attracts all the others. Very close encounters are softened.'
  ],
  'sim-globular': [
    'calculado',
    'En un cúmulo globular, las estrellas se mueven en el potencial medio del cúmulo.',
    'In a globular cluster, the stars move in the cluster’s mean potential.'
  ],
  'tragada': [
    'calculado',
    'La estrella pasa a menos de dos radios del horizonte: el agujero la captura y no queda gas que regrese. Se supone un agujero sin giro, y la caída final es aproximada.',
    'The star passes within two horizon radii: the black hole captures it and no gas is left to return. The hole is assumed not to spin, and the final plunge is approximate.'
  ],
  'edad-supuesta': [
    'supuesto',
    'Sin edad, se supone de 100 millones de años para un cúmulo abierto y de 12 000 millones para uno globular. Cambia qué estrellas brillan más y su color.',
    'Without an age, 100 million years is assumed for an open cluster and 12 billion for a globular one. It changes which stars shine brightest and their color.'
  ],
  'cumulo-muestra': [
    'supuesto',
    'Las estrellas son una muestra inventada con la masa y el tamaño del cúmulo, repartidas según el modelo de Plummer. No son sus estrellas reales.',
    'The stars are an invented sample with the mass and size of the cluster, laid out with the Plummer model. They are not its real stars.'
  ],
  'sim-galaxia': [
    'supuesto',
    'Las estrellas siguen una curva de giro fija, pero se colocan al azar: su lugar es inventado.',
    'The stars follow a fixed rotation curve, but are placed at random: their positions are invented.'
  ],
  'galaxia-polvo': [
    'ilustrativo',
    'El polvo y las zonas rosadas son inventados.',
    'The dust and pink regions are invented.'
  ],
  'rotacion-por-masa': [
    'supuesto',
    'Sin velocidad de giro en los datos, se estima con la masa y el radio.',
    'Without a rotation speed in the data, it is estimated from the mass and radius.'
  ],
  'brazos': [
    'calculado',
    'Los brazos son zonas donde las órbitas se juntan: las estrellas entran y salen de ellos. Su número y su inclinación vienen de los datos.',
    'The arms are places where the orbits crowd together: stars move in and out of them. Their number and pitch come from the data.'
  ],
  'brazos-supuestos': [
    'supuesto',
    'Los brazos son zonas donde las órbitas se juntan: las estrellas entran y salen de ellos. Falta su número, su inclinación o el largo de la barra, y se suponen.',
    'The arms are places where the orbits crowd together: stars move in and out of them. Their number, their pitch or the length of the bar is missing, and is assumed.'
  ],
  'radio-por-escala': [
    'calculado',
    'El radio visible se calcula como 3.5 veces la escala del disco.',
    'The visible radius is computed as 3.5 times the disk scale length.'
  ],
  'sim-colision': [
    'calculado',
    'Los dos halos se atraen y se frenan al cruzarse, y arrastran 19 200 estrellas de prueba sin masa propia. Las colas de marea salen del cálculo. El primer paso es fiable; el momento de la fusión puede errar en un 50 %.',
    'The two halos attract and slow each other as they cross, carrying 19,200 test stars with no mass of their own. The tidal tails come out of the calculation. The first passage is reliable; the merger time can be off by 50%.'
  ],
  'galaxia-ilustrativa': [
    'supuesto',
    'Las estrellas de cada disco se reparten al azar y sus colores son ilustrativos. No se calculan el gas ni el nacimiento de estrellas.',
    'The stars in each disk are placed at random and their colors are illustrative. Gas and star formation are not computed.'
  ],
  'halo-supuesto': [
    'supuesto',
    'Sin la velocidad de giro no se sabe cómo se reparte la masa: se supone un halo algo menor que el disco visible.',
    'Without the rotation speed, the layout of the mass is unknown: a halo slightly smaller than the visible disk is assumed.'
  ],
  'sim-marea': [
    'calculado',
    'Al cruzar el radio de marea, cada porción de la estrella sigue su propia órbita alrededor del agujero negro: parte regresa y parte escapa.',
    'Once it crosses the tidal radius, each piece of the star follows its own orbit around the black hole: some returns and some escapes.'
  ],
  'marea-disco': [
    'ilustrativo',
    'El disco que forma el gas al regresar es ilustrativo, y las distancias se comprimen para que quepan el agujero y la corriente.',
    'The disk formed by the returning gas is illustrative, and the distances are compressed so that both the hole and the stream fit.'
  ],
  'tiempo-variable': [
    'ilustrativo',
    'El tiempo corre cada vez más rápido: el paso junto al agujero dura horas y el regreso del gas, semanas.',
    'Time runs faster and faster: the passage by the hole takes hours and the return of the gas takes weeks.'
  ],
  'penetracion-supuesta': [
    'supuesto',
    'No se sabe a qué distancia pasó la estrella: se supone que justo en el radio de marea.',
    'The closest distance of the star is unknown: it is assumed to be exactly the tidal radius.'
  ],
  'penetracion-minima': [
    'advertencia',
    'Con una penetración menor que 1, el paso más cercano queda fuera del radio de marea. El modelo usa 1 como mínimo para calcular el acercamiento y decidir si el agujero negro captura a la estrella.',
    'With a penetration below 1, the closest approach is outside the tidal radius. The model uses a minimum of 1 to calculate the approach and determine whether the black hole captures the star.'
  ],
  'id-impreciso': [
    'advertencia',
    'Un identificador llegó como número y perdió precisión. Envíalo como texto para conservar todos sus caracteres.',
    'An identifier arrived as a number and lost precision. Send it as text to preserve all its characters.'
  ],
  'fuera-de-rango': [
    'advertencia',
    'Estos datos tienen un valor que ningún astro puede tener y se tomaron como si faltaran:',
    'These data have a value that no astronomical object can have and were treated as missing:'
  ],
  'cuerpos-omitidos': [
    'supuesto',
    'Cuerpos omitidos por el límite de 64:',
    'Bodies omitted because of the 64-body limit:'
  ],
  'error-lienzo': [
    null,
    'El primer argumento debe ser un elemento canvas de una página.',
    'The first argument must be a canvas element in a page.'
  ],
  'error-tipo': [
    null,
    'Tipo de objeto desconocido:',
    'Unknown type of object:'
  ],
  'error-datos': [
    null,
    'Faltan datos para dibujar el objeto:',
    'Missing data to draw the object:'
  ],
  'error-webgl': [
    null,
    'Este navegador no pudo preparar la recreación con WebGL.',
    'This browser could not prepare the WebGL rendering.'
  ],
  'error-webgl-contexto': [
    null,
    'No hay un contexto WebGL disponible.',
    'No WebGL context is available.'
  ],
  'error-webgl-precision': [
    null,
    'WebGL no admite precisión alta en los fragmentos.',
    'WebGL does not support high precision in fragment shaders.'
  ],
  'error-webgl-sombreador': [
    null,
    'WebGL no pudo preparar el sombreador.',
    'WebGL could not prepare the shader.'
  ],
  'error-destruida': [
    null,
    'La escena ya se destruyó.',
    'The scene has already been destroyed.'
  ]
};
const FRASES = Object.fromEntries(Object.entries(MENSAJES).map(([clave, [, es, en]]) => [clave, [es, en]]));
const IDIOMAS = ['es', 'en'];
const frase = (clave, idioma) => Object.hasOwn(FRASES, clave) ? FRASES[clave][Math.max(0, IDIOMAS.indexOf(idioma))] : '';
const claseAviso = clave => Object.hasOwn(MENSAJES, clave) ? MENSAJES[clave][0] : null;
module.exports = { FRASES, IDIOMAS, frase, claseAviso };
