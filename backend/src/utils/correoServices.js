import nodemailer from 'nodemailer';
import conexion from '../services/conexion.js';

// Variables de entorno:
//   SMTP_HOST, SMTP_PORT (587 por defecto), SMTP_SECURE ('true' para el puerto 465),
//   SMTP_USER, SMTP_PASS, MAIL_FROM (opcional; por defecto SMTP_USER)
//   MAIL_DESTINO_PRUEBA (opcional): manda TODOS los correos a esta dirección, útil al probar
//   MAIL_SOLICITUDES (opcional): correo del equipo que atiende las solicitudes de cambio de
//                                odontólogo; por defecto MAIL_FROM o SMTP_USER

let transporte = null;

export const correoConfigurado = () =>
    Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const obtenerTransporte = () => {
    if (transporte) return transporte;
    if (!correoConfigurado()) {
        throw new Error('Falta configurar el correo (SMTP_HOST, SMTP_USER y SMTP_PASS)');
    }
    transporte = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return transporte;
};

// responderA (opcional): dirección a la que llegará la respuesta si el destinatario da "Responder"
export const enviarCorreo = async ({ para, asunto, texto, html, responderA }) => {
    const desvio = process.env.MAIL_DESTINO_PRUEBA;
    await obtenerTransporte().sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to: desvio || para,
        replyTo: responderA || undefined,
        subject: desvio ? `[PRUEBA] ${asunto}` : asunto,
        text: texto,
        html,
    });
};

/* ============================================================
   CORREO DE CITA AGENDADA
   ============================================================ */

const escaparHtml = (texto) =>
    String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

// '2026-10-30' → 'Viernes, 30 de octubre'
const fechaLegible = (fechaISO) =>
    capitalizar(
        new Date(`${fechaISO}T00:00:00`).toLocaleDateString('es-MX', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
        })
    );

// '14:30' → '02:30 PM'
const horaLegible = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

const urlMapa = (direccion) =>
    direccion
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`
        : null;

// cita: { correo_paciente, nombre_paciente, servicio, fecha 'AAAA-MM-DD', hora 'HH:mm',
//         sede, direccion, odontologo }
export const enviarConfirmacionCita = async (cita, reagendada = false, cancelada = false, faltan5 = false ) => {
    const fecha = fechaLegible(cita.fecha);
    const hora = horaLegible(cita.hora);
    const mapa = urlMapa(cita.direccion);
    const saludo = cita.nombre_paciente ? `Hola ${cita.nombre_paciente},` : 'Hola,';
    
    const asunto = reagendada
        ? 'Tu cita fue reagendada'
        : cancelada
        ? 'Tu cita fue cancelada'
        : faltan5
        ? 'Tu cita está a punto de comenzar'
        : 'Tu cita está agendada';

    const texto = [
        saludo,
        '',
        reagendada ? 'Tu cita fue reagendada:' : cancelada ? 'Tu cita fue cancelada:' : faltan5 ? 'Tu cita está a punto de comenzar:' : 'Tu cita quedó agendada:',
        `• Servicio: ${cita.servicio}`,
        `• Fecha: ${fecha}`,
        `• Hora: ${hora}`,
        `• Sede: ${cita.sede}${cita.direccion ? ` (${cita.direccion})` : ''}`,
        `• Odontólogo: ${cita.odontologo}`,
        mapa ? `\nCómo llegar: ${mapa}` : '',
        '\nPuedes cancelar o reprogramar sin costo hasta 4 horas antes de tu cita.',
    ]
        .filter((linea) => linea !== '')
        .join('\n');

    const fila = (titulo, valor) =>
        `<tr>
            <td style="padding:6px 12px 6px 0;color:#64748b;font-size:14px;">${titulo}</td>
            <td style="padding:6px 0;color:#1e293b;font-size:14px;font-weight:600;">${valor}</td>
        </tr>`;

    const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;">
        <h2 style="color:#0f766e;margin:0 0 16px;">${reagendada ? 'Tu cita fue reagendada' : cancelada ? 'Tu cita fue cancelada' : faltan5 ? 'Tu cita está a punto de comenzar' : 'Tu cita está agendada'}</h2>
        <p style="color:#1e293b;font-size:15px;">${escaparHtml(saludo)}</p>
        <p style="color:#1e293b;font-size:15px;">Estos son los datos de tu cita:</p>
        <table style="border-collapse:collapse;margin:12px 0 20px;">
            ${fila('Servicio', escaparHtml(cita.servicio))}
            ${fila('Fecha', escaparHtml(fecha))}
            ${fila('Hora', escaparHtml(hora))}
            ${fila('Sede', escaparHtml(cita.sede))}
            ${cita.direccion ? fila('Dirección', escaparHtml(cita.direccion)) : ''}
            ${fila('Odontólogo', escaparHtml(cita.odontologo))}
        </table>
        ${
            mapa
                ? `<p><a href="${escaparHtml(mapa)}" style="display:inline-block;background:#0d9488;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600;">Ver ubicación en el mapa</a></p>`
                : ''
        }
        <p style="color:#64748b;font-size:13px;margin-top:24px;">
            Puedes cancelar o reprogramar sin costo hasta 4 horas antes de tu cita.
        </p>
    </div>`;

    await enviarCorreo({ para: cita.correo_paciente, asunto, texto, html });
};

const DIRECCION_COMPLETA = `
    concat_ws(', ',
        NULLIF(concat_ws(' ', d.calle, d.numero_exterior,
               CASE WHEN d.numero_interior IS NOT NULL THEN 'Int. ' || d.numero_interior END), ''),
        d.colonia,
        NULLIF(concat_ws(' ', 'CP', d.codigo_postal), 'CP'),
        d.ciudad,
        d.estado
    )
`;

// Datos de una cita para armar el correo. fecha y hora salen como texto para evitar
// problemas de zona horaria con el driver.
const obtenerDatosParaCorreo = async (idCita) => {
    const { rows } = await conexion.query(
        `SELECT
            to_char(c.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(c.hora, 'HH24:MI') AS hora,
            u.correo AS correo_paciente,
            p.nombre AS nombre_paciente,
            s.nombre AS servicio,
            cl.nombre AS sede,
            ${DIRECCION_COMPLETA} AS direccion,
            CONCAT_WS(' ', o.nombre, o.ape_pat, o.ape_mat) AS odontologo
         FROM citas c
         JOIN pacientes p         ON p.idPaciente = c.idPaciente
         JOIN usuarios u          ON u.idUsuario = p.idUsuario
         JOIN clinica_servicio cs ON cs.idClinica_Servicio = c.idClinica_Servicio
         JOIN servicios s         ON s.idServicio = cs.idServicio
         JOIN clinicas cl         ON cl.idClinica = cs.idClinica
         LEFT JOIN direcciones d  ON d.idDireccion = cl.idDireccion
         JOIN odontologos o       ON o.idOdontologo = c.idOdontologo
         WHERE c.idCita = $1::int`,
        [idCita]
    );
    return rows[0] ?? null;
};

// Manda al paciente un correo con los datos de su cita. Nunca lanza error: la cita ya está
// guardada, y si el correo falla solo se registra en la consola.
export const notificarCitaPorCorreo = async (idCita, { reagendada = false, cancelada = false, faltan5 = false }) => {
    try {
        if (!correoConfigurado()) return; // sin SMTP configurado no se envía nada
        const datos = await obtenerDatosParaCorreo(idCita);
        if (!datos?.correo_paciente) return;
        await enviarConfirmacionCita(datos, reagendada, cancelada, faltan5);
    } catch (err) {
        console.error(`[correo] no se pudo enviar el correo de la cita ${idCita}: ${err.message}`);
    }
};

/* ============================================================
   CORREOS DE CAMBIO DE ODONTÓLOGO
   ============================================================ */

// Los ids deben coincidir con los de MOTIVOS en AyudaPage.jsx
export const MOTIVOS_CAMBIO = {
    trato: 'No me siento cómodo con la atención',
    horario: 'Los horarios del odontólogo no me convienen',
    especialidad: 'Necesito otra especialidad',
    preferencia: 'Prefiero que me atienda otro odontólogo',
    otro: 'Otro motivo',
};

// Convierte ['trato', 'otro'] en textos legibles; ignora ids desconocidos
const motivosLegibles = (ids = []) =>
    (Array.isArray(ids) ? ids : []).map((id) => MOTIVOS_CAMBIO[id]).filter(Boolean);

const fechaHoraLegible = (fecha = new Date()) =>
    capitalizar(
        fecha.toLocaleString('es-MX', {
            dateStyle: 'long',
            timeStyle: 'short',
            timeZone: 'America/Mazatlan',
        })
    );

// Plantilla común (mismo estilo que el correo de citas).
//   filas: [[titulo, valor], ...]  — las que no tengan valor se omiten
//   motivos: lista de textos (opcional)
//   comentario: texto libre (opcional)
const armarCorreo = ({ titulo, saludo, parrafos = [], filas = [], motivos = [], comentario = '', pie = '' }) => {
    const filasValidas = filas.filter(([, valor]) => valor);

    const texto = [
        saludo,
        '',
        ...parrafos,
        ...(filasValidas.length ? ['', ...filasValidas.map(([t, v]) => `• ${t}: ${v}`)] : []),
        ...(motivos.length ? ['', 'Motivos:', ...motivos.map((m) => `• ${m}`)] : []),
        ...(comentario ? ['', `Comentarios: ${comentario}`] : []),
        ...(pie ? ['', pie] : []),
    ]
        .filter((linea) => linea !== null && linea !== undefined)
        .join('\n');

    const fila = (t, v) =>
        `<tr>
            <td style="padding:6px 12px 6px 0;color:#64748b;font-size:14px;vertical-align:top;">${escaparHtml(t)}</td>
            <td style="padding:6px 0;color:#1e293b;font-size:14px;font-weight:600;">${escaparHtml(v)}</td>
        </tr>`;

    const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;">
        <h2 style="color:#0f766e;margin:0 0 16px;">${escaparHtml(titulo)}</h2>
        <p style="color:#1e293b;font-size:15px;">${escaparHtml(saludo)}</p>
        ${parrafos.map((p) => `<p style="color:#1e293b;font-size:15px;">${escaparHtml(p)}</p>`).join('')}
        ${
            filasValidas.length
                ? `<table style="border-collapse:collapse;margin:12px 0 20px;">${filasValidas
                      .map(([t, v]) => fila(t, v))
                      .join('')}</table>`
                : ''
        }
        ${
            motivos.length
                ? `<p style="color:#64748b;font-size:14px;margin:12px 0 4px;">Motivos:</p>
                   <ul style="color:#1e293b;font-size:14px;margin:0 0 16px;padding-left:20px;">
                       ${motivos.map((m) => `<li>${escaparHtml(m)}</li>`).join('')}
                   </ul>`
                : ''
        }
        ${
            comentario
                ? `<p style="color:#64748b;font-size:14px;margin:12px 0 4px;">Comentarios:</p>
                   <p style="color:#1e293b;font-size:14px;margin:0 0 16px;white-space:pre-line;">${escaparHtml(comentario)}</p>`
                : ''
        }
        ${pie ? `<p style="color:#64748b;font-size:13px;margin-top:24px;">${escaparHtml(pie)}</p>` : ''}
    </div>`;

    return { texto, html };
};

// Aviso al equipo de la clínica: llegó una nueva solicitud.
// solicitud: { nombre_paciente, correo_paciente, odontologo_actual, motivos (ids), comentario }
export const enviarSolicitudCambioAlEquipo = async (solicitud) => {
    try {
        const destino = process.env.MAIL_SOLICITUDES || process.env.MAIL_FROM || process.env.SMTP_USER;
        const { texto, html } = armarCorreo({
            titulo: 'Nueva solicitud de cambio de odontólogo',
            saludo: 'Hola,',
            parrafos: ['Un paciente solicitó cambiar de odontólogo. Estos son los datos:'],
            filas: [
                ['Paciente', solicitud.nombre_paciente],
                ['Correo', solicitud.correo_paciente],
                ['Odontólogo actual', solicitud.odontologo_actual || 'Sin odontólogo asignado'],
                ['Fecha de solicitud', fechaHoraLegible()],
            ],
            motivos: motivosLegibles(solicitud.motivos),
            comentario: solicitud.comentario,
            pie: 'Puedes responder este correo para escribirle directamente al paciente.',
        });

        await enviarCorreo({
            para: destino,
            asunto: `Solicitud de cambio de odontólogo: ${solicitud.nombre_paciente ?? 'paciente'}`,
            texto,
            html,
            responderA: solicitud.correo_paciente,
        });
    } catch (error) {
        console.error('[correo] no se pudo enviar la solicitud:', error.message);
    }
};

// Acuse al paciente: recibimos su solicitud.
export const enviarAcuseSolicitudCambio = async (solicitud) => {
    const saludo = solicitud.nombre_paciente ? `Hola ${solicitud.nombre_paciente},` : 'Hola,';
    const { texto, html } = armarCorreo({
        titulo: 'Recibimos tu solicitud',
        saludo,
        parrafos: [
            'Recibimos tu solicitud para cambiar de odontólogo. El equipo de la clínica la revisará y te contactará para confirmar el cambio y revisar tus citas pendientes.',
        ],
        filas: [['Odontólogo actual', solicitud.odontologo_actual || 'Sin odontólogo asignado']],
        motivos: motivosLegibles(solicitud.motivos),
        comentario: solicitud.comentario,
        pie: 'Mientras tanto, tus citas pendientes se mantienen sin cambios.',
    });

    await enviarCorreo({
        para: solicitud.correo_paciente,
        asunto: 'Recibimos tu solicitud de cambio de odontólogo',
        texto,
        html,
    });
};

// // Resultado al paciente: el cambio fue aprobado o rechazado.
// // resultado: { nombre_paciente, correo_paciente, aprobada, odontologo_nuevo, motivo_rechazo }
// export const enviarResultadoCambioOdontologo = async (resultado) => {
//     const saludo = resultado.nombre_paciente ? `Hola ${resultado.nombre_paciente},` : 'Hola,';
//     const { texto, html } = resultado.aprobada
//         ? armarCorreo({
//               titulo: 'Tu cambio de odontólogo fue aprobado',
//               saludo,
//               parrafos: ['Aprobamos tu cambio de odontólogo.'],
//               filas: [['Tu nuevo odontólogo', resultado.odontologo_nuevo]],
//               pie: 'Podrás agendar tus próximas citas con tu nuevo odontólogo desde la aplicación.',
//           })
//         : armarCorreo({
//               titulo: 'Sobre tu solicitud de cambio de odontólogo',
//               saludo,
//               parrafos: [
//                   'Por ahora no pudimos realizar el cambio de odontólogo que solicitaste.',
//                   ...(resultado.motivo_rechazo ? [`Motivo: ${resultado.motivo_rechazo}`] : []),
//               ],
//               pie: 'Si tienes dudas, contáctanos y con gusto te ayudamos.',
//           });

//     await enviarCorreo({
//         para: resultado.correo_paciente,
//         asunto: resultado.aprobada
//             ? 'Tu cambio de odontólogo fue aprobado'
//             : 'Sobre tu solicitud de cambio de odontólogo',
//         texto,
//         html,
//     });
// };

// const obtenerPaciente = async (idPaciente) => {
//     const { rows } = await conexion.query(
//         `SELECT p.nombre AS nombre_paciente, u.correo AS correo_paciente
//          FROM pacientes p
//          JOIN usuarios u ON u.idUsuario = p.idUsuario
//          WHERE p.idPaciente = $1::int`,
//         [idPaciente]
//     );
//     return rows[0] ?? null;
// };

// const obtenerNombreOdontologo = async (idOdontologo) => {
//     if (!idOdontologo) return null;
//     const { rows } = await conexion.query(
//         `SELECT CONCAT_WS(' ', nombre, ape_pat, ape_mat) AS nombre
//          FROM odontologos
//          WHERE idOdontologo = $1::int`,
//         [idOdontologo]
//     );
//     return rows[0]?.nombre ?? null;
// };

// // Al guardar la solicitud: avisa al equipo y manda el acuse al paciente.
// // Nunca lanza error, y si falla uno de los dos correos el otro se envía igual.
// export const notificarSolicitudCambioPorCorreo = async (
//     idPaciente,
//     { idOdontologoActual = null, motivos = [], comentario = '' } = {}
// ) => {
//     try {
//         if (!correoConfigurado()) return;
//         const paciente = await obtenerPaciente(idPaciente);
//         if (!paciente) return;

//         const solicitud = {
//             ...paciente,
//             odontologo_actual: await obtenerNombreOdontologo(idOdontologoActual),
//             motivos,
//             comentario,
//         };

//         const envios = [enviarSolicitudCambioAlEquipo(solicitud)];
//         if (paciente.correo_paciente) envios.push(enviarAcuseSolicitudCambio(solicitud));

//         const resultados = await Promise.allSettled(envios);
//         resultados
//             .filter((r) => r.status === 'rejected')
//             .forEach((r) =>
//                 console.error(`[correo] solicitud de cambio del paciente ${idPaciente}: ${r.reason?.message}`)
//             );
//     } catch (err) {
//         console.error(`[correo] no se pudo notificar la solicitud de cambio del paciente ${idPaciente}: ${err.message}`);
//     }
// };

// // Cuando el equipo resuelve la solicitud (aprobada o rechazada).
// export const notificarResultadoCambioPorCorreo = async (
//     idPaciente,
//     { aprobada, idOdontologoNuevo = null, motivoRechazo = '' }
// ) => {
//     try {
//         if (!correoConfigurado()) return;
//         const paciente = await obtenerPaciente(idPaciente);
//         if (!paciente?.correo_paciente) return;

//         await enviarResultadoCambioOdontologo({
//             ...paciente,
//             aprobada,
//             odontologo_nuevo: await obtenerNombreOdontologo(idOdontologoNuevo),
//             motivo_rechazo: motivoRechazo,
//         });
//     } catch (err) {
//         console.error(`[correo] no se pudo enviar el resultado del cambio al paciente ${idPaciente}: ${err.message}`);
//     }
// };