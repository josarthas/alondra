'use strict';
// La física de las simulaciones contra fixtures/simulacion.json, calculado aparte en Python, y lo que las simulaciones
// prometen: conservación, reversibilidad, determinismo, cambios en marcha y lectura de los cuerpos.
const assert = require('node:assert/strict');
const test = require('node:test');
const A = require('../alondra.js');
const { UNIDADES, RAD, Cuerpos, deElementos, aElementos, hernquist, friccion } = require('../src/gravedad.js');
const galaxias = require('../src/galaxias.js'), simulacion = require('../src/simulacion.js');
const { casos } = require('../fixtures/simulacion.json');

const cerca = (v, e, tolerancia, que) => assert.ok(Math.abs(v - e) <= tolerancia * Math.max(1, Math.abs(e)), `${que}: se esperaba ${e}, se obtuvo ${v}`);
const lista = (v, e, t, que) => e.flat().forEach((x, i) => cerca(v.flat()[i], x, t, `${que}[${i}]`));
const caso = nombre => casos.find(c => c.nombre === nombre);
let revisados = 0;

test('inclinar una órbita plana recupera el nodo pedido y conserva la longitud del periastro', () => {
  const s = A.simular({ tipo: 'sistema', cuerpos: [{ masa_msol: 1 }, {
    id: 'p', semieje_ua: 1, excentricidad: 0.3, inclinacion_gr: 0, nodo_gr: 90, periastro_gr: 0, anomalia_gr: 0
  }] });
  assert.equal(s.actualizar({ cuerpos: { p: { inclinacion_gr: 60 } } }), true);
  lista(s.cuerpos[1].posicion, [0, 0.7, 0], 1e-12, 'posición en el periastro');
  assert.equal(s.actualizar({ cuerpos: { p: { inclinacion_gr: 35 } } }), true);
  lista(s.cuerpos[1].posicion, [0, 0.7, 0], 1e-12, 'posición en el periastro con nodo definido');
});

test('también tras avanzar con relatividad, que deja una excentricidad medida mínima', () => {
  const p = { id: 'p', semieje_ua: 1, excentricidad: 0, periastro_gr: 90, anomalia_gr: 0 };
  const s = simulacion.iniciar({ tipo: 'sistema', datos: {}, cuerpos: [{ id: 'a', masa_msol: 1 }, p] });
  s.avanzar(30);
  assert.equal(s.cambiar({ tipo: 'sistema', datos: {}, cuerpos: [{ id: 'a', masa_msol: 1 }, { ...p, excentricidad: 0.3 }] }), true);
  cerca(s.orbitas()[1].periastro, Math.PI / 2, 1e-9, 'periastro pedido');
});

test('dar excentricidad a una órbita circular recupera el periastro pedido y conserva la longitud media', () => {
  const s = A.simular({ tipo: 'sistema', cuerpos: [{ masa_msol: 1 }, {
    id: 'p', semieje_ua: 1, inclinacion_gr: 40, nodo_gr: 20, periastro_gr: 90, anomalia_gr: 0
  }] });
  const antes = s.cuerpos[1].posicion;
  assert.equal(s.actualizar({ cuerpos: { p: { excentricidad: 0.25 } } }), true);
  lista(s.cuerpos[1].posicion, antes.map(x => x * 0.75), 1e-12, 'posición al convertir el punto en periastro');
});

for (const [nombre, elementos, cambio, posicion] of [
  ['inclinar la retrógrada a 179°', { excentricidad: 0.3, inclinacion_gr: 180 }, { inclinacion_gr: 179 }, [0, 0.7, 0]],
  ['inclinar la retrógrada a 120°', { excentricidad: 0.3, inclinacion_gr: 180 }, { inclinacion_gr: 120 }, [0, 0.7, 0]],
  ['dar excentricidad a la circular plana', {}, { excentricidad: 0.25 }, [0, 0.75, 0]],
  ['cambiar nodo y excentricidad de la circular inclinada', { inclinacion_gr: 90, nodo_gr: 0 }, { nodo_gr: 90, excentricidad: 0.25 }, [0, 0.75, 0]],
  ['girar el nodo de la plana excéntrica', { excentricidad: 0.3, nodo_gr: 0 }, { nodo_gr: 90 }, [0, 0.7, 0]],
  ['dar inclinación y excentricidad a la circular retrógrada', { inclinacion_gr: 180 }, { inclinacion_gr: 150, excentricidad: 0.25 }, [0, 0.75, 0]],
  ['cambiar el semieje de la circular retrógrada sin mover su fase', { inclinacion_gr: 180, anomalia_gr: 90 }, { semieje_ua: 2 }, [2, 0, 0]]
]) {
  test(nombre, () => {
    const p = { semieje_ua: 1, nodo_gr: 90, periastro_gr: 0, anomalia_gr: 0, ...elementos };
    const s = A.simular({ tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, p } });
    assert.equal(s.actualizar({ cuerpos: { p: cambio } }), true);
    lista(s.cuerpos[1].posicion, posicion, 1e-12, 'posición tras el cambio');
  });
}

test('cambiar semieje y excentricidad devuelve un cuerpo escapado a la órbita pedida', () => {
  const p = { semieje_ua: 1, excentricidad: 0.3, anomalia_gr: 0 };
  const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: { sol: { masa_msol: 1 }, p } });
  assert.equal(s.actualizar({ cuerpos: { sol: { masa_msol: 0.2 } } }), true);
  assert.equal(s.avanzar(50), true);
  assert.ok(s.cuerpos[1].orbita.excentricidad > 1);
  assert.ok(s.cuerpos[1].orbita.semieje < 0);
  assert.equal(s.actualizar({ cuerpos: { p: { semieje_ua: 2, excentricidad: 0.25 } } }), true);
  lista(s.cuerpos[1].posicion, [1.5, 0, 0], 1e-12, 'posición al volver a la órbita pedida');
});

for (const cambio of [{ id: null }, { datos: { id: null } }, { datos: { id: 'sol' } }]) {
  test(`un parche de cuerpo conserva la identidad de su clave con ${JSON.stringify(cambio)}`, () => {
    const s = A.simular({ tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, p: { semieje_ua: 1 } } });
    assert.equal(s.avanzar(30), true);
    const antes = s.cuerpos[1].posicion;
    assert.equal(s.actualizar({ cuerpos: { p: { ...cambio, masa_mtierra: 1 } } }), true);
    assert.deepEqual(s.cuerpos.map(c => c.id), ['sol', 'p']);
    assert.ok(s.cuerpos[1].masa_msol > 0);
    assert.deepEqual(s.cuerpos[1].posicion, antes);
  });
}

for (const [tipo, datos] of [
  ['colision', { masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 15, pericentro_kpc: 4 }],
  ['disrupcion', { masa_msol: 1e6, masa2_msol: 1 }]
]) {
  test(`el reloj de ${tipo} llega exactamente a sus dos límites`, () => {
    const s = A.simular({ tipo, datos }), [inicio, fin] = s.limites;
    assert.equal(s.tiempo, inicio);
    assert.equal(s.avanzar(2 * (fin - inicio)), false);
    assert.equal(s.tiempo, fin);
    assert.equal(s.avanzar(-2 * (fin - inicio)), false);
    assert.equal(s.tiempo, inicio);
  });
}

for (const [tipo, datos, campos, usado] of [
  ['disrupcion', { masa_msol: 1e6, masa2_msol: 1, radio2_rsol: 2 }, ['horizonte_km', 'radio_marea_rsol', 'regreso_d'], 'radio2_rsol'],
  ['cumulo', { masa_msol: 1e5, radio_pc: 2 }, ['dispersion_kms', 'cruce_ma'], 'radio_pc']
]) {
  for (const campo of campos) test(`${tipo} calcula ${campo} aunque llegue en los datos`, () => {
    const sin = A.describir({ tipo, datos });
    const con = A.describir({ tipo, datos: { ...datos, [campo]: 1 } });
    assert.ok(sin.calculados[campo] > 0);
    assert.notEqual(sin.calculados[campo], 1);
    assert.equal(con.calculados[campo], sin.calculados[campo]);
    assert.deepEqual(con.recibidos, sin.recibidos);
    assert.ok(con.recibidos.includes(usado));
    assert.equal(Object.hasOwn(con.calculados, usado), false);
  });
}

test('null borra la masa de un cuerpo tanto dentro de datos como fuera', () => {
  for (const masa of [{ masa_mtierra: 1 }, { datos: { masa_mtierra: 1 } }]) {
    for (const cambio of [{ masa_mtierra: null }, { datos: { masa_mtierra: null } }, { masa_mtierra: 2, datos: { masa_mtierra: null } }]) {
      const s = A.simular({ tipo: 'sistema', cuerpos: { sol: { masa_msol: 1 }, tierra: { semieje_ua: 1, ...masa } } });
      assert.ok(s.cuerpos[1].masa_msol > 0);
      assert.equal(s.actualizar({ cuerpos: { tierra: cambio } }), true);
      assert.equal(s.cuerpos[1].masa_msol, 0, JSON.stringify({ masa, cambio }));
    }
  }
});

for (const partida of [1, 6, 10, 100]) {
  test(`caída radial en reposo a un agujero negro desde ${partida === 1 ? '1 ua' : partida + ' GM/c²'}`, () => {
    const U = UNIDADES.sistema, masa = 4.3e6, rg = U.G * masa / U.c ** 2;
    const r = partida === 1 ? 1 : partida * rg;
    const s = A.simular({ tipo: 'sistema', cuerpos: [
      { id: 'a', tipo: 'agujero', masa_msol: masa }, { id: 'b', x_ua: r }
    ] });
    assert.equal(s.avanzar(4 * Math.sqrt(r ** 3 / (U.G * masa))), true);
    assert.deepEqual(s.eventos.map(({ queda, absorbido }) => [queda, absorbido]), [['a', 'b']]);
  });
}

test('el contacto inicial relativista depende de la razón de masas', () => {
  const U = UNIDADES.sistema, masa = 4.3e6, rg = U.G * masa / U.c ** 2;
  const agujero = { tipo: 'agujero', masa_msol: masa };
  for (const [b, distancia, relatividad, choca] of [
    [{}, 3.99, true, true], [{}, 4.01, true, false], [{}, 3, false, false],
    [agujero, 4.995, true, true], [agujero, 5.005, true, false], [agujero, 3.995, false, false],
    [{ masa_msol: masa, radio_km: 9 * rg * U.km }, 5.25, true, true]
  ]) {
    const cuerpos = [{ ...agujero, id: 'a' }, { ...b, id: 'b', x_ua: distancia * rg * (1 + (b.masa_msol ?? 0) / masa) }];
    const s = A.simular({ tipo: 'sistema', relatividad, cuerpos });
    s.avanzar(1e-5);
    assert.deepEqual(s.eventos.map(e => e.tiempo), choca ? [0] : [], `${distancia} GM/c², relatividad ${relatividad}`);
  }
});

for (const razon of [1, 0.5, 0.1, 0.01]) {
  test(`dos agujeros en reposo se funden sin alejarse con razón de masas ${razon}`, () => {
    const U = UNIDADES.sistema, masa = 4.3e6, M = masa * (1 + razon), rg = U.G * M / U.c ** 2;
    const contacto = 4 * (1 + razon / (1 + razon) ** 2);
    for (const partida of [contacto + 0.0001, contacto + 0.05, 5.2, 6, 10, 30, 100]) {
      const r = partida * rg, s = A.simular({ tipo: 'sistema', cuerpos: [
        { id: 'a', tipo: 'agujero', masa_msol: masa },
        { id: 'b', tipo: 'agujero', masa_msol: masa * razon, x_ua: r }
      ] });
      const paso = Math.sqrt(r ** 3 / (U.G * M)) / 32;
      let anterior = r;
      for (let i = 0; i < 128 && s.cuerpos.length === 2; i++) {
        assert.equal(s.avanzar(paso), true);
        const [a, b] = s.cuerpos;
        if (!b) break;
        const distancia = b.posicion[0] - a.posicion[0];
        assert.ok(distancia <= anterior + 1e-12 * r && b.velocidad_kms[0] <= a.velocidad_kms[0], `${partida} GM/c²: los cuerpos se alejan`);
        anterior = distancia;
      }
      assert.equal(s.cuerpos.length, 1, `${partida} GM/c²: los cuerpos se funden`);
      assert.ok(s.eventos[0].tiempo > 0, 'el par empieza fuera del contacto');
    }
  });
}

for (const tipo of ['estrella', 'agujero']) {
  test(`binaria ancha de masas iguales con tipo ${tipo}`, () => {
    const cuerpos = [{ id: 'a', masa_msol: 10 }, { id: 'b', masa_msol: 10, semieje_ua: 2, anomalia_gr: 0 }];
    const referencia = A.simular({ tipo: 'sistema', cuerpos });
    const s = A.simular({ tipo: 'sistema', cuerpos: cuerpos.map(c => ({ ...c, tipo, radio_rsol: 1 })) });
    assert.equal(s.avanzar(365), true);
    assert.equal(referencia.avanzar(365), true);
    assert.deepEqual(s.eventos, []);
    assert.deepEqual(s.cuerpos.map(c => [c.posicion, c.velocidad_kms]), referencia.cuerpos.map(c => [c.posicion, c.velocidad_kms]));
  });
}

for (const semieje of [2, 3]) {
  test(`el antiguo principal toma su órbita explícita de ${semieje} ua`, () => {
    const a = { id: 'a', masa_msol: 1, alrededor: 'b', semieje_ua: 2, anomalia_gr: 0 };
    const b = { id: 'b', masa_msol: 1, x_ua: 10 }, U = UNIDADES.sistema;
    const o = { tipo: 'sistema', relatividad: false, cuerpos: [a, b] };
    const nuevo = { ...o, cuerpos: [b, semieje === 2 ? a : { ...a, semieje_ua: semieje }] };
    if (semieje === 2) {
      const interna = simulacion.iniciar({ ...o, datos: {} });
      assert.equal(interna.cambiar({ ...nuevo, datos: {} }), true);
      cerca(interna.orbitas()[0]?.a, semieje, 1e-12, 'órbita con los mismos objetos de entrada');
    }
    const s = A.simular(o);
    assert.equal(s.actualizar({ cuerpos: nuevo.cuerpos }), true);
    const [p, q] = ['a', 'b'].map(id => s.cuerpos.find(c => c.id === id));
    cerca(Math.hypot(...p.posicion.map((x, k) => x - q.posicion[k])), semieje, 1e-12, 'separación');
    cerca(Math.hypot(...p.velocidad_kms.map((v, k) => v - q.velocidad_kms[k])),
      semieje === 3 ? 24.319099 : Math.sqrt(U.G) / U.kms, 1e-8, 'rapidez relativa en km/s');
  });
}

test('el antiguo principal toma la órbita aunque se quite su alrededor redundante', () => {
  const a = { id: 'a', masa_msol: 1, semieje_ua: 2, anomalia_gr: 0 };
  const b = { id: 'b', masa_msol: 1, x_ua: 10 };
  const s = A.simular({ tipo: 'sistema', cuerpos: [{ ...a, alrededor: 'b' }, b] });
  assert.equal(s.actualizar({ cuerpos: [b, a] }), true);
  const [p, q] = ['a', 'b'].map(id => s.cuerpos.find(c => c.id === id));
  cerca(Math.hypot(...p.posicion.map((x, k) => x - q.posicion[k])), 2, 1e-12, 'separación');
  cerca(p.orbita?.semieje, 2, 1e-12, 'semieje');
});

test('el antiguo principal que absorbió al nuevo primero acepta otra posición', () => {
  const a = { id: 'a', masa_msol: 1, radio_rsol: 20, semieje_ua: 2 }, b = { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 };
  const s = A.simular({ tipo: 'sistema', cuerpos: [a, b] });
  s.avanzar(40);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['a']);
  assert.equal(s.actualizar({ cuerpos: [b, { ...a, y_ua: 1 }] }), true);
  cerca(s.cuerpos[0].posicion[1], 1, 1e-12, 'posición pedida');
});

test('la escala de la segunda galaxia no cuenta como recibida si manda su radio', () => {
  const datos = { masa_msol: 4e11, masa2_msol: 1e11, radio_kpc: 20, radio2_kpc: 12, escala2_kpc: 3, separacion_kpc: 60 };
  assert.ok(!A.describir({ tipo: 'colision', datos }).recibidos.includes('escala2_kpc'));
});

test('el cinturón nuevo rodea al principal actual', () => {
  const b = { id: 'b', semieje_ua: 5, anomalia_gr: 0 };
  const s = A.simular({ tipo: 'sistema', cuerpos: [{ id: 'a', masa_msol: 1 }, b] });
  assert.equal(s.actualizar({ cuerpos: [{ id: 'c', masa_msol: 1, x_ua: 0 }, b], cinturon_min_ua: 2, cinturon_max_ua: 3 }), true);
  const c = s.cuerpos.find(q => q.id === 'c').posicion, { datos, cantidad } = s.puntos;
  assert.ok(cantidad > 0);
  for (let i = 0; i < cantidad; i++) {
    const r = Math.hypot(...c.map((x, k) => datos[4 * i + k] - x));
    assert.ok(r >= 2 * (1 - 0.3) && r <= 3 * (1 + 0.3), `distancia de la piedra ${i} al principal: ${r} ua`);
  }
});

test('la captura de una estrella entera omite el aviso de retorno de gas', () => {
  const datos = { masa_msol: 1e9, masa2_msol: 1, radio2_rsol: 1 };
  const claves = masa => A.describir({ tipo: 'disrupcion', datos: { ...datos, masa_msol: masa } }).avisos.map(a => a.clave);
  const tragada = claves(1e9), dispersa = claves(1e6);
  assert.ok(tragada.includes('tragada'));
  assert.ok(!tragada.includes('sim-marea'));
  assert.ok(dispersa.includes('sim-marea'));
  assert.ok(!dispersa.includes('tragada'));
});

for (const [segundo, avisos, radio] of [
  [{ radio2_kpc: 12 }, ['halo-supuesto'], 12],
  [{ escala2_kpc: 3, rotacion2_kms: 160 }, ['radio-por-escala'], 10.5],
  [{ rotacion2_kms: 160 }, ['radio-por-masa'], 10],
  [{ radio2_kpc: 12, rotacion2_kms: 160 }, [], 12]
]) {
  test(`avisos del segundo disco con ${Object.keys(segundo).join(', ')}`, () => {
    const datos = { masa_msol: 4e11, masa2_msol: 1e11, radio_kpc: 20, rotacion_kms: 200, separacion_kpc: 60, ...segundo };
    const d = A.describir({ tipo: 'colision', datos });
    assert.deepEqual(d.avisos.map(a => a.clave).filter(clave => ['halo-supuesto', 'radio-por-escala', 'radio-por-masa'].includes(clave)), avisos);
    assert.equal(d.calculados.radio2_kpc ?? datos.radio2_kpc, radio);
    assert.ok(!d.avisos.some(a => a.clave === 'radio-por-masa' && /estrella/.test(a.texto)));
  });
}

test('el cúmulo integra el resto con la masa anterior y conserva el reloj', () => {
  const masa = 5e5, radio = 5, a = radio / 1.3047660265, U = UNIDADES.cumulo;
  const o = { tipo: 'cumulo', subtipo: 'globular', id: 'resto', datos: { masa_msol: masa, radio_pc: radio, estrellas: 12 } };
  const s = A.simular(o), dt = 0.04 * Math.sqrt(a ** 3 / (U.G * masa));
  const inicial = s.puntos.datos.slice();
  s.avanzar(dt);
  const lineal = s.puntos.datos.slice();
  assert.equal(s.actualizar({ masa_msol: 100 * masa }), true);
  assert.equal(s.tiempo, dt);
  for (let i = 0; i < inicial.length; i += 4) {
    const r = Math.hypot(...inicial.subarray(i, i + 3)), g = -U.G * masa / (r * r + a * a) ** 1.5;
    for (let k = i; k < i + 3; k++) {
      cerca(s.puntos.datos[k], lineal[k] + 0.5 * dt ** 2 * g * inicial[k], 3e-7, 'paso corto con la masa anterior');
    }
  }
  const integradas = s.puntos.datos.slice();
  s.avanzar(0);
  assert.deepEqual(s.puntos.datos, integradas, 'sin resto pendiente');
  assert.equal(s.tiempo, dt);
});

// Captura de gas: energía y momento angular de cada punto al separarse de la estrella.
{
  const o = { tipo: 'disrupcion', id: 'audit-captura-fraccion', datos: { masa_msol: 300, masa2_msol: 0.6, radio2_rsol: 0.015, penetracion: 45 } };
  const s = A.simular(o), q = o.datos, U = UNIDADES.marea;
  const mu = U.G * q.masa_msol, horizonte = 2 * mu / U.c ** 2;
  const marea = q.radio2_rsol * Math.cbrt(q.masa_msol / q.masa2_msol), periastro = marea / q.penetracion;
  const D = -Math.sqrt(marea / periastro - 1), congela = Math.sqrt(2 * periastro ** 3 / mu) * (D + D ** 3 / 3);
  const v = [-D, 1, 0].map(k => k * Math.sqrt(2 * mu * periastro) / marea);
  s.avanzar(congela - s.tiempo);
  const gas = Array.from({ length: s.puntos.cantidad }, (_, i) => {
    const [x, y, z] = s.puntos.datos.subarray(4 * i, 4 * i + 3), h2 = (x * v[1] - y * v[0]) ** 2 + z * z * (v[0] ** 2 + v[1] ** 2);
    const energia = mu / marea - mu / Math.hypot(x, y, z), e = Math.sqrt(1 + 2 * energia * h2 / mu ** 2);
    const a = mu / (2 * Math.abs(energia)), n = Math.sqrt(mu / a ** 3), rp = h2 / (mu * (1 + e));
    const mediaA = E => energia < 0 ? E - e * Math.sin(E) : e * Math.sinh(E) - E;
    const mediaEn = r => {
      const u = Math.sqrt(Math.max(0, r - rp) / (2 * a * e));
      return mediaA(energia < 0 ? 2 * Math.asin(u) : 2 * Math.asinh(u));
    };
    const pasa = congela + (mediaEn(Math.hypot(x, y, z)) - mediaEn(horizonte)) / n;
    const vuelve = energia < 0 ? congela + (mediaEn(Math.hypot(x, y, z)) + 2 * Math.PI) / n : Infinity;
    return { i, energia, rp, pasa, vuelve };
  });
  for (const criterio of [g => g.rp < horizonte && g.i === 5236, g => g.rp > horizonte && g.energia > 0]) {
    const g = gas.find(g => g.rp < 2 * horizonte && criterio(g));
    assert.ok(g, 'el caso incluye gas capturado con ambos signos de energía');
    s.avanzar(g.pasa - 1e-7 - s.tiempo);
    assert.ok(s.puntos.datos[4 * g.i + 3] > 0, 'visible antes de la captura');
    s.avanzar(g.pasa + 1e-7 - s.tiempo);
    assert.equal(s.puntos.datos[4 * g.i + 3], 0, 'desaparece en el horizonte o en su pericentro');
  }
  s.avanzar(s.limites[1] - s.tiempo);
  assert.equal(s.regreso, gas.filter(g => g.rp > 2 * horizonte && g.vuelve < s.tiempo).length / gas.length);
}

// Primer mínimo de la trayectoria publicada, a partir de las posiciones de los centros.
{
  const datos = { masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 15, radio2_kpc: 15, separacion_kpc: 24, velocidad_radial_kms: -300, pericentro_kpc: 9 };
  for (const velocidad_tangencial_kms of [0, 100]) {
    const o = { tipo: 'colision', datos: { ...datos, velocidad_tangencial_kms } }, s = A.simular(o);
    const separacion = t => {
      s.avanzar(t - s.tiempo);
      const [a, b] = s.cuerpos;
      return Math.hypot(...a.posicion.map((x, j) => x - b.posicion[j]));
    };
    let a = 60, b = 85;
    for (let i = 0; i < 90; i++) {
      const u = (2 * a + b) / 3, v = (a + 2 * b) / 3;
      if (separacion(u) < separacion(v)) b = v; else a = u;
    }
    const t = (a + b) / 2, r = separacion(t), ficha = A.describir(o);
    if (!velocidad_tangencial_kms) assert.equal(ficha.calculados.pericentro_kpc, 0);
    cerca(ficha.calculados.pericentro_kpc, r, 1e-9, 'mínimo entre muestras');
    cerca(ficha.calculados.encuentro_ma, t, 1e-7, 'instante del mínimo');
    assert.ok(!ficha.recibidos.includes('pericentro_kpc'));
  }
}

test('el par que empieza alejándose solo tiene encuentro si regresa', () => {
  const datos = { masa_msol: 1e12, masa2_msol: 1e12, radio_kpc: 15, radio2_kpc: 15, separacion_kpc: 10, velocidad_radial_kms: 5 };
  const colision = velocidad_tangencial_kms => ({ tipo: 'colision', datos: { ...datos, velocidad_tangencial_kms } });
  const escape = A.describir(colision(1000)).calculados;
  assert.equal(escape.encuentro_ma, undefined);
  assert.equal(escape.pericentro_kpc, undefined);

  const ligada = colision(550), s = A.simular(ligada);
  const separacion = t => {
    s.avanzar(t - s.tiempo);
    const [a, b] = s.cuerpos;
    return Math.hypot(...a.posicion.map((x, j) => x - b.posicion[j]));
  };
  assert.ok(separacion(11) > datos.separacion_kpc, 'sale hacia el apoastro');
  let a = 90, b = 96;
  for (let i = 0; i < 70; i++) {
    const u = (2 * a + b) / 3, v = (a + 2 * b) / 3;
    if (separacion(u) < separacion(v)) b = v; else a = u;
  }
  const t = (a + b) / 2, ficha = A.describir(ligada).calculados;
  cerca(ficha.encuentro_ma, t, 1e-9, 'encuentro después del apoastro');
  cerca(ficha.pericentro_kpc, separacion(t), 1e-9, 'mínimo después del apoastro');
});

test('las fichas de galaxia y colisión muestran las cifras que usa el modelo', () => {
  const o = { tipo: 'galaxia', datos: { radio_kpc: 12, masa_msol: 1e9 } };
  const porMasa = A.describir(o);
  assert.ok(porMasa.recibidos.includes('masa_msol'));
  assert.equal(porMasa.calculados.masa_msol, undefined);
  const conGiro = { ...o, datos: { ...o.datos, rotacion_kms: 220 } }, porGiro = A.describir(conGiro);
  const U = UNIDADES.galaxia;
  assert.ok(porGiro.recibidos.includes('rotacion_kms'));
  assert.ok(!porGiro.recibidos.includes('masa_msol'));
  cerca(porGiro.calculados.masa_msol, (220 * U.kms) ** 2 * o.datos.radio_kpc / U.G, 1e-12, 'masa dinámica');
  assert.deepEqual(A.describir({ ...conGiro, datos: { ...conGiro.datos, vuelta_ma: 1 } }), porGiro);

  const datos = { masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 15, separacion_kpc: 24, velocidad_radial_kms: -300 };
  const colision = cambios => A.describir({ tipo: 'colision', datos: { ...datos, ...cambios } });
  assert.deepEqual(colision({ velocidad_kms: 1, encuentro_ma: 1, fusion_ma: 1 }), colision());
});

// La vuelta usa la curva de giro a medio radio, salvo la rotación rígida de la irregular.
{
  for (const subtipo of ['espiral', 'barrada', 'lenticular', 'eliptica', 'irregular', 'anular']) {
    const o = { tipo: 'galaxia', subtipo, datos: { radio_kpc: 12, rotacion_kms: 220, bulbo: 0, ...(subtipo === 'barrada' ? { barra_kpc: 2 } : {}) } };
    const r = (subtipo === 'irregular' ? 0.3 : 0.5) * 12;
    const velocidad = 220 * UNIDADES.galaxia.kms * (2 / Math.PI) * Math.atan(r / 0.84);
    const periodo = 2 * Math.PI * r / velocidad, s = A.simular(o);
    cerca(A.describir(o).calculados.vuelta_ma, periodo, 1e-12, subtipo);
    if (subtipo === 'irregular') {
      const p = s.puntos.datos, angulo = Math.atan2(p[1], p[0]);
      s.avanzar(periodo / 4);
      cerca(Math.sin(Math.atan2(p[1], p[0]) - angulo), 1, 1e-12, 'un cuarto de vuelta');
    }
  }
}

// El subtipo explícito decide el régimen y el número de puntos solo acota la muestra.
{
  for (const [subtipo, masa_msol, estrellas, cantidad, clave] of [
    ['abierto', 1e5, 2000, 900, 'sim-cumulo'],
    ['globular', 1000, 300, 300, 'sim-globular']
  ]) {
    const o = { tipo: 'cumulo', subtipo, datos: { masa_msol, radio_pc: 3, estrellas } };
    assert.equal(A.simular(o).puntos.cantidad, cantidad);
    assert.match(A.describir(o).avisos.find(a => a.clave === clave).texto, new RegExp('cúmulo ' + subtipo));
  }
  for (const [masa_msol, estrellas, esperado] of [[3e4, 2e4, 'abierto'], [3e4 + 1, 12, 'globular'], [1000, 2e4 + 1, 'globular']]) {
    assert.equal(A.describir({ tipo: 'cumulo', datos: { masa_msol, radio_pc: 3, estrellas } }).subtipo, esperado);
  }
}

// Kepler: de elementos a posición y velocidad relativas.
for (const c of casos.filter(c => c.nombre.startsWith('kepler'))) {
  const e = c.entrada, U = UNIDADES.sistema, mu = U.G * (e.masas_msol[0] + e.masas_msol[1]);
  const q = deElementos(mu, { a: e.a_ua, e: e.e, i: e.i_grados * RAD, nodo: e.nodo_grados * RAD, periastro: e.argumento_periastro_grados * RAD, media: e.anomalia_media_grados * RAD });
  lista(q.x, c.esperado.posicion_ua, c.tolerancia.posicion_ua, c.nombre);
  lista(q.v.map(v => v / U.kms), c.esperado.velocidad_km_s, c.tolerancia.velocidad_km_s, c.nombre);
  // Y de vuelta.
  const el = aElementos(mu, q.x, q.v);
  cerca(el.a, e.a_ua, 1e-9, c.nombre + ' a');
  cerca(el.e, e.e, 1e-9, c.nombre + ' e');
  revisados++;
}

// La inclinación se mide bien también casi en el plano, donde acos perdería la mitad de las cifras.
for (const i of [0, 1e-10, 1e-5, Math.PI / 2, Math.PI - 1e-10, Math.PI]) {
  const q = deElementos(1, { a: 1, e: 0.3, i, nodo: 1, periastro: 0.5, media: 2 });
  assert.ok(Math.abs(aElementos(1, q.x, q.v).i - i) <= 1e-15 * Math.max(1, i) * 4, `inclinación ${i}`);
}

// Tres cuerpos: la figura en ocho y el problema pitagórico, con el integrador de la biblioteca.
for (const nombre of ['ocho_t_tercio', 'ocho_t', 'tres_cuerpos_pitagorico']) {
  const c = caso(nombre), e = c.entrada, s = new Cuerpos(e.g, 1, { relatividad: false, precision: 1e-13 });
  e.masas.forEach((m, i) => s.poner(m, 0, [...e.posiciones[i], 0], [...e.velocidades[i], 0]));
  const antes = s.energia();
  s.avanzar(e.tiempo);
  lista(e.masas.map((_, i) => s.x(i).slice(0, 2)), c.esperado.posiciones, c.tolerancia.posiciones, nombre);
  lista(e.masas.map((_, i) => s.v(i).slice(0, 2)), c.esperado.velocidades, c.tolerancia.velocidades, nombre);
  assert.ok(Math.abs(s.energia() - antes) <= c.tolerancia.energia_final, nombre + ' energía');
  revisados++;
}

// Relatividad: el periastro de Mercurio y de S2 avanza lo que dice la integración de la fixture.
function avance(M, a, e, vueltas) {
  const U = UNIDADES.sistema, s = new Cuerpos(U.G, U.c, { precision: 1e-13 }), mu = U.G * M, inicio = deElementos(mu, { a, e, media: Math.PI });
  s.poner(M, 0, [0, 0, 0], [0, 0, 0]);
  s.poner(0, 0, inicio.x, inicio.v);
  const periastro = () => aElementos(mu, s.x(1).map((p, k) => p - s.x(0)[k]), s.v(1).map((p, k) => p - s.v(0)[k])).periastro;
  const antes = periastro();
  s.avanzar(vueltas * 2 * Math.PI * Math.sqrt(a ** 3 / mu));
  return (periastro() - antes) / RAD;
}
{
  const c = caso('precesion_mercurio'), e = c.entrada, vueltas = 36525 / (2 * Math.PI * Math.sqrt(e.a_ua ** 3 / (UNIDADES.sistema.G * e.masa_total_msol)));
  // Diez vueltas, y se lleva a un siglo.
  cerca(avance(e.masa_total_msol, e.a_ua, e.e, 10) * 3600 * vueltas / 10, c.esperado.integrado_1pn_segundos_arco_siglo, 0.003, 'precesión de Mercurio');
  revisados++;
}
{
  const c = caso('precesion_s2'), e = c.entrada, U = UNIDADES.sistema, M = e.masa_total_msol, a = e.a_segundos_arco * e.distancia_kpc * 1000;
  cerca(a, c.esperado.a_ua, c.tolerancia.a_ua, 'S2 a');
  // Como la fixture, se parte del periastro: desde el apoastro, los mismos elementos describen otra órbita y dan un 0.3 % más.
  // Hasta el apoastro, donde deja de alejarse, el ángulo es media vuelta más la mitad del avance.
  const s = new Cuerpos(U.G, U.c, { precision: 1e-13 }), mu = U.G * M, inicio = deElementos(mu, { a, e: e.e, media: 0 }), f = new Float64Array(12);
  s.poner(M, 0, [0, 0, 0], [0, 0, 0]);
  s.poner(0, 0, inicio.x, inicio.v);
  const par = () => [s.x(1).map((p, k) => p - s.x(0)[k]), s.v(1).map((p, k) => p - s.v(0)[k])], producto = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  s.avanzar(Math.PI * Math.sqrt(a ** 3 / mu));
  for (let k = 0; k < 8; k++) {
    const [x, v] = par();
    s.derivar(s.y, f);
    s.avanzar(-producto(x, v) / (producto(v, v) + producto(x, [0, 1, 2].map(q => f[9 + q] - f[6 + q]))));
  }
  const [[x, y]] = par();
  assert.ok(x < 0, 'S2 no llegó al apoastro');
  const obtenido = 2 * Math.atan(y / x) / RAD * 60, esperado = c.esperado.integrado_1pn_minutos_arco_orbita;
  assert.ok(Math.abs(obtenido - esperado) < 1e-6, `precesión de S2: ${obtenido}, se esperaba ${esperado}`);
  revisados++;
}

// Halo de Hernquist.
for (const c of casos.filter(c => /^hernquist_r/.test(c.nombre))) {
  const { masa_msol: M, a_kpc: a, r_kpc: r } = c.entrada, U = UNIDADES.galaxia, x = c.esperado, t = c.tolerancia;
  cerca(hernquist.masa(M, a, r), x.masa_interior_msol, 1e-12, c.nombre + ' masa');
  cerca(hernquist.circular(U.G, M, a, r) / U.kms, x.velocidad_circular_km_s, t.velocidad_circular_km_s, c.nombre + ' circular');
  cerca(hernquist.escape(U.G, M, a, r) / U.kms, x.velocidad_escape_km_s, t.velocidad_escape_km_s, c.nombre + ' escape');
  cerca(hernquist.dispersion(U.G, M, a, r) / U.kms, x.dispersion_radial_km_s, 1e-6, c.nombre + ' dispersión');
  revisados++;
}
{
  const c = caso('hernquist_escala'), e = c.entrada;
  cerca(galaxias.halo(e.masa_msol, 2 * e.r_kpc, e.velocidad_circular_km_s), c.esperado.a_kpc, c.tolerancia.a_kpc, 'escala del halo');
  revisados++;
}

// Fricción dinámica de Chandrasekhar.
for (const c of casos.filter(c => c.nombre.startsWith('friccion'))) {
  const e = c.entrada, U = UNIDADES.galaxia;
  cerca(friccion(U.G, e.masa_halo_msol, e.a_kpc, e.masa_secundaria_msol, e.r_kpc, e.rapidez_km_s * U.kms, e.ln_lambda), c.esperado.magnitud_aceleracion_kpc_ma2, 1e-9, c.nombre);
  revisados++;
}

// Los dos centros de un choque sin fricción ni núcleo, con halos fijos.
{
  const c = caso('centros_primer_pericentro'), e = c.entrada;
  const r = galaxias.encuentro({ masa_msol: e.masas_msol[0], masa2_msol: e.masas_msol[1], radio_kpc: 15, separacion_kpc: e.separacion_kpc,
    velocidad_radial_kms: e.velocidad_radial_km_s, velocidad_tangencial_kms: e.velocidad_tangencial_km_s }, { a: e.escalas_kpc.map(a => 2 * a) });
  const d = r.camino.map(([x]) => Math.hypot(...x)), k = d.findIndex((v, i) => i && v < d[i - 1] && v <= d[i + 1]);
  // El paso del integrador es de un millón de años: se compara la parábola por los tres puntos alrededor del mínimo.
  const [a, b, f] = [d[k - 1], d[k], d[k + 1]], ajuste = 0.5 * (a - f) / (a - 2 * b + f);
  cerca(b - 0.25 * (a - f) * ajuste, c.esperado.primer_pericentro_kpc, 2e-3, 'pericentro');
  cerca((k + ajuste) * r.paso, c.esperado.tiempo_primer_pericentro_ma, 2e-4, 'momento del pericentro');
  revisados++;
}
{
  const c = caso('centros_parabolicos'), e = c.entrada;
  const r = galaxias.encuentro({ masa_msol: e.masas_msol[0], masa2_msol: e.masas_msol[1], radio_kpc: 15, pericentro_kpc: e.pericentro_kpc, excentricidad: 1 }, { a: e.escalas_kpc.map(a => 2 * a) });
  cerca(Math.hypot(...r.camino[r.origen][1]) / UNIDADES.galaxia.kms, c.esperado.rapidez_pericentro_km_s, 1e-9, 'rapidez en el pericentro');
  // Entre dos pasos, interpolación de Hermite con las posiciones y las velocidades.
  const f = r.origen + e.tiempo_despues_ma / r.paso, k = Math.floor(f), u = f - k, h = r.paso, [[x0, v0], [x1, v1]] = [r.camino[k], r.camino[k + 1]];
  const x = x0.map((p, j) => (2 * u ** 3 - 3 * u * u + 1) * p + (u ** 3 - 2 * u * u + u) * h * v0[j] + (-2 * u ** 3 + 3 * u * u) * x1[j] + (u ** 3 - u * u) * h * v1[j]);
  cerca(Math.hypot(...x), c.esperado.separacion_kpc, 1e-6, 'separación a los 300 Ma');
  revisados++;
}

// Marea y Plummer, con lo que calcula describir().
{
  const c = caso('marea'), e = c.entrada, q = galaxias.medidasMarea({ masa_msol: 10 ** e.log10_masa_agujero_msol, masa2_msol: e.masa_estrella_msol, radio2_rsol: e.radio_estrella_rsol });
  cerca(q.marea, c.esperado.radio_marea_rsol, 1e-9, 'radio de marea');
  cerca(q.regreso, c.esperado.periodo_mas_ligado_dias, 1e-9, 'regreso del gas');
  cerca(q.horizonte, c.esperado.horizonte_rsol, 1e-6, 'horizonte');
  const p = caso('plummer'), d = A.describir({ tipo: 'cumulo', datos: { masa_msol: p.entrada.masa_msol, radio_pc: p.esperado.radio_media_masa_pc } }).calculados;
  cerca(d.cruce_ma, p.esperado.tiempo_cruce_ma, 1e-8, 'tiempo de cruce');
  revisados += 2;
}
assert.equal(revisados, casos.length, 'hay casos de la fixture sin revisar');

// ---- Sistemas completos con la API pública.
const sol = { id: 'sol', masa_msol: 1, radio_rsol: 1, teff_k: 5772 };
const solar = { tipo: 'sistema', id: 'prueba', cuerpos: [sol,
  { id: 'tierra', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 1, excentricidad: 0.0167, anomalia_gr: 10 },
  { id: 'luna', alrededor: 'tierra', masa_mtierra: 0.0123, semieje_ua: 0.00257, anomalia_gr: 40 },
  { id: 'jupiter', alrededor: 'sol', masa_mjup: 1, semieje_ua: 5.2, excentricidad: 0.048, inclinacion_gr: 1.3, anomalia_gr: 20 }], datos: {} };
{
  const s = A.simular(solar), E0 = s.energia(), L0 = s.giro();
  s.avanzar(3650);
  cerca(s.energia(), E0, 1e-8, 'energía en diez años');
  lista(s.giro(), L0, 1e-8, 'giro en diez años');
  const luna = () => s.cuerpos.find(c => c.id === 'luna').orbita;
  // La Luna sigue alrededor de la Tierra, no del Sol.
  assert.ok(Math.abs(luna().semieje - 0.00257) < 3e-4 && luna().excentricidad < 0.1, JSON.stringify(luna()));
  // Hacia atrás, vuelve al principio.
  const despues = s.cuerpos.map(c => c.posicion);
  s.avanzar(-3650);
  lista(s.cuerpos.map(c => c.posicion), A.simular(solar).cuerpos.map(c => c.posicion), 1e-7, 'vuelta atrás');
  // Siempre lo mismo con los mismos datos.
  const otra = A.simular(solar);
  otra.avanzar(3650);
  lista(otra.cuerpos.map(c => c.posicion), despues, 0, 'determinismo');
}
{
  // Datos en marcha: sin el Sol, nadie retiene a la Tierra; con más masa, el año se acorta.
  const s = A.simular(solar);
  assert.equal(s.actualizar({ cuerpos: { sol: { masa_msol: 4 } } }), true);
  s.avanzar(1);
  const tierra = s.cuerpos.find(c => c.id === 'tierra');
  assert.ok(tierra.orbita.periodo < 365 && tierra.masa_msol > 0, JSON.stringify(tierra));
  // Un cuerpo nuevo y uno que se va.
  assert.equal(s.actualizar({ cuerpos: { marte: { alrededor: 'sol', masa_mtierra: 0.107, semieje_ua: 1.52 }, luna: null } }), true);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['sol', 'tierra', 'jupiter', 'marte']);
  // Lo que deja al sistema sin poderse dibujar se rechaza y no cambia nada.
  assert.equal(s.actualizar({ cuerpos: { sol: { masa_msol: null } } }), false);
  assert.equal(s.cuerpos[0].masa_msol, 4);
}
{
  // Choque frontal de dos cuerpos: se funden conservando la masa y el momento.
  const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [
    { id: 'a', masa_msol: 1, radio_rsol: 50, x_ua: -1, y_ua: 0, z_ua: 0, vx_kms: 5, vy_kms: 0, vz_kms: 0 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 50, x_ua: 1, y_ua: 0, z_ua: 0, vx_kms: -10, vy_kms: 0, vz_kms: 0 }], datos: {} });
  s.avanzar(400);
  assert.equal(s.cuerpos.length, 1);
  cerca(s.cuerpos[0].masa_msol, 1.5, 1e-12, 'masa tras la fusión');
  cerca(s.cuerpos[0].velocidad_kms[0], 0, 1e-9, 'momento tras la fusión');
  assert.ok(s.eventos.some(e => e.tipo === 'choque' && e.queda === 'a' && e.absorbido === 'b'), JSON.stringify(s.eventos));
}

// ---- Regresiones de física de la 0.5.
{
  // El primer contacto cambia la trayectoria que aún falta recorrer.
  const probar = (paso, veces) => {
    const U = UNIDADES.sistema;
    const cuerpos = [[3e-9, -1, 1], [2e-9, 0, 0], [1e-9, 1.01, -2]].map(([masa, x, vx], i) => ({
      id: 'abc'[i], masa_msol: masa, x_ua: x, vx_kms: vx / U.kms, radio_km: 0.48 * U.km
    }));
    const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos });
    for (let i = 0; i < veces; i++) assert.equal(s.avanzar(paso), true);
    assert.deepEqual(s.cuerpos.map(c => c.id), ['a', 'b']);
    assert.deepEqual(s.eventos.map(e => [e.queda, e.absorbido]), [['b', 'c']]);
    cerca(s.eventos[0].tiempo, 0.025, 1e-9, 'primer contacto');
    return s;
  };
  const entero = probar(0.05, 1), partes = probar(0.001, 50);
  lista(entero.cuerpos.map(c => c.posicion), partes.cuerpos.map(c => c.posicion), 1e-11, 'posiciones tras el contacto');
  lista(entero.cuerpos.map(c => c.velocidad_kms), partes.cuerpos.map(c => c.velocidad_kms), 1e-10, 'velocidades tras el contacto');
}
{
  // Los dos contactos originales cuentan aunque el primer remanente se aleje del tercero.
  for (const [sentido, partes] of [[1, 1], [1, 100], [-1, 1], [-1, 100]]) {
    const s = new Cuerpos(1, Infinity, { relatividad: false });
    for (const [x, v] of [[-1.1, 0.1], [0, 0], [1.3, -0.3]]) s.poner(0, 0.5, [x, 0, 0], [v * sentido, 0, 0]);
    for (let i = 0; i < partes; i++) assert.equal(s.avanzar(2 * sentido / partes), true);
    assert.equal(s.n, 1);
    assert.equal(s.eventos.length, 2);
    cerca(s.eventos[0].tiempo, sentido, 1e-12, 'contactos simultáneos');
    assert.equal(s.eventos[0].tiempo, s.eventos[1].tiempo);
  }
}
{
  // También se unen los que ya se tocan al comenzar, incluso si se alejan.
  const s = new Cuerpos(1, Infinity, { relatividad: false });
  s.poner(2, 0.5, [0, 0, 0], [-1, 0, 0]);
  s.poner(1, 0.5, [1, 0, 0], [2, 0, 0]);
  assert.equal(s.avanzar(1), true);
  assert.equal(s.n, 1);
  assert.equal(s.eventos[0].tiempo, 0);
  assert.equal(s.m[0], 3);
  lista(s.x(0), [1 / 3, 0, 0], 1e-12, 'centro de masas');
  lista(s.v(0), [0, 0, 0], 1e-12, 'momento lineal');
}
{
  // Pares disjuntos: su orden de recorrido fija el orden de los sucesos.
  for (const sentido of [1, -1]) {
    const s = new Cuerpos(0, Infinity, { relatividad: false });
    for (const [x, y, v] of [[0, 0, 0], [3, 0, -1], [0, 10, 0], [2, 10, -1]]) s.poner(1, 0.5, [x, y, 0], [v * sentido, 0, 0]);
    assert.equal(s.avanzar(3 * sentido), true);
    assert.equal(s.eventos.length, 2);
    lista(s.eventos.map(e => e.tiempo), [sentido, 2 * sentido], 1e-12, 'orden de los contactos');
  }
}
{
  // El horizonte del remanente alcanza la partícula puntual a 31 km.
  const { sistema } = require('../src/sistema.js'), U = UNIDADES.sistema;
  for (const tipo of ['agujero', 'estrella']) {
    const a = { id: 'a', tipo, masa_msol: 10, radio_km: 29.5325 };
    const b = { id: 'b', tipo: 'agujero', masa_msol: 1, x_ua: 1e-6, vx_kms: -100 };
    const o = { tipo: 'sistema', relatividad: false, datos: {}, cuerpos: [a, b] };
    const s = sistema(o);
    s.avanzar(1e-7);
    assert.equal(s.cuerpos.length, 1);
    assert.equal(s.cuerpos[0].tipo, 'agujero');
    assert.equal(s.cuerpos[0].masa, 11);
    cerca(s.cuerpos[0].radio * U.km, 32.4858, 2e-6, 'horizonte del remanente en km');
    const p = { id: 'p', x_ua: s.cuerpos[0].x[0] + 31 / U.km, vy_kms: 1e5 };
    assert.equal(s.cambiar({ ...o, cuerpos: [{ ...a, nombre: 'Remanente' }, b, p] }), true);
    s.avanzar(1e-10);
    assert.deepEqual(s.eventos.map(e => [e.queda, e.absorbido]), [['a', 'b'], ['a', 'p']]);
    assert.equal(s.cuerpos[0].tipo, 'agujero');
  }
}
{
  // Un par inmóvil y sin masa no fija la escala de error. Se prueban los seis órdenes.
  const U = UNIDADES.sistema, cuerpos = [0, 1, 2];
  for (const a of cuerpos) for (const b of cuerpos.filter(c => c !== a)) {
    const s = new Cuerpos(U.G, U.c, { relatividad: false }), orden = [a, b, cuerpos.find(c => c !== a && c !== b)];
    for (const x of orden) s.poner(x ? 0 : 1, 0, [x, 0, 0], [0, 0, 0]);
    assert.equal(s.avanzar(1), true);
    assert.ok(Math.abs(s.x(orden.indexOf(1))[0] - 0.999852037) < 1e-9, 'primera partícula sin masa');
    assert.ok(Math.abs(s.x(orden.indexOf(2))[0] - 1.999963011) < 1e-9, 'segunda partícula sin masa');
  }
}
{
  // Entrar en la región cercana antes del primer paso no adelanta la fusión.
  const datos = { masa_msol: 1e12, masa2_msol: 1e12, radio_kpc: 20, radio2_kpc: 20, separacion_kpc: 20, velocidad_radial_kms: -200, velocidad_tangencial_kms: 0 };
  const describir = datos => A.describir({ tipo: 'colision', datos }).calculados;
  const cercaDelCentro = describir(datos);
  // La raíz de la separación con signo está después del mínimo local que produjo el frenado.
  cerca(cercaDelCentro.encuentro_ma, 143.18911273699558, 1e-8, 'primer cruce radial');
  assert.equal(cercaDelCentro.pericentro_kpc, 0);
  assert.equal(cercaDelCentro.fusion_ma, cercaDelCentro.encuentro_ma);
  const rasante = describir({ ...datos, velocidad_radial_kms: -2000 });
  assert.ok(Number.isFinite(rasante.encuentro_ma));
  assert.equal(rasante.fusion_ma, undefined);
  // Llegan a estar cerca, pero se agotan los pasos antes de confirmar la coalescencia.
  const incompleto = describir({ ...datos, radio_kpc: 2, radio2_kpc: 2, separacion_kpc: 2 });
  assert.ok(Number.isFinite(incompleto.encuentro_ma));
  assert.equal(incompleto.fusion_ma, undefined);
  const reales = require('../ejemplos/reales.json').objetos;
  for (const [id, fusion] of [['ratones', 1405.27], ['antenas', 253.52], ['via-lactea-andromeda', 4323.54]]) {
    const d = A.describir(reales.find(o => o.id === id)).calculados;
    assert.equal(d.fusion_ma.toFixed(2), fusion.toFixed(2), id);
    if (id === 'via-lactea-andromeda') assert.equal(d.encuentro_ma.toFixed(2), '3878.11');
  }
}

// ---- Casos de la revisión cruzada.
{
  // Un choque no arrastra a un cuerpo lejano: al quitar uno, los demás conservan dónde estaban al empezar el paso.
  const s = A.simular({ tipo: 'sistema', relatividad: false, datos: {}, cuerpos: [
    { id: 'a', masa_msol: 1, radio_rsol: 50, x_ua: -1, vx_kms: 5 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 50, x_ua: 1, vx_kms: -10 },
    { id: 'c', masa_msol: 0.001, radio_rsol: 1, x_ua: 100 }] });
  s.avanzar(400);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['a', 'c']);
  assert.equal(s.eventos.length, 1);
}
{
  // Altas en cualquier orden, y una lista sin ninguno de antes.
  const s = A.simular({ tipo: 'sistema', datos: {}, cuerpos: [{ id: 'sol', masa_msol: 1 }] });
  s.avanzar(10);
  assert.equal(s.actualizar({ cuerpos: [{ id: 'sol', masa_msol: 1 }, { id: 'luna', alrededor: 'planeta', masa_mtierra: 0.0123, semieje_ua: 0.00257 },
    { id: 'planeta', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 1 }] }), true);
  assert.ok(s.cuerpos.every(c => c.posicion.every(Number.isFinite)), JSON.stringify(s.cuerpos));
  assert.ok(Math.abs(s.cuerpos.find(c => c.id === 'luna').orbita.semieje - 0.00257) < 3e-4);
  assert.equal(s.avanzar(5), true);
  cerca(s.tiempo, 15, 1e-12, 'tiempo tras las altas');
  assert.equal(s.actualizar({ cuerpos: [{ id: 'otro', masa_msol: 2 }] }), true);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['otro']);
  cerca(s.tiempo, 15, 1e-12, 'tiempo tras cambiar la lista');
}
{
  // Una luna cuyo planeta fue absorbido sigue alrededor del que lo absorbió aunque le cambien la masa.
  const s = A.simular({ tipo: 'sistema', relatividad: false, datos: {}, cuerpos: [
    { id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -40 },
    { id: 'luna', alrededor: 'b', masa_mtierra: 1, semieje_ua: 3 }] });
  s.avanzar(30);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['a', 'luna']);
  assert.equal(s.actualizar({ cuerpos: { luna: { masa_mtierra: 2 } } }), true);
  assert.ok(s.cuerpos.find(c => c.id === 'luna').orbita, 'la luna perdió su centro');
}
// Sin masa en lo que se rodea o con dos cuerpos en el mismo punto no se puede simular, y se dice qué falta.
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'piedra', semieje_ua: 2 }, { id: 'satelite', alrededor: 'piedra', masa_mtierra: 1, semieje_ua: 0.01 }] }), ['cuerpos.satelite.alrededor']);
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: '{"sol":{"masa_msol":1},"a":{"x_ua":0}}' }), ['cuerpos.a.x_ua']);
{
  // Dos piedras sin masa que chocan no dan NaN.
  const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [sol,
    { id: 'p', radio_km: 1e6, x_ua: 3, vy_kms: 0.5 }, { id: 'q', radio_km: 1e6, x_ua: 3.01, vy_kms: -0.5 }] });
  s.avanzar(100);
  assert.ok(s.cuerpos.every(c => c.posicion.every(Number.isFinite)), JSON.stringify(s.cuerpos));
}
{
  // avanzar dice si recorrió todo lo pedido: un choque de galaxias se detiene en su fin.
  const s = A.simular({ tipo: 'colision', datos: { masa_msol: 3.3e11, masa2_msol: 3.3e11, escala_kpc: 3.3, rotacion_kms: 208, pericentro_kpc: 14.8 } });
  assert.equal(s.avanzar(10), true);
  assert.equal(s.avanzar(1e6), false);
  assert.equal(s.tiempo, s.limites[1]);
}
// Segunda ronda de la revisión.
{
  // Tras un choque, una lista que nombra al absorbido no lo resucita, y lo que se pide alrededor de él rodea al que lo absorbió.
  const base = [{ id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 }, { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -40 }];
  let s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: base });
  s.avanzar(30);
  assert.equal(s.actualizar({ cuerpos: [base[1], { id: 'otro', masa_msol: 2, x_ua: 5 }] }), true);
  assert.deepEqual(s.cuerpos.map(c => c.id), ['b', 'otro']);
  s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: base });
  s.avanzar(30);
  assert.equal(s.actualizar({ cuerpos: { luna: { alrededor: 'b', masa_mtierra: 1, semieje_ua: 1 } } }), true);
  const luna = s.cuerpos.find(c => c.id === 'luna');
  assert.ok(luna.orbita && Math.abs(luna.orbita.semieje - 1) < 0.01, JSON.stringify(luna));
  // Un cuerpo nuevo sin «alrededor» rodea al primero de la lista nueva.
  s = A.simular({ tipo: 'sistema', cuerpos: [sol, { id: 'lejos', masa_msol: 1, x_ua: 20, vy_kms: 6.6 }] });
  assert.equal(s.actualizar({ cuerpos: [{ id: 'lejos', masa_msol: 1, x_ua: 20, vy_kms: 6.6 }, { ...sol, x_ua: 0 }, { id: 'p', masa_mtierra: 1, semieje_ua: 1 }] }), true);
  const [x] = ['p', 'lejos'].map(id => s.cuerpos.find(c => c.id === id).posicion), l = s.cuerpos.find(c => c.id === 'lejos').posicion;
  cerca(Math.hypot(...x.map((v, k) => v - l[k])), 1, 1e-9, 'distancia al centro pedido');
}
// Misma órbita y misma anomalía: el mismo punto.
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }, { id: 'q', semieje_ua: 1, anomalia_gr: 0 }] }), ['cuerpos.q.anomalia_gr']);
{
  // Excentricidad 0 con un pericentro dentro del núcleo suavizado: circular con la fuerza del motor.
  const r = galaxias.encuentro({ masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 10, pericentro_kpc: 0.1, excentricidad: 0 });
  // Sin rotación, el halo mide 0.7 veces el radio y el núcleo suavizado, un 1 % de los dos halos: v² = r·|a|.
  const [, v] = r.camino[r.origen], U = UNIDADES.galaxia, a = galaxias.halo(1e11, 10), q = 0.1;
  cerca(Math.hypot(...v), Math.sqrt(U.G * q * q / Math.hypot(q, 0.02 * a) * 2e11 / (q + a) ** 2), 1e-12, 'circular con núcleo');
}
for (const masa of [1e9, 1e10]) {
  // La estrella tragada se ve al principio y desaparece al cruzar el horizonte.
  const s = A.simular({ tipo: 'disrupcion', id: 't', datos: { masa_msol: masa, masa2_msol: 1, radio2_rsol: 1 } }), vivos = () => {
    let n = 0;
    for (let i = 3; i < s.puntos.datos.length; i += 4) n += s.puntos.datos[i] > 0;
    return n;
  };
  assert.ok(vivos() > 0, `${masa}: invisible al empezar`);
  assert.equal(s.avanzar(s.limites[1] - s.tiempo), true);
  assert.equal(vivos(), 0);
}
{
  // avanzar con un paso diminuto: avanza o lo dice.
  const s = A.simular({ tipo: 'disrupcion', id: 'q', datos: { masa_msol: 2e6, masa2_msol: 1 } }), antes = s.tiempo;
  assert.equal(s.avanzar(-1e-10), false);
  assert.equal(s.tiempo, antes);
  assert.equal(s.avanzar(1e-10), s.tiempo !== antes);
}
// Tercera ronda de la revisión.
{
  const base = [{ id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 }, { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -40 },
    { id: 'c', masa_msol: 0.3, x_ua: 30, vy_kms: 5 }];
  const lejos = (s, id, de) => { const p = s.cuerpos.find(c => c.id === id).posicion, q = de(s); return Math.hypot(...p.map((v, k) => v - q[k])); };
  // Tras la fusión, «a+b+c» es «a+c», sin contar dos veces a «a».
  let s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: base });
  s.avanzar(30);
  assert.equal(s.actualizar({ cuerpos: { luna: { alrededor: 'a+b+c', masa_mtierra: 1, semieje_ua: 1 } } }), true);
  const centroAC = s => { const [a, c] = ['a', 'c'].map(id => s.cuerpos.find(x => x.id === id)); return a.posicion.map((v, k) => (a.masa_msol * v + c.masa_msol * c.posicion[k]) / (a.masa_msol + c.masa_msol)); };
  cerca(lejos(s, 'luna', centroAC), 1, 1e-9, 'distancia al centro de a y c');
  // Un «b» nuevo deja de redirigirse a «a».
  s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: base });
  s.avanzar(30);
  assert.equal(s.actualizar({ cuerpos: [base[0], base[2], { id: 'b', masa_msol: 0.5, x_ua: 12, vy_kms: 8 }, { id: 'luna', alrededor: 'b', masa_mtierra: 1, semieje_ua: 0.5 }] }), true);
  cerca(lejos(s, 'luna', s => s.cuerpos.find(c => c.id === 'b').posicion), 0.5, 1e-9, 'distancia al b nuevo');
}
// El centro implícito y el escrito son el mismo; el mismo periodo con otra masa es otra órbita.
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }, { id: 'q', alrededor: 'sol', semieje_ua: 1, anomalia_gr: 0 }] }), ['cuerpos.q.anomalia_gr']);
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'p', masa_msol: 0.1, periodo_d: 365, anomalia_gr: 0 }, { id: 'q', masa_msol: 1, periodo_d: 365, anomalia_gr: 0 }] }), []);
{
  // Un paso que cambia el reloj por muy poco: true solo si lo cambia.
  const s = A.simular({ tipo: 'disrupcion', id: 'q', datos: { masa_msol: 2e6, masa2_msol: 1 } }), antes = s.tiempo;
  assert.equal(s.avanzar(-2.456150199165289e-17), false);
  assert.equal(s.tiempo, antes);
}
// Datos en el borde de lo admitido.
{
  // Un cruce rápido choca igual con un paso de 2 que con dos de 1.
  const cruce = pasos => {
    const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'sol', masa_msol: 1, x_ua: 100000 },
      { id: 'p', radio_km: 1e-5 * 149597870.7, x_ua: 0 }, { id: 'q', radio_km: 1e-5 * 149597870.7, x_ua: 1, y_ua: 1e-5, vx_kms: -149597870.7 / 86400 }] });
    for (const p of pasos) s.avanzar(p);
    return [s.cuerpos.length, s.eventos.length, s.eventos[0]?.tiempo];
  };
  const [n1, e1, t1] = cruce([2]), [n2, e2, t2] = cruce([1, 1]);
  assert.deepEqual([n1, e1], [2, 1], 'un paso de 2');
  assert.deepEqual([n2, e2], [2, 1], 'dos pasos de 1');
  // El primer contacto es hacia el día 1 (el radio suma 2e-5 ua y la distancia mínima es 1e-5 ua).
  cerca(t1, 1, 1e-4, 'momento del choque, un paso');
  cerca(t2, 1, 1e-4, 'momento del choque, dos pasos');
}
// Una órbita y una posición que empiezan en el mismo punto.
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }, { id: 'q', x_ua: 1 }] }), ['cuerpos.q.x_ua']);
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'q', x_ua: 1 }, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }] }), ['cuerpos.p.anomalia_gr']);
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [sol, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }, { id: 'q', x_ua: 1.5 }] }), []);
{
  // Una fusión que deja un solo cuerpo no corta el avance.
  const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, y_ua: 0.01, vx_kms: 20 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, y_ua: -0.01, vx_kms: -40 }] });
  assert.equal(s.avanzar(30), true);
  assert.equal(s.tiempo, 30);
  assert.equal(s.cuerpos.length, 1);
  assert.equal(s.eventos.length, 1);
  assert.ok(s.eventos[0].tiempo > 0 && s.eventos[0].tiempo < 30);
}
{
  // Anomalía hiperbólica con excentricidad casi 1: el residuo de Kepler es pequeño y nunca NaN.
  const { anomalia } = require('../src/gravedad.js');
  for (const [M, e] of [[1e-6, 1.00000001], [1e-8, 1.000000000001], [-3e-7, 1 + 1e-9], [1e-12, 1.5], [50, 1.0001], [1e4, 3], [-2, 1.2]]) {
    const H = anomalia(M, e), resto = e * Math.sinh(H) - H - M;
    assert.ok(Number.isFinite(H), `H finita para M=${M}, e=${e}`);
    assert.ok(Math.abs(resto) <= 1e-12 * Math.max(Math.abs(M), 1e-300) + 1e-15 * e * Math.cosh(H) * Math.abs(H), `residuo ${resto} para M=${M}, e=${e}`);
    assert.equal(Math.sign(H), Math.sign(M));
  }
}
// Un sombreador que no se puede crear a medias no deja programas sin borrar. El resultado se espera al final.
const sinFugas = (async () => {
  const universo = require('../src/universo.js');
  let sombras = 0, creados = 0, borrados = 0;
  const gl = new Proxy({
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, HIGH_FLOAT: 3, isContextLost: () => false, getExtension: () => null,
    getShaderPrecisionFormat: () => ({ precision: 23 }),
    createProgram: () => (creados++, {}), deleteProgram: () => { borrados++; },
    createShader: () => (++sombras % 3 ? {} : null)
  }, { get: (t, k) => k in t ? t[k] : () => {} });
  const canvas = { getContext: () => gl, addEventListener() {}, removeEventListener() {} };
  for (let k = 0; k < 3; k++) assert.equal(await universo.preparar(canvas, { tipo: 'sistema', cuerpos: [sol] }), false);
  assert.ok(creados > 0);
  assert.equal(borrados, creados, 'programas borrados');
})();
{
  // Con poco tiempo por cuadro, el reloj de un choque no se adelanta a las estrellas dibujadas.
  const datos = { masa_msol: 3.3e11, masa2_msol: 3.3e11, escala_kpc: 3.3, rotacion_kms: 208, pericentro_kpc: 14.8 };
  const s = galaxias.colision({ tipo: 'colision', id: 'r', datos }), ahora = Date.now, antes = s.tiempo, inicial = Float32Array.from(s.puntos.x);
  let reloj = 0;
  Date.now = () => (reloj += 1e9);       // Cada consulta agota el presupuesto.
  try {
    assert.equal(s.avanzar(100, 1), false);
    assert.equal(s.tiempo, antes, 'el reloj espera');
    assert.deepEqual(s.puntos.x, inicial, 'la imagen espera');
    let vueltas = 0;
    while (!s.avanzar(0, 1)) assert.ok(++vueltas < 1e5, 'el trabajo termina');
  } finally { Date.now = ahora; }
  cerca(s.tiempo, antes + 100, 1e-9, 'llega a lo pedido');
  // Mismo resultado que de una sola vez.
  const t = galaxias.colision({ tipo: 'colision', id: 'r', datos });
  t.avanzar(100);
  let distinto = 0;
  for (let i = 0; i < t.puntos.x.length; i++) distinto = Math.max(distinto, Math.abs(t.puntos.x[i] - s.puntos.x[i]));
  assert.ok(distinto < 1e-3, `por partes y de una vez: ${distinto}`);
}
{
  // La elipse dibujada con los ejes coincide con la posición de Kepler en la misma anomalía excéntrica.
  const { ejes } = require('../src/gravedad.js'), r = { a: 2.3, e: 0.6, i: 0.4, nodo: 1.1, periastro: 2.5 }, [P, Q] = ejes(r.i, r.nodo, r.periastro), b = r.a * Math.sqrt(1 - r.e ** 2);
  for (const E of [0, 0.7, 2, 3.1, 5]) {
    const q = deElementos(1, { ...r, media: E - r.e * Math.sin(E) }), d = [0, 1, 2].map(j => P[j] * r.a * (Math.cos(E) - r.e) + Q[j] * b * Math.sin(E));
    lista(d, q.x, 1e-12, `elipse en E=${E}`);
  }
}
// Segunda tanda de la revisión de las mejoras.
{
  // Un cruce estrecho entre dos muestras: choca igual en un paso que en dos.
  const cruce = pasos => {
    const r = 5e-8 * 149597870.7, s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'p', masa_msol: 1, radio_km: r }, { id: 'q', masa_msol: 1e-9, radio_km: r, x_ua: 0.0936, vx_kms: -149597870.7 / 86400 }] });
    for (const p of pasos) s.avanzar(p);
    return s.eventos.map(e => e.tiempo);
  };
  const [uno, dos] = [cruce([1]), cruce([0.0936, 0.9064])];
  assert.equal(uno.length, 1, 'un paso');
  assert.equal(dos.length, 1, 'dos pasos');
  cerca(uno[0], dos[0], 1e-6, 'mismo momento');
  // El primer contacto, no el mínimo: x = (t − .15)(t − .65)(t + 1), y = .001 (t − .65), en un paso de 1.
  const c = new Cuerpos(1, Infinity, { relatividad: false });
  c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
  c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
  const X = t => (t - 0.15) * (t - 0.65) * (t + 1), dX = t => 3 * t * t + 0.4 * t - 0.7025, Y = t => 0.001 * (t - 0.65);
  c.previo.set([0, 0, 0, X(0), Y(0), 0, 0, 0, 0, dX(0), 0.001, 0]);
  c.y.set([0, 0, 0, X(1), Y(1), 0, 0, 0, 0, dX(1), 0.001, 0]);
  cerca(c.primerContacto(0, 1, 1, 0.002), 0.15 - Math.sqrt(0.002 ** 2 - Y(0.15) ** 2) / Math.abs(dX(0.15)), 1e-3, 'primer contacto');
}
{
  // Tras cambiar un choque a medias, los puntos y los centros son del encuentro nuevo.
  const datos = { masa_msol: 3.3e11, masa2_msol: 3.3e11, escala_kpc: 3.3, rotacion_kms: 208, pericentro_kpc: 14.8 }, nuevo = { ...datos, pericentro_kpc: 25 };
  const s = galaxias.colision({ tipo: 'colision', id: 'r', datos }), ahora = Date.now;
  s.avanzar(40);
  let reloj = 0;
  Date.now = () => (reloj += 1e9);
  try { assert.equal(s.avanzar(100, 1), false); } finally { Date.now = ahora; }
  s.cambiar({ tipo: 'colision', id: 'r', datos: nuevo });
  const t = galaxias.colision({ tipo: 'colision', id: 'r', datos: nuevo });
  t.avanzar(s.tiempo - t.tiempo);
  cerca(t.tiempo, s.tiempo, 1e-12, 'mismo instante');
  let distinto = 0;
  for (let i = 0; i < t.puntos.x.length; i++) distinto = Math.max(distinto, Math.abs(t.puntos.x[i] - s.puntos.x[i]));
  assert.ok(distinto < 1e-3, `puntos tras cambiar: ${distinto}`);
}
// Dos cuerpos separados de verdad, lejos del origen, no coinciden.
for (const x0 of [0, 1e9]) assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [{ ...sol, x_ua: x0 }, { id: 'b', x_ua: x0 + 0.0005 }] }), [], `lejos del origen: ${x0}`);
{
  // Un cruce exacto con radios diminutos, y un paso casi tangente que se descarta sin miles de evaluaciones.
  const par = (x, vx, yy, suma) => {
    const c = new Cuerpos(1, Infinity, { relatividad: false });
    c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
    c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
    c.previo.set([0, 0, 0, x, yy, 0, 0, 0, 0, vx, 0, 0]);
    c.y.set([0, 0, 0, x + vx, yy, 0, 0, 0, 0, vx, 0, 0]);
    return c.primerContacto(0, 1, 1, suma);
  };
  cerca(par(-0.3, 1, 0, 1e-18), 0.3, 1e-12, 'cruce exacto');
  // Con curvas: el primer cruce por el centro, no el segundo; un mínimo entre dos números representables; valores diminutos.
  const curva = (X, dX, suma, escalaY = 0) => {
    const c = new Cuerpos(1, Infinity, { relatividad: false });
    c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
    c.poner(0, 0, [0, 0, 0], [0, 0, 0]);
    c.previo.set([0, 0, 0, X(0), escalaY * X(0), 0, 0, 0, 0, dX(0), escalaY * dX(0), 0]);
    c.y.set([0, 0, 0, X(1), escalaY * X(1), 0, 0, 0, 0, dX(1), escalaY * dX(1), 0]);
    return c.primerContacto(0, 1, 1, suma);
  };
  cerca(curva(t => (t - 0.625) * (t * t - 0.0078125), t => 3 * t * t - 1.25 * t - 0.0078125, 1e-18, 1), Math.sqrt(0.0078125), 1e-9, 'primer cruce');
  cerca(curva(t => t * t - 0.5, t => 2 * t, 1e-18), Math.SQRT1_2, 1e-9, 'mínimo entre representables');
  cerca(curva(t => (t - 0.5) * 1e-90, () => 1e-90, 1e-91), 0.4, 1e-9, 'escala diminuta');
  assert.equal(par(-0.5, 1, 1 + 1e-10, 1), null, 'casi tangente');
  // A una unidad de redondeo ya cuenta como contacto; a 1e-13, todavía no.
  assert.equal(par(-0.5, 1, 1 + 1e-13, 1), null, 'casi tangente, más allá del redondeo');
  assert.notEqual(par(-0.5, 1, 1 + Number.EPSILON, 1), null, 'tangente dentro del redondeo');
}
// Lejos del origen en otro eje: no cambia lo que se distingue en X.
for (const y0 of [0, 1e9]) assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [{ ...sol, y_ua: y0 }, { id: 'b', x_ua: 2.5e-7, y_ua: y0 }] }), [], `y = ${y0}`);
// La coincidencia no depende de dónde esté el origen.
for (const x0 of [0, 1, -3.7]) {
  const cuerpos = [{ ...sol, x_ua: x0 }, { id: 'p', semieje_ua: 1, anomalia_gr: 180, alrededor: 'sol' }, { id: 'q', x_ua: x0 - 1 }];
  assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos }), ['cuerpos.q.x_ua'], `origen en ${x0}`);
}
{
  // Anomalías medias enormes con e casi 1: H finita.
  const { anomalia } = require('../src/gravedad.js');
  for (const M of [1e308, -1e300, 1e200, Number.MAX_VALUE * (1 - 4e-13)]) {
    const H = anomalia(M, 1 + Number.EPSILON);
    assert.ok(Number.isFinite(Math.sinh(H)) && Math.sign(H) === Math.sign(M), `sinh(H) finita para M=${M}: ${H}`);
    const resto = (1 + Number.EPSILON) * Math.sinh(Math.abs(H)) - Math.abs(H) - Math.abs(M);
    assert.ok(Math.abs(resto) <= 1e-12 * Math.abs(M), `residuo ${resto} para M=${M}`);
  }
}
{
  // Basta un radio para chocar: el otro cuenta como un punto.
  const s = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 1, radio_km: 0.1 * 149597870.7 }, { id: 'b', masa_msol: 1, x_ua: 0.05 }] });
  s.avanzar(0.01);
  assert.equal(s.eventos.length, 1);
}
// Edad negativa: se ignora, como si faltara.
assert.ok(A.describir({ tipo: 'cumulo', datos: { masa_msol: 500, radio_pc: 2, edad_anios: -10 } }).avisos.some(a => a.clave === 'edad-supuesta'));
assert.ok([...A.simular({ tipo: 'cumulo', datos: { masa_msol: 500, radio_pc: 2, edad_anios: -10 } }).puntos.datos].every(Number.isFinite));
{
  // Excentricidad 0 en un choque: el pericentro es circular en los halos del motor.
  const r = galaxias.encuentro({ masa_msol: 1e11, masa2_msol: 1e11, radio_kpc: 10, pericentro_kpc: 10, excentricidad: 0 }, { a: [10, 10] });
  const [x, v] = r.camino[r.origen], [x1] = r.camino[r.origen + 1], U = UNIDADES.galaxia;
  cerca(Math.hypot(...v) / U.kms, Math.sqrt(2 * U.G * 1e11 * 10 / 20 ** 2) / U.kms, 1e-12, 'velocidad circular');
  assert.ok(Math.abs(Math.hypot(...x1) - Math.hypot(...x)) < 1e-4 * Math.hypot(...x), 'la órbita circular se separa');
}
{
  // Una estrella cuyo radio de marea queda dentro del horizonte cae entera.
  const o = { tipo: 'disrupcion', id: 't', datos: { masa_msol: 1e9, masa2_msol: 1, radio2_rsol: 1 } }, d = A.describir(o);
  assert.ok(d.avisos.some(a => a.clave === 'tragada') && !('regreso_d' in d.calculados), JSON.stringify(d));
  const s = A.simular(o);
  s.avanzar(s.limites[1] - s.tiempo);
  assert.equal(s.regreso, 0);
  let visibles = 0;
  for (let i = 3; i < s.puntos.datos.length; i += 4) visibles += s.puntos.datos[i] > 0;
  assert.equal(visibles, 0);
}

// ---- Lectura de cuerpos y lo que falta.
assert.deepEqual(A.faltan({ tipo: 'sistema', datos: {} }), ['cuerpos']);
assert.deepEqual(A.faltan({ tipo: 'sistema', datos: {}, cuerpos: [{ id: 's' }, { id: 'p', masa_mtierra: 1 }] }), ['cuerpos.s.masa_msol', 'cuerpos.p.semieje_ua']);
assert.deepEqual(A.faltan({ tipo: 'sistema', datos: {}, cuerpos: [sol, { id: 'p', alrededor: 'nadie', semieje_ua: 1 }] }), ['cuerpos.p.alrededor']);
// Como objeto { id: cuerpo }, como JSON de una base y con números en texto.
const comoTexto = JSON.stringify({ sol: { masa_msol: '1', teff_k: '5772' }, tierra: { alrededor: 'sol', masa_mtierra: '1', semieje_ua: '1' } });
assert.deepEqual(simulacion.leerCuerpos(comoTexto).map(c => [c.id, c.masa_msol ?? c.masa_mtierra]), [['sol', 1], ['tierra', 1]]);
assert.deepEqual(A.faltan({ tipo: 'sistema', datos: {}, cuerpos: comoTexto }), []);
assert.equal(simulacion.leerCuerpos(Array.from({ length: 80 }, (_, i) => ({ id: 'c' + i, masa_msol: 1 }))).length, 64);

// ---- Cúmulos, galaxias, choques y estrellas destrozadas.
{
  const c = A.simular({ tipo: 'cumulo', id: 'x', datos: { masa_msol: 900, radio_pc: 3, estrellas: 300 } }), E0 = c.energia();
  c.avanzar(30);
  cerca(c.energia(), E0, 2e-3, 'energía del cúmulo abierto');
  const g = A.simular({ tipo: 'cumulo', datos: { masa_msol: 5e5, radio_pc: 5 } }), G0 = g.energia();
  g.avanzar(20);
  cerca(g.energia(), G0, 1e-5, 'energía del cúmulo globular');
  assert.equal(A.describir({ tipo: 'cumulo', datos: { masa_msol: 5e5, radio_pc: 5 } }).subtipo, 'globular');
}
// Con un límite de milisegundos por cuadro, un avance enorme se corta a tiempo: la simulación va más despacio,
// pero queda en un estado válido. Un reloj falso hace la prueba independiente del equipo: con el reloj quieto no hay
// corte y se llega a los topes de pasos; con un reloj que avanza 1 ms en cada consulta, el corte llega a los 5 ms.
{
  const real = Date.now;
  const conReloj = (avanza, f) => { let t = 0; Date.now = () => (t += avanza); try { return f(); } finally { Date.now = real; } };
  const cumulo = () => simulacion.iniciar({ tipo: 'cumulo', id: 'presupuesto', datos: { masa_msol: 900, radio_pc: 3, estrellas: 300 } });
  const libre = cumulo(), cortado = cumulo(), E0 = cortado.energia();
  conReloj(0, () => libre.avanzar(1000 * libre.ritmo, 5));
  conReloj(1, () => cortado.avanzar(1000 * cortado.ritmo, 5));
  assert.ok(libre.tiempo > 5 * libre.ritmo, `cúmulo sin corte: ${libre.tiempo}`);
  assert.ok(cortado.tiempo > 0 && cortado.tiempo < libre.tiempo / 20, `cúmulo cortado: ${cortado.tiempo} frente a ${libre.tiempo}`);
  for (let k = 0; k < 20; k++) conReloj(1, () => cortado.avanzar(cortado.ritmo, 5));
  cerca(cortado.energia(), E0, 2e-3, 'energía del cúmulo tras avances cortados');

  // Un cometa en su periastro obliga a pasos cortos: el corte cae a mitad de un tramo. El cinturón debe quedar igual que
  // si se hubiera pedido, de una vez y sin límite, justo lo que se alcanzó a recorrer.
  const sistemaCometa = () => simulacion.iniciar(simulacion.completar({ tipo: 'sistema', id: 'presupuesto', relatividad: false,
    cuerpos: [sol, { id: 'cometa', alrededor: 'sol', masa_mtierra: 1, semieje_ua: 3, excentricidad: 0.95, anomalia_gr: 0 }],
    datos: { cinturon_min_ua: 1, cinturon_max_ua: 2 } }));
  const sLibre = sistemaCometa(), sCortado = sistemaCometa(), referencia = sistemaCometa();
  conReloj(0, () => sLibre.avanzar(1000 * sLibre.ritmo, 5));
  conReloj(1, () => sCortado.avanzar(1000 * sCortado.ritmo, 5));
  assert.ok(sCortado.tiempo > 0 && sCortado.tiempo < sLibre.tiempo / 20, `sistema cortado: ${sCortado.tiempo} frente a ${sLibre.tiempo}`);
  conReloj(0, () => referencia.avanzar(sCortado.tiempo));
  const a = sCortado.puntos.x, b = referencia.puntos.x;
  let peor = 0;
  for (let k = 0; k < a.length; k++) if (k % 4 !== 3) peor = Math.max(peor, Math.abs(a[k] - b[k]));
  assert.ok(peor < 1e-9, `cinturón tras un corte a mitad de tramo: ${peor} ua`);
  lista(sCortado.cuerpos.map(c => c.x), referencia.cuerpos.map(c => c.x), 1e-12, 'cuerpos tras el corte');
}
{
  const g = A.simular({ tipo: 'galaxia', id: 'g', datos: { escala_kpc: 3, rotacion_kms: 220, brazos: 2, paso_gr: 14 } });
  assert.equal(g.puntos.cantidad, g.puntos.datos.length / 4);
  assert.ok([...g.puntos.datos].every(Number.isFinite));
  // Las estrellas giran con la velocidad de los datos: a media distancia tardan lo que dice describir().
  const d = A.describir({ tipo: 'galaxia', datos: { escala_kpc: 3, rotacion_kms: 220 } }).calculados;
  cerca(d.radio_kpc, 10.5, 1e-12, 'radio por escala');
  assert.ok(d.vuelta_ma > 100 && d.vuelta_ma < 400, JSON.stringify(d));
}
{
  // Un choque de datos publicados: el primer paso y la fusión llegan en el orden y cerca de lo que dice la simulación completa.
  const ratones = { tipo: 'colision', id: 'r', datos: { masa_msol: 3.3e11, masa2_msol: 3.3e11, escala_kpc: 3.3, escala2_kpc: 3.3, rotacion_kms: 208, rotacion2_kms: 208, pericentro_kpc: 14.8, excentricidad: 1 } };
  const d = A.describir(ratones).calculados;
  // Privon et al. (2013): fusión unos 950 Ma después del primer paso. Se acepta el doble de error que la fricción aproximada.
  assert.ok(d.fusion_ma > 950 / 1.6 && d.fusion_ma < 950 * 1.6, JSON.stringify(d));
  const s = A.simular(ratones), [inicio, fin] = s.limites;
  assert.ok(inicio < 0 && fin > d.fusion_ma, JSON.stringify(s.limites));
  // Ir y volver deja las estrellas igual: el integrador es reversible.
  const antes = Float32Array.from(s.puntos.datos);
  s.avanzar(300);
  s.avanzar(-300);
  let peor = 0;
  for (let i = 0; i < antes.length; i++) peor = Math.max(peor, Math.abs(antes[i] - s.puntos.datos[i]));
  assert.ok(peor < 1e-3, `vuelta atrás: ${peor} kpc`);
  // Cambiar la masa en marcha rehace el encuentro y conserva el instante.
  s.avanzar(100);
  const t = s.tiempo;
  assert.equal(s.actualizar({ masa2_msol: 1e11 }), true);
  cerca(s.tiempo, t, 1e-9, 'instante tras el cambio');
  // Vía Láctea y Andrómeda, modelo canónico de van der Marel et al. (2012): primer paso a los 3970 Ma, a 35 kpc.
  const vl = A.describir({ tipo: 'colision', datos: { masa_msol: 1.5e12, masa2_msol: 1.5e12, escala_kpc: 3, escala2_kpc: 5, rotacion_kms: 239, rotacion2_kms: 250,
    separacion_kpc: 770, velocidad_radial_kms: -109.3, velocidad_tangencial_kms: 27.7 } }).calculados;
  assert.ok(Math.abs(vl.encuentro_ma / 3970 - 1) < 0.05 && vl.pericentro_kpc > 15 && vl.pericentro_kpc < 50, JSON.stringify(vl));
}
{
  const s = A.simular({ tipo: 'disrupcion', id: 'q', datos: { masa_msol: 2e6, masa2_msol: 1 } }), [, fin] = s.limites;
  assert.equal(s.regreso, 0);
  s.avanzar(fin - s.tiempo);
  // La energía de cada porción crece con su distancia x al centro, en la dirección del agujero, y su periodo con |E|^-1.5:
  // a 4 veces el regreso del gas más ligado han vuelto las de x > 4^(-2/3). Con la densidad (1 - r²)^1.5 de la estrella
  // de la biblioteca son el 14.5 % (integral de Monte Carlo con 400 000 puntos); el momento en que se rompe la estrella lo mueve un poco.
  assert.ok(Math.abs(s.regreso / 0.145 - 1) < 0.1, `gas que ya volvió: ${s.regreso}`);
}

// Relatividad en cada par: una binaria gira su periastro lo que dice la fórmula de Einstein, 6πGM / (c² a (1 − e²)) por
// vuelta, y lo sigue haciendo aunque en el sistema haya otro cuerpo con más masa.
{
  const U = UNIDADES.sistema, GM = U.G * 20;
  const binaria = tercera => {
    const s = new Cuerpos(U.G, U.c, { precision: 1e-12 }), r = 0.05, v = 1.05 * Math.sqrt(GM / r) / 2;
    s.poner(10, 0, [-r / 2, 0, 0], [0, -v, 0]);
    s.poner(10, 0, [r / 2, 0, 0], [0, v, 0]);
    if (tercera) s.poner(tercera, 0, [1000, 0, 0], [0, Math.sqrt(U.G * (20 + tercera) / 1000), 0]);
    return s;
  };
  const elementos = s => aElementos(GM, s.x(1).map((p, k) => p - s.x(0)[k]), s.v(1).map((p, k) => p - s.v(0)[k]));
  const giro = tercera => {
    const s = binaria(tercera), e0 = elementos(s), vueltas = 20;
    s.avanzar(vueltas * 2 * Math.PI * Math.sqrt(e0.a ** 3 / GM));
    const d = elementos(s).periastro - e0.periastro;
    return { porVuelta: Math.atan2(Math.sin(d), Math.cos(d)) / vueltas, esperado: 6 * Math.PI * GM / (U.c ** 2 * e0.a * (1 - e0.e ** 2)) };
  };
  const sola = giro(0);
  cerca(sola.porVuelta / sola.esperado, 1, 0.03, 'periastro de la binaria relativista');
  for (const tercera of [10.0001, 1e3]) cerca(giro(tercera).porVuelta / sola.porVuelta, 1, 0.01, `periastro con una tercera de ${tercera} masas a 1000 ua`);
}

{
  // Otro centro, o una órbita en lugar de una posición: el cuerpo se coloca donde dicen sus datos, con sus lunas.
  const nuevo = () => A.simular({ tipo: 'sistema', cuerpos: { a: { masa_msol: 1 }, c: { masa_msol: 0.5, x_ua: 40, vy_kms: 5 },
    b: { alrededor: 'a', masa_mjup: 1, semieje_ua: 2 }, luna: { alrededor: 'b', masa_mtierra: 0.01, semieje_ua: 0.01 }, sub: { alrededor: 'luna', semieje_ua: 1e-4 },
    suelto: { masa_mtierra: 1, x_ua: 3, vy_kms: 1 } } });
  const de = (s, id) => s.cuerpos.find(c => c.id === id), distancia = (s, p, q) => Math.hypot(...de(s, p).posicion.map((v, k) => v - de(s, q).posicion[k]));
  for (const [cambio, semieje] of [[{ alrededor: 'c', semieje_ua: 0.5 }, 0.5], [{ alrededor: 'c' }, 2]]) {
    const s = nuevo();
    s.avanzar(30);
    const antes = [distancia(s, 'luna', 'b'), distancia(s, 'sub', 'b')];
    assert.equal(s.actualizar({ cuerpos: { b: cambio } }), true);
    cerca(distancia(s, 'b', 'c'), semieje, 1e-9, 'gira alrededor de c');
    cerca(de(s, 'b').orbita.semieje, semieje, 1e-9, 'semieje alrededor de c');
    cerca(distancia(s, 'luna', 'b'), antes[0], 1e-9, 'la luna lo acompaña');
    cerca(distancia(s, 'sub', 'b'), antes[1], 1e-9, 'y lo que gira alrededor de la luna');
  }
  const s = nuevo();
  s.avanzar(30);
  const sitio = de(s, 'b').posicion;
  // El mismo centro, escrito de otra forma, no mueve nada.
  assert.equal(s.actualizar({ cuerpos: { b: { alrededor: ' a ' }, luna: { alrededor: null, semieje_ua: 5 } } }), true);
  assert.deepEqual(de(s, 'b').posicion, sitio);
  cerca(de(s, 'luna').orbita.semieje, 5, 1e-9, 'sin centro, gira alrededor del primero');
  assert.equal(s.actualizar({ cuerpos: { suelto: { alrededor: 'a', semieje_ua: 1 } } }), true);
  cerca(distancia(s, 'suelto', 'a'), 1, 1e-9, 'de una posición a una órbita');
  assert.equal(s.actualizar({ cuerpos: { suelto: { semieje_ua: null, x_ua: 7, y_ua: 1 } } }), true);
  assert.deepEqual(de(s, 'suelto').posicion, [7, 1, 0], 'de una órbita a una posición');
  // Dos cuerpos que intercambian quién rodea a quién.
  assert.equal(s.actualizar({ cuerpos: { luna: { alrededor: 'a', semieje_ua: 3 }, b: { alrededor: 'luna', semieje_ua: 0.001 } } }), true);
  cerca(distancia(s, 'b', 'luna'), 0.001, 1e-9, 'intercambio');
  assert.equal(s.actualizar({ cuerpos: { b: { alrededor: 'nadie' } } }), false);

  // Sin «alrededor», el centro es el primero de la lista: si cambia, cambia la órbita. Si se quita, cada uno sigue donde está.
  const a = { id: 'a', masa_msol: 1, x_ua: 0 }, b = { id: 'b', masa_msol: 1, x_ua: 10 }, p = { id: 'p', semieje_ua: 1, anomalia_gr: 0 };
  const orden = A.simular({ tipo: 'sistema', cuerpos: [a, b, p] });
  assert.equal(orden.actualizar({ cuerpos: [b, a, p] }), true);
  cerca(distancia(orden, 'p', 'b'), 1, 1e-9, 'gira en torno al nuevo primero');
  const sinPrimero = A.simular({ tipo: 'sistema', cuerpos: [a, b, p] }), quieto = de(sinPrimero, 'p').posicion;
  assert.equal(sinPrimero.actualizar({ cuerpos: { a: null } }), true);
  assert.deepEqual(de(sinPrimero, 'p').posicion, quieto);
  assert.equal(orden.actualizar({ cuerpos: { b: null } }), true);
  assert.equal(orden.actualizar({ cuerpos: { p: { semieje_ua: 2 } } }), true);
  cerca(distancia(orden, 'p', 'a'), 2, 1e-9, 'quitado el primero, el centro es el siguiente');
  // Una luna que pasa a ser la primera no acompaña al que ahora la rodea.
  const luna = { id: 'b', masa_msol: 1, alrededor: 'a', semieje_ua: 10, anomalia_gr: 0 };
  const asciende = A.simular({ tipo: 'sistema', cuerpos: [{ id: 'a', masa_msol: 1 }, luna] });
  assert.equal(asciende.actualizar({ cuerpos: [luna, { id: 'a', masa_msol: 1, semieje_ua: 2, anomalia_gr: 0 }] }), true);
  cerca(distancia(asciende, 'a', 'b'), 2, 1e-9, 'intercambio con la primera');
  // El primero, absorbido: su centro es quien lo absorbió; si vuelve, otra vez él.
  const regresa = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 0.5, radio_rsol: 20, x_ua: -0.3, vx_kms: 40 },
    { id: 'c', masa_msol: 1, x_ua: 30 }, { id: 'b', masa_msol: 1, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }, { id: 'p', semieje_ua: 5, anomalia_gr: 0 }] });
  regresa.avanzar(30);
  assert.equal(regresa.actualizar({ cuerpos: { p: { semieje_ua: 3 } } }), true);
  cerca(de(regresa, 'p').orbita.semieje, 3, 1e-9, 'alrededor del que absorbió');
  assert.ok(distancia(regresa, 'p', 'b') < 6);
  assert.equal(regresa.actualizar({ cuerpos: { a: { x_ua: -10 }, p: { semieje_ua: 2 } } }), true);
  assert.ok(distancia(regresa, 'p', 'a') < 4, 'alrededor del que volvió');
  // Si vuelve con una órbita además de su posición, vale la posición: el primero no rodea a nadie.
  const vuelve = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 0.5, radio_rsol: 20, x_ua: -0.3, vx_kms: 40 },
    { id: 'c', masa_msol: 1, x_ua: 30 }, { id: 'b', masa_msol: 1, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }] });
  vuelve.avanzar(30);
  assert.equal(vuelve.actualizar({ cuerpos: { a: { x_ua: -10, semieje_ua: 7 } } }), true);
  assert.deepEqual(de(vuelve, 'a').posicion, [-10, 0, 0]);
  // Los que giran en torno a él por no decir «alrededor» vuelven con él, con sus lunas; los que nombran a otro, no.
  const conLunas = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 0.5, radio_rsol: 20, x_ua: -0.3, vx_kms: 40 },
    { id: 'c', masa_msol: 1, x_ua: 300 }, { id: 'b', masa_msol: 1, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }, { id: 'p', masa_msol: 0.001, semieje_ua: 5, anomalia_gr: 0 },
    { id: 'l', alrededor: 'p', semieje_ua: 0.01 }, { id: 'q', alrededor: 'b', semieje_ua: 8 }] });
  conLunas.avanzar(30);
  const lejana = distancia(conLunas, 'l', 'p'), deB = de(conLunas, 'q').posicion;
  assert.equal(conLunas.actualizar({ cuerpos: { a: { x_ua: -100 } } }), true);
  cerca(de(conLunas, 'p').orbita.semieje, 5, 1e-9, 'vuelve a su órbita');
  cerca(distancia(conLunas, 'p', 'a'), 5, 1e-9, 'alrededor del que volvió');
  cerca(distancia(conLunas, 'l', 'p'), lejana, 1e-9, 'con su luna');
  assert.deepEqual(de(conLunas, 'q').posicion, deB);
  // Quitar de los datos al que ya fue absorbido no mueve a nadie. Si vuelve a la vez que se quita al que lo absorbió, sí vuelven con él.
  const absorbido = [{ id: 'a', masa_msol: 0.5, radio_rsol: 20, x_ua: -0.3, vx_kms: 40 }, { id: 'c', masa_msol: 1, x_ua: 300 },
    { id: 'b', masa_msol: 1, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }, { id: 'p', semieje_ua: 5, anomalia_gr: 0 }];
  const seQuita = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: absorbido });
  seQuita.avanzar(30);
  const donde = de(seQuita, 'p').posicion;
  assert.equal(seQuita.actualizar({ cuerpos: { a: null } }), true);
  assert.deepEqual(de(seQuita, 'p').posicion, donde);
  // Tampoco si sigue ausente y se quita a quien lo absorbió, aunque ahora el primero sea otro.
  const ausente = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: absorbido });
  ausente.avanzar(30);
  const sigue = de(ausente, 'p').posicion;
  assert.equal(ausente.actualizar({ cuerpos: [absorbido[1], absorbido[0], absorbido[3]] }), true);
  assert.deepEqual(de(ausente, 'p').posicion, sigue);
  // Hacia fuera, los datos son siempre el mismo objeto, y un cuerpo llamado «a+b» no se toma por el centro de a y b.
  const { sistema } = require('../src/sistema.js');
  const dentro = sistema({ tipo: 'sistema', datos: {}, relatividad: false, cuerpos: [absorbido[0], absorbido[2], { id: 'z', masa_msol: 1, x_ua: 400 },
    { id: 'b+z', masa_msol: 1, x_ua: 500 }, { id: 'p', alrededor: 'a+z', semieje_ua: 4000 }] });
  dentro.avanzar(30);
  const ver = () => dentro.cuerpos.find(c => c.id === 'p').datos;
  assert.equal(ver().alrededor, 'b+z');
  assert.equal(ver(), ver());
  assert.equal(dentro.orbitas().at(-1).rodea, null);
  // Los que ya no están no cuentan al comparar centros: de {a, b} a {a}, se coloca de nuevo.
  const cerca20 = (id, x, vx, masa_msol) => ({ id, masa_msol, radio_rsol: 20, x_ua: x, vx_kms: vx });
  const muchos = { a: { masa_msol: 1 }, b: { masa_msol: 1, x_ua: 50 }, d: cerca20('d', 1000.3, -20, 1), x: cerca20('x', 999.7, 40, 0.5),
    e: cerca20('e', 2000.3, -20, 1), y: cerca20('y', 1999.7, 40, 0.5), p: { alrededor: 'x+a+b', semieje_ua: 9000, anomalia_gr: 0 } };
  const faltantes = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: muchos });
  faltantes.avanzar(30);
  assert.equal(faltantes.eventos.length, 2);
  assert.equal(faltantes.actualizar({ cuerpos: { d: null, e: null, p: { alrededor: 'x+y+a' } } }), true);
  cerca(distancia(faltantes, 'p', 'a'), 9000, 1e-9, 'alrededor del único que queda');
  const releva = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: absorbido });
  releva.avanzar(30);
  assert.equal(releva.actualizar({ cuerpos: { b: null, a: { x_ua: -100 } } }), true);
  cerca(distancia(releva, 'p', 'a'), 5, 1e-9, 'vuelve con él aunque se quite al que lo absorbió');
  // Si quien absorbe lleva un «+» en su id, los que giraban en torno al absorbido lo siguen a él, no a otros dos.
  for (const otros of [[], [{ id: 'b', masa_msol: 1, x_ua: 400 }, { id: 'c', masa_msol: 1, x_ua: 500 }]]) {
    const mas = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'x', masa_msol: 1, x_ua: 900 }, { id: 'a', masa_msol: 0.5, radio_rsol: 20, x_ua: -0.3, vx_kms: 40 },
      { id: 'b+c', masa_msol: 1, radio_rsol: 20, x_ua: 0.3, vx_kms: -20 }, ...otros, { id: 'p', alrededor: 'a', semieje_ua: 5 }] });
    mas.avanzar(30);
    assert.equal(mas.eventos[0].queda, 'b+c');
    assert.ok(de(mas, 'p').orbita, 'conserva su órbita');
    const separacion = distancia(mas, 'p', 'b+c');
    assert.equal(mas.actualizar({ cuerpos: { 'b+c': { x_ua: 30 } } }), true);
    cerca(distancia(mas, 'p', 'b+c'), separacion, 1e-9, 'lo acompaña');
    assert.equal(mas.actualizar({ cuerpos: { q: { alrededor: 'a', semieje_ua: 4, anomalia_gr: 0 } } }), true);
    cerca(distancia(mas, 'q', 'b+c'), 4, 1e-9, 'y el nuevo también');
  }
  // Al darle una órbita al remanente, conserva el tipo y la masa que ganó en el choque.
  const remanente = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [
    { id: 'centro', masa_msol: 1, x_ua: 10 },
    { id: 'a', tipo: 'estrella', masa_msol: 2, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: 'b', tipo: 'agujero', masa_msol: 1, x_ua: 0.3, vx_kms: -20 }
  ] });
  assert.equal(remanente.avanzar(30), true);
  assert.deepEqual(remanente.eventos.map(({ queda, absorbido }) => [queda, absorbido]), [['a', 'b']]);
  assert.equal(de(remanente, 'a').tipo, 'agujero');
  assert.equal(remanente.actualizar({ cuerpos: { a: { alrededor: 'centro', semieje_ua: 2, anomalia_gr: 0 } } }), true);
  const recolocado = de(remanente, 'a');
  cerca(recolocado.orbita.semieje, 2, 1e-12, 'órbita nueva del remanente');
  assert.deepEqual([recolocado.tipo, recolocado.masa_msol], ['agujero', 3]);

  // Tras un choque dos cuerpos pueden girar uno en torno al otro: al cambiar la órbita de uno, el otro se queda.
  const mutuo = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 0.00044436269822469953, radio_rsol: 6.319622164474619, x_ua: 0, y_ua: 0, vx_kms: 18.604573140382854 },
    { id: 'c', masa_msol: 0.03050535172121109, radio_rsol: 15.251326397303714, alrededor: 'a', semieje_ua: 2.2095344615957853, anomalia_gr: 255.43324165085772 },
    { id: 'd', masa_msol: 0.093415130021832, alrededor: 'c', semieje_ua: 2.739690053359631, anomalia_gr: 137.47711591859434 },
    { id: 'b', masa_msol: 0.581500776555642, alrededor: 'c', semieje_ua: 2.1951484700070356, anomalia_gr: 72.79368268859444 }] });
  mutuo.avanzar(10);
  assert.deepEqual(mutuo.eventos.map(e => [e.queda, e.absorbido]), [['b', 'a']]);
  const centro = de(mutuo, 'c').posicion;
  assert.equal(mutuo.actualizar({ cuerpos: { b: { semieje_ua: 3 } } }), true);
  cerca(de(mutuo, 'b').orbita.semieje, 3, 1e-9, 'la órbita pedida');
  assert.deepEqual(de(mutuo, 'c').posicion, centro);
  // Un cuerpo que se llama «a+b» no es el centro de masas de a y b.
  const nombres = A.simular({ tipo: 'sistema', cuerpos: [{ id: 'a+b', masa_msol: 1, x_ua: 10 }, { id: 'a', masa_msol: 1, x_ua: -20 }, { id: 'b', masa_msol: 1, x_ua: 20 }, { id: 'p', semieje_ua: 1, anomalia_gr: 0 }] });
  const respecto = () => de(nombres, 'p').posicion[0] - (de(nombres, 'a').posicion[0] + de(nombres, 'b').posicion[0]) / 2;
  assert.equal(nombres.actualizar({ cuerpos: { p: { alrededor: 'a+b' } } }), true);
  cerca(respecto(), 1, 1e-9, 'pasa al centro de masas');
  assert.equal(nombres.actualizar({ cuerpos: { 'a+b': { x_ua: 50 } } }), true);
  cerca(respecto(), 1, 1e-9, 'y no acompaña al que se llama igual');
  // Los que giran en torno al primero lo acompañan, estuvieran desde el principio o no, aunque su id lleve un «+».
  for (const id of ['a', 'a+b']) for (const desdeElPrincipio of [true, false]) {
    const uno = { id, masa_msol: 1 }, giraEnTorno = { id: 'p', semieje_ua: 1, anomalia_gr: 0 };
    const s = A.simular({ tipo: 'sistema', cuerpos: desdeElPrincipio ? [uno, giraEnTorno] : [uno] });
    if (!desdeElPrincipio) assert.equal(s.actualizar({ cuerpos: { p: giraEnTorno } }), true);
    cerca(de(s, 'p').orbita.semieje, 1, 1e-9, `órbita alrededor de ${id}`);
    assert.equal(s.actualizar({ cuerpos: { [id]: { x_ua: 10 } } }), true);
    cerca(distancia(s, 'p', id), 1, 1e-9, `acompaña a ${id}`);
  }
  // El que era primero puede pasar a girar, y sus datos siguen valiendo después.
  const cede = A.simular({ tipo: 'sistema', cuerpos: [a, b] });
  assert.equal(cede.actualizar({ cuerpos: [b, { id: 'a', masa_msol: 1, semieje_ua: 2 }] }), true);
  assert.equal(cede.actualizar({ cuerpos: { a: { semieje_ua: 3 } } }), true);
  cerca(de(cede, 'a').orbita.semieje, 3, 1e-9, 'el que era primero gira');
  // Nombrar al absorbido es nombrar al que lo absorbió.
  const choque = A.simular({ tipo: 'sistema', relatividad: false, cuerpos: [{ id: 'a', masa_msol: 1, radio_rsol: 20, x_ua: -0.3, vx_kms: 20 },
    { id: 'b', masa_msol: 0.5, radio_rsol: 20, x_ua: 0.3, vx_kms: -40 }, { id: 'luna', alrededor: 'a', semieje_ua: 3 }] });
  choque.avanzar(30);
  assert.equal(choque.eventos.length, 1);
  assert.equal(choque.actualizar({ cuerpos: { luna: { alrededor: 'b' } } }), true);
  assert.ok(de(choque, 'luna').orbita, 'la luna conserva su centro');
}
// Una porción de gas que cae justo en la parábola no detiene el cálculo.
for (const masa_msol of [1082478.7880837284, 1082478.788, 1e6]) assert.ok(A.simular({ tipo: 'disrupcion', datos: { masa_msol, masa2_msol: 1 } }).puntos.datos.every(Number.isFinite));
// ---- Errores claros.
assert.throws(() => A.simular({ tipo: 'estrella', datos: { teff_k: 5000 } }), e => e.codigo === 'tipo');
assert.throws(() => A.simular({ tipo: 'galaxia', datos: { rotacion_kms: 200 } }), e => e.codigo === 'datos' && e.faltan.includes('radio_kpc'));
for (const o of [{ tipo: 'sistema', cuerpos: [sol, { id: 'p', semieje_ua: 1, masa_mtierra: 1 }], datos: {} }, { tipo: 'galaxia', datos: { radio_kpc: 10, masa_msol: 1e11 } }]) {
  const d = A.describir(o);
  assert.ok(d.avisos.length && d.avisos.every(a => a.texto && a.clase), JSON.stringify(d.avisos));
  assert.equal(d.ritmo.clase, 'simulacion');
}
{
  // Lo que describir recuerda dura solo esa llamada: si el objeto cambia, la siguiente lo calcula de nuevo.
  const o = { tipo: 'sistema', id: 'muta', datos: {}, cuerpos: [{ id: 'a', tipo: 'estrella', masa_msol: 1 }, { id: 'b', tipo: 'planeta', masa_mjup: 1, alrededor: 'a', semieje_ua: 1 }] };
  const ritmoSistema = simulacion.ritmo(o);
  o.cuerpos[1].semieje_ua = 4;
  assert.ok(simulacion.ritmo(o) > 7 * ritmoSistema, 'el ritmo sigue al semieje');
  const g = { tipo: 'colision', id: 'muta', datos: { masa_msol: 1e11, masa2_msol: 1e11, escala_kpc: 3, rotacion_kms: 200, pericentro_kpc: 10 } };
  const ritmoChoque = simulacion.ritmo(g);
  g.datos.escala_kpc = 6;
  assert.notEqual(simulacion.ritmo(g), ritmoChoque, 'el choque sigue a la escala');
  // La fachada de galaxias da el giro de una galaxia a todo lo que no es un choque, también a una disrupción.
  assert.ok(Number.isFinite(galaxias.ritmo({ tipo: 'disrupcion', id: 'd', datos: { radio_kpc: 10, rotacion_kms: 100 } })));
}
let reintento;
{
  // Si preguntar por la extensión falla una vez, el siguiente intento vuelve a preguntar; enlazado, el programa
  // suelta sus sombreadores.
  const { lanzar, esperar, enlazado } = require('../src/programas.js');
  let fallos = 1, unidos = 0;
  const gl = new Proxy({
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, HIGH_FLOAT: 3, LINK_STATUS: 4, COMPILE_STATUS: 5, isContextLost: () => false,
    getShaderPrecisionFormat: () => ({ precision: 23 }), createShader: () => ({}), createProgram: () => ({}),
    getExtension() { if (fallos-- > 0) throw new Error('perdido'); return { COMPLETION_STATUS_KHR: 6 }; },
    getProgramParameter: () => true, attachShader() { unidos++; }, detachShader() { unidos--; }
  }, { get: (t, k) => k in t ? t[k] : () => {} });
  const intento = async () => {
    const programas = lanzar(gl, [{ vertice: '', fragmento: '' }]);
    return (await esperar(gl, programas, () => true)) && programas.every(p => enlazado(gl, p));
  };
  reintento = intento().then(async primero => {
    assert.equal(primero, false, 'el fallo se nota');
    assert.equal(await intento(), true, 'el reintento pregunta de nuevo');
    assert.equal(unidos, 2, 'solo quedan unidos los sombreadores del primer intento, que no enlazó');
  });
}
{
  // Lo que no es galaxia ni choque se calcula y se avisa como una disrupción, como antes de separar los modelos.
  const o = { tipo: 'otro', id: 'x', datos: { masa_msol: 1e6, masa2_msol: 1, radio2_rsol: 1 } }, puestos = {};
  galaxias.calcular(o, (k, v) => { puestos[k] = v; });
  assert.ok(Object.keys(puestos).length && galaxias.avisos(o).includes('sim-marea'), JSON.stringify(puestos));
}
// Si un programa de universo no se puede terminar, se borra y el siguiente intento empieza de nuevo.
const universoReintenta = (async () => {
  const universo = require('../src/universo.js');
  let fallos = 1, creados = 0, borrados = 0;
  const gl = new Proxy({
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, HIGH_FLOAT: 3, LINK_STATUS: 4, isContextLost: () => false,
    getExtension: () => ({ COMPLETION_STATUS_KHR: 6 }), getShaderPrecisionFormat: () => ({ precision: 23 }),
    createShader: () => ({}), createProgram: () => (creados++, {}), deleteProgram: () => { borrados++; },
    getProgramParameter: () => true, getUniformLocation() { if (fallos-- > 0) throw new Error('perdido'); return {}; }
  }, { get: (t, k) => k in t ? t[k] : () => {} });
  const canvas = { getContext: () => gl, addEventListener() {}, removeEventListener() {} };
  assert.equal(await universo.preparar(canvas, { tipo: 'sistema', cuerpos: [sol] }), false);
  assert.ok(creados > 0 && borrados === creados, 'el intento fallido no deja programas');
  assert.equal(await universo.preparar(canvas, { tipo: 'sistema', cuerpos: [sol] }), true, 'el reintento empieza de nuevo');
})();
// Un programa que una escena ya confirmó no espera al aviso del navegador; uno que ya no hace falta da false.
const esperaListos = (async () => {
  const { esperar } = require('../src/programas.js');
  let preguntas = 0;
  const gl = { isContextLost: () => false, getExtension: () => ({ COMPLETION_STATUS_KHR: 6 }), getProgramParameter: () => { preguntas++; return false; } };
  assert.equal(await esperar(gl, [{}], () => true, () => true), true);
  assert.equal(preguntas, 0, 'sin preguntar al navegador');
  assert.equal(await esperar(gl, [{}], () => false, () => true), false, 'ya no vigente');
  assert.equal(await esperar({ ...gl, isContextLost: () => true }, [{}], () => true, () => true), false, 'contexto perdido');
})();
// Con el sistema en marcha, un cuerpo no puede caer justo encima de otro: se rechaza y no se toca nada.
{
  const suelto = (id, x) => ({ id, masa_msol: 1e-6, x_ua: x, y_ua: 0, z_ua: 0, vx_kms: 0, vy_kms: 0, vz_kms: 0 });
  const nuevo = () => A.simular({ tipo: 'sistema', id: 'e', cuerpos: [sol, suelto('a', 3), suelto('b', 5)] }), s = nuevo(), testigo = nuevo();
  s.avanzar(20); testigo.avanzar(20);
  const [x, y, z] = s.cuerpos.find(c => c.id === 'a').posicion, foto = () => JSON.stringify([s.tiempo, s.cuerpos.map(c => [c.id, c.masa, c.posicion, c.velocidad, c.datos])]), antes = foto();
  assert.equal(s.actualizar({ cuerpos: { b: { x_ua: x, y_ua: y, z_ua: z, masa_msol: 5 } } }), false);
  assert.equal(foto(), antes);
  assert.equal(s.avanzar(30), true);
  testigo.avanzar(30);
  // El rechazo no deja rastro: sigue bit a bit como si no se hubiera pedido.
  assert.deepEqual(s.cuerpos.map(c => c.posicion), testigo.cuerpos.map(c => c.posicion));
  assert.ok(Number.isFinite(s.energia()));
  // Al lado, sí cabe.
  assert.equal(s.actualizar({ cuerpos: { b: { x_ua: 2 } } }), true);
}
// Aunque a la vez se separe otra pareja que casi coincidía, la nueva se rechaza.
{
  const suelto = (id, x, v) => ({ id, masa_msol: 1e-12, x_ua: x, y_ua: 0, z_ua: 0, vx_kms: v, vy_kms: 0, vz_kms: 0 });
  const s = A.simular({ tipo: 'sistema', id: 'z', cuerpos: [sol, suelto('a', 1000, 0), suelto('b', 1000.0012, -1), suelto('c', 2000, 10), suelto('d', 3000, 10), suelto('lejos', 1e9, 0)] });
  s.avanzar(1);
  const [x_ua, y_ua, z_ua] = s.cuerpos.find(c => c.id === 'c').posicion;
  assert.equal(s.actualizar({ cuerpos: { b: { x_ua: 1100 }, d: { x_ua, y_ua, z_ua } } }), false);
  assert.ok(Number.isFinite(s.energia()) && s.avanzar(1));
  assert.equal(s.actualizar({ cuerpos: { b: { x_ua: 1100 } } }), true);
}
// Tres en el mismo punto, y el último de la lista es el centro de los otros: un aviso por cuerpo, sin repetir ni omitir.
assert.deepEqual(A.faltan({ tipo: 'sistema', cuerpos: [{ id: 's', masa_msol: 1 }, { id: 'l1', alrededor: 'p', semieje_ua: 1, anomalia_gr: 0, inclinacion_gr: 0 },
  { id: 'l2', alrededor: 'p', semieje_ua: 1, anomalia_gr: 0, inclinacion_gr: 10 }, { id: 'x', x_ua: 3, y_ua: 0, z_ua: 0 },
  { id: 'p', alrededor: 's', masa_msol: 1e-3, semieje_ua: 2, anomalia_gr: 0 }] }).sort(), ['cuerpos.l2.anomalia_gr', 'cuerpos.x.x_ua']);
// Captura en 4GM/c²: con una estrella como el Sol, a partir de unos 4.04e7 masas solares.
{
  const d = (masa, mas) => A.describir({ tipo: 'disrupcion', id: 't', datos: { masa_msol: masa, masa2_msol: 1, radio2_rsol: 1, ...mas } });
  const tragada = r => r.avisos.some(a => a.clave === 'tragada') && !('regreso_d' in r.calculados);
  // 4GM☉/c² = 5.9065 km y el radio del Sol, 695700 km: M = (695700 / 5.9065)^1.5.
  const limite = (695700 / 5.9065) ** 1.5;
  assert.equal(tragada(d(0.99 * limite)), false);
  assert.equal(tragada(d(1.01 * limite)), true);
  assert.equal(tragada(d(1e6)), false);
  // A un millón de soles, el radio de marea mide 23.6 radios de horizonte: la captura empieza en 11.8 veces más adentro.
  assert.equal(tragada(d(1e6, { penetracion: 11 })), false);
  assert.equal(tragada(d(1e6, { penetracion: 13 })), true);
  for (const datos of [{ masa_msol: 8e7 }, { masa_msol: 1e6, penetracion: 13 }]) {
    const s = A.simular({ tipo: 'disrupcion', id: 't', datos: { masa2_msol: 1, radio2_rsol: 1, ...datos } });
    assert.equal(s.avanzar(s.limites[1] - s.tiempo), true);
    assert.equal(s.regreso, 0);
    assert.ok([...s.puntos.datos].every((v, i) => i % 4 < 3 ? Number.isFinite(v) : v === 0), JSON.stringify(datos));
  }
}
// Con menos de 1 la estrella no entra en el radio de marea: se calcula como 1 y se avisa.
{
  const claves = (p, masa = 1e6) => A.describir({ tipo: 'disrupcion', datos: { masa_msol: masa, masa2_msol: 1, penetracion: p } }).avisos.map(a => a.clave);
  assert.ok(claves(0.5).includes('penetracion-minima'));
  assert.ok(!claves(1).includes('penetracion-minima') && !claves(2).includes('penetracion-minima'));
  const tragada = claves(1, 1e8);
  assert.ok(tragada.includes('tragada'));
  assert.deepEqual(claves(0.5, 1e8), [...tragada, 'penetracion-minima']);
}
// Un salto que no cabe en una llamada avanza lo que puede, sin perder el reloj ni las posiciones.
for (const masa of [800, 5e5]) for (const dt of [1e17, -Number.MAX_VALUE]) {
  const s = A.simular({ tipo: 'cumulo', id: 'c', datos: { masa_msol: masa, radio_pc: 2 } });
  assert.equal(s.avanzar(dt), false);
  assert.ok(Number.isFinite(s.tiempo) && Math.sign(s.tiempo) === Math.sign(dt), `${masa} ${dt}: ${s.tiempo}`);
  assert.ok(s.puntos.datos.every(Number.isFinite));
}
// Dos agujeros muy juntos: con la corrección relativista, la energía y el giro que se dan son los que se conservan.
for (const [m2, e] of [[30, 0], [30, 0.4], [5, 0.3]]) {
  const s = A.simular({ tipo: 'sistema', id: 'r', cuerpos: [{ id: 'a', tipo: 'agujero', masa_msol: 30 }, { id: 'b', tipo: 'agujero', masa_msol: m2, semieje_ua: 0.003, excentricidad: e, anomalia_gr: 20 }] });
  const E0 = s.energia(), L0 = Math.hypot(...s.giro());
  let dE = 0, dL = 0;
  for (let k = 0; k < 60; k++) {
    s.avanzar(0.0005);
    dE = Math.max(dE, Math.abs(s.energia() / E0 - 1));
    dL = Math.max(dL, Math.abs(Math.hypot(...s.giro()) / L0 - 1));
  }
  // El resto es de segundo orden: (GM/rc²)², unas 1e-7 aquí. Sin la corrección pasaba de 1e-4.
  assert.ok(dE < 5e-6 && dL < 5e-6, `${m2} e=${e}: ${dE} ${dL}`);
  console.log(`  par relativista ${m2}, e=${e}: energía ${dE.toExponential(1)}, giro ${dL.toExponential(1)}`);
}
Promise.all([sinFugas, reintento, universoReintenta, esperaListos]).then(() => console.log(`Pruebas de las simulaciones aprobadas: ${casos.length} casos de la fixture.`))
  .catch(e => { console.error(e); process.exitCode = 1; });
// Un paso lejano también tiene encuentro, caiga donde caiga dentro del paso del cálculo.
for (const [separacion_kpc, velocidad_radial_kms] of [[600, -0.32], [600, -100], [600.5, -100], [601, -100], [601.5, -100], [602, -100], [602.5, -100]]) {
  const c = A.describir({ tipo: 'colision', datos: { masa_msol: 1e12, masa2_msol: 1e12, radio_kpc: 15, radio2_kpc: 15, separacion_kpc, velocidad_radial_kms, velocidad_tangencial_kms: 500 } }).calculados;
  assert.ok(c.encuentro_ma > 0 && c.pericentro_kpc > 500 && c.pericentro_kpc < separacion_kpc, `${separacion_kpc} ${velocidad_radial_kms}: ${JSON.stringify(c)}`);
}
