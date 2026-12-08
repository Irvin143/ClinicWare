import React, { useState, useMemo, useCallback } from 'react';
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { ModalGenerico } from './ModalGenerico';
import ModalConfirmacion from './ModalConfirmacion';
import { INTERVALOS_REFRESCO, useAutoRefresh } from '../hooks/useAutoRefresh.js';
import { ToastContainer } from './Toast';

const REGISTROS_POR_PAGINA = 10;

// Duración total de cada notificación y tiempo que tarda en salir
const DURACION_TOAST = 3000;
const DURACION_SALIDA = 300;

// Textos de cada acción que pide confirmación
const ACCIONES = {
  eliminar: {
    titulo: 'Desactivar registro',
    mensaje: '¿Seguro que deseas desactivar este elemento? Esta acción requiere validación.',
    textoConfirmar: 'Desactivar',
    palabraRequerida: 'DESACTIVAR',
    esPeligro: true,
    textoExito: 'Registro desactivado correctamente.',
    textoError: 'No se pudo desactivar el registro.',
  },
  reactivar: {
    titulo: 'Reactivar registro',
    mensaje: '¿Seguro que deseas reactivar este elemento?',
    textoConfirmar: 'Reactivar',
    palabraRequerida: '',
    esPeligro: false,
    textoExito: 'Registro reactivado correctamente.',
    textoError: 'No se pudo reactivar el registro.',
  },
  borrar: {
    titulo: 'Eliminar registro',
    mensaje: 'Esta acción elimina el registro de forma permanente y no se puede deshacer.',
    textoConfirmar: 'Eliminar',
    palabraRequerida: 'ELIMINAR',
    esPeligro: true,
    textoExito: 'Registro eliminado correctamente.',
    textoError: 'No se pudo eliminar el registro.',
  },
};

// Ordena por id (numérico, ascendente). Si no hay id, conserva el orden original.
const ORDEN_RECIENTES = 'id';
const porId = (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0);
const estaInactiva = (fila) => /^inactiv[oa]$/i.test(String(fila.estado ?? '').trim());
const ambosNumeros = (a, b) =>
  typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b);

const esVacio = (valor) => valor == null || String(valor).trim() === '';
const textoOrden = (valor) => (esVacio(valor) ? '' : String(valor));

const compararValores = (a, b) =>
  ambosNumeros(a, b)
    ? a - b
    : textoOrden(a).localeCompare(textoOrden(b), 'es', { numeric: true, sensitivity: 'base' });

const ETIQUETAS_COLUMNA = {
  nombre: 'Nombre',
  ape_pat: 'Apellido Paterno',
  ape_mat: 'Apellido Materno',
  telefono: 'Teléfono',
  correo: 'Correo',
  correo_usuario: 'Correo',
  cedula: 'Cédula',
  descripcion: 'Descripción',
  direccion: 'Dirección',
  identificacion_fiscal: 'Identificación Fiscal',
  odontologo: 'Odontólogo',
  clinica: 'Clínica',
  tipo: 'Tipo',
  paquete: 'Paquete',
  estado: 'Estado',
};

const etiquetaDesdeClave = (key) => ETIQUETAS_COLUMNA[key] ?? key.replaceAll('_', ' ');

const etiquetaColumna = (label) =>
  label ? label.charAt(0).toUpperCase() + label.slice(1) : '';

function FlechaOrden({ activa, direccion }) {
  const Icono = direccion === 'asc' ? ArrowUp : ArrowDown;
  return (
    <Icono
      size={14}
      aria-hidden="true"
      className={`shrink-0 text-slate-500 dark:text-on-surface-variant ${activa ? '' : 'invisible'}`}
    />
  );
}

function Interruptor({ activo, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={activo ? 'Desactivar' : 'Reactivar'}
      title={activo ? 'Desactivar' : 'Reactivar'}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${activo ? 'bg-teal-600' : 'bg-slate-300 dark:bg-outline'}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform  ${activo ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}

export function CatalogoPage({
  // Encabezado
  titulo,
  // Texto debajo del título (opcional)
  subtitulo,
  // Botón de acción principal
  textoBotonNuevo,
  // Buscador y filtros
  placeholderBusqueda = 'Buscar...',
  // Tabla
  datos = [],
  cargando = false,
  errorCarga = null,
  // Refresco silencioso periódico: async (signal) => void, estable (useCallback)
  onRefrescar,
  columnas, // opcional: [{ key, label, render? }]
  // Acciones por fila (opcionales: si no se pasan, no se muestra la columna)
  // Si lanzan un error o devuelven false, se muestra una notificación de error
  onEditar, // (id) => void
  onEliminar, // (id) => void | Promise  -> desactivar (borrado lógico)
  onReactivar, // (id) => void | Promise
  onBorrar, // (id) => void | Promise   -> eliminar permanente (opcional)
  accionesExtra = [], // [{ icono, titulo, onClick(fila) }]  -> botones extra por fila
  // Modal
  modal = {}, // { icono, titulo, textoGuardar, contenido, onGuardar, onCerrar, guardando }
}) {
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false); // para el texto de la notificación
  const [orden, setOrden] = useState({ columna: null, direccion: 'asc' });
  const [confirmacion, setConfirmacion] = useState({
    isOpen: false,
    id: null,
    accion: null,
  });
  const [toasts, setToasts] = useState([]);

  // Se pausa con el modal o la confirmación abiertos para no pisar lo que se edita.
  useAutoRefresh(onRefrescar, {
    intervalo: INTERVALOS_REFRESCO.catalogos,
    pausado: !onRefrescar || cargando || modalAbierto || confirmacion.isOpen,
  });

  const hayAcciones = Boolean(
    onEditar || onEliminar || onReactivar || onBorrar || accionesExtra.length > 0
  );

  // ---- Notificaciones ----
  const cerrarToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // tipo: 'exito' | 'error'. Entra, se queda ~3 s en total y sale con animación
  const mostrarToast = useCallback(
    (tipo, mensaje) => {
      const id = `${Date.now()}-${Math.random()}`;

      // Se agrega fuera de pantalla y en el siguiente cuadro pasa a visible (animación de entrada)
      setToasts((prev) => [...prev, { id, tipo, mensaje, visible: false }]);
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, visible: true } : t)))
        )
      );

      // Animación de salida y retiro del DOM
      setTimeout(
        () => setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, visible: false } : t))),
        DURACION_TOAST - DURACION_SALIDA
      );
      setTimeout(() => cerrarToast(id), DURACION_TOAST);
    },
    [cerrarToast]
  );

  // Columnas visibles: las definidas o las derivadas del primer registro, sin el id real
  const cols = useMemo(() => {
    const base = columnas
      ? columnas
      : datos.length === 0
        ? []
        : Object.keys(datos[0]).map((key) => ({
            key,
            label: etiquetaDesdeClave(key),
          }));
    return base.filter((col) => col.key !== 'id');
  }, [columnas, datos]);

  const ordenandoPorRecientes = orden.columna === ORDEN_RECIENTES;
  const columnaOrden = ordenandoPorRecientes
    ? null
    : cols.some((col) => col.key === orden.columna)
      ? orden.columna
      : cols[0]?.key;

  const totalColumnas = cols.length + (hayAcciones ? 1 : 0);

  // Filtro del buscador y, después, orden de la lista ya cargada
  const datosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = q
      ? datos.filter((fila) =>
          Object.entries(fila).some(
            ([clave, valor]) =>
              clave !== 'id' && !esVacio(valor) && String(valor).toLowerCase().includes(q)
          )
        )
      : datos;
    const factor = orden.direccion === 'desc' ? -1 : 1;
    const ordenandoPorEstado = columnaOrden === 'estado';
    return [...filtrados].sort((a, b) => {
      if (!ordenandoPorEstado) {
        const grupo = Number(estaInactiva(a)) - Number(estaInactiva(b));
        if (grupo !== 0) return grupo;
      }
      if (orden.columna === ORDEN_RECIENTES) return porId(a, b) * factor;
      const resultado = columnaOrden
        ? compararValores(a[columnaOrden], b[columnaOrden]) * factor
        : 0;
      return resultado !== 0 ? resultado : porId(a, b);
    });
  }, [datos, busqueda, orden, columnaOrden]);

  // Paginación
  const totalRegistros = datosFiltrados.length;
  const textoTabla = cargando
    ? 'Cargando...'
    : errorCarga
      ? errorCarga
      : busqueda.trim()
        ? 'No se encontraron resultados.'
        : 'Aún no hay registros.';
  const claseTextoTabla = !cargando && errorCarga ? 'text-red-600 dark:text-error' : 'text-slate-500 dark:text-on-surface-variant';
  // El ancho incluye el encabezado "Acciones" y evita que se comprima con una sola acción.
  const gruposAcciones =
    (onEditar ? 1 : 0) +
    (onEliminar || onReactivar ? 1 : 0) +
    (onBorrar ? 1 : 0) +
    accionesExtra.length;
  const anchoAccionesRem = hayAcciones
    ? Math.max(
        6,
        0.5 +
          accionesExtra.length * 1.875 +
          (onEditar ? 1.875 : 0) +
          (onEliminar || onReactivar ? 2.75 : 0) +
          (onBorrar ? 1.875 : 0) +
          0.5 * (gruposAcciones - 1) +
          1.25
      )
    : 0;
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / REGISTROS_POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const inicio = (paginaActual - 1) * REGISTROS_POR_PAGINA;
  const datosPagina = datosFiltrados.slice(inicio, inicio + REGISTROS_POR_PAGINA);

  const handleBusqueda = (e) => {
    setBusqueda(e.target.value);
    setPagina(1);
  };

  const ordenarPor = (key) => {
    setOrden((prev) => {
      const actual =
        prev.columna === ORDEN_RECIENTES
          ? ORDEN_RECIENTES
          : cols.some((col) => col.key === prev.columna)
            ? prev.columna
            : cols[0]?.key;
      return actual === key
        ? { columna: key, direccion: prev.direccion === 'asc' ? 'desc' : 'asc' }
        : { columna: key, direccion: 'asc' };
    });
    setPagina(1);
  };

  const elegirColumna = (key) => {
    setOrden((prev) => {
      if (prev.columna === key) return prev;
      return { columna: key, direccion: key === ORDEN_RECIENTES ? 'desc' : 'asc' };
    });
    setPagina(1);
  };

  const ordenarPorRecientes = () => {
    setOrden((prev) =>
      prev.columna === ORDEN_RECIENTES
        ? { columna: ORDEN_RECIENTES, direccion: prev.direccion === 'desc' ? 'asc' : 'desc' }
        : { columna: ORDEN_RECIENTES, direccion: 'desc' }
    );
    setPagina(1);
  };

  const alternarDireccion = () => {
    setOrden((prev) => ({
      ...prev,
      direccion: prev.direccion === 'asc' ? 'desc' : 'asc',
    }));
    setPagina(1);
  };

  // ---- Modal ----
  const abrirNuevo = () => {
    setModoEdicion(false);
    setModalAbierto(true);
  };

  const cerrarModal = () => {
    setModalAbierto(false);
    modal.onCerrar?.(); // la página limpia su formulario
  };

  // La página devuelve true si guardó bien: entonces se cierra el modal y se avisa.
  // Si devuelve false (o un texto con el motivo), se avisa del error y el modal sigue abierto.
  const handleGuardar = async () => {
    if (!modal.onGuardar) {
      cerrarModal(); // sin onGuardar, solo cierra
      return;
    }

    try {
      const resultado = await modal.onGuardar();

      if (resultado === true) {
        // Cierra y limpia el formulario en el mismo lote: el modal no pasa por "nuevo"
        setModalAbierto(false);
        modal.onCerrar?.();
        mostrarToast(
          'exito',
          modoEdicion ? 'Registro actualizado correctamente.' : 'Registro creado correctamente.'
        );
        return true;
      }

      mostrarToast(
        'error',
        typeof resultado === 'string' ? resultado : 'No se pudo guardar. Revisa los datos.'
      );
      return false;
    } catch (err) {
      mostrarToast('error', err?.message || 'No se pudo guardar el registro');
      return false;
    }
  };

  // ---- Acciones de fila ----
  const handleEditar = (fila) => {
    onEditar?.(fila.id); // la página carga los datos en el formulario
    setModoEdicion(true);
    setModalAbierto(true);
  };

  const pedirConfirmacion = (fila, accion) => {
    setConfirmacion({ isOpen: true, id: fila.id, accion });
  };

  const cerrarConfirmacion = () => setConfirmacion({ isOpen: false, id: null, accion: null });

  const procesarConfirmacion = async () => {
    const { id, accion } = confirmacion;
    const config = ACCIONES[accion];
    const ejecutar = { eliminar: onEliminar, reactivar: onReactivar, borrar: onBorrar }[accion];
    if (!config) return;

    try {
      const resultado = await ejecutar?.(id);
      if (resultado === false) {
        mostrarToast('error', config.textoError);
        return;
      }
      mostrarToast('exito', config.textoExito);
    } catch (err) {
      mostrarToast('error', err?.message || config.textoError);
    }
  };

  const botonIcono = 'catalogo-accion shrink-0 rounded-lg border border-slate-200 dark:border-outline-variant p-1.5 text-slate-600 dark:text-on-surface-variant transition-colors';
  const medidaAcciones =
    anchoAccionesRem > 0
      ? {
          width: `${anchoAccionesRem}rem`,
          minWidth: `${anchoAccionesRem}rem`,
          maxWidth: `${anchoAccionesRem}rem`,
        }
      : undefined;
  const configConfirmacion = ACCIONES[confirmacion.accion] ?? ACCIONES.eliminar;

  return (
    <div>
      <section className="flex min-h-screen flex-col gap-6 bg-slate-50/30 p-4 md:p-8 dark:bg-surface">
        {/* Encabezado */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <hgroup className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-on-surface">{titulo}</h1>
            <p className="text-sm text-slate-500 dark:text-on-surface-variant">{subtitulo}</p>
          </hgroup>

          {textoBotonNuevo && (
            <button
              type="button"
              onClick={abrirNuevo}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700"
            >
              <Plus size={18} strokeWidth={2.5} />
              {textoBotonNuevo}
            </button>
          )}
        </header>

        {/* Buscador y filtros */}
        <search className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 dark:border-outline-variant bg-white dark:bg-on-primary p-2.5 shadow-sm">
          <label className="relative min-w-0 flex-1 basis-48">
            <span className="sr-only">{placeholderBusqueda}</span>
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-outline"
              size={18}
            />
            <input
              type="search"
              value={busqueda}
              onChange={handleBusqueda}
              placeholder={placeholderBusqueda}
              className="catalogo-buscador-input w-full rounded-xl bg-slate-50 py-2.5 pl-10 pr-4 text-base leading-5 outline-none transition-colors hover:bg-transparent focus:ring-2 focus:ring-teal-500/20 dark:bg-surface-container dark:text-on-surface dark:placeholder:text-on-surface-variant dark:hover:bg-transparent"
            />
          </label>

          <button
            type="button"
            onClick={ordenarPorRecientes}
            aria-pressed={ordenandoPorRecientes}
            aria-label={
              ordenandoPorRecientes && orden.direccion === 'asc' ? 'Más antiguos' : 'Más recientes'
            }
            className={`hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm outline-none transition-all focus:ring-2 focus:ring-teal-500/20 @5xl:flex ${
              ordenandoPorRecientes
                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-400'
                : 'bg-slate-50 text-slate-700 hover:text-slate-800 dark:bg-surface-container dark:text-on-surface dark:hover:text-on-surface'
            }`}
          >
            {ordenandoPorRecientes && orden.direccion === 'asc' ? 'Más antiguos' : 'Más recientes'}
            {ordenandoPorRecientes &&
              (orden.direccion === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />)}
          </button>

          <div className="flex shrink-0 items-center gap-2 @5xl:hidden">
            <select
              aria-label="Ordenar por"
              value={ordenandoPorRecientes ? ORDEN_RECIENTES : (columnaOrden ?? '')}
              onChange={(e) => elegirColumna(e.target.value)}
              className="cursor-pointer rounded-xl bg-slate-50 dark:bg-surface-container px-3 py-2.5 text-base leading-5 text-slate-700 dark:text-on-surface outline-none transition-all focus:ring-2 focus:ring-teal-500/20"
            >
              {cols.map((col) => (
                <option key={col.key} value={col.key}>
                  {col.label}
                </option>
              ))}
              <option value={ORDEN_RECIENTES}>Más recientes</option>
            </select>
            <button
              type="button"
              onClick={alternarDireccion}
              aria-label={
                ordenandoPorRecientes
                  ? orden.direccion === 'desc'
                    ? 'Más recientes'
                    : 'Más antiguos'
                  : orden.direccion === 'asc'
                    ? 'Orden ascendente'
                    : 'Orden descendente'
              }
              className="cursor-pointer rounded-xl bg-slate-50 p-2.5 text-slate-500 outline-none transition-all hover:text-slate-700 focus:ring-2 focus:ring-teal-500/20 dark:bg-surface-container dark:text-on-surface-variant dark:hover:text-on-surface"
            >
              {orden.direccion === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
            </button>
          </div>
        </search>

        {/* Tabla */}
        <main className="flex flex-col gap-4">
          <figure className="m-0 overflow-hidden rounded-2xl border border-slate-200 dark:border-outline-variant bg-white dark:bg-on-primary shadow-sm">
            {/* Escritorio: tabla */}
            <section className="hidden overflow-x-hidden @5xl:block">
              <table className="w-full min-w-full table-fixed border-separate border-spacing-0 text-left text-sm text-slate-600 dark:text-on-surface-variant">
                <thead className="border-b border-slate-200 dark:border-outline-variant bg-slate-50 dark:bg-surface-container text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-on-surface-variant">
                  <tr>
                    {cols.map((col) => {
                      const activa = columnaOrden === col.key;
                      const siguiente =
                        activa && orden.direccion === 'asc' ? 'descendente' : 'ascendente';
                      return (
                        <th
                          key={col.key}
                          scope="col"
                          aria-sort={
                            !activa ? 'none' : orden.direccion === 'asc' ? 'ascending' : 'descending'
                          }
                          className="w-auto min-w-0 p-0"
                        >
                          <button
                            type="button"
                            onClick={() => ordenarPor(col.key)}
                            aria-label={`${etiquetaColumna(col.label)}, orden ${siguiente}`}
                            className="catalogo-encabezado-ordenable flex h-full w-full cursor-pointer items-center gap-1.5 px-5 py-3 text-left whitespace-normal uppercase transition-colors hover:bg-slate-100 dark:hover:bg-surface-container hover:text-slate-700 dark:text-on-surface dark:hover:text-on-surface"
                          >
                            <span className="min-w-0 break-words">{col.label}</span>
                            <FlechaOrden activa={activa} direccion={orden.direccion} />
                          </button>
                        </th>
                      );
                    })}
                    {totalRegistros >= 1 && (
                      <th
                        scope="col"
                        style={medidaAcciones}
                        className="sticky right-0 z-20 bg-slate-50 dark:bg-surface-container py-3 pl-2 pr-5 text-right whitespace-nowrap"
                      >
                        Acciones
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-outline-variant">
                  {cargando || errorCarga || totalRegistros === 0 ? (
                    <tr>
                      <td
                        colSpan={totalColumnas || 1}
                        className={`px-5 py-12 text-center ${claseTextoTabla}`}
                      >
                        {textoTabla}
                      </td>
                    </tr>
                  ) : (
                    datosPagina.map((fila, rowIndex) => (
                      <tr
                        key={fila.id ?? rowIndex}
                        className={
                          estaInactiva(fila)
                            ? 'catalogo-fila group bg-slate-50 dark:bg-surface-container transition-colors'
                            : 'catalogo-fila group transition-colors hover:bg-slate-50/50 dark:hover:bg-surface-container/50'
                        }
                      >
                        {cols.map((col) => (
                          <td
                            key={col.key}
                            className={`w-auto min-w-0 break-words px-5 py-3 align-top ${col.key === 'estado' ? 'uppercase' : ''} ${estaInactiva(fila) ? 'text-slate-400 dark:text-outline' : 'text-slate-700 dark:text-on-surface'}`}
                          >
                            {esVacio(fila[col.key]) ? (
                              <span className="text-slate-400 dark:text-outline">—</span>
                            ) : col.render ? (
                              col.render(fila[col.key], fila)
                            ) : (
                              fila[col.key]
                            )}
                          </td>
                        ))}
                        {hayAcciones && (
                          <td
                            style={medidaAcciones}
                            className={`catalogo-fila-acciones sticky right-0 z-10 py-3 pl-2 pr-5 align-top whitespace-nowrap ${
                              estaInactiva(fila)
                                ? 'bg-slate-50 dark:bg-surface-container'
                                : 'bg-white transition-colors group-hover:bg-slate-50/50 dark:bg-on-primary dark:group-hover:bg-surface-container/50'
                            }`}
                          >
                            <div className="flex w-full items-center justify-end gap-2">
                              {accionesExtra.map(({ icono: Icono, titulo: tituloAccion, onClick }) => (
                                <button
                                  key={tituloAccion}
                                  type="button"
                                  onClick={() => onClick(fila)}
                                  title={tituloAccion}
                                  aria-label={tituloAccion}
                                  className={`${botonIcono} cursor-pointer hover:border-slate-300 hover:text-slate-800 dark:text-on-surface dark:hover:text-on-surface dark:hover:border-outline-variant`}
                                >
                                  <Icono size={16} />
                                </button>
                              ))}
                              {onEditar && (
                                <button
                                  type="button"
                                  onClick={() => handleEditar(fila)}
                                  title="Editar"
                                  aria-label="Editar"
                                  className={`${botonIcono} cursor-pointer hover:border-slate-300 hover:text-slate-800 dark:text-on-surface dark:hover:text-on-surface dark:hover:border-outline-variant`}
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                              {(onEliminar || onReactivar) && (
                                <Interruptor
                                  activo={!estaInactiva(fila)}
                                  onClick={() =>
                                    pedirConfirmacion(
                                      fila,
                                      estaInactiva(fila) ? 'reactivar' : 'eliminar'
                                    )
                                  }
                                />
                              )}
                              {onBorrar && (
                                <button
                                  type="button"
                                  onClick={() => pedirConfirmacion(fila, 'borrar')}
                                  title="Eliminar permanentemente"
                                  aria-label="Eliminar permanentemente"
                                  className={`${botonIcono} catalogo-accion-danger cursor-pointer hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-error dark:hover:bg-error-container dark:hover:text-error`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>

            {/* Mobile: tarjetas */}
            <ul className="m-0 list-none divide-y divide-slate-100 dark:divide-outline-variant p-0 @5xl:hidden">
              {cargando || errorCarga || totalRegistros === 0 ? (
                <li className={`px-4 py-12 text-center text-sm ${claseTextoTabla}`}>
                  {textoTabla}
                </li>
              ) : (
                datosPagina.map((fila, rowIndex) => (
                  <li
                    key={fila.id ?? rowIndex}
                    className={estaInactiva(fila) ? 'bg-slate-50 dark:bg-surface-container px-4 py-4' : 'px-4 py-4'}
                  >
                    <dl className="m-0 grid gap-2">
                      {cols.map((col) => (
                        <div key={col.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 text-sm">
                          <dt
                            className={`text-xs font-semibold uppercase tracking-wider ${estaInactiva(fila) ? 'text-slate-400 dark:text-outline' : 'text-slate-500 dark:text-on-surface-variant'}`}
                          >
                            {col.label}
                          </dt>
                          <dd
                            className={`m-0 break-words ${col.key === 'estado' ? 'uppercase' : ''} ${estaInactiva(fila) ? 'text-slate-400 dark:text-outline' : 'text-slate-700 dark:text-on-surface'}`}
                          >
                            {esVacio(fila[col.key]) ? (
                              <span className="text-slate-400 dark:text-outline">—</span>
                            ) : col.render ? (
                              col.render(fila[col.key], fila)
                            ) : (
                              fila[col.key]
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    {hayAcciones && (
                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                        {accionesExtra.map(({ icono: Icono, titulo: tituloAccion, onClick }) => (
                          <button
                            key={tituloAccion}
                            type="button"
                            onClick={() => onClick(fila)}
                            className={`${botonIcono} flex cursor-pointer items-center gap-1.5 px-3 text-xs font-medium hover:border-slate-300 hover:text-slate-800 dark:text-on-surface dark:hover:text-on-surface dark:hover:border-outline-variant`}
                          >
                            <Icono size={14} />
                            {tituloAccion}
                          </button>
                        ))}
                        {onEditar && (
                          <button
                            type="button"
                            onClick={() => handleEditar(fila)}
                            className={`${botonIcono} flex cursor-pointer items-center gap-1.5 px-3 text-xs font-medium hover:border-slate-300 hover:text-slate-800 dark:text-on-surface dark:hover:text-on-surface dark:hover:border-outline-variant`}
                          >
                            <Pencil size={14} />
                            Editar
                          </button>
                        )}
                        {(onEliminar || onReactivar) && (
                          <Interruptor
                            activo={!estaInactiva(fila)}
                            onClick={() =>
                              pedirConfirmacion(fila, estaInactiva(fila) ? 'reactivar' : 'eliminar')
                            }
                          />
                        )}
                        {onBorrar && (
                          <button
                            type="button"
                            onClick={() => pedirConfirmacion(fila, 'borrar')}
                            aria-label="Eliminar permanentemente"
                            className={`${botonIcono} catalogo-accion-danger flex cursor-pointer items-center gap-1.5 px-3 text-xs font-medium hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-error dark:hover:bg-error-container dark:hover:text-error`}
                          >
                            <Trash2 size={14} />
                            Eliminar
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))
              )}
            </ul>

            {/* Paginación */}
            {!cargando && totalRegistros > 0 && (
              <nav
                aria-label="Paginación"
                className="flex items-center justify-end border-t border-slate-200 dark:border-outline-variant px-5 py-3"
              >
                <menu className="m-0 flex items-center gap-2 p-0">
                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual - 1)}
                    disabled={paginaActual === 1}
                    aria-label="Página anterior"
                    className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-outline-variant dark:text-on-surface-variant dark:hover:bg-surface-container"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <span className="text-xs font-medium text-slate-600 dark:text-on-surface-variant">
                    Página {paginaActual} de {totalPaginas}
                  </span>

                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual + 1)}
                    disabled={paginaActual === totalPaginas}
                    aria-label="Página siguiente"
                    className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-outline-variant dark:text-on-surface-variant dark:hover:bg-surface-container"
                  >
                    <ChevronRight size={16} />
                  </button>
                </menu>
              </nav>
            )}
          </figure>
        </main>
      </section>

      {/* Modal de alta / edición */}
      <ModalGenerico
        isOpen={modalAbierto}
        onClose={cerrarModal}
        iconoCabecera={modal.icono}
        titulo={modal.titulo}
        textoBotonGuardar={modal.textoGuardar}
        onGuardar={handleGuardar}
        guardando={modal.guardando}
      >
        {modal.contenido}
      </ModalGenerico>

      {/* Modal de confirmación (desactivar, reactivar o eliminar permanente) */}
      <ModalConfirmacion
        isOpen={confirmacion.isOpen}
        onClose={cerrarConfirmacion}
        onConfirm={procesarConfirmacion}
        titulo={configConfirmacion.titulo}
        mensaje={configConfirmacion.mensaje}
        textoConfirmar={configConfirmacion.textoConfirmar}
        esPeligro={configConfirmacion.esPeligro}
        palabraRequerida={configConfirmacion.palabraRequerida}
      />

      {/* Notificaciones */}
      <ToastContainer toasts={toasts} onCerrar={cerrarToast} />
    </div>
  );
}