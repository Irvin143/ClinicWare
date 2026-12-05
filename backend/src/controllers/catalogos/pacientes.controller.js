import * as pacientesService from '../../services/catalogos/pacienteServices.js';
import { alcancePersonal } from '../citas/misCItas.controller.js';

export async function obtenerPacientes(req, res, next) {
    try {
        // Mismo alcance que el expediente: admin todo, clínica su sede, odontólogo sus pacientes
        const alcance = await alcancePersonal(req.usuario);
        const pacientes = await pacientesService.obtenerPacientes(alcance);

        // 3. Responder
        res.status(200).json({
        total: pacientes.length,
        pacientes,
        });
        
    } catch (err) {
        next(err); // lo maneja el middleware de errores de index.js
    }
}

const esTexto = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const esOpcional = (v, max) => v === undefined || v === null || esTexto(v, max);

function leerId(req) {
    const id = Number(req.params.id);
    return Number.isInteger(id) && id > 0 ? id : null;
}

export async function actualizar(req, res, next) {
    try {
        const id = leerId(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const { nombre, ape_pat, ape_mat, telefono, id_odontologo} = req.body ?? {};

        if (!esOpcional(nombre, 100) || !esOpcional(ape_pat, 100)) {
        return res.status(400).json({ error: 'Datos inválidos' });
        }
        if ([nombre, ape_pat, ape_mat, telefono].every((v) => v == null)) {
        return res.status(400).json({ error: 'No se envió ningún campo para actualizar' });
        }
        const falloTel = errorTelefono(telefono);
        if (falloTel) return res.status(400).json({ error: falloTel });
        const ocupado = await conflictoTelefono(String(telefono).replace(/\D/g, ''), { idPaciente: id });
        if (ocupado) return res.status(409).json({ error: ocupado });

        const paciente = await pacientesService.actualizarPaciente(id, {
        nombre: nombre?.trim() ?? null,
        ape_pat: ape_pat?.trim() ?? null,
        ape_mat: ape_mat?.trim() ?? null,
        telefono: String(telefono).replace(/\D/g, ''),
        idOdontologo: id_odontologo ?? null,
        });

        if (!paciente) return res.status(404).json({ error: 'Paciente no encontrado o inactivo' });

        res.status(200).json(paciente);
    } catch (err) {
        next(err);
    }
}

export async function eliminar(req, res, next) {
    try {
        const id = leerId(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const eliminado = await pacientesService.eliminarPaciente(id);
        if (!eliminado) return res.status(404).json({ error: 'Paciente no encontrado' });

        res.status(200).json({ mensaje: 'Paciente desactivado correctamente.' });
    } catch (err) {
        next(err);
    }
}

export async function reactivar(req, res, next) {
    try {
        const id = leerId(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const reactivado = await pacientesService.reactivarPaciente(id);
        if (!reactivado) return res.status(404).json({ error: 'Paciente no encontrado o ya está activo' });

        res.status(200).json({ mensaje: 'Paciente reactivado correctamente.' });
    } catch (err) {
        next(err);
    }
}

import * as loginServices from '../../services/loginServices.js';
import { errorContrasena, errorTelefono } from '../login.controller.js';
import { conflictoTelefono } from '../../services/telefonoUnico.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function crearPaciente(req, res, next) {
    try {
        const {
        correo, contrasena, nombre, ape_pat,
        ape_mat = null, telefono = null, id_odontologo = null,
        } = req.body ?? {};

        if (!esTexto(correo, 150) || !EMAIL_RE.test(correo.trim())) {
        return res.status(400).json({ error: 'Correo inválido' });
        }
        const falloClave = errorContrasena(contrasena);
        if (falloClave) return res.status(400).json({ error: falloClave });
        if (!esTexto(nombre, 100) || !esTexto(ape_pat, 100)) {
        return res.status(400).json({ error: 'Nombre y apellido paterno son obligatorios' });
        }
        if (id_odontologo !== null && !(Number.isInteger(id_odontologo) && id_odontologo > 0)) {
        return res.status(400).json({ error: 'id_odontologo inválido' });
        }
        const falloTel = errorTelefono(telefono);
        if (falloTel) return res.status(400).json({ error: falloTel });
        const ocupado = await conflictoTelefono(String(telefono).replace(/\D/g, ''));
        if (ocupado) return res.status(409).json({ error: ocupado });

        // Cuenta de clínica: el paciente queda dado de alta en su sede. Admin/odontólogo: NULL.
        // Con varias sedes, id_clinica es obligatorio y debe ser una de ellas.
        const { idsClinica } = await alcancePersonal(req.usuario);
        let idClinicaAlta = null;
        if (idsClinica?.length === 1) {
            idClinicaAlta = idsClinica[0];
        } else if (idsClinica?.length > 1) {
            idClinicaAlta = Number(req.body?.id_clinica);
            if (!idsClinica.includes(idClinicaAlta)) {
                return res.status(400).json({ error: 'Indica en id_clinica una de tus sedes' });
            }
        }

        const data = await loginServices.registrarPaciente({
        correo: correo.trim(),
        contrasena,
        nombre: nombre.trim(),
        ape_pat: ape_pat.trim(),
        ape_mat: ape_mat?.trim() || null,
        telefono: String(telefono).replace(/\D/g, ''),
        id_odontologo,
        id_clinica_alta: idClinicaAlta,
        });

        res.status(201).json({ ...data, id_odontologo });
    } catch (err) {
        next(err);
    }
}
export async function eliminarPacientePermanente(req, res, next) {
    try {
        const id = leerId(req);
        if (!id) return res.status(400).json({ error: 'ID inválido' });

        const eliminado = await pacientesService.eliminarPacientePermanente(id);
        if (!eliminado) return res.status(404).json({ error: 'Paciente no encontrado' });
        
        res.status(200).json({ mensaje: 'Paciente eliminado permanentemente' });
    } catch (err) {
        next(err);
    }
}