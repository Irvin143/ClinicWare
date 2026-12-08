import { Building2, BriefcaseMedical, Calendar, DoorOpen, FolderOpen, GraduationCap, Home, IdCard, LayoutGrid, Monitor, Package, Scan, Shield, Stethoscope, UserCog, Users } from 'lucide-react';

// Menú lateral; también da el nombre de página del título de la pestaña
// y la página de inicio tras el login (el primer ítem visible para el rol)
export const navItems = [
  { path: '/agenda', label: 'Agenda', icon: Calendar },
  { path: '/usuarios', label: 'Usuarios', icon: UserCog },
  { path: '/panel', label: 'Panel principal', icon: LayoutGrid },
  { path: '/inicio', label: 'Inicio', icon: Home },
  { path: '/mis-citas', label: 'Mis citas', icon: Calendar },
  { path: '/mis-estudios', label: 'Mis estudios', icon: FolderOpen },
  { path: '/pacientes', label: 'Pacientes', icon: Users },
  { path: '/odontologos', label: 'Odontólogos', icon: Stethoscope },
  { path: '/clinicas', label: 'Clínicas', icon: Building2 },
  { path: '/consultorios', label: 'Consultorios', icon: DoorOpen },
  { path: '/especialidades', label: 'Especialidades', icon: GraduationCap },
  { path: '/servicios', label: 'Servicios', icon: BriefcaseMedical },
  { path: '/estudios', label: 'Estudios', icon: Scan },
  { path: '/paquetes', label: 'Paquetes de roles', icon: Package },
  { path: '/roles', label: 'Roles', icon: Shield },
  { path: '/tipos-usuario', label: 'Tipos de usuario', icon: IdCard },
  { path: '/mi-dia', label: 'Mi día', icon: UserCog },
  // pestanaNueva: no navega; abre la sala en otra pestaña (el path solo sirve para el permiso)
  { path: '/pantalla-sala', label: 'Pantalla de sala', icon: Monitor, pestanaNueva: true },
  { path: '/ayuda', label: 'Ayuda', icon: UserCog }
];
