'use strict';
// Sistemas de estrellas, planetas, lunas y agujeros negros, todos contra todos, con choques y un cinturón sin masa.
const { UNIDADES, TAU, deElementos, aElementos, Cuerpos } = require('./gravedad.js');
const { positivo } = require('./fisica.js');
const { mezclar, azar, campana, crearPuntos, pintarPunto } = require('./puntos.js');
const { recordado } = require('./memoria.js');
const { ESTADO, ORBITALES, masaDe, radioDe, conOrbita, centroDe, cambiarIds, ordenar, situar, poblar, encimados, orbitaDe } = require('./cuerpos.js');

const HUELLA = 150;                 // puntos del camino recorrido que se dibujan de cada cuerpo
const MAX_TRAMOS = 2500;            // tramos por llamada a avanzar, cada uno de una fracción de la órbita más corta
const TRAMOS_POR_ORBITA = 60;
const MAX_EVALUACIONES = 20000;     // cálculos de fuerzas por tramo antes de rendirse ante un acercamiento extremo
// Datos de una órbita y su elemento, en el orden en que se aplican.
const ANGULOS = [['excentricidad', 'e'], ['inclinacion_gr', 'i'], ['nodo_gr', 'nodo'], ['periastro_gr', 'periastro'], ['anomalia_gr', 'media']];

function sistema(o) {
  const U = UNIDADES.sistema;
  let lista, s, cinta, periodos, huellas, sucesos, alcance, ritmo, medido, absorbidos;
  const conRelatividad = () => o.relatividad !== false && o.relatividad !== 'false';
  const horizonte = m => 2 * U.G * m / U.c ** 2;

  function colocar() {
    s = new Cuerpos(U.G, U.c, { relatividad: conRelatividad() });
    lista = poblar(s, o.cuerpos).map(i => o.cuerpos[i]);
    s.centrar();
    s.alUnir = unir;
  }
  function unir(queda, va) {
    const a = lista[queda], b = lista[va];
    sucesos.push({ tipo: 'choque', tiempo: s.eventos.at(-1)?.tiempo ?? s.tiempo, queda: a.id, absorbido: b.id });
    for (const [k, v] of absorbidos) if (v === b.id) absorbidos.set(k, a.id);
    absorbidos.set(b.id, a.id);
    // Basta un agujero negro para que el remanente sea un agujero negro, con el horizonte de toda la masa.
    if (a.tipo === 'agujero' || b.tipo === 'agujero') {
      s.r[queda] = horizonte(s.m[queda]);
      if (a.tipo !== 'agujero') lista[queda] = { ...a, tipo: 'agujero' };
    }
    // Los que giraban alrededor del absorbido lo hacen ahora alrededor del que queda.
    lista = lista.map(c => c.alrededor ? { ...c, alrededor: cambiarIds(c.alrededor, id => id === b.id ? a.id : id) } : c).filter((_, i) => i !== va);
    huellas.splice(va, 1);
    medido = false;
  }
  // Los datos de un cuerpo hacia fuera, con «alrededor» como texto. Siempre el mismo objeto mientras no cambien.
  const publicos = new WeakMap();
  function datosDe(c) {
    if (!Array.isArray(c.alrededor)) return c;
    if (!publicos.has(c)) publicos.set(c, { ...c, alrededor: c.alrededor.join('+') });
    return publicos.get(c);
  }
  // Un id absorbido lleva al que lo absorbió, salvo que haya vuelto a la simulación.
  const destino = id => lista.some(l => l.id === id) ? id : absorbidos.get(id) ?? id;
  const esPrincipal = c => c.id === o.cuerpos[0].id;
  // A quién rodea. Sin decirlo, al primero de los datos.
  // En índices: un id podría llevar un «+», que en «alrededor» une a varios.
  const centroActual = c => c.alrededor ? centroDe(c, lista) : [lista.findIndex(l => l.id === destino(o.cuerpos[0].id))];
  // La órbita que un cuerpo sigue en este momento.
  function orbita(i) {
    const de = !esPrincipal(lista[i]) && (conOrbita(lista[i]) || lista[i].alrededor) ? centroActual(lista[i]).filter(j => j >= 0 && j !== i) : [];
    if (!de.length) return null;
    const centro = s.centro(de), mu = U.G * (centro.masa + s.m[i]);
    const r = aElementos(mu, s.x(i).map((p, k) => p - centro.x[k]), s.v(i).map((p, k) => p - centro.v[k]));
    return r && { ...r, centro, mu, rodea: de.length === 1 ? lista[de[0]].id : null, periodo: r.a > 0 ? TAU * Math.sqrt(r.a ** 3 / mu) : Infinity };
  }
  function medir() {
    medido = true;
    const orbitas = lista.map((_, i) => orbita(i)), escala = s.escala(), natural = Number.isFinite(escala) && escala > 0 ? TAU * escala : 1;
    const propios = orbitas.map(r => r && Number.isFinite(r.periodo) ? r.periodo : 0), validos = propios.filter(Boolean);
    const menor = validos.length ? Math.min(...validos) : natural, mayor = validos.length ? Math.max(...validos) : natural;
    periodos = propios.map(p => p || menor);
    return { orbitas, menor, mayor };
  }
  const lejos = (r, i) => r && r.a > 0 ? r.a * (1 + r.e) + Math.hypot(...r.centro.x) : Math.hypot(...s.x(i));
  function comenzar() {
    sucesos = [];
    absorbidos = new Map();
    huellas = o.cuerpos.map(() => []);
    colocar();
    const { orbitas, menor, mayor } = medir();
    // La vuelta más corta se ve pasar en unos segundos, y más deprisa si hay otras mucho más largas.
    ritmo = menor * (mayor / menor) ** 0.25 / 10;
    alcance = Math.max(...orbitas.map(lejos)) || 1;
    orbitas.forEach((r, i) => {
      // El camino ya recorrido se calcula con la órbita de partida; sin órbita, la huella crece desde cero.
      if (!r || !(r.a > 0)) return;
      for (let k = HUELLA; k > 0; k--) {
        const t = -k * r.periodo / 160, q = deElementos(r.mu, { ...r, media: r.media + TAU * t / r.periodo });
        huellas[i].push([s.tiempo + t, ...q.x.map((p, j) => p + r.centro.x[j] + r.centro.v[j] * t)]);
      }
    });
    sembrar();
  }
  // Piedras y hielo sin masa apreciable: siguen a los demás sin moverlos.
  function sembrar() {
    const { cinturon_min_ua: r0, cinturon_max_ua: r1 } = o.datos, dado = azar(o.id ?? 'sistema');
    cinta = null;
    if (!(positivo(r0) && r1 > r0)) return;
    const [principal] = centroActual({});
    if (principal < 0) return;
    const n = 2200, p = crearPuntos(n), x = new Float64Array(3 * n), v = new Float64Array(3 * n);
    const [cx, cv] = [s.x(principal), s.v(principal)], mu = U.G * s.m[principal];
    for (let i = 0; i < n; i++) {
      const a = Math.sqrt(r0 * r0 + dado() * (r1 * r1 - r0 * r0));
      const excentricidad = Math.min(0.3, 0.05 * Math.abs(campana(dado))), inclinacion = 0.04 * Math.abs(campana(dado));
      const q = deElementos(mu, { a, e: excentricidad, i: inclinacion, nodo: TAU * dado(), periastro: TAU * dado(), media: TAU * dado() });
      for (let k = 0; k < 3; k++) { x[3 * i + k] = q.x[k] + cx[k]; v[3 * i + k] = q.v[k] + cv[k]; }
      pintarPunto(p, i, 0, mezclar([0.75, 0.66, 0.56], [0.62, 0.68, 0.78], dado()), 0.6 + 0.6 * dado());
      p.x[4 * i + 3] = 0.35 + 0.4 * dado();
    }
    cinta = { puntos: p, x, v, n, paso: TAU * Math.sqrt(r0 ** 3 / mu) / 70 };
    alcance = Math.max(alcance, r1);
    copiar();
  }
  function copiar() {
    const { puntos: p, x, n } = cinta;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p.x[4 * i + k] = x[3 * i + k];
    p.version++;
  }
  // Los cuerpos con que se empuja, como están en ese momento: posiciones, masas y radios (por omisión, los de ahora).
  function empujar(h, cuerpos = s) {
    const { x, v, n, puntos } = cinta, { y, m, r } = cuerpos;
    for (let i = 0; i < n; i++) {
      const a = 3 * i;
      if (!puntos.x[4 * i + 3]) continue;
      for (let j = 0; j < cuerpos.n; j++) {
        const dx = y[3 * j] - x[a], dy = y[3 * j + 1] - x[a + 1], dz = y[3 * j + 2] - x[a + 2], r2 = dx * dx + dy * dy + dz * dz;
        if (r2 < r[j] * r[j]) { puntos.x[4 * i + 3] = 0; break; }
        const g = h * U.G * m[j] / (r2 * Math.sqrt(r2));
        v[a] += g * dx; v[a + 1] += g * dy; v[a + 2] += g * dz;
      }
    }
  }
  function registrar() {
    for (let i = 0; i < s.n; i++) {
      const h = huellas[i], ultimo = h[h.length - 1];
      // Hacia atrás en el tiempo, la huella se recoge.
      if (ultimo && s.tiempo < ultimo[0]) { while (h.length && h[h.length - 1][0] > s.tiempo) h.pop(); continue; }
      if (ultimo && s.tiempo - ultimo[0] < periodos[i] / 160) continue;
      h.push([s.tiempo, ...s.x(i)]);
      if (h.length > HUELLA) h.shift();
    }
  }
  // limite: milisegundos de trabajo por llamada (un cuadro de la animación). Lo que no alcance se deja.
  function avanzar(dt, limite) {
    const signo = Math.sign(dt), fin = s.tiempo + dt, hasta = limite ? Date.now() + limite : Infinity;
    for (let vueltas = 0; vueltas < MAX_TRAMOS && signo * (fin - s.tiempo) > 1e-12 * Math.abs(dt); vueltas++) {
      if (!medido) medir();
      const h = signo * Math.min(Math.abs(fin - s.tiempo), Math.min(...periodos) / TRAMOS_POR_ORBITA, cinta ? cinta.paso : Infinity);
      const antes = s.tiempo, desde = cinta && { y: s.y.slice(), m: s.m.slice(), r: s.r.slice(), n: s.n };
      const va = s.avanzar(h, MAX_EVALUACIONES, hasta), hecho = s.tiempo - antes;
      // El cinturón da después el mismo tramo que recorrieron los cuerpos: medio empujón con ellos como estaban al
      // principio (aunque luego se fundieran), el desplazamiento y medio empujón con ellos como quedaron al final.
      if (cinta && hecho) {
        empujar(hecho / 2, desde);
        for (let k = 0; k < cinta.x.length; k++) cinta.x[k] += hecho * cinta.v[k];
        empujar(hecho / 2);
      }
      registrar();
      // Si el equipo no da para tanto, la simulación va más despacio en vez de detener la página.
      if (!va || Date.now() > hasta) break;
    }
    if (cinta) copiar();
  }

  // Los que giran alrededor de un cuerpo, y los que giran alrededor de ellos.
  function lunasDe(i, vistas = new Set([i])) {
    lista.forEach((l, j) => {
      const centro = vistas.has(j) || esPrincipal(l) || !(l.alrededor || conOrbita(l)) ? [] : centroActual(l);
      if (centro.length !== 1 || centro[0] !== i) return;
      vistas.add(j);
      lunasDe(j, vistas);
    });
    return vistas;
  }
  // Lo que cambie en un cuerpo se aplica donde esté en este momento: los demás responden a su nueva gravedad.
  function aplicar(nuevo) {
    const antes = o, principalAntes = destino(o.cuerpos[0].id);
    o = nuevo;
    s.relatividad = conRelatividad();
    const viejos = new Map(antes.cuerpos.map(c => [c.id, c])), siguen = new Set(o.cuerpos.map(c => c.id));
    // Otra lista sin ninguno de los que siguen en la simulación: se empieza de nuevo en el mismo instante.
    if (!o.cuerpos.some(c => viejos.has(c.id) && lista.some(l => l.id === c.id))) {
      const t = s.tiempo;
      comenzar();
      s.tiempo = t;
      for (const h of huellas) for (const punto of h) punto[0] += t;
      return true;
    }
    for (let i = lista.length - 1; i >= 0; i--) if (!siguen.has(lista[i].id) && s.n > 1) { s.quitar(i); lista.splice(i, 1); huellas.splice(i, 1); }
    // Los nuevos, después de aquello que rodean, aunque lleguen antes en la lista.
    // Un cuerpo nuevo sin «alrededor» rodea al primero de la lista nueva; el que rodee a uno absorbido, al que lo absorbió.
    const redirigido = alrededor => cambiarIds(alrededor, destino);
    const mismoCentro = (a, b) => {
      const [x, y] = [a, b].map(l => l.filter(j => j >= 0));       // sin los que ya no están
      return x.length === y.length && x.every(j => y.includes(j));
    };
    // Sin «alrededor», todos giran en torno al mismo. Si ahora toca otro (cambió el primero de la lista, o volvió uno
    // absorbido), cambian de centro. Si el que era primero, o quien lo absorbió, ya no está, siguen donde están.
    const cambiaPrincipal = () => destino(o.cuerpos[0].id) !== principalAntes && siguen.has(antes.cuerpos[0].id)
      && lista.some(l => l.id === principalAntes || l.id === antes.cuerpos[0].id);
    for (const original of ordenar(o.cuerpos).map(i => o.cuerpos[i])) {
      const viejo = viejos.get(original.id), i = lista.findIndex(q => q.id === original.id);
      // Igual que antes, o absorbido por otro y con los mismos datos. Con datos nuevos, vuelve como un cuerpo nuevo.
      const estrenaOrbita = i >= 0 && original.id === antes.cuerpos[0].id && original !== o.cuerpos[0] && conOrbita(original)
        && !centroActual({ alrededor: original.alrededor && redirigido(original.alrededor) }).includes(i);
      const otroPrimero = i >= 0 && viejo && !original.alrededor && conOrbita(original) && original !== o.cuerpos[0] && cambiaPrincipal();
      if ((viejo === original && !otroPrimero && !estrenaOrbita) || (viejo && i < 0 && JSON.stringify(viejo) === JSON.stringify(original))) continue;
      const c = i < 0 && original !== o.cuerpos[0] && original.alrededor && conOrbita(original)
        ? { ...original, alrededor: redirigido(original.alrededor) } : original;
      if (i < 0) {
        absorbidos.delete(c.id);
        lista.push(c);
        const [x, v] = situar(s, c, esPrincipal(c) ? 0 : lista.length - 1, conOrbita(c) ? centroActual(c).filter(j => j >= 0 && j < s.n) : []);
        s.poner(masaDe(c), radioDe(c), x, v);
        huellas.push([]);
        continue;
      }
      // El primero de la lista no rodea a nadie, aunque traiga una órbita.
      const cambio = claves => claves.some(k => c[k] !== viejo[k]), gira = original !== o.cuerpos[0] && conOrbita(c);
      // Otro centro, o una órbita que antes no se aplicaba: se coloca de nuevo, como si acabara de llegar.
      const pedido = c.alrededor ? { ...c, alrededor: redirigido(c.alrededor) } : c;
      const rodeaba = lista[i].alrededor ? centroDe(lista[i], lista) : [lista.findIndex(l => l.id === principalAntes)];
      const otroCentro = (c.alrededor !== viejo.alrededor || otroPrimero) && !mismoCentro(centroActual(pedido), rodeaba);
      const recolocar = gira && (estrenaOrbita || otroCentro || !conOrbita(viejo)), r = !recolocar && cambio(ORBITALES) && conOrbita(c) ? orbita(i) : null;
      // Un cuerpo que ya absorbió a otro conserva lo ganado mientras no cambien su masa.
      const tipo = c.tipo === viejo.tipo ? lista[i].tipo : c.tipo, cambiaMasa = masaDe(c) !== masaDe(viejo);
      if (cambiaMasa) s.m[i] = masaDe(c);
      if (tipo === 'agujero') {
        if (cambiaMasa || tipo !== lista[i].tipo) s.r[i] = horizonte(s.m[i]);
      } else if (radioDe(c) !== radioDe(viejo) || tipo !== lista[i].tipo) s.r[i] = radioDe(c);
      // Si lo que rodeaba fue absorbido, sigue alrededor del que lo absorbió mientras no se le diga otra cosa.
      lista[i] = !recolocar && c.alrededor === viejo.alrededor && lista[i].alrededor !== viejo.alrededor ? { ...c, alrededor: lista[i].alrededor }
        : pedido;
      if (tipo !== lista[i].tipo) lista[i] = { ...lista[i], tipo };
      let x, v;
      if (recolocar) {
        const rodeados = centroActual(lista[i]).filter(j => j >= 0 && j !== i);
        if (!rodeados.length) continue;
        const medio = s.centro(rodeados), mu = U.G * (medio.masa + s.m[i]), q = deElementos(mu, orbitaDe(c, mu, i));
        x = q.x.map((p, k) => p + medio.x[k]);
        v = q.v.map((p, k) => p + medio.v[k]);
      } else if (original !== o.cuerpos[0] && conOrbita(viejo) && !conOrbita(c)) [x, v] = situar(s, c, 0, []);
      else if (r) {
        const mu = U.G * (r.centro.masa + s.m[i]), pedida = orbitaDe(c, mu, i), el = { a: r.a, e: r.e, i: r.i, nodo: r.nodo, periastro: r.periastro, media: r.media };
        // Expresa los ángulos indeterminados en los ejes anteriores antes de aplicar los cambios.
        const anterior = orbitaDe(viejo, mu, i);
        if (!r.nodoDefinido) {
          const signo = Math.cos(r.i) >= 0 ? 1 : -1;
          el.nodo = anterior.nodo;
          el.periastro += signo * (r.nodo - el.nodo);
        }
        // Con relatividad, una órbita circular mide una excentricidad pequeña.
        if (r.e < 1e-4) {
          el.media += el.periastro - anterior.periastro;
          el.periastro = anterior.periastro;
        }
        if (cambio(['semieje_ua', 'periodo_d'])) el.a = pedida.a;
        for (const [k, n] of ANGULOS) if (cambio([k])) el[n] = pedida[n];
        // Si ya se había escapado, vuelve a la órbita que dicen sus datos.
        const q = deElementos(mu, r.e < 1 && r.a > 0 && el.e < 1 && el.a > 0 ? el : pedida);
        x = q.x.map((p, k) => p + r.centro.x[k]);
        v = q.v.map((p, k) => p + r.centro.v[k]);
      } else if (cambio(ESTADO)) {
        x = s.x(i).map((p, k) => c[ESTADO[k]] !== viejo[ESTADO[k]] ? c[ESTADO[k]] || 0 : p);
        v = s.v(i).map((p, k) => c[ESTADO[k + 3]] !== viejo[ESTADO[k + 3]] ? (c[ESTADO[k + 3]] || 0) * U.kms : p);
      } else continue;
      // Sus lunas lo acompañan. Su centro no, aunque tras un choque giren uno en torno al otro.
      const quietos = new Set([i, ...(gira ? centroActual(lista[i]) : [])]);
      const dx = s.x(i).map((p, k) => x[k] - p), dv = s.v(i).map((p, k) => v[k] - p);
      for (const j of lunasDe(i, new Set(quietos))) {
        if (quietos.has(j)) continue;
        s.fijar(j, s.x(j).map((p, k) => p + dx[k]), s.v(j).map((p, k) => p + dv[k]));
        huellas[j] = [];
      }
      s.fijar(i, x, v);
      huellas[i] = [];
    }
    s.paso = 0;
    const { orbitas } = medir(), limite = 3 * alcance;
    alcance = Math.max(...orbitas.map((r, i) => Math.min(limite, lejos(r, i)))) || alcance;
    if (['cinturon_min_ua', 'cinturon_max_ua'].some(k => o.datos[k] !== antes.datos[k])) sembrar();
    else if (cinta) alcance = Math.max(alcance, o.datos.cinturon_max_ua);
    return true;
  }
  // Guarda la simulación tal como está y devuelve cómo volver a ella.
  function guardar() {
    const cuerpos = s, { n, paso, relatividad, tiempo } = s, [y, previo, m, r] = [s.y, s.previo, s.m, s.r].map(l => l.slice());
    const antes = { o, lista: [...lista], cinta, periodos, huellas: [...huellas], sucesos, alcance, ritmo, medido, absorbidos: new Map(absorbidos) };
    return () => {
      ({ o, lista, cinta, periodos, huellas, sucesos, alcance, ritmo, medido, absorbidos } = antes);
      s = cuerpos;
      Object.assign(s, { n, m, r, relatividad, tiempo });
      s.memoria(y, previo);
      s.paso = paso;
    };
  }
  // Los datos nuevos se validan antes con las posiciones de partida, pero los cuerpos ya se movieron: uno podría
  // caer justo encima de otro, donde la fuerza no está definida. Entonces todo queda como estaba y da false.
  // Una pareja que ya coincidía y que el cambio no movió no cuenta.
  const juntos = () => encimados(s).map(p => JSON.stringify(p.map(i => [lista[i].id, s.x(i)])));
  function cambiar(nuevo, soloProbar = false) {
    const volver = guardar(), habia = juntos();
    aplicar(nuevo);
    const bien = juntos().every(p => habia.includes(p));
    if (!bien || soloProbar) volver();
    return bien;
  }

  comenzar();
  return {
    U, avanzar, comenzar, cambiar, admite: nuevo => cambiar(nuevo, true),
    get tiempo() { return s.tiempo; },
    get ritmo() { return ritmo; },
    get alcance() { return alcance; },
    get puntos() { return cinta?.puntos || null; },
    get eventos() { return sucesos; },
    get cuerpos() {
      return lista.map((c, i) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, datos: datosDe(c), masa: s.m[i], radio: s.r[i], x: s.x(i), v: s.v(i), huella: huellas[i] }));
    },
    orbitas: () => lista.map((_, i) => orbita(i)),
    energia: () => s.energia(),
    giro: () => s.giro()
  };
}

// Exponente con el que se dibujan las distancias: menor que 1 si unas órbitas son mucho mayores que otras.
function compresion(sim) {
  const tamanos = sim.orbitas().filter(r => r && r.a > 0).map(r => r.a);
  const razon = tamanos.length > 1 ? Math.max(...tamanos) / Math.min(...tamanos) : 1;
  return razon > 14 ? Math.log(14) / Math.log(razon) : 1;
}
// El sistema sin cinturón, solo para leerlo. Dentro de describir se calcula una vez.
const sinCinturon = o => recordado('sinCinturon', o, () => sistema({ ...o, datos: {} }));

function avisos(o) {
  const d = o.datos, r = ['sim-sistema', 'tamanos-ampliados'];
  if (!Number.isFinite(o.aspecto?.distancias) && compresion(sinCinturon(o)) < 1) r.push('distancias-comprimidas');
  if (o.relatividad !== false) r.push('relatividad');
  if (o.cuerpos.some((c, i) => i && conOrbita(c) && !Number.isFinite(c.anomalia_gr))) r.push('posicion-supuesta');
  if (o.cuerpos.some((c, i) => i && !masaDe(c))) r.push('sin-masa');
  if (positivo(d.cinturon_min_ua) && d.cinturon_max_ua > d.cinturon_min_ua) r.push('cinturon');
  return r;
}
// Unidades de la simulación por segundo real.
function ritmo(o) {
  const s = sinCinturon(o);
  return s.ritmo * s.U.s;
}

module.exports = { sistema, avisos, ritmo, compresion };
