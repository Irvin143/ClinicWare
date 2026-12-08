// Odontólogo genérico al que el backend asigna las urgencias sin doctor (no es un doctor real).
// Mismo id que ID_ODO_URGENCIAS en backend (salaServices.js y miDiaServices.js).
export const ID_ODONTOLOGO_URGENCIAS = 34;
export const ETIQUETA_ODONTOLOGO_URGENCIAS = 'Urgencias (por asignar)';

export const esOdontologoUrgencias = (id) => Number(id) === ID_ODONTOLOGO_URGENCIAS;

// Devuelve el nombre a mostrar: la etiqueta si es el placeholder, si no el nombre recibido.
export const nombreOdontologoVisible = (id, nombre) =>
  esOdontologoUrgencias(id) ? ETIQUETA_ODONTOLOGO_URGENCIAS : nombre;
