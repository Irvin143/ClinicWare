import * as servicio from '../../services/ayuda/solicitudesCambioServices.js';

// SUPUESTO: tu middleware de autenticación pone req.usuario.idUsuario

const responderError = (res, err, contexto, mensajeGenerico) => {
    if (err instanceof servicio.ErrorSolicitud) {
        return res.status(err.status).json({ message: err.message });
    }
    console.error(`[solicitudes] ${contexto}:`, err.message);
    res.status(500).json({ message: mensajeGenerico });
};

// GET /actual → { odontologoActual: 'Dr. Juan Pérez' | null }
export const obtenerOdontologoActual = async (req, res) => {
    try {
        res.json(await servicio.obtenerOdontologoActual(req.usuario.sub));
    } catch (err) {
        responderError(res, err, 'obtenerOdontologoActual', 'No se pudo cargar la información.');
    }
};

// POST / → { motivos: ['trato'], comentario: '...' }
export const enviarSolicitud = async (req, res) => {
    try {
        res.status(201).json(await servicio.enviarSolicitud(req.usuario.sub, req.body));
    } catch (err) {
        responderError(res, err, 'enviarSolicitud', 'No se pudo enviar tu solicitud. Inténtalo de nuevo.');
    }
};