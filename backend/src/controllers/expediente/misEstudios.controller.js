import * as misEstudiosService from '../../services/expediente/misEstudiosServices.js';

const leerId = (valor) => {
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
};

export async function listar(req, res, next) {
    try {
        res.json(await misEstudiosService.listar(req.usuario.sub));
    } catch (err) {
        next(err);
    }
}

export async function listarTipos(req, res, next) {
    try {
        res.json(await misEstudiosService.listarTipos());
    } catch (err) {
        next(err);
    }
}

export async function subir(req, res, next) {
    try {
        const { datos, error } = misEstudiosService.validarSubida(req.body);
        if (error) return res.status(400).json({ error });
        res.status(201).json(await misEstudiosService.subir(req.usuario.sub, datos));
    } catch (err) {
        next(err);
    }
}

export async function descargar(req, res, next) {
    try {
        const id = leerId(req.params.id);
        if (!id) return res.status(400).json({ error: 'ID de estudio inválido' });
        res.json(await misEstudiosService.descargar(req.usuario.sub, id));
    } catch (err) {
        next(err);
    }
}

export async function eliminar(req, res, next) {
    try {
        const id = leerId(req.params.id);
        if (!id) return res.status(400).json({ error: 'ID de estudio inválido' });
        await misEstudiosService.eliminar(req.usuario.sub, id);
        res.status(204).end();
    } catch (err) {
        next(err);
    }
}
