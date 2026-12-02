import { Router } from 'express';
import * as controlador from '../../controllers/ayuda/solicitudesCambio.controller.js';
import { exigirSesion } from '../../middleware/auth.js';

const router = Router();

router.use(exigirSesion);

// Paciente
router.get('/actual',  controlador.obtenerOdontologoActual);
router.post('/',  controlador.enviarSolicitud);


export default router;
