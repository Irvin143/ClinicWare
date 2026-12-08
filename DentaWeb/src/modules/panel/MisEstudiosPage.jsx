import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileImage, FileText, FolderOpen, Loader2, RotateCcw, Trash2, Upload } from 'lucide-react';
import { ModalGenerico } from '../../components/ModalGenerico.jsx';
import ModalConfirmacion from '../../components/ModalConfirmacion.jsx';
import { ToastContainer } from '../../components/Toast.jsx';
import { AvisoCampo } from '../../components/avisosFormulario.jsx';
import { useToasts } from '../../hooks/useToasts.js';
import { misEstudiosApi } from '../../services/api.js';
import { abrirArchivoBase64, leerComoBase64 } from '../../utils/helpers.js';

const ZONA = 'America/Mazatlan'; // la misma que usa el backend para "no futura"
const TAMANO_MAX = 3 * 1024 * 1024; // igual que el backend
const MIME_POR_EXTENSION = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const TIPOS_PERMITIDOS = Object.values(MIME_POR_EXTENSION);

const FORM_INICIAL = { id_estudio: '', archivo: null, fecha_expedicion: '' };

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());

const FECHA_MIN = '1900-01-01'; // igual que el backend

// fecha_expedicion llega como 'AAAA-MM-DD': se muestra tal cual, sin pasar por Date
const fechaLegible = (valor) => (/^\d{4}-\d{2}-\d{2}/.test(valor ?? '') ? valor.slice(0, 10) : '—');

const tamanoLegible = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const iconoArchivo = (mime) => (mime === 'application/pdf' ? FileText : FileImage);

// Algunos navegadores dejan file.type vacío: entonces se deduce por la extensión
const mimeDeArchivo = (archivo) =>
  TIPOS_PERMITIDOS.includes(archivo.type)
    ? archivo.type
    : MIME_POR_EXTENSION[archivo.name.split('.').pop()?.toLowerCase()] ?? null;

function validarFormulario(form) {
  const errores = {};
  if (!form.id_estudio) errores.id_estudio = 'Selecciona el tipo de estudio.';
  if (!form.archivo) errores.archivo = 'Selecciona un archivo.';
  else if (!mimeDeArchivo(form.archivo)) errores.archivo = 'Solo se aceptan archivos PDF, PNG o JPG.';
  else if (form.archivo.size > TAMANO_MAX) {
    errores.archivo = `El archivo pesa ${tamanoLegible(form.archivo.size)}; el máximo es 3 MB.`;
  }
  if (!form.fecha_expedicion) errores.fecha_expedicion = 'Indica la fecha de expedición.';
  else if (form.fecha_expedicion < FECHA_MIN) {
    errores.fecha_expedicion = 'La fecha no puede ser anterior al 1 de enero de 1900.';
  } else if (form.fecha_expedicion > hoy()) errores.fecha_expedicion = 'La fecha no puede ser futura.';
  return errores;
}

const claseBotonAccion =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';

const claseCampo = (error) =>
  `w-full rounded-xl border bg-on-primary px-4 py-2.5 text-base leading-5 text-on-surface outline-none transition-colors focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 motion-reduce:transition-none ${
    error ? 'border-error' : 'border-outline-variant'
  }`;

function Acciones({ estudio, onVer, onEliminar, descargando }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => onVer(estudio)}
        disabled={descargando}
        aria-busy={descargando}
        aria-label={`Ver o descargar ${estudio.nombre_archivo}`}
        className={`${claseBotonAccion} text-primary hover:bg-primary/10`}
      >
        {descargando ? (
          <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Download size={16} aria-hidden="true" />
        )}{' '}
        Ver/Descargar
      </button>
      <button
        type="button"
        onClick={() => onEliminar(estudio)}
        aria-label={`Eliminar ${estudio.nombre_archivo}`}
        className={`${claseBotonAccion} text-error hover:bg-error-container/60`}
      >
        <Trash2 size={16} aria-hidden="true" /> Eliminar
      </button>
    </div>
  );
}

export default function MisEstudiosPage() {
  const [estudios, setEstudios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  const [tipos, setTipos] = useState([]);
  const [errorTipos, setErrorTipos] = useState(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [form, setForm] = useState(FORM_INICIAL);
  const [errores, setErrores] = useState({});
  const [subiendo, setSubiendo] = useState(false);
  const [descargandoId, setDescargandoId] = useState(null);
  const [porEliminar, setPorEliminar] = useState(null);
  const inputArchivoRef = useRef(null);
  const { toasts, exito, error: avisarError, cerrar } = useToasts();

  // Solo cambia estado dentro de los callbacks de la promesa (se puede llamar desde el efecto)
  const cargarEstudios = useCallback(
    () =>
      misEstudiosApi
        .listar()
        .then(
          (data) => {
            setEstudios(Array.isArray(data) ? data : []);
            setErrorCarga(null);
          },
          (err) => setErrorCarga(err.message || 'No se pudieron cargar tus estudios.')
        )
        .finally(() => setCargando(false)),
    []
  );

  useEffect(() => {
    cargarEstudios();
    misEstudiosApi
      .tipos()
      .then((data) => setTipos(Array.isArray(data) ? data : []))
      .catch((err) => setErrorTipos(err.message || 'No se pudieron cargar los tipos de estudio.'));
  }, [cargarEstudios]);

  const reintentar = () => {
    setCargando(true);
    cargarEstudios();
  };

  const abrirModal = () => {
    setForm(FORM_INICIAL);
    setErrores({});
    setModalAbierto(true);
  };

  const cerrarModal = () => {
    if (!subiendo) setModalAbierto(false);
  };

  const handleChange = (campo) => (e) => {
    const valor = campo === 'archivo' ? e.target.files?.[0] ?? null : e.target.value;
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => ({ ...prev, [campo]: validarFormulario({ ...form, [campo]: valor })[campo] }));
  };

  const handleSubir = async () => {
    const errs = validarFormulario(form);
    if (Object.keys(errs).length > 0) {
      setErrores(errs);
      return;
    }
    try {
      setSubiendo(true);
      await misEstudiosApi.subir({
        id_estudio: Number(form.id_estudio),
        nombre_archivo: form.archivo.name,
        mime: mimeDeArchivo(form.archivo),
        fecha_expedicion: form.fecha_expedicion,
        contenido_base64: await leerComoBase64(form.archivo),
      });
      setModalAbierto(false);
      exito('Estudio subido correctamente');
      await cargarEstudios();
    } catch (err) {
      avisarError(err.message || 'No se pudo subir el estudio.');
    } finally {
      setSubiendo(false);
    }
  };

  const handleVer = async (estudio) => {
    try {
      setDescargandoId(estudio.id);
      abrirArchivoBase64(await misEstudiosApi.descargar(estudio.id));
    } catch (err) {
      avisarError(err.message || 'No se pudo abrir el estudio.');
    } finally {
      setDescargandoId(null);
    }
  };

  // ModalConfirmacion se cierra solo después de llamar a onConfirm
  const confirmarEliminar = async () => {
    const { id } = porEliminar;
    try {
      await misEstudiosApi.eliminar(id);
      exito('Estudio eliminado correctamente');
      await cargarEstudios();
    } catch (err) {
      avisarError(err.message || 'No se pudo eliminar el estudio.');
    }
  };

  return (
    <section className="flex flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-4 @xl:flex-row @xl:items-end @xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Mis estudios</h1>
          <p className="text-sm text-on-surface-variant">
            Sube tus radiografías y análisis para que tu odontólogo pueda consultarlos.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModal}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          <Upload size={18} aria-hidden="true" /> Subir estudio
        </button>
      </header>

      <div className="overflow-hidden rounded-2xl border border-outline-variant bg-on-primary shadow-sm">
        {cargando ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" aria-busy="true">
            <Loader2 size={28} aria-hidden="true" className="animate-spin text-primary motion-reduce:animate-none" />
            <p className="text-sm text-on-surface-variant">Cargando tus estudios…</p>
          </div>
        ) : errorCarga ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" role="alert">
            <p className="font-medium text-on-surface">No se pudieron cargar tus estudios</p>
            <p className="max-w-sm text-sm text-error">{errorCarga}</p>
            <button
              type="button"
              onClick={reintentar}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant px-4 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none"
            >
              <RotateCcw size={16} aria-hidden="true" /> Reintentar
            </button>
          </div>
        ) : estudios.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <span className="rounded-full bg-surface-container p-4 text-on-surface-variant">
              <FolderOpen size={28} aria-hidden="true" />
            </span>
            <p className="font-medium text-on-surface">Aún no has subido estudios</p>
            <p className="max-w-sm text-sm text-on-surface-variant">Usa el botón «Subir estudio» para agregar el primero.</p>
          </div>
        ) : (
          <>
            {/* Escritorio: tabla */}
            <table className="hidden w-full text-left text-sm @3xl:table">
              <thead className="border-b border-outline-variant bg-surface-container text-xs uppercase tracking-wide text-on-surface-variant">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Archivo</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Fecha de expedición</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Tamaño</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {estudios.map((estudio) => {
                  const Icono = iconoArchivo(estudio.mime);
                  return (
                    <tr key={estudio.id} className="text-on-surface">
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-3 font-medium wrap-anywhere">
                          <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
                            <Icono size={18} aria-hidden="true" />
                          </span>
                          {estudio.nombre_archivo}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-on-surface-variant">{fechaLegible(estudio.fecha_expedicion)}</td>
                      <td className="px-5 py-3.5 tabular-nums text-on-surface-variant">{tamanoLegible(estudio.tamano)}</td>
                      <td className="px-5 py-3.5">
                        <Acciones
                          estudio={estudio}
                          onVer={handleVer}
                          onEliminar={setPorEliminar}
                          descargando={descargandoId === estudio.id}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Móvil: tarjetas */}
            <ul className="divide-y divide-outline-variant @3xl:hidden">
              {estudios.map((estudio) => {
                const Icono = iconoArchivo(estudio.mime);
                return (
                  <li key={estudio.id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
                        <Icono size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-on-surface">{estudio.nombre_archivo}</p>
                        <p className="text-xs text-on-surface-variant">
                          {fechaLegible(estudio.fecha_expedicion)} · {tamanoLegible(estudio.tamano)}
                        </p>
                      </div>
                    </div>
                    <Acciones
                          estudio={estudio}
                          onVer={handleVer}
                          onEliminar={setPorEliminar}
                          descargando={descargandoId === estudio.id}
                        />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <ModalGenerico
        isOpen={modalAbierto}
        onClose={cerrarModal}
        onGuardar={handleSubir}
        iconoCabecera={<Upload />}
        titulo="Subir estudio"
        textoBotonGuardar={subiendo ? 'Subiendo...' : 'Subir'}
        guardando={subiendo}
      >
        <div className="flex flex-col gap-5">
          <div data-campo="id_estudio">
            <label htmlFor="estudio-tipo" className="mb-1.5 block text-sm font-medium text-on-surface">
              Tipo de estudio <span className="text-error">*</span>
            </label>
            <select
              id="estudio-tipo"
              value={form.id_estudio}
              onChange={handleChange('id_estudio')}
              disabled={tipos.length === 0}
              className={`${claseCampo(errores.id_estudio)} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <option value="">{errorTipos ? 'No disponible' : tipos.length === 0 ? 'Cargando tipos…' : 'Selecciona un tipo'}</option>
              {tipos.map((tipo) => (
                <option key={tipo.id} value={tipo.id}>
                  {tipo.nombre}
                </option>
              ))}
            </select>
            <AvisoCampo mensaje={errores.id_estudio ?? errorTipos} />
          </div>

          <div data-campo="archivo">
            <label htmlFor="estudio-archivo" className="mb-1.5 block text-sm font-medium text-on-surface">
              Archivo <span className="text-error">*</span>
            </label>
            <button
              type="button"
              onClick={() => inputArchivoRef.current?.click()}
              className={`flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none ${
                errores.archivo ? 'border-error' : 'border-outline-variant'
              }`}
            >
              <Upload size={24} aria-hidden="true" className="text-primary" />
              <span className="text-sm font-medium text-on-surface">
                {form.archivo ? form.archivo.name : 'Selecciona un archivo'}
              </span>
              <span className="text-xs text-on-surface-variant">
                {form.archivo ? tamanoLegible(form.archivo.size) : 'PDF, PNG o JPG, máximo 3 MB'}
              </span>
            </button>
            <input
              ref={inputArchivoRef}
              id="estudio-archivo"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={handleChange('archivo')}
              className="sr-only"
              tabIndex={-1}
            />
            <AvisoCampo mensaje={errores.archivo} />
          </div>

          <div data-campo="fecha_expedicion">
            <label htmlFor="estudio-fecha" className="mb-1.5 block text-sm font-medium text-on-surface">
              Fecha de expedición <span className="text-error">*</span>
            </label>
            <input
              id="estudio-fecha"
              type="date"
              min={FECHA_MIN}
              max={hoy()}
              value={form.fecha_expedicion}
              onChange={handleChange('fecha_expedicion')}
              className={claseCampo(errores.fecha_expedicion)}
            />
            <AvisoCampo mensaje={errores.fecha_expedicion} />
          </div>
        </div>
      </ModalGenerico>

      <ModalConfirmacion
        isOpen={porEliminar != null}
        onClose={() => setPorEliminar(null)}
        onConfirm={confirmarEliminar}
        titulo="Eliminar estudio"
        mensaje={`¿Seguro que deseas eliminar «${porEliminar?.nombre_archivo ?? ''}»?`}
        textoConfirmar="Eliminar"
        esPeligro
      />

      <ToastContainer toasts={toasts} onCerrar={cerrar} />
    </section>
  );
}
