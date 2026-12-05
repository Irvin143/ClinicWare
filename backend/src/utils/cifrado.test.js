import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// Clave de prueba propia: dotenv no sobrescribe variables ya definidas, así no se usa la real.
process.env.EXPEDIENTE_KEY = crypto.randomBytes(32).toString('hex');
const { cifrar, descifrar } = await import('./cifrado.js');

test('ida y vuelta con texto', () => {
    const texto = 'Alergia a la penicilina — ñandú';
    const cifrado = cifrar(texto);
    assert.notEqual(cifrado.toString('utf8'), texto);
    assert.equal(descifrar(cifrado).toString('utf8'), texto);
});

test('ida y vuelta con Buffer binario', () => {
    const datos = crypto.randomBytes(1024);
    assert.deepEqual(descifrar(cifrar(datos)), datos);
});

test('el mismo texto produce cifrados distintos (iv aleatorio)', () => {
    assert.notDeepEqual(cifrar('igual'), cifrar('igual'));
});

test('falla si se altera el tag', () => {
    const cifrado = cifrar('diagnóstico');
    cifrado[12] ^= 0xff;
    assert.throws(() => descifrar(cifrado));
});

test('falla si se altera el texto cifrado', () => {
    const cifrado = cifrar('diagnóstico');
    cifrado[cifrado.length - 1] ^= 0xff;
    assert.throws(() => descifrar(cifrado));
});

test('rechaza buffers demasiado cortos', () => {
    assert.throws(() => descifrar(Buffer.alloc(10)), /inválidos/);
});
