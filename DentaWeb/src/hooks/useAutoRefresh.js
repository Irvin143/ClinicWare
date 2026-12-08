import { useEffect } from 'react';

// Intervalos de refresco por pantalla (ms). Punto central para ajustarlos.
export const INTERVALOS_REFRESCO = {
  agenda: 5000,
  catalogos: 8000,
};

// Para setState: conserva la referencia anterior si los datos no cambiaron (evita re-render).
export const conservarSiIgual = (nuevos) => (prev) =>
  JSON.stringify(prev) === JSON.stringify(nuevos) ? prev : nuevos;

const ESPERA_MAXIMA = 60000;

/**
 * Ejecuta `cargar(signal)` cada `intervalo` ms sin solaparse.
 * Se detiene con la pestaña oculta (refresca al volver), espacia los reintentos tras
 * un error y aborta la petición en curso al desmontar, pausar o cambiar `cargar`.
 * `cargar` debe ser estable (useCallback): si cambia, el ciclo se reinicia.
 */
export function useAutoRefresh(cargar, { intervalo, pausado = false }) {
  useEffect(() => {
    if (pausado) return undefined;

    let timer;
    let controlador = null;
    let fallos = 0;
    let activo = true;

    const programar = () => {
      clearTimeout(timer);
      if (!activo || document.hidden) return;
      timer = setTimeout(ejecutar, Math.min(intervalo * 2 ** fallos, ESPERA_MAXIMA));
    };

    const ejecutar = async () => {
      if (controlador || document.hidden) return; // sin solapar peticiones
      controlador = new AbortController();
      const { signal } = controlador;
      try {
        await cargar(signal);
        fallos = 0;
      } catch {
        // Silencioso a propósito: solo se espacian los reintentos.
        if (!signal.aborted) fallos += 1;
      } finally {
        controlador = null;
      }
      if (!signal.aborted) programar();
    };

    const alCambiarVisibilidad = () => {
      if (document.hidden) clearTimeout(timer);
      else ejecutar();
    };

    programar();
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    return () => {
      activo = false;
      clearTimeout(timer);
      controlador?.abort();
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    };
  }, [cargar, intervalo, pausado]);
}
