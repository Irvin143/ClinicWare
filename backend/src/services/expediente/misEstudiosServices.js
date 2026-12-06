import conexion from '../conexion.js';
import { cifrar, descifrar } from '../../utils/cifrado.js';

export const TAMANO_MAX = 3 * 1024 * 1024; // 3145728 bytes del archivo ya decodificado
const ZONA = 'America/Mazatlan';
const LARGO_MAX_NOMBRE = 255;
const FECHA_MIN = '1900-01-01';

// Firma (bytes mágicos) que debe traer el archivo según su mime
const FIRMAS = {
    'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
    'image/png': [0x89, 0x50, 0x4e, 0x47], // \x89PNG
    'image/jpeg': [0xff, 0xd8, 0xff],
};

const errorHttp = (status, mensaje) => {
    const error = new Error(mensaje);
    error.status = status;
    return error;
};

export const firmaCoincide = (buffer, mime) =>
    FIRMAS[mime]?.every((byte, i) => buffer[i] === byte) ?? false;

// Sin ruta, sin caracteres de control ni reservados; recorta el nombre conservando la extensión.
export const sanitizarNombre = (nombre) => {
    const base = String(nombre ?? '').split(/[\\/]/).pop()
        .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\.+/, '');
    if (base.length <= LARGO_MAX_NOMBRE) return base;
    const punto = base.lastIndexOf('.');
    const extension = punto > 0 && base.length - punto <= 10 ? base.slice(punto) : '';
    return base.slice(0, LARGO_MAX_NOMBRE - extension.length) + extension;
};

const hoyEnZona = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());

const fechaValida = (texto) => {
    if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
    const fecha = new Date(`${texto}T00:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
};

// Valida el body del POST. Devuelve { datos } (con el archivo ya como Buffer) o { error }.
export function validarSubida(body) {
    const idEstudio = Number(body?.id_estudio);
    if (!Number.isInteger(idEstudio) || idEstudio <= 0) return { error: 'id_estudio es obligatorio' };

    const { mime } = body;
    if (!Object.hasOwn(FIRMAS, mime ?? '')) return { error: 'Solo se aceptan archivos PDF, PNG o JPG' };

    const nombreArchivo = sanitizarNombre(body.nombre_archivo);
    if (!nombreArchivo) return { error: 'nombre_archivo es obligatorio' };

    const fechaExpedicion = body.fecha_expedicion;
    if (!fechaValida(fechaExpedicion)) return { error: 'fecha_expedicion debe ser una fecha válida (AAAA-MM-DD)' };
    if (fechaExpedicion < FECHA_MIN) return { error: 'La fecha de expedición no puede ser anterior al 1 de enero de 1900' };
    if (fechaExpedicion > hoyEnZona()) return { error: 'La fecha de expedición no puede ser futura' };

    const base64 = typeof body.contenido_base64 === 'string' ? body.contenido_base64.replace(/\s/g, '') : '';
    // Buffer.from ignora caracteres inválidos en silencio: se valida el alfabeto antes
    if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
        return { error: 'contenido_base64 no es base64 válido' };
    }
    const contenido = Buffer.from(base64, 'base64');
    if (contenido.length > TAMANO_MAX) return { error: 'El archivo supera el máximo de 3 MB' };
    if (!firmaCoincide(contenido, mime)) return { error: 'El contenido del archivo no corresponde a su tipo' };

    return { datos: { idEstudio, mime, nombreArchivo, fechaExpedicion, contenido } };
}

async function idExpedienteDeUsuario(idUsuario) {
    const { rows } = await conexion.query(
        `SELECT e.idExpediente AS id_expediente
         FROM pacientes p
         JOIN expediente e ON e.idPaciente = p.idPaciente AND e.activo
         WHERE p.idUsuario = $1::int
         LIMIT 1`,
        [idUsuario]
    );
    if (!rows[0]) throw errorHttp(404, 'No tienes un expediente activo.');
    return rows[0].id_expediente;
}

// Tipos de estudio que el paciente puede elegir al subir un archivo
export async function listarTipos() {
    const { rows } = await conexion.query(
        `SELECT idEstudio AS id, nombre
         FROM estudios
         WHERE activo
         ORDER BY nombre`
    );
    return rows;
}

// fecha_expedicion como texto: pg convertiría el DATE a Date en la zona del servidor
const COLUMNAS_META =`ep.idEstudio_paciente AS id, ep.idEstudio AS id_estudio, es.nombre AS estudio,
                to_char(ep.fecha_expedicion, 'YYYY-MM-DD') AS fecha_expedicion,
                ep.nombre_archivo, ep.mime, ep.tamano, ep.fecha_subida`;

export async function listar(idUsuario) {
    const idExpediente = await idExpedienteDeUsuario(idUsuario);
    const { rows } = await conexion.query(
        `SELECT ${COLUMNAS_META}
         FROM estudio_paciente ep
         JOIN estudios es ON es.idEstudio = ep.idEstudio
         WHERE ep.idExpediente = $1::int AND ep.activo
         ORDER BY ep.fecha_expedicion DESC, ep.idEstudio_paciente DESC`,
        [idExpediente]
    );
    return rows;
}

// datos: lo que devuelve validarSubida
export async function subir(idUsuario, { idEstudio, mime, nombreArchivo, fechaExpedicion, contenido }) {
    const idExpediente = await idExpedienteDeUsuario(idUsuario);

    // El INSERT solo ocurre si el tipo de estudio existe y está activo
    const { rows: [estudio] } = await conexion.query(
        `WITH nuevo AS (
            INSERT INTO estudio_paciente (idExpediente, idEstudio, fecha_expedicion, nombre_archivo, mime, tamano, contenido)
            SELECT $1::int, es.idEstudio, $3::date, $4, $5, $6::int, $7::bytea
            FROM estudios es
            WHERE es.idEstudio = $2::int AND es.activo
            RETURNING *
         )
         SELECT n.idEstudio_paciente AS id, n.idEstudio AS id_estudio, es.nombre AS estudio,
                to_char(n.fecha_expedicion, 'YYYY-MM-DD') AS fecha_expedicion, n.nombre_archivo, n.mime, n.tamano, n.fecha_subida
         FROM nuevo n
         JOIN estudios es ON es.idEstudio = n.idEstudio`,
        [idExpediente, idEstudio, fechaExpedicion, nombreArchivo, mime, contenido.length, cifrar(contenido)]
    );
    if (!estudio) throw errorHttp(400, 'El tipo de estudio no existe o está inactivo.');
    return estudio;
}

// 404 tanto si no existe como si es de otro paciente: no se revela cuál de los dos
export async function descargar(idUsuario, idEstudioPaciente) {
    const idExpediente = await idExpedienteDeUsuario(idUsuario);
    const { rows: [archivo] } = await conexion.query(
        `SELECT nombre_archivo, mime, contenido
         FROM estudio_paciente
         WHERE idEstudio_paciente = $1::int AND idExpediente = $2::int AND activo`,
        [idEstudioPaciente, idExpediente]
    );
    if (!archivo) throw errorHttp(404, 'Estudio no encontrado');
    return {
        nombre: archivo.nombre_archivo,
        mime: archivo.mime,
        contenido: descifrar(archivo.contenido).toString('base64'),
    };
}

export async function eliminar(idUsuario, idEstudioPaciente) {
    const idExpediente = await idExpedienteDeUsuario(idUsuario);
    const { rowCount } = await conexion.query(
        `UPDATE estudio_paciente SET activo = false
         WHERE idEstudio_paciente = $1::int AND idExpediente = $2::int AND activo`,
        [idEstudioPaciente, idExpediente]
    );
    if (rowCount === 0) throw errorHttp(404, 'Estudio no encontrado');
}
