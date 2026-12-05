import * as expedienteService from '../../services/expediente/expedienteServices.js';
import { alcancePersonal } from '../citas/misCItas.controller.js';

const LARGO_MAX_TEXTO = 10000;

const leerId = (valor) => {
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// Toma del body solo los campos presentes: string (vacío = null) o null para borrar.
// Devuelve { datos } con al menos un campo, o { error }.
const leerCampos = (body, campos) => {
    const datos = {};
    for (const campo of campos) {
        const valor = body?.[campo];
        if (valor === undefined) continue;
        if (valor !== null && (typeof valor !== 'string' || valor.length > LARGO_MAX_TEXTO)) {
            return { error: `${campo} debe ser texto de máximo ${LARGO_MAX_TEXTO} caracteres` };
        }
        datos[campo] = valor === null ? null : valor.trim() || null;
    }
    if (Object.keys(datos).length === 0) {
        return { error: `Envía al menos uno de estos campos: ${campos.join(', ')}` };
    }
    return { datos };
};

export async function obtener(req, res, next) {
    try {
        const idPaciente = leerId(req.params.idPaciente);
        if (!idPaciente) return res.status(400).json({ error: 'ID de paciente inválido' });

        const alcance = await alcancePersonal(req.usuario);
        res.json(await expedienteService.obtenerExpediente(idPaciente, alcance));
    } catch (err) {
        next(err);
    }
}

export async function actualizar(req, res, next) {
    try {
        const idPaciente = leerId(req.params.idPaciente);
        if (!idPaciente) return res.status(400).json({ error: 'ID de paciente inválido' });

        const { datos, error } = leerCampos(req.body, ['antecedentes_medicos', 'alergias']);
        if (error) return res.status(400).json({ error });

        const alcance = await alcancePersonal(req.usuario);
        res.json(await expedienteService.actualizarExpediente(idPaciente, alcance, datos));
    } catch (err) {
        next(err);
    }
}

export async function guardarNota(req, res, next) {
    try {
        const idCita = leerId(req.params.idCita);
        if (!idCita) return res.status(400).json({ error: 'ID de cita inválido' });

        const { datos, error } = leerCampos(req.body, ['diagnostico', 'tratamiento', 'observaciones']);
        if (error) return res.status(400).json({ error });

        const alcance = await alcancePersonal(req.usuario);
        res.json(await expedienteService.guardarNota(idCita, alcance, datos));
    } catch (err) {
        next(err);
    }
}

export async function descargarEstudio(req, res, next) {
    try {
        const id = leerId(req.params.id);
        if (!id) return res.status(400).json({ error: 'ID de estudio inválido' });

        const alcance = await alcancePersonal(req.usuario);
        res.json(await expedienteService.obtenerArchivoEstudio(id, alcance));
    } catch (err) {
        next(err);
    }
}
