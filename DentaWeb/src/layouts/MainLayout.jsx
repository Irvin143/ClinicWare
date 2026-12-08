import React from 'react';
import ControlTema from '../components/ControlTema.jsx';
import { Sidebar } from '../components/Sidebar';
import { useLocation } from 'react-router-dom';
import { useAltoVisual } from '../hooks/useAltoVisual.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { getAuth, identidades } from '../config/permisos.js';
import { navItems } from '../config/navegacion.js';

const ETIQUETAS_ROL = { admin: 'Admin', clinica: 'Clínica', odontologo: 'Odontólogo', paciente: 'Paciente' };

export function MainLayout({ children, paqueteRoles }) {
  useAltoVisual();
  const { pathname } = useLocation();

  // Rol principal = paquete (igual que el Sidebar); solo rol y página, nunca datos personales
  const usuario = getAuth()?.usuario;
  const rol = ETIQUETAS_ROL[identidades(usuario)[0]] ?? usuario?.paquete;
  const pagina = navItems.find((item) => item.path === pathname)?.label;
  useDocumentTitle([rol, pagina, 'ClinicWare'].filter(Boolean).join(' · '));

  return (
    <div className="flex h-[var(--app-vvh,100svh)] flex-col bg-surface pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] md:flex-row md:pt-0 md:pb-0">
      <Sidebar />
      <main className="@container min-w-0 flex-1 overflow-y-auto">
        {children}
      </main>
      <div className="fixed right-6 bottom-6 z-20 hidden md:block">
        <ControlTema />
      </div>
    </div>
  );
}