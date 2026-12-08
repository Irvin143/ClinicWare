// Nombres conocidos con su ortografía correcta (clave: minúsculas y sin acentos)
const ETIQUETAS_CONOCIDAS = {
  admin: 'Admin',
  administrador: 'Administrador',
  clinica: 'Clínica',
  odontologo: 'Odontólogo',
  paciente: 'Paciente',
};

// Solo presentación: "odontologo" → "Odontólogo"; lo desconocido, con la primera letra en mayúscula
export const formatearEtiqueta = (valor) => {
  const texto = String(valor ?? '').trim();
  const clave = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return ETIQUETAS_CONOCIDAS[clave] ?? texto.charAt(0).toUpperCase() + texto.slice(1);
};
