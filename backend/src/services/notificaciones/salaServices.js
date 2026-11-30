import conexion from '../conexion.js';
import { notificarCitaPorCorreo } from '../../utils/correoServices.js';
import { emitir } from './salaEventos.js';

// Fecha "de hoy" en la zona horaria de Culiacán
const HOY = `(now() AT TIME ZONE 'America/Mazatlan')::date`;

// Tipo de cita con prioridad (tipo_cita.idtipo = 7 -> "Urgencia").
// Emergencia (1) NO tiene prioridad: se ordena como cualquier cita.
const ID_TIPO_URGENCIA = 7;

// Odontólogo "genérico" al que se asignan las urgencias al llegar.
// Cualquier odontólogo puede tomarlas; al tomarla, la cita se reasigna a él.
// Ponlo en .env:  ID_ODONTOLOGO_URGENCIAS=<idodontologo del genérico>
const ID_ODO_URGENCIAS = 34;

export class ErrorSala extends Error {
  constructor(mensaje, status = 400) {
    super(mensaje);
    this.status = status;
  }
}

// "María José Pérez" -> "María P."  (privacidad en la TV)
const abreviar = (nombre, apellido) => {
  const n = String(nombre ?? '').trim().split(/\s+/)[0];
  const a = String(apellido ?? '').trim().charAt(0).toUpperCase();
  return a ? `${n} ${a}.` : n;
};

// ---------- Estado que ve la pantalla ----------
export async function estadoSala(idClinica) {
  const { rows } = await conexion.query(
    `SELECT c.idcita, c.estado, c.aviso_5min, c.inicio_consulta, c.idodontologo,
            COALESCE(c.idtipo = ${ID_TIPO_URGENCIA}, false) AS es_urgencia,
            p.nombre AS pac_nombre, p.ape_pat AS pac_apellido,
            o.nombre AS odo_nombre, o.ape_pat AS odo_apellido
       FROM citas c
       JOIN clinica_servicio cs ON cs.idclinica_servicio = c.idclinica_servicio
       JOIN pacientes p  ON p.idpaciente = c.idpaciente
       JOIN odontologos o ON o.idodontologo = c.idodontologo
      WHERE cs.idclinica = $1
        AND c.fecha = ${HOY}
        AND c.estado IN ('EN_SALA', 'LLAMADO', 'EN_CONSULTA')
      ORDER BY CASE WHEN c.idtipo = ${ID_TIPO_URGENCIA} THEN 0 ELSE 1 END,
               c.hora NULLS LAST, c.idcita`,
    [idClinica]
  );

  // Una fila por odontólogo: quién está adentro, quién fue llamado y quién sigue
  const porDoctor = new Map();
  const urgencias = []; // urgencias en sala que aún no toma ningún doctor
  for (const r of rows) {
    if (r.idodontologo === ID_ODO_URGENCIAS && r.estado === 'EN_SALA') {
      urgencias.push({ paciente: abreviar(r.pac_nombre, r.pac_apellido) });
      continue;
    }
    if (!porDoctor.has(r.idodontologo)) {
      porDoctor.set(r.idodontologo, {
        idodontologo: r.idodontologo,
        nombre: `${r.odo_nombre} ${r.odo_apellido}`.trim(),
        actual: null,
        llamado: null,
        siguiente: null,
      });
    }
    const d = porDoctor.get(r.idodontologo);
    const paciente = abreviar(r.pac_nombre, r.pac_apellido);

    if (r.estado === 'EN_CONSULTA') {
      d.actual = {
        paciente,
        urgencia: r.es_urgencia,
        aviso5min: r.aviso_5min,
        llamadoEn: r.inicio_consulta ? new Date(r.inicio_consulta).getTime() : null,
      };
    } else if (r.estado === 'LLAMADO') {
      d.llamado = { paciente, urgencia: r.es_urgencia, idcita: r.idcita };
    } else if (!d.siguiente) {
      // Primer EN_SALA según el orden: urgencia primero, luego por hora de cita
      d.siguiente = { paciente, urgencia: r.es_urgencia };
    }
  }

  let clinica = null;
  try {
    const { rows: cl } = await conexion.query(
      'SELECT nombre FROM clinicas WHERE idclinica = $1',
      [idClinica]
    );
    clinica = cl[0]?.nombre ?? null;
  } catch (e) {
    console.error('No se pudo leer el nombre de la clínica:', e.message);
  }

  return { ahora: Date.now(), clinica, urgencias, doctores: [...porDoctor.values()] };
}

// Recalcula el estado de la clínica de una cita y lo empuja a las pantallas
export async function emitirPorCita(idCita) {
  const { rows } = await conexion.query(
    `SELECT cs.idclinica
       FROM citas c JOIN clinica_servicio cs USING (idclinica_servicio)
      WHERE c.idcita = $1`,
    [idCita]
  );
  if (!rows[0]) return null;
  const estado = await estadoSala(rows[0].idclinica);
  emitir(rows[0].idclinica, estado);
  return estado;
}

// ---------- Quién es el odontólogo del usuario logueado ----------
export async function idOdontologoDeUsuario(idUsuario) {
  const { rows } = await conexion.query(
    'SELECT idodontologo FROM odontologos WHERE idusuario = $1',
    [idUsuario]
  );
  if (!rows[0]) throw new ErrorSala('Tu usuario no está ligado a un odontólogo', 403);
  return rows[0].idodontologo;
}

// ---------- Utilidades ----------
async function enTransaccion(fn) {
  const client = await conexion.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Pasa a LLAMADO al siguiente EN_SALA: primero urgencias, luego por hora de cita
// (no por hora de llegada). Devuelve la cita o null.
// Candidatas: las suyas + las urgencias sin tomar (del genérico) de sus clínicas.
// Al llamarla se reasigna a este doctor, así desaparece para los demás.
// idsClinica = null -> sin restricción de clínica.
async function llamarSiguienteTx(client, idOdontologo, idsClinica = null) {
  const { rows } = await client.query(
    `UPDATE citas SET estado = 'LLAMADO', idodontologo = $1
      WHERE idcita = (
        SELECT c.idcita
          FROM citas c
          JOIN clinica_servicio cs ON cs.idclinica_servicio = c.idclinica_servicio
         WHERE c.estado = 'EN_SALA' AND c.fecha = ${HOY}
           AND ( c.idodontologo = $1
                 OR ( c.idodontologo = $2
                      AND c.idtipo = ${ID_TIPO_URGENCIA}
                      AND ($3::int[] IS NULL OR cs.idclinica = ANY($3::int[])) ) )
         ORDER BY CASE WHEN c.idtipo = ${ID_TIPO_URGENCIA} THEN 0 ELSE 1 END,
                  c.hora NULLS LAST, c.idcita
         LIMIT 1
         FOR UPDATE OF c SKIP LOCKED)
      RETURNING idcita`,
    [idOdontologo, ID_ODO_URGENCIAS, idsClinica]
  );
  return rows[0] ?? null;
}

// ---------- Acciones del doctor ----------

// "Llamar siguiente": EN_SALA -> LLAMADO
export async function llamarSiguiente(idOdontologo, idsClinica = null) {
  const idRef = await enTransaccion(async (client) => {
    const ocupado = await client.query(
      `SELECT estado FROM citas
        WHERE idodontologo = $1 AND fecha = ${HOY}
          AND estado IN ('LLAMADO', 'EN_CONSULTA')`,
      [idOdontologo]
    );
    if (ocupado.rowCount) {
      throw new ErrorSala(
        ocupado.rows[0].estado === 'LLAMADO'
          ? 'Ya hay un paciente llamado esperando'
          : 'Ya hay un paciente en consulta',
        409
      );
    }
    const sig = await llamarSiguienteTx(client, idOdontologo, idsClinica);
    if (!sig) throw new ErrorSala('No hay pacientes en sala de espera', 404);
    return sig.idcita;
  });
  return emitirPorCita(idRef);
}

// "Ya llegó": LLAMADO -> EN_CONSULTA
export async function iniciarConsulta(idOdontologo) {
  const { rows } = await conexion.query(
    `UPDATE citas SET estado = 'EN_CONSULTA', inicio_consulta = now()
      WHERE idodontologo = $1 AND estado = 'LLAMADO' AND fecha = ${HOY}
      RETURNING idcita`,
    [idOdontologo]
  );
  if (!rows[0]) throw new ErrorSala('No hay un paciente llamado para iniciar', 409);
  return emitirPorCita(rows[0].idcita);
}

// "Terminé": EN_CONSULTA -> ATENDIDA (no llama al siguiente)
export async function terminar(idOdontologo) {
  const { rows } = await conexion.query(
    `UPDATE citas SET estado = 'ATENDIDA', fin_consulta = now()
      WHERE idodontologo = $1 AND estado = 'EN_CONSULTA'
      RETURNING idcita`,
    [idOdontologo]
  );
  if (!rows[0]) throw new ErrorSala('No hay una consulta en curso que terminar', 409);
  return emitirPorCita(rows[0].idcita);
}

// "No se presentó": LLAMADO -> EN_SALA (vuelve a la fila)
export async function noSePresento(idOdontologo) {
  const { rows } = await conexion.query(
    `UPDATE citas SET estado = 'NO_ASISTIO'
      WHERE idodontologo = $1 AND estado = 'LLAMADO' AND fecha = ${HOY}
      RETURNING idcita`,
    [idOdontologo]
  );
  if (!rows[0]) throw new ErrorSala('No hay un paciente llamado', 409);
  return emitirPorCita(rows[0].idcita);
}

// "Faltan 5 min"
export async function faltan5(idOdontologo) {
  const { rows } = await conexion.query(
    `UPDATE citas SET aviso_5min = true
      WHERE idodontologo = $1 AND estado = 'EN_CONSULTA'
      RETURNING idcita`,
    [idOdontologo]
  );

  if (!rows[0]) throw new ErrorSala('Solo puedes avisar en una cita que está en consulta', 409);

  await notificarCitaPorCorreo(rows[0].idcita, { faltan5: true });

  return emitirPorCita(rows[0].idcita);
}

export async function estadoDoctor(idOdontologo) {
  const { rows } = await conexion.query(
    `SELECT idcita, estado FROM citas
      WHERE idodontologo = $1 AND fecha = ${HOY}
        AND estado IN ('LLAMADO', 'EN_CONSULTA')
      ORDER BY (estado = 'EN_CONSULTA') DESC
      LIMIT 1`,
    [idOdontologo]
  );
  return { pacienteActual: rows[0] ?? null };
}

// Clínicas donde trabaja un odontólogo (para limitar qué urgencias puede tomar).
// AJUSTA: aquí se deducen de las clínicas donde ya tiene citas. Si tienes una tabla
// que ligue odontólogo-clínica (p. ej. odontologo_clinica), úsala en su lugar:
//   SELECT idclinica FROM odontologo_clinica WHERE idodontologo = $1
export async function idsClinicaDeOdontologo(idOdontologo) {
  const { rows } = await conexion.query(
    `SELECT DISTINCT cs.idclinica
       FROM citas c
       JOIN clinica_servicio cs ON cs.idclinica_servicio = c.idclinica_servicio
      WHERE c.idodontologo = $1`,
    [idOdontologo]
  );
  return rows.map((r) => r.idclinica);
}

export async function clinicasDeAlcance(idsClinica) {
  const { rows } = await conexion.query(
    `SELECT idclinica AS id_clinica, nombre
       FROM clinicas
      WHERE ($1::int[] IS NULL OR idclinica = ANY($1::int[]))
      ORDER BY nombre`,
    [idsClinica]
  );
  return rows;
}