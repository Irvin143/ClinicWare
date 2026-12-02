import conexion from '../conexion.js';
import {
    MOTIVOS_CAMBIO,
    correoConfigurado,
    enviarSolicitudCambioAlEquipo,
    enviarAcuseSolicitudCambio,
} from '../../utils/correoServices.js'; 

/* ============================================================
   SUPUESTOS (ajústalos a tu proyecto)
   - Odontólogo actual del paciente: columna pacientes.idOdontologo
     (si lo guardas de otra forma, solo cambia CONSULTA_PACIENTE).
   - No se guarda nada en la base de datos: la solicitud vive en el correo
     que recibe el equipo y el resto del proceso es manual.
   ============================================================ */

// Error con código HTTP; el controller lo convierte en respuesta
export class ErrorSolicitud extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const MOTIVOS_VALIDOS = Object.keys(MOTIVOS_CAMBIO);

// Como no hay tabla que evite duplicados, se limita a 1 solicitud cada 10 min por paciente.
// Vive en memoria: se reinicia si se reinicia el servidor.
const ESPERA_ENTRE_SOLICITUDES_MS = 10 * 60 * 1000;
const ultimoEnvio = new Map();

const CONSULTA_PACIENTE = `
    SELECT
        p.idPaciente AS id_paciente,
        p.nombre AS nombre_paciente,
        u.correo AS correo_paciente,
        CONCAT_WS(' ', o.nombre, o.ape_pat, o.ape_mat) AS odontologo_actual
    FROM pacientes p
    JOIN usuarios u         ON u.idUsuario = p.idUsuario
    LEFT JOIN odontologos o ON o.idOdontologo = p.idOdontologo
    WHERE u.idUsuario = $1::int
`;

const obtenerPaciente = async (idUsuario) => {
    const { rows } = await conexion.query(CONSULTA_PACIENTE, [idUsuario]);
    console.log('obtenerPaciente', idUsuario, rows[0]);
    if (!rows[0]) throw new ErrorSolicitud(404, 'No se encontró tu perfil de paciente.');
    return rows[0];
};

// Para que AyudaPage muestre el odontólogo actual en el modal
export const obtenerOdontologoActual = async (idUsuario) => {
    const { odontologo_actual } = await obtenerPaciente(idUsuario);
    return { odontologoActual: odontologo_actual || null };
};

// datos: { motivos: ['trato', 'otro'], comentario: '...' }
export const enviarSolicitud = async (idUsuario, datos) => {
    const motivos = [...new Set(Array.isArray(datos?.motivos) ? datos.motivos : [])];
    const comentario = String(datos?.comentario ?? '').trim().slice(0, 500);

    if (motivos.length === 0 || !motivos.every((m) => MOTIVOS_VALIDOS.includes(m))) {
        throw new ErrorSolicitud(400, 'Elige al menos un motivo válido.');
    }
    if (motivos.includes('otro') && !comentario) {
        throw new ErrorSolicitud(400, 'Cuéntanos brevemente cuál es el otro motivo.');
    }

    const paciente = await obtenerPaciente(idUsuario);
    if (!paciente.odontologo_actual) {
        throw new ErrorSolicitud(400, 'No tienes un odontólogo asignado.');
    }

    const previo = ultimoEnvio.get(paciente.id_paciente);
    if (previo && Date.now() - previo < ESPERA_ENTRE_SOLICITUDES_MS) {
        throw new ErrorSolicitud(429, 'Ya enviaste una solicitud hace poco. Te contactaremos pronto.');
    }

    if (!correoConfigurado()) {
        console.error('[solicitudes] falta configurar el correo (SMTP_*)');
        throw new ErrorSolicitud(503, 'No pudimos enviar tu solicitud por ahora. Contáctanos directamente.');
    }

    const solicitud = { ...paciente, motivos, comentario };

    // El correo al equipo ES la solicitud: si falla, el paciente debe saberlo
    try {
        await enviarSolicitudCambioAlEquipo(solicitud);
    } catch (err) {
        console.error(`[solicitudes] no se pudo avisar al equipo (paciente ${paciente.id_paciente}): ${err.message}`);
        throw new ErrorSolicitud(502, 'No pudimos enviar tu solicitud. Inténtalo de nuevo.');
    }
    ultimoEnvio.set(paciente.id_paciente, Date.now());

    // El acuse es un extra: si falla, la solicitud igual ya llegó al equipo
    let acuseEnviado = false;
    if (paciente.correo_paciente) {
        try {
            await enviarAcuseSolicitudCambio(solicitud);
            acuseEnviado = true;
        } catch (err) {
            console.error(`[solicitudes] no se pudo enviar el acuse (paciente ${paciente.id_paciente}): ${err.message}`);
        }
    }

    return { ok: true, acuseEnviado };
};