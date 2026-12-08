import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import ProtectedLayout from "../layouts/ProtectedLayout.jsx";
import { getAuth, primeraRutaPermitida } from "../config/permisos.js";

import Login from "../modules/login/login.jsx";
import Register from "../modules/login/register.jsx";
import ForgotPassword from "../modules/login/forgotPassword.jsx";
import Terms from "../modules/legal/terminos.jsx";
import Privacy from "../modules/legal/privacidad.jsx";
import Cookies from "../modules/legal/cookies.jsx";
import Security from "../modules/legal/seguridad.jsx";
import ClinicasPage from "../modules/catalogos/clinicas/ClinicasPage.jsx";
import PacientesPage from "../modules/catalogos/pacientes/PacientesPage.jsx";
import OdontologosPage from "../modules/catalogos/odontologos/OdontologosPage.jsx";
import EspecialidadesPage from "../modules/catalogos/especialidades/EspecialidadesPage.jsx";
import ConsultoriosPage from "../modules/catalogos/consultorios/ConsultorioPage.jsx";
import EstudiosPage from "../modules/catalogos/estudios/EstudiosPage.jsx";
import RolesPage from "../modules/catalogos/roles/RolesPage.jsx";
import PaquetesRolesPage from "../modules/catalogos/paqueteRol/PaqueteRolPage.jsx";
import ServiciosPage from "../modules/catalogos/servicios/ServiciosPage.jsx";
import TipoCitaPage from "../modules/catalogos/tipoCita/TipoCItaPage.jsx";
import TiposUsuarioPage from "../modules/catalogos/tiposUsuarios/TiposUsuariosPage.jsx";
import UsuariosPage from "../modules/catalogos/usuarios/UsuariosPage.jsx";
import PanelPacientePage from "../modules/panel/PanelPacientePage.jsx";
import MisCItas from "../modules/panel/MisCitas.jsx";
import AgendaPage from "../modules/agenda/AgendaPage.jsx";
import PantallaSala from '../modules/sala/pantallaSala.jsx'; // ajusta la ruta según dónde pusiste el archivo
import MiDiaOdontologo from "../modules/catalogos/odontologos/MiDiaOdontologo.jsx";
import AyudaPage from "../modules/ayuda/AyudaPage.jsx";
import ExpedientePage from "../modules/expediente/ExpedientePage.jsx";
import MisEstudiosPage from "../modules/panel/MisEstudiosPage.jsx";

// dentro de <Routes>, junto a tus otras rutas:

function RedirigirInicio() {
  const destino = primeraRutaPermitida(getAuth()?.usuario);
  return <Navigate to={destino || "/"} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/sala" element={<PantallaSala />} />
        {/* Públicas */}
        <Route path="/" element={<Login />} />
        <Route path="/registro" element={<Register />} />
        <Route path="/recuperar-contrasena" element={<ForgotPassword />} />
        <Route path="/legal/terminos" element={<Terms />} />
        <Route path="/legal/privacidad" element={<Privacy />} />
        <Route path="/legal/cookies" element={<Cookies />} />
        <Route path="/legal/seguridad" element={<Security />} />

        {/* Protegidas: comparten MainLayout + Sidebar */}
        <Route element={<ProtectedLayout />}>
          <Route path="/panel" element={<RedirigirInicio />} />
          <Route path="/mi-dia" element={<MiDiaOdontologo />} /> 
          {/* El menú abre la sala en otra pestaña; esta ruta solo atiende enlaces viejos */}
          <Route path="/pantalla-sala" element={<RedirigirInicio />} />
          <Route path="/inicio" element={<PanelPacientePage />} />
          <Route path="/panel-paciente" element={<Navigate to="/inicio" replace />} />
          <Route path="/mis-citas" element={<MisCItas />} />
          <Route path="/mis-estudios" element={<MisEstudiosPage />} />
          <Route path="/clinicas" element={<ClinicasPage />} />
          <Route path="/pacientes" element={<PacientesPage />} />
          <Route path="/expediente" element={<ExpedientePage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/odontologos" element={<OdontologosPage />} />
          <Route path="/especialidades" element={<EspecialidadesPage />} />
          <Route path="/consultorios" element={<ConsultoriosPage />} />
          <Route path="/estudios" element={<EstudiosPage />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/paquetes" element={<PaquetesRolesPage />} />
          <Route path="/servicios" element={<ServiciosPage />} />
          <Route path="/tipos-cita" element={<TipoCitaPage />} />
          <Route path="/tipos-usuario" element={<TiposUsuarioPage />} />
          <Route path="/usuarios" element={<UsuariosPage />} />
          <Route path="/ayuda" element={<AyudaPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}