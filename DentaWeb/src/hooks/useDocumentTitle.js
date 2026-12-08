import { useEffect } from 'react';

const TITULO_BASE = 'ClinicWare';

// Pone el título de la pestaña y lo regresa a "ClinicWare" al desmontar (p. ej. al cerrar sesión)
export function useDocumentTitle(titulo) {
  useEffect(() => {
    document.title = titulo || TITULO_BASE;
    return () => {
      document.title = TITULO_BASE;
    };
  }, [titulo]);
}
