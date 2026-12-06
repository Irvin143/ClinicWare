import conexion from '../conexion.js';
import { cifrar, descifrar } from '../../utils/cifrado.js';

const errorHttp = (status, mensaje) => {
    const error = new Error(mensaje);
    error.status = status;
    return error;
};

const cifrarTexto = (texto) => (texto == null ? null : cifrar(texto));
const descifrarTexto = (buffer) => (buffer == null ? null : descifrar(buffer).toString('utf8'));

/* ============================================================
   ALCANCE
   alcance = { idOdontologo, idsClinica } (ver alcancePersonal):
   - admin: ambos null (ve todo)
   - odontólogo: paciente asignado a él o con alguna cita con él
   - clínica: la dio de alta, tiene cita en su sede o su odontólogo trabaja ahí
   ============================================================ */

// Condición SQL "el paciente p está en el alcance". Única fuente de la regla: la usan
// verificarAlcancePaciente y el catálogo de pacientes. Recibe los placeholders de
// idOdontologo (int) e idsClinica (int[]), p. ej. condicionAlcance('$2', '$3').
export const condicionAlcance = (pOdontologo, pClinicas) => `
            CASE
                WHEN ${pOdontologo}::int IS NOT NULL THEN
                    p.idOdontologo = ${pOdontologo}::int
                    OR EXISTS (SELECT 1 FROM citas c
                               WHERE c.idPaciente = p.idPaciente AND c.idOdontologo = ${pOdontologo}::int)
                WHEN ${pClinicas}::int[] IS NOT NULL THEN
                    p.idClinica_alta = ANY(${pClinicas}::int[])
                    OR EXISTS (SELECT 1 FROM citas c
                               JOIN clinica_servicio cs ON cs.idClinica_servicio = c.idClinica_servicio
                               WHERE c.idPaciente = p.idPaciente AND cs.idClinica = ANY(${pClinicas}::int[]))
                    OR EXISTS (SELECT 1 FROM odontologo_clinica oc
                               WHERE oc.idOdontologo = p.idOdontologo AND oc.activo
                                 AND oc.idClinica = ANY(${pClinicas}::int[]))
                ELSE true
            END`;

// Sin default para alcance: si falta, falla en vez de dar acceso total.
export async function verificarAlcancePaciente(idPaciente, { idOdontologo = null, idsClinica = null }) {
    const { rows } = await conexion.query(
        `SELECT ${condicionAlcance('$2', '$3')} AS permitido
         FROM pacientes p
         WHERE p.idPaciente = $1::int`,
        [idPaciente, idOdontologo, idsClinica]
    );
    if (!rows[0]) throw errorHttp(404, 'Paciente no encontrado');
    if (!rows[0].permitido) throw errorHttp(403, 'Este paciente no está en tu alcance.');
}

/* ============================================================
   LEER EXPEDIENTE
   ============================================================ */

export async function obtenerExpediente(idPaciente, alcance) {
    await verificarAlcancePaciente(idPaciente, alcance);
    const { idOdontologo = null, idsClinica = null } = alcance;

    const { rows: [exp] } = await conexion.query(
        `SELECT p.idPaciente AS id_paciente, p.nombre, p.ape_pat, p.ape_mat, p.telefono,
                e.idExpediente AS id_expediente, e.fecha_apertura,
                e.antecedentes_medicos, e.alergias
         FROM pacientes p
         LEFT JOIN expediente e ON e.idPaciente = p.idPaciente AND e.activo
         WHERE p.idPaciente = $1::int`,
        [idPaciente]
    );

    // La clínica solo ve las citas de su sede; el odontólogo y el admin, todo el historial.
    const { rows: citas } = await conexion.query(
        `SELECT c.idCita AS id_cita, c.fecha, c.hora, c.hora_fin,
                c.idOdontologo AS id_odontologo,
                CONCAT_WS(' ', o.nombre, o.ape_pat, o.ape_mat) AS odontologo,
                s.idServicio AS id_servicio, s.nombre AS servicio,
                cl.idClinica AS id_clinica, cl.nombre AS clinica,
                n.idNota AS id_nota, n.diagnostico, n.tratamiento, n.observaciones,
                n.fecha_registro, n.fecha_actualizacion
         FROM citas c
         JOIN clinica_servicio cs ON cs.idClinica_servicio = c.idClinica_servicio
         LEFT JOIN servicios s ON s.idServicio = cs.idServicio
         LEFT JOIN clinicas cl ON cl.idClinica = cs.idClinica
         LEFT JOIN odontologos o ON o.idOdontologo = c.idOdontologo
         LEFT JOIN nota_clinica n ON n.idCita = c.idCita AND n.activo
         WHERE c.idPaciente = $1::int
           AND c.estado = 'ATENDIDA'
           AND ($2::int[] IS NULL OR cs.idClinica = ANY($2::int[]))
         ORDER BY c.fecha DESC, c.hora DESC`,
        [idPaciente, idsClinica]
    );

    const estudios = exp.id_expediente == null ? [] : (await conexion.query(
        `SELECT ep.idEstudio_paciente AS id, ep.idEstudio AS id_estudio, es.nombre AS estudio,
                to_char(ep.fecha_expedicion, 'YYYY-MM-DD') AS fecha_expedicion,
                ep.nombre_archivo, ep.mime, ep.tamano, ep.fecha_subida
         FROM estudio_paciente ep
         JOIN estudios es ON es.idEstudio = ep.idEstudio
         WHERE ep.idExpediente = $1::int AND ep.activo
         ORDER BY ep.fecha_expedicion DESC, ep.idEstudio_paciente DESC`,
        [exp.id_expediente]
    )).rows;

    return {
        paciente: {
            id_paciente: exp.id_paciente,
            nombre: exp.nombre,
            ape_pat: exp.ape_pat,
            ape_mat: exp.ape_mat,
            telefono: exp.telefono,
        },
        id_expediente: exp.id_expediente,
        fecha_apertura: exp.fecha_apertura,
        antecedentes_medicos: descifrarTexto(exp.antecedentes_medicos),
        alergias: descifrarTexto(exp.alergias),
        puede_editar: idOdontologo != null,
        citas: citas.map(({ id_nota, diagnostico, tratamiento, observaciones, fecha_registro, fecha_actualizacion, ...cita }) => ({
            ...cita,
            puede_editar_nota: idOdontologo != null && cita.id_odontologo === idOdontologo,
            nota: id_nota == null ? null : {
                id_nota,
                diagnostico: descifrarTexto(diagnostico),
                tratamiento: descifrarTexto(tratamiento),
                observaciones: descifrarTexto(observaciones),
                fecha_registro,
                fecha_actualizacion,
            },
        })),
        estudios,
    };
}

/* ============================================================
   ESCRIBIR (solo odontólogo con alcance)
   ============================================================ */

// datos solo trae los campos enviados; los omitidos conservan su valor (flag $n::boolean).
export async function actualizarExpediente(idPaciente, alcance, datos) {
    if (alcance.idOdontologo == null) throw errorHttp(403, 'Solo el odontólogo puede editar el expediente.');
    await verificarAlcancePaciente(idPaciente, alcance);

    const { rows: [exp] } = await conexion.query(
        `UPDATE expediente
         SET antecedentes_medicos = CASE WHEN $2::boolean THEN $3::bytea ELSE antecedentes_medicos END,
             alergias             = CASE WHEN $4::boolean THEN $5::bytea ELSE alergias END
         WHERE idPaciente = $1::int AND activo
         RETURNING idExpediente AS id_expediente, antecedentes_medicos, alergias`,
        [
            idPaciente,
            'antecedentes_medicos' in datos, cifrarTexto(datos.antecedentes_medicos),
            'alergias' in datos, cifrarTexto(datos.alergias),
        ]
    );
    if (!exp) throw errorHttp(404, 'El paciente no tiene expediente activo');
    return {
        id_expediente: exp.id_expediente,
        antecedentes_medicos: descifrarTexto(exp.antecedentes_medicos),
        alergias: descifrarTexto(exp.alergias),
    };
}

export async function guardarNota(idCita, alcance, datos) {
    if (alcance.idOdontologo == null) throw errorHttp(403, 'Solo el odontólogo de la cita puede registrar la nota.');

    const { rows: [cita] } = await conexion.query(
        'SELECT idOdontologo AS id_odontologo, estado FROM citas WHERE idCita = $1::int',
        [idCita]
    );
    if (!cita) throw errorHttp(404, 'Cita no encontrada');
    if (cita.id_odontologo !== alcance.idOdontologo) {
        throw errorHttp(403, 'Solo el odontólogo de la cita puede registrar la nota.');
    }
    if (cita.estado !== 'ATENDIDA') throw errorHttp(400, 'Solo se puede registrar la nota de una cita atendida.');

    // Al insertar, los omitidos quedan en NULL; al actualizar, conservan su valor.
    const { rows: [nota] } = await conexion.query(
        `INSERT INTO nota_clinica (idCita, diagnostico, tratamiento, observaciones)
         VALUES ($1::int, $2::bytea, $3::bytea, $4::bytea)
         ON CONFLICT (idCita) DO UPDATE
         SET diagnostico   = CASE WHEN $5::boolean THEN EXCLUDED.diagnostico   ELSE nota_clinica.diagnostico END,
             tratamiento   = CASE WHEN $6::boolean THEN EXCLUDED.tratamiento   ELSE nota_clinica.tratamiento END,
             observaciones = CASE WHEN $7::boolean THEN EXCLUDED.observaciones ELSE nota_clinica.observaciones END,
             fecha_actualizacion = now(),
             activo = true
         RETURNING idNota AS id_nota, diagnostico, tratamiento, observaciones,
                   fecha_registro, fecha_actualizacion`,
        [
            idCita,
            cifrarTexto(datos.diagnostico), cifrarTexto(datos.tratamiento), cifrarTexto(datos.observaciones),
            'diagnostico' in datos, 'tratamiento' in datos, 'observaciones' in datos,
        ]
    );
    return {
        id_nota: nota.id_nota,
        id_cita: idCita,
        diagnostico: descifrarTexto(nota.diagnostico),
        tratamiento: descifrarTexto(nota.tratamiento),
        observaciones: descifrarTexto(nota.observaciones),
        fecha_registro: nota.fecha_registro,
        fecha_actualizacion: nota.fecha_actualizacion,
    };
}

/* ============================================================
   ARCHIVO DE ESTUDIO
   ============================================================ */

export async function obtenerArchivoEstudio(idEstudioPaciente, alcance) {
    const { rows: [meta] } = await conexion.query(
        `SELECT e.idPaciente AS id_paciente
         FROM estudio_paciente ep
         JOIN expediente e ON e.idExpediente = ep.idExpediente
         WHERE ep.idEstudio_paciente = $1::int AND ep.activo`,
        [idEstudioPaciente]
    );
    if (!meta) throw errorHttp(404, 'Estudio no encontrado');
    await verificarAlcancePaciente(meta.id_paciente, alcance);

    // El contenido se lee solo después de validar el alcance.
    const { rows: [archivo] } = await conexion.query(
        `SELECT nombre_archivo, mime, contenido
         FROM estudio_paciente
         WHERE idEstudio_paciente = $1::int AND activo`,
        [idEstudioPaciente]
    );
    if (!archivo) throw errorHttp(404, 'Estudio no encontrado');
    return {
        nombre: archivo.nombre_archivo,
        mime: archivo.mime,
        contenido: descifrar(archivo.contenido).toString('base64'),
    };
}
