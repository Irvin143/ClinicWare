import { Router } from 'express';
import * as expedienteController from '../../controllers/expediente/expediente.controller.js';
import { exigirAcceso } from '../../middleware/auth.js';

const router = Router();

router.use(exigirAcceso(['admin', 'clinica', 'odontologo']));

router.get('/estudios/:id', expedienteController.descargarEstudio);
router.put('/citas/:idCita/nota', expedienteController.guardarNota);
router.get('/:idPaciente', expedienteController.obtener);
router.put('/:idPaciente', expedienteController.actualizar);

export default router;
