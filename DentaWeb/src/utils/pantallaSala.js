import { salaApi } from '../services/api.js';

// Nombre de la pestaña de la sala: su botón "Volver" lo usa para saber que puede cerrarse
export const NOMBRE_PESTANA_SALA = 'clinicware-pantalla-sala';

/**
 * Abre la pantalla de sala en una pestaña nueva, con su token ?key= ya generado.
 * Sin idClinica usa la clínica de la cuenta (cuenta de clínica).
 * Devuelve null si se abrió, o el mensaje de error para mostrar al usuario.
 * Llamar directo desde el clic (antes de cualquier await) para que el navegador no la bloquee.
 */
export async function abrirPantallaSala(idClinica) {
  // Se abre en blanco dentro del clic y se navega tras pedir el token: si se abriera después
  // del await, el bloqueador la frenaría. No se pasa 'noopener' porque así window.open devuelve
  // null y no se podría detectar el bloqueo ni navegar la pestaña; se corta el opener a mano.
  const pestana = window.open('', '_blank');
  if (!pestana) {
    return 'El navegador bloqueó la pestaña nueva. Permite las ventanas emergentes de este sitio e inténtalo de nuevo.';
  }
  pestana.opener = null; // equivale a noopener: la sala no tiene acceso a esta pestaña
  pestana.name = NOMBRE_PESTANA_SALA;

  try {
    let id = idClinica;
    if (id == null) {
      const clinicas = await salaApi.misClinicas();
      // shortcut: con varias clínicas abre la primera (por nombre); agregar selector si se vuelve común
      id = Array.isArray(clinicas) ? clinicas[0]?.id_clinica : undefined;
      if (id == null) throw new Error('Tu cuenta no tiene clínicas asignadas.');
    }
    const { token } = await salaApi.crearTokenPantalla(Number(id));
    // replace: la pestaña queda con una sola entrada en el historial (así window.close funciona)
    pestana.location.replace(
      `${window.location.origin}/sala?clinica=${encodeURIComponent(id)}&key=${encodeURIComponent(token)}`
    );
    return null;
  } catch (e) {
    pestana.close();
    return e.message || 'No se pudo abrir la pantalla de sala.';
  }
}
