import { Router } from 'express';
import * as misEstudiosController from '../../controllers/expediente/misEstudios.controller.js';
import { exigirAcceso } from '../../middleware/auth.js';

const router = Router();

router.use(exigirAcceso(['paciente']));

router.get('/', misEstudiosController.listar);
router.post('/', misEstudiosController.subir);
// Antes de '/:id': si no, "tipos" se tomaría como id y respondería 400
router.get('/tipos', misEstudiosController.listarTipos);
router.get('/:id', misEstudiosController.descargar);
router.delete('/:id', misEstudiosController.eliminar);

export default router;
