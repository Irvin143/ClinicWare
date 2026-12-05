import 'dotenv/config';
import crypto from 'node:crypto';

// AES-256-GCM. Formato del Buffer cifrado: iv(12) | tag(16) | texto cifrado.
const ALGORITMO = 'aes-256-gcm';
const LARGO_IV = 12;
const LARGO_TAG = 16;

const claveHex = process.env.EXPEDIENTE_KEY ?? '';
if (!/^[0-9a-fA-F]{64}$/.test(claveHex)) {
    throw new Error('EXPEDIENTE_KEY debe ser una cadena de 64 caracteres hexadecimales');
}
const CLAVE = Buffer.from(claveHex, 'hex');

export const cifrar = (datos) => {
    const iv = crypto.randomBytes(LARGO_IV);
    const cifrador = crypto.createCipheriv(ALGORITMO, CLAVE, iv);
    const cifrado = Buffer.concat([cifrador.update(datos), cifrador.final()]);
    return Buffer.concat([iv, cifrador.getAuthTag(), cifrado]);
};

export const descifrar = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < LARGO_IV + LARGO_TAG) {
        throw new Error('Datos cifrados inválidos');
    }
    const iv = buffer.subarray(0, LARGO_IV);
    const tag = buffer.subarray(LARGO_IV, LARGO_IV + LARGO_TAG);
    const descifrador = crypto.createDecipheriv(ALGORITMO, CLAVE, iv);
    descifrador.setAuthTag(tag);
    return Buffer.concat([descifrador.update(buffer.subarray(LARGO_IV + LARGO_TAG)), descifrador.final()]);
};
