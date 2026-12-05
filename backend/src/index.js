import express from 'express';
import cors from 'cors';

const app = express();

const origenesPermitidos = [
    'https://clinicware.tech',
    'https://www.clinicware.tech',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://denta-web-three.vercel.app',
    'https://denta-web-inky.vercel.app',
];

// Estudios del paciente: el archivo viaja en base64 (3 MB ≈ 4 MB de texto). Va antes del parser global.
app.use('/api/mis-estudios', express.json({ limit: '5mb' }));
app.use(express.json()); // comentario
app.use(cors({
    origin(origin, callback) {
        if (!origin || origenesPermitidos.includes(origin)) {
            callback(null, true);
            return;
        }
        callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

import loginRutas from './routes/loginRutas.js';
app.use("/api/login", loginRutas);

import pacienteRutas from './routes/catalogos/pacienteRutas.js';
app.use("/api/pacientes", pacienteRutas);

import especialidadesRoutes from './routes/catalogos/especialidadesRutas.js';
app.use('/api/especialidades', especialidadesRoutes);

import estudiosRoutes from './routes/catalogos/estudiosRutas.js';
app.use('/api/estudios', estudiosRoutes);

import clinicasRoutes from './routes/catalogos/clinicasRutas.js';
app.use('/api/clinicas', clinicasRoutes);

import serviciosRoutes from './routes/catalogos/serviciosRutas.js';
app.use('/api/servicios', serviciosRoutes);

import consultorioRoutes from './routes/catalogos/consultorioRutas.js';
app.use('/api/consultorios', consultorioRoutes);

import rolRoutes from './routes/catalogos/rolRutas.js';
app.use('/api/roles', rolRoutes);

import paqueteRolRoutes from './routes/catalogos/paqueteRolRutas.js';
app.use('/api/paquetes-roles', paqueteRolRoutes);

import odontologoRoutes from './routes/catalogos/odontologosRutas.js';
app.use('/api/odontologos', odontologoRoutes);

import tipoCitaRoutes from './routes/catalogos/tipoCitaRutas.js';
app.use('/api/tipos-cita', tipoCitaRoutes);

import tipoUsuarioRoutes from './routes/catalogos/tiposUsuariosRutas.js';
app.use('/api/tipos-usuario', tipoUsuarioRoutes);

import usuarioRoutes from './routes/catalogos/usuariosRutas.js';
app.use('/api/usuarios', usuarioRoutes);

import agendarRoutes from './routes/citas/agendarRutas.js';
app.use('/api/agendar', agendarRoutes);

import urgenciaRoutes from './routes/citas/urgencia.route.js';
app.use('/api/urgencias', urgenciaRoutes);

import misCitasRoutes from './routes/citas/misCitas.route.js';
app.use('/api/citas', misCitasRoutes);

import salaRoutes from './routes/notificaciones/sala.route.js';
app.use('/api/sala', salaRoutes);

import solicitudesCambio from './routes/ayuda/solicitudesCambio.route.js';
app.use('/api/solicitudes-cambio', solicitudesCambio);

import expedienteRoutes from './routes/expediente/expedienteRutas.js';
app.use('/api/expedientes', expedienteRoutes);

import misEstudiosRoutes from './routes/expediente/misEstudiosRutas.js';
app.use('/api/mis-estudios', misEstudiosRoutes);

app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'El archivo es demasiado grande.' });
    }
    if (err.status) {
        return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
});

const PUERTO = 3001;

app.listen(PUERTO,() => {
    console.log(`Servidor en ejecución en el puerto ${PUERTO}`);
})