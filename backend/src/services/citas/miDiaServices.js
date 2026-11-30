import conexion from '../../services/conexion.js';

const ZONA = 'America/Mazatlan';

// Tipo de cita con prioridad (tipo_cita.idtipo = 7 -> "Urgencia").
// Emergencia (1) NO tiene prioridad.
const ID_TIPO_URGENCIA = 7;

// Odontólogo "genérico" al que se asignan las urgencias al llegar (.env)
const ID_ODO_URGENCIAS = 34;

// idsClinica: clínicas del doctor (de alcancePersonal). null = sin restricción.
export const obtenerMiDia = async ({ idOdontologo, idsClinica = null }) => {
    const { rows } = await conexion.query(
        `SELECT c.idCita AS id_cita,
                to_char(c.fecha, 'YYYY-MM-DD') AS fecha,
                to_char(c.hora, 'HH24:MI') AS hora,
                to_char(c.hora_fin, 'HH24:MI') AS hora_fin,
                upper(c.estado) AS estado,
                c.observaciones,
                c.hora_llegada, c.inicio_consulta, c.fin_consulta, c.aviso_5min,
                CONCAT_WS(' ', p.nombre, p.ape_pat, p.ape_mat) AS paciente,
                COALESCE(c.idtipo = ${ID_TIPO_URGENCIA}, false) AS es_urgencia,
                s.nombre AS servicio
         FROM citas c
         JOIN pacientes p         ON p.idPaciente = c.idPaciente
         JOIN clinica_servicio cs ON cs.idClinica_Servicio = c.idClinica_Servicio
         JOIN servicios s         ON s.idServicio = cs.idServicio
         WHERE ( c.idOdontologo = $1::int
                 OR ( c.idOdontologo = $2::int
                      AND c.idtipo = ${ID_TIPO_URGENCIA}
                      AND upper(c.estado) = 'EN_SALA'
                      AND ($3::int[] IS NULL OR cs.idClinica = ANY($3::int[])) ) )
           AND c.fecha = (now() AT TIME ZONE '${ZONA}')::date
           AND upper(c.estado) <> 'CANCELADA'
         ORDER BY CASE upper(c.estado)
                    WHEN 'EN_CONSULTA' THEN 0
                    WHEN 'LLAMADO' THEN 1
                    WHEN 'EN_SALA' THEN 2
                    WHEN 'CONFIRMADA' THEN 3
                    WHEN 'PENDIENTE' THEN 3
                    ELSE 4 END,
                  CASE WHEN c.idtipo = ${ID_TIPO_URGENCIA} THEN 0 ELSE 1 END,
                  c.hora,
                  c.hora_llegada NULLS LAST`,
        [idOdontologo, ID_ODO_URGENCIAS, idsClinica]
    );
    return rows;
};

// El odontólogo avisa que le faltan 5 minutos (solo informativo)
export const avisarCincoMin = async ({ idCita, idOdontologo }) => {
    const { rows } = await conexion.query(
        `UPDATE citas SET aviso_5min = true
         WHERE idCita = $1::int
           AND idOdontologo = $2::int
           AND upper(estado) = 'EN_CONSULTA'
         RETURNING idCita AS id_cita, aviso_5min`,
        [idCita, idOdontologo]
    );
    if (!rows[0]) throw errorHttp(409, 'Solo puedes avisar en una cita que está en consulta.');
    return rows[0];
};