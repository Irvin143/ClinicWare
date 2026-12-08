// Abre en una pestaña nueva un archivo que llega del API como { nombre, mime, contenido (base64) }.
export function abrirArchivoBase64({ nombre, mime, contenido }) {
  const bytes = Uint8Array.from(atob(contenido), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new File([bytes], nombre, { type: mime }));
  // Sin 'noopener': con él window.open siempre devuelve null y no sabríamos si se bloqueó
  const ventana = window.open(url, '_blank');
  // Si el navegador bloquea la pestaña, se descarga
  if (!ventana) {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
  }
  // La pestaña ya cargó el blob; se libera después para no retener memoria
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Lee un File y devuelve su contenido en base64 (sin el prefijo "data:...;base64,").
export function leerComoBase64(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => reject(lector.error ?? new Error('No se pudo leer el archivo.'));
    lector.readAsDataURL(archivo);
  });
}
