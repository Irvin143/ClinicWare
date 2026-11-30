import conexion from '../conexion.js'; // la misma ruta que usas en los demás services
import { enviarConfirmacionCita } from '../../utils/correoServices.js';   
const errorHttp = (status, mensaje) => {
    const error = new Error(mensaje);
    error.status = status;
    return error;
};

const ZONA = 'America/Mazatlan';

/* ============================================================
   PACIENTE
   ============================================================ */

// El token trae el usuario; las citas pertenecen al paciente.
export const obtenerIdPaciente = async (idUsuario) => {
    const { rows } = await conexion.query(
        `SELECT idPaciente AS id_paciente
         FROM pacientes
         WHERE idUsuario = $1::int`,
        [idUsuario]
    );
    if (!rows[0]) throw errorHttp(403, 'Solo los pacientes tienen citas');
    return rows[0].id_paciente;
};

/* ============================================================
   RECONCILIAR ESTADOS VENCIDOS
   ============================================================ */

// Una cita pendiente que ya pasó se convierte en no asistida al consultar las citas.
// La condición completa hace que la operación sea idempotente y segura ante carreras.
export const marcarPendientesVencidasComoNoAsistio = async () => {
    await conexion.query(
        `UPDATE citas
         SET estado = 'NO_ASISTIO'
         WHERE lower(trim(estado)) = 'pendiente'
           AND (fecha + hora) <= (now() AT TIME ZONE '${ZONA}')`
    );
};

/* ============================================================
   LISTAR MIS CITAS
   ============================================================ */

export const obtenerCitasPaciente = async (idPaciente) => {
    const { rows } = await conexion.query(
        `SELECT c.idCita                                    AS id,
                to_char(c.fecha, 'YYYY-MM-DD')              AS fecha,
                to_char(c.hora, 'HH24:MI')                  AS hora,
                to_char(c.hora_fin, 'HH24:MI')              AS hora_fin,
                COALESCE(s.nombre, 'Consulta')              AS motivo,
                NULLIF(CONCAT_WS(' ', o.nombre, o.ape_pat, o.ape_mat), '') AS doctor,
                c.estado                                    AS estado,
                cl.nombre                                   AS sede,
                cs.idClinica                                AS id_sede,
                o.idOdontologo                              AS id_odontologo,
                s.idServicio                                AS id_servicio
         FROM citas c
         JOIN clinica_servicio cs ON cs.idClinica_Servicio = c.idClinica_Servicio
         LEFT JOIN servicios   s  ON s.idServicio   = cs.idServicio
         LEFT JOIN clinicas    cl ON cl.idClinica   = cs.idClinica
         LEFT JOIN odontologos o  ON o.idOdontologo = c.idOdontologo
         WHERE c.idPaciente = $1::int
         ORDER BY c.fecha DESC, c.hora DESC`,
        [idPaciente]
    );
    return rows;
};

/* ============================================================
   CANCELAR UNA CITA
   ============================================================ */

// Solo se cancela una cita propia, pendiente y que todavía no pasa.
// La condición va dentro del UPDATE para que sea atómica (nadie la cambia a la mitad).
// Estados en la base: 'PENDIENTE' (por defecto) y 'CANCELADA' al cancelar.
export const cancelarCita = async ({ idCita, idPaciente }) => {
    const { rows } = await conexion.query(
        `UPDATE citas
         SET estado = 'CANCELADA'
         WHERE idCita = $1::int
           AND idPaciente = $2::int
           AND lower(estado) = 'pendiente'
           AND (fecha + hora) > (now() AT TIME ZONE '${ZONA}')
         RETURNING idCita AS id`,
        [idCita, idPaciente]
    );
    if (rows[0]) return { id: rows[0].id, estado: 'cancelada' };

    // No se actualizó nada: se averigua por qué para dar el mensaje correcto
    const { rows: existente } = await conexion.query(
        `SELECT lower(estado) AS estado,
                (fecha + hora) <= (now() AT TIME ZONE '${ZONA}') AS ya_paso
         FROM citas
         WHERE idCita = $1::int AND idPaciente = $2::int`,
        [idCita, idPaciente]
    );
    const cita = existente[0];
    if (!cita) throw errorHttp(404, 'No encontramos esa cita');
    if (cita.estado !== 'pendiente') {
        throw errorHttp(409, `Esta cita ya está ${cita.estado}, solo se pueden cancelar las pendientes`);
    }
    throw errorHttp(409, 'Esta cita ya pasó y no se puede cancelar');
};

/* ============================================================
   REAGENDAR UNA CITA
   ============================================================ */

// Mueve la cita a otra fecha y hora, en la misma sede y con el mismo odontólogo.
// Se mantiene la duración original (hora_fin - hora).
// Todo va en un solo UPDATE: la cita debe ser propia y pendiente, el nuevo horario debe ser
// futuro, estar libre PARA ESE MISMO ODONTÓLOGO según su agenda y no empalmarse con otra cita
// del odontólogo ni del paciente.
// Las urgencias (odontólogo genérico, sin agenda) no se reagendan: se cancelan y se registra otra.
// fecha: 'AAAA-MM-DD' · hora: 'HH:mm'
export const reagendarCita = async ({ idCita, idPaciente, fecha, hora }) => {
    let rows;
    try {
        ({ rows } = await conexion.query(
            `UPDATE citas c
             SET fecha    = $3::date,
                 hora     = $4::time,
                 hora_fin = $4::time + (c.hora_fin - c.hora)
             FROM clinica_servicio cs
             WHERE c.idCita = $1::int
               AND c.idPaciente = $2::int
               AND cs.idClinica_Servicio = c.idClinica_Servicio
               AND lower(c.estado) = 'pendiente'
               AND (c.fecha + c.hora) > (now() AT TIME ZONE '${ZONA}')
               AND ($3::date + $4::time) > (now() AT TIME ZONE '${ZONA}')
               AND EXISTS (
                     SELECT 1
                     FROM fn_slots_disponibles(cs.idClinica, $3::date) f
                     WHERE f.hora = $4::time AND f.idodontologo = c.idOdontologo
               )
               AND NOT EXISTS (
                     SELECT 1
                     FROM citas o
                     WHERE o.idOdontologo = c.idOdontologo
                       AND o.idCita <> c.idCita
                       AND lower(o.estado) <> 'cancelada'
                       AND o.fecha = $3::date
                       AND o.hora < ($4::time + (c.hora_fin - c.hora))
                       AND o.hora_fin > $4::time
               )
               AND NOT EXISTS (
                     SELECT 1
                     FROM citas o
                     WHERE o.idPaciente = c.idPaciente
                       AND o.idCita <> c.idCita
                       AND lower(o.estado) <> 'cancelada'
                       AND o.fecha = $3::date
                       AND o.hora < ($4::time + (c.hora_fin - c.hora))
                       AND o.hora_fin > $4::time
               )
                RETURNING c.idCita AS id,
                        to_char(c.fecha, 'YYYY-MM-DD') AS fecha,
                        to_char(c.hora, 'HH24:MI')     AS hora,
                        to_char(c.hora_fin, 'HH24:MI') AS hora_fin,
                        c.estado AS estado`,
            [idCita, idPaciente, fecha, hora]
        ));
    } catch (err) {
        // Alguien tomó el horario justo ahora (la restricción de la tabla lo rechazó)
        if (err.code === '23P01') {
            if (String(err.constraint ?? '').includes('paciente')) {
                throw errorHttp(409, 'Ya tienes otra cita en ese horario. Elige otro.');
            }
            throw errorHttp(409, 'Ese horario ya no está disponible. Elige otro.');
        }
        // fecha u hora con formato inválido
        if (['22007', '22008', '22P02'].includes(err.code)) {
            throw errorHttp(400, 'La fecha o la hora no son válidas');
        }
        throw err;
    }
    console.log('reagendarCita', { idCita, idPaciente, fecha, hora }, rows);
    if (rows[0]) {
        try {
            const { rows: datos } = await conexion.query(
                `SELECT p.correo AS correo_paciente,
                        p.nombre AS nombre_paciente,
                        s.nombre AS servicio,
                        cl.nombre AS sede,
                        cl.direccion,
                        o.nombre AS odontologo
                FROM citas c
                JOIN pacientes p         ON p.idPaciente = c.idPaciente
                JOIN clinica_servicio cs ON cs.idClinica_Servicio = c.idClinica_Servicio
                JOIN servicios s         ON s.idServicio = cs.idServicio
                JOIN clinicas cl         ON cl.idClinica = cs.idClinica
                JOIN odontologos o       ON o.idOdontologo = c.idOdontologo
                WHERE c.idCita = $1::int`,
                [idCita]
            );
            console.log('reagendarCita: enviarConfirmacionCita', { ...datos[0], fecha: rows[0].fecha, hora: rows[0].hora }, { reagendada: true });
            if (!datos[0]) throw new Error('No se encontró la cita para enviar el correo');
            if (datos[0]) {
                await enviarConfirmacionCita(
                    { ...datos[0], fecha: rows[0].fecha, hora: rows[0].hora },
                    { reagendada: true }
                );
            }
        } catch (errCorreo) {
            // La cita ya se movió; un fallo del correo no debe tumbar la petición
            console.error('No se pudo enviar la notificación de reagendado:', errCorreo);
        }
        return rows[0];
    }

    // No se actualizó nada: se averigua por qué para dar el mensaje correcto
    const { rows: existente } = await conexion.query(
        `SELECT lower(c.estado) AS estado,
                (c.fecha + c.hora) <= (now() AT TIME ZONE '${ZONA}') AS ya_paso,
                ($3::date + $4::time) <= (now() AT TIME ZONE '${ZONA}') AS nueva_pasada,
                EXISTS (
                    SELECT 1 FROM tipo_cita t
                    WHERE t.idTipo = c.idTipo AND lower(t.nombre) IN ('urgencia', 'urgencias')
                ) AS es_urgencia,
                EXISTS (
                    SELECT 1
                    FROM citas o
                    WHERE o.idPaciente = c.idPaciente
                      AND o.idCita <> c.idCita
                      AND lower(o.estado) <> 'cancelada'
                      AND o.fecha = $3::date
                      AND o.hora < ($4::time + (c.hora_fin - c.hora))
                      AND o.hora_fin > $4::time
                ) AS choque_paciente
         FROM citas c
         WHERE c.idCita = $1::int AND c.idPaciente = $2::int`,
        [idCita, idPaciente, fecha, hora]
    );
    const cita = existente[0];
    if (!cita) throw errorHttp(404, 'No encontramos esa cita');
    if (cita.estado !== 'pendiente') {
        throw errorHttp(409, `Esta cita ya está ${cita.estado}, solo se pueden reagendar las pendientes`);
    }
    if (cita.ya_paso) throw errorHttp(409, 'Esta cita ya pasó y no se puede reagendar');
    if (cita.es_urgencia) {
        throw errorHttp(
            409,
            'Las urgencias no se pueden reagendar. Cancélala y registra otra con la hora que necesites.'
        );
    }
    if (cita.nueva_pasada) throw errorHttp(400, 'Elige una fecha y hora que todavía no hayan pasado');
    if (cita.choque_paciente) {
        throw errorHttp(409, 'Ya tienes otra cita en ese horario. Elige otro.');
    }

    throw errorHttp(409, 'Ese horario ya no está disponible. Elige otro.');
};