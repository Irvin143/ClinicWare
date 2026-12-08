import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Clock,
  Eye,
  FileImage,
  FileText,
  FilterX,
  FolderOpen,
  HeartPulse,
  History,
  Hospital,
  Loader2,
  NotebookPen,
  Pencil,
  Phone,
  RotateCcw,
  Stethoscope,
} from 'lucide-react';
import { ModalGenerico } from '../../components/ModalGenerico.jsx';
import { ToastContainer } from '../../components/Toast.jsx';
import { AvisoCampo, AvisoGeneral, scrollAlPrimerCampo } from '../../components/avisosFormulario.jsx';
import { useToasts } from '../../hooks/useToasts.js';
import { expedientesApi } from '../../services/api.js';
import { abrirArchivoBase64 } from '../../utils/helpers.js';
import { nombreOdontologoVisible } from '../../utils/odontologoUrgencia.js';

const LOCALE = 'es-MX';
const ZONA = 'America/Mazatlan';
const LARGO_MAX = 10000; // igual que el límite del backend

const FORM_DATOS_INICIAL = { antecedentes_medicos: '', alergias: '' };
const FORM_NOTA_INICIAL = { diagnostico: '', tratamiento: '', observaciones: '' };

/* ---------- Formato ---------- */

const ymd = (valor) => String(valor ?? '').slice(0, 10);

const capitalizar = (texto) => texto.charAt(0).toLocaleUpperCase(LOCALE) + texto.slice(1);

// Columnas DATE ('AAAA-MM-DD...'): se arman en local para que no cambie el día
const formatearDia = (valor, opciones) => {
  const [y, m, d] = ymd(valor).split('-').map(Number);
  if (!y || !m || !d) return '';
  return capitalizar(new Date(y, m - 1, d).toLocaleDateString(LOCALE, opciones));
};
const fechaLarga = (valor) =>
  formatearDia(valor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fechaCorta = (valor) => formatearDia(valor, { day: 'numeric', month: 'short', year: 'numeric' });

// Columnas timestamptz: se muestran en la zona de las sedes
const fechaRegistro = (valor) =>
  valor
    ? new Date(valor).toLocaleDateString(LOCALE, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: ZONA,
      })
    : '';

const horaCorta = (valor) => String(valor ?? '').slice(0, 5);
const rangoHora = (cita) => [horaCorta(cita.hora), horaCorta(cita.hora_fin)].filter(Boolean).join(' – ');

const nombreCompleto = (p) => [p?.nombre, p?.ape_pat, p?.ape_mat].filter(Boolean).join(' ');
const iniciales = (p) => `${p?.nombre?.[0] ?? ''}${p?.ape_pat?.[0] ?? ''}`.toLocaleUpperCase(LOCALE);
const numeroExpediente = (id) => String(id).padStart(5, '0');

const telefonoLegible = (telefono) => {
  const d = String(telefono ?? '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : telefono;
};

const tamanoLegible = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/* ---------- Validación ---------- */

const validarLargo = (form) => {
  const errores = {};
  for (const [campo, valor] of Object.entries(form)) {
    if (valor.length > LARGO_MAX) errores[campo] = `Máximo ${LARGO_MAX.toLocaleString(LOCALE)} caracteres`;
  }
  return errores;
};

const validarFormularioDatos = validarLargo;

const validarFormularioNota = (form) => {
  const errores = validarLargo(form);
  if (Object.values(form).every((v) => !v.trim())) {
    errores.diagnostico = 'Escribe al menos el diagnóstico, el tratamiento o las observaciones';
  }
  return errores;
};

// Estado y manejadores comunes de los dos formularios (datos generales y nota)
function useFormulario(validarFormulario) {
  const [form, setForm] = useState({});
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const reiniciar = useCallback((valores) => {
    setForm(valores);
    setErrores({});
    setErrorGeneral(null);
  }, []);

  const handleChange = (campo) => (e) => {
    const valor = e.target.value;
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => {
      if (!prev[campo]) return prev;
      const resto = { ...prev };
      delete resto[campo];
      return resto;
    });
  };

  // Al salir del campo solo se revisa el largo; "al menos uno" se valida al guardar
  const handleBlur = (campo) => () => {
    const mensaje = validarLargo({ [campo]: form[campo] ?? '' })[campo];
    if (mensaje) setErrores((prev) => ({ ...prev, [campo]: mensaje }));
  };

  // enviar(form) hace la petición; raizRef apunta al contenedor de los campos. Devuelve true si guardó
  const guardar = async (enviar, raizRef) => {
    const errs = validarFormulario(form);
    if (Object.keys(errs).length > 0) {
      setErrores(errs);
      setErrorGeneral(null);
      requestAnimationFrame(() => scrollAlPrimerCampo(raizRef.current, errs));
      return false;
    }
    try {
      setGuardando(true);
      setErrorGeneral(null);
      await enviar(form);
      return true;
    } catch (err) {
      setErrorGeneral(err.message || 'No se pudo guardar. Inténtalo de nuevo.');
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return { form, errores, errorGeneral, guardando, reiniciar, handleChange, handleBlur, guardar };
}

/* ---------- Piezas visuales ---------- */

const claseTarjeta = 'rounded-2xl border border-outline-variant bg-on-primary shadow-sm';
const claseInput =
  'w-full rounded-xl border bg-on-primary px-4 py-2.5 text-base leading-5 text-on-surface placeholder:text-outline outline-none transition-colors focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 motion-reduce:transition-none';
const claseBotonSecundario =
  'inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';

function TituloTarjeta({ icono: Icono, titulo, descripcion, children }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary">
          <Icono size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-on-surface">{titulo}</h2>
          {descripcion && <p className="text-sm text-on-surface-variant">{descripcion}</p>}
        </div>
      </div>
      {children}
    </header>
  );
}

function EstadoVacio({ icono: Icono, titulo, children }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="rounded-full bg-surface-container p-4 text-on-surface-variant">
        <Icono size={28} aria-hidden="true" />
      </span>
      <p className="font-medium text-on-surface">{titulo}</p>
      {children && <div className="max-w-sm text-sm text-on-surface-variant">{children}</div>}
    </div>
  );
}

function CampoTexto({ campo, etiqueta, placeholder, filas = 4, formulario }) {
  const { form, errores, handleChange, handleBlur } = formulario;
  const valor = form[campo] ?? '';
  const id = `campo-${campo}`;
  const error = errores[campo];
  return (
    <div data-campo={campo}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-on-surface">
          {etiqueta}
        </label>
        <span
          className={`text-xs tabular-nums ${valor.length > LARGO_MAX ? 'text-error' : 'text-on-surface-variant'}`}
        >
          {valor.length.toLocaleString(LOCALE)} / {LARGO_MAX.toLocaleString(LOCALE)}
        </span>
      </div>
      <textarea
        id={id}
        rows={filas}
        value={valor}
        placeholder={placeholder}
        onChange={handleChange(campo)}
        onBlur={handleBlur(campo)}
        aria-invalid={Boolean(error)}
        className={`${claseInput} resize-y ${error ? 'border-error' : 'border-outline-variant'}`}
      />
      <AvisoCampo mensaje={error} />
    </div>
  );
}

// Texto clínico de solo lectura; respeta los saltos de línea
function TextoClinico({ titulo, texto, vacio = 'Sin registrar' }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">{titulo}</h3>
      {texto ? (
        <p className="whitespace-pre-line text-sm leading-6 text-on-surface">{texto}</p>
      ) : (
        <p className="text-sm italic text-outline">{vacio}</p>
      )}
    </div>
  );
}

function DatoCita({ icono: Icono, etiqueta, valor }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-surface-container px-3 py-2.5">
      <Icono size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
      <div className="min-w-0">
        <p className="text-xs text-on-surface-variant">{etiqueta}</p>
        <p className="text-sm font-medium text-on-surface">{valor || '—'}</p>
      </div>
    </div>
  );
}

function BadgeNota({ cita }) {
  const [texto, clase] = cita.nota
    ? ['Con nota', 'bg-primary/10 text-primary']
    : cita.puede_editar_nota
      ? ['Nota pendiente', 'bg-tertiary/10 text-tertiary']
      : ['Sin nota', 'bg-surface-container text-on-surface-variant'];
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${clase}`}>{texto}</span>;
}

function Esqueleto() {
  const bloque = 'rounded-2xl bg-surface-container animate-pulse motion-reduce:animate-none';
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando expediente">
      <div className={`${bloque} h-28`} />
      <div className={`${bloque} h-40`} />
      <div className="grid gap-6 @5xl:grid-cols-3">
        <div className={`${bloque} h-80 @5xl:col-span-2`} />
        <div className={`${bloque} h-80`} />
      </div>
    </div>
  );
}

/* ---------- Página ---------- */

export default function ExpedientePage() {
  const [parametros] = useSearchParams();
  const idPaciente = Number(parametros.get('paciente'));
  const idValido = Number.isInteger(idPaciente) && idPaciente > 0;

  const [recargar, setRecargar] = useState(0);
  // Resultado de la última carga; "clave" dice a qué paciente/intento pertenece
  const [carga, setCarga] = useState({ clave: null, expediente: null, error: null });
  const clave = `${idPaciente}-${recargar}`;
  const cargando = idValido && carga.clave !== clave;
  const { expediente, error: errorCarga } = carga;
  const setExpediente = (cambio) => setCarga((prev) => ({ ...prev, expediente: cambio(prev.expediente) }));

  const [filtros, setFiltros] = useState({ desde: '', hasta: '', servicio: '' });
  const [modalDatos, setModalDatos] = useState(false);
  const [idCitaAbierta, setIdCitaAbierta] = useState(null);
  const [descargandoId, setDescargandoId] = useState(null);

  const { toasts, exito, error: avisarError, cerrar } = useToasts();
  const formDatos = useFormulario(validarFormularioDatos);
  const formNota = useFormulario(validarFormularioNota);
  const raizDatosRef = useRef(null);
  const raizNotaRef = useRef(null);

  useEffect(() => {
    if (!idValido) return undefined;
    let vigente = true; // descarta la respuesta si cambió el paciente mientras cargaba
    expedientesApi
      .obtener(idPaciente)
      .then((data) => vigente && setCarga({ clave, expediente: data, error: null }))
      .catch(
        (err) =>
          vigente &&
          setCarga({ clave, expediente: null, error: err.message || 'No se pudo cargar el expediente.' })
      );
    return () => {
      vigente = false;
    };
  }, [idPaciente, idValido, clave]);

  const citas = useMemo(
    () =>
      (expediente?.citas ?? []).map((c) => ({
        ...c,
        odontologo: nombreOdontologoVisible(c.id_odontologo, c.odontologo),
      })),
    [expediente]
  );

  // El select de servicio solo ofrece los servicios que aparecen en el historial
  const servicios = useMemo(() => {
    const unicos = new Map(citas.map((c) => [String(c.id_servicio), c.servicio]));
    return [...unicos].sort((a, b) => String(a[1]).localeCompare(String(b[1]), LOCALE));
  }, [citas]);

  const citasFiltradas = useMemo(
    () =>
      citas.filter(
        (c) =>
          (!filtros.desde || ymd(c.fecha) >= filtros.desde) &&
          (!filtros.hasta || ymd(c.fecha) <= filtros.hasta) &&
          (!filtros.servicio || String(c.id_servicio) === filtros.servicio)
      ),
    [citas, filtros]
  );

  const hayFiltros = Boolean(filtros.desde || filtros.hasta || filtros.servicio);
  const cambiarFiltro = (campo) => (e) => setFiltros((prev) => ({ ...prev, [campo]: e.target.value }));
  const limpiarFiltros = () => setFiltros({ desde: '', hasta: '', servicio: '' });

  const citaAbierta = citas.find((c) => c.id_cita === idCitaAbierta) ?? null;
  const puedeEditarDatos = Boolean(expediente?.puede_editar && expediente?.id_expediente != null);

  /* ----- Antecedentes y alergias ----- */

  const abrirDatos = () => {
    formDatos.reiniciar({
      antecedentes_medicos: expediente.antecedentes_medicos ?? '',
      alergias: expediente.alergias ?? '',
    });
    setModalDatos(true);
  };

  const cerrarDatos = () => {
    if (formDatos.guardando) return;
    setModalDatos(false);
    formDatos.reiniciar(FORM_DATOS_INICIAL);
  };

  const guardarDatos = async () => {
    const ok = await formDatos.guardar(async (form) => {
      const r = await expedientesApi.actualizar(idPaciente, form);
      setExpediente((prev) => ({ ...prev, antecedentes_medicos: r.antecedentes_medicos, alergias: r.alergias }));
    }, raizDatosRef);
    if (ok) {
      setModalDatos(false);
      exito('Antecedentes y alergias actualizados.');
    }
  };

  /* ----- Nota clínica ----- */

  const abrirCita = (cita) => {
    formNota.reiniciar({
      diagnostico: cita.nota?.diagnostico ?? '',
      tratamiento: cita.nota?.tratamiento ?? '',
      observaciones: cita.nota?.observaciones ?? '',
    });
    setIdCitaAbierta(cita.id_cita);
  };

  const cerrarCita = () => {
    if (formNota.guardando) return;
    setIdCitaAbierta(null);
    formNota.reiniciar(FORM_NOTA_INICIAL);
  };

  const guardarNota = async () => {
    const idCita = citaAbierta.id_cita;
    const ok = await formNota.guardar(async (form) => {
      const nota = await expedientesApi.guardarNota(idCita, form);
      setExpediente((prev) => ({
        ...prev,
        citas: prev.citas.map((c) => (c.id_cita === idCita ? { ...c, nota } : c)),
      }));
    }, raizNotaRef);
    if (ok) {
      setIdCitaAbierta(null);
      exito('Nota clínica guardada.');
    }
  };

  /* ----- Estudios ----- */

  const verEstudio = async (id) => {
    try {
      setDescargandoId(id);
      abrirArchivoBase64(await expedientesApi.descargarEstudio(id));
    } catch (err) {
      avisarError(err.message || 'No se pudo abrir el estudio.');
    } finally {
      setDescargandoId(null);
    }
  };

  /* ----- Render ----- */

  const volver = (
    <Link
      to="/pacientes"
      className="inline-flex w-fit items-center gap-1.5 rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
    >
      <ArrowLeft size={16} aria-hidden="true" /> Volver a pacientes
    </Link>
  );

  let contenido;
  if (!idValido) {
    contenido = (
      <section className={claseTarjeta}>
        <EstadoVacio icono={ClipboardList} titulo="No se indicó ningún paciente">
          Abre el expediente desde el catálogo de Pacientes con el botón «Ver expediente».
        </EstadoVacio>
      </section>
    );
  } else if (cargando) {
    contenido = <Esqueleto />;
  } else if (errorCarga) {
    contenido = (
      <section className={claseTarjeta}>
        <EstadoVacio icono={AlertTriangle} titulo="No se pudo abrir el expediente">
          <p>{errorCarga}</p>
          <button type="button" onClick={() => setRecargar((n) => n + 1)} className={`${claseBotonSecundario} mt-4`}>
            <RotateCcw size={16} aria-hidden="true" /> Reintentar
          </button>
        </EstadoVacio>
      </section>
    );
  } else if (expediente) {
    const { paciente } = expediente;
    contenido = (
      <>
        {/* Cabecera del paciente */}
        <section className={`${claseTarjeta} flex flex-col gap-4 p-5 @2xl:flex-row @2xl:items-center @2xl:justify-between`}>
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden="true"
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary"
            >
              {iniciales(paciente)}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Paciente</p>
              <p className="text-xl font-bold wrap-break-word text-on-surface">{nombreCompleto(paciente)}</p>
              {paciente.telefono && (
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-on-surface-variant">
                  <Phone size={14} aria-hidden="true" /> {telefonoLegible(paciente.telefono)}
                </p>
              )}
            </div>
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-3 @2xl:flex @2xl:gap-6">
            <div className="rounded-xl bg-surface-container px-4 py-2.5">
              <dt className="text-xs text-on-surface-variant">N.º de expediente</dt>
              <dd className="text-lg font-bold tabular-nums text-on-surface">
                {expediente.id_expediente != null ? numeroExpediente(expediente.id_expediente) : '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-container px-4 py-2.5">
              <dt className="text-xs text-on-surface-variant">Fecha de apertura</dt>
              <dd className="text-sm font-semibold text-on-surface @2xl:mt-1">
                {fechaRegistro(expediente.fecha_apertura) || '—'}
              </dd>
            </div>
          </dl>
        </section>

        {expediente.id_expediente == null && (
          <AvisoGeneral mensaje="Este paciente no tiene un expediente activo; los datos generales no se pueden editar." />
        )}

        {/* Antecedentes y alergias */}
        <section className={claseTarjeta}>
          <TituloTarjeta
            icono={HeartPulse}
            titulo="Datos generales"
            descripcion="Antecedentes médicos y alergias del paciente."
          >
            {puedeEditarDatos && (
              <button type="button" onClick={abrirDatos} className={claseBotonSecundario}>
                <Pencil size={16} aria-hidden="true" /> Editar
              </button>
            )}
          </TituloTarjeta>
          <div className="grid gap-4 p-5 @2xl:grid-cols-2">
            <div className="rounded-xl border border-outline-variant p-4">
              <TextoClinico titulo="Antecedentes médicos" texto={expediente.antecedentes_medicos} />
            </div>
            <div
              className={`rounded-xl border p-4 ${
                expediente.alergias ? 'border-error/40 bg-error-container/40' : 'border-outline-variant'
              }`}
            >
              {expediente.alergias && (
                <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-error">
                  <AlertTriangle size={14} aria-hidden="true" /> Revisar antes de tratar
                </p>
              )}
              <TextoClinico titulo="Alergias" texto={expediente.alergias} vacio="Sin alergias registradas" />
            </div>
          </div>
        </section>

        <div className="grid items-start gap-6 @5xl:grid-cols-3">
          {/* Historial clínico */}
          <section className={`${claseTarjeta} @container @5xl:col-span-2`}>
            <TituloTarjeta
              icono={History}
              titulo="Historial clínico"
              descripcion={
                citas.length === 0
                  ? 'Consultas atendidas, de la más reciente a la más antigua.'
                  : `${citasFiltradas.length} de ${citas.length} ${citas.length === 1 ? 'consulta atendida' : 'consultas atendidas'}`
              }
            />

            {citas.length === 0 ? (
              <EstadoVacio icono={ClipboardList} titulo="Este paciente aún no tiene historial clínico">
                Las consultas aparecerán aquí cuando se marquen como atendidas.
              </EstadoVacio>
            ) : (
              <>
                <search className="grid gap-3 border-b border-outline-variant px-5 py-4 @xl:grid-cols-[1fr_1fr_1.4fr_auto] @xl:items-end">
                  <div>
                    <label htmlFor="filtro-desde" className="mb-1 block text-xs font-medium text-on-surface-variant">
                      Desde
                    </label>
                    <input
                      id="filtro-desde"
                      type="date"
                      value={filtros.desde}
                      max={filtros.hasta || undefined}
                      onChange={cambiarFiltro('desde')}
                      className={`${claseInput} border-outline-variant py-2 text-sm`}
                    />
                  </div>
                  <div>
                    <label htmlFor="filtro-hasta" className="mb-1 block text-xs font-medium text-on-surface-variant">
                      Hasta
                    </label>
                    <input
                      id="filtro-hasta"
                      type="date"
                      value={filtros.hasta}
                      min={filtros.desde || undefined}
                      onChange={cambiarFiltro('hasta')}
                      className={`${claseInput} border-outline-variant py-2 text-sm`}
                    />
                  </div>
                  <div>
                    <label htmlFor="filtro-servicio" className="mb-1 block text-xs font-medium text-on-surface-variant">
                      Servicio
                    </label>
                    <select
                      id="filtro-servicio"
                      value={filtros.servicio}
                      onChange={cambiarFiltro('servicio')}
                      className={`${claseInput} border-outline-variant py-2 text-sm`}
                    >
                      <option value="">Todos los servicios</option>
                      {servicios.map(([id, nombre]) => (
                        <option key={id} value={id}>
                          {nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={limpiarFiltros}
                    disabled={!hayFiltros}
                    className={`${claseBotonSecundario} justify-center`}
                  >
                    <FilterX size={16} aria-hidden="true" /> Limpiar
                  </button>
                </search>

                {citasFiltradas.length === 0 ? (
                  <EstadoVacio icono={FilterX} titulo="Ninguna consulta coincide con los filtros">
                    Prueba con otro rango de fechas o con otro servicio.
                  </EstadoVacio>
                ) : (
                  <ol className="flex flex-col gap-4 p-5">
                    {citasFiltradas.map((cita, i) => (
                      <li key={cita.id_cita} className="relative pl-7">
                        {i < citasFiltradas.length - 1 && (
                          <span aria-hidden="true" className="absolute -bottom-4 left-[7px] top-6 w-px bg-outline-variant" />
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-5 size-[15px] rounded-full border-[3px] border-primary bg-on-primary"
                        />
                        <button
                          type="button"
                          onClick={() => abrirCita(cita)}
                          className="w-full cursor-pointer rounded-xl border border-outline-variant bg-on-primary p-4 text-left transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-reduce:transition-none"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface">{fechaLarga(cita.fecha)}</p>
                              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                                <Clock size={12} aria-hidden="true" /> {rangoHora(cita)}
                              </p>
                            </div>
                            <BadgeNota cita={cita} />
                          </div>
                          <p className="mt-2 font-medium text-on-surface">{cita.servicio}</p>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                            <span className="inline-flex items-center gap-1.5">
                              <Stethoscope size={12} aria-hidden="true" /> {cita.odontologo || 'Sin odontólogo'}
                            </span>
                            {cita.clinica && (
                              <span className="inline-flex items-center gap-1.5">
                                <Hospital size={12} aria-hidden="true" /> {cita.clinica}
                              </span>
                            )}
                          </div>
                          {cita.nota?.diagnostico && (
                            <p className="mt-3 line-clamp-2 rounded-lg bg-surface-container px-3 py-2 text-sm text-on-surface-variant">
                              <span className="font-medium text-on-surface">Diagnóstico: </span>
                              {cita.nota.diagnostico}
                            </p>
                          )}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>

          {/* Estudios */}
          <section className={claseTarjeta}>
            <TituloTarjeta
              icono={FolderOpen}
              titulo="Estudios"
              descripcion="Radiografías y análisis que subió el paciente."
            />
            {expediente.estudios.length === 0 ? (
              <EstadoVacio icono={FolderOpen} titulo="Sin estudios todavía">
                Cuando el paciente suba radiografías o análisis desde su cuenta, aparecerán aquí.
              </EstadoVacio>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {expediente.estudios.map((e) => {
                  const Icono = e.mime === 'application/pdf' ? FileText : FileImage;
                  const descargando = descargandoId === e.id;
                  return (
                    <li key={e.id} className="flex items-center gap-3 px-5 py-3.5">
                      <span className="rounded-lg bg-surface-container p-2 text-primary">
                        <Icono size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-on-surface">{e.estudio}</p>
                        <p className="truncate text-xs text-on-surface-variant" title={e.nombre_archivo}>
                          {ymd(e.fecha_expedicion)} · {tamanoLegible(e.tamano)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => verEstudio(e.id)}
                        disabled={descargandoId != null}
                        aria-label={`Ver ${e.estudio} (${e.nombre_archivo})`}
                        className={claseBotonSecundario}
                      >
                        {descargando ? (
                          <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                        ) : (
                          <Eye size={16} aria-hidden="true" />
                        )}
                        Ver
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </>
    );
  }

  return (
    <section className="flex flex-col gap-6 p-4 md:p-8">
      <div className="flex flex-col gap-2">
        {volver}
        <h1 className="text-2xl font-bold text-on-surface">Expediente clínico</h1>
        <p className="text-sm text-on-surface-variant">
          Historial de consultas, notas clínicas y estudios del paciente.
        </p>
      </div>

      {contenido}

      {/* Editar antecedentes y alergias */}
      <ModalGenerico
        isOpen={modalDatos}
        onClose={cerrarDatos}
        onGuardar={guardarDatos}
        iconoCabecera={<HeartPulse />}
        titulo="Datos generales"
        textoBotonGuardar={formDatos.guardando ? 'Guardando...' : 'Guardar cambios'}
        guardando={formDatos.guardando}
      >
        <AvisoGeneral mensaje={formDatos.errorGeneral} />
        <div ref={raizDatosRef} className="flex flex-col gap-5">
          <CampoTexto
            campo="antecedentes_medicos"
            etiqueta="Antecedentes médicos"
            placeholder="Ej. Hipertensión controlada, cirugía de apéndice en 2019..."
            formulario={formDatos}
            filas={5}
          />
          <CampoTexto
            campo="alergias"
            etiqueta="Alergias"
            placeholder="Ej. Penicilina, látex..."
            formulario={formDatos}
            filas={3}
          />
          <p className="text-xs text-on-surface-variant">Deja un campo vacío para borrarlo.</p>
        </div>
      </ModalGenerico>

      {/* Detalle de la consulta (y nota, si es el odontólogo de la cita) */}
      <ModalGenerico
        isOpen={citaAbierta != null}
        onClose={cerrarCita}
        onGuardar={citaAbierta?.puede_editar_nota ? guardarNota : undefined}
        iconoCabecera={citaAbierta?.puede_editar_nota ? <NotebookPen /> : <ClipboardList />}
        titulo={citaAbierta?.puede_editar_nota ? 'Nota de la consulta' : 'Detalle de la consulta'}
        badgeCabecera={citaAbierta ? fechaCorta(citaAbierta.fecha) : undefined}
        textoBotonGuardar={
          citaAbierta?.puede_editar_nota ? (formNota.guardando ? 'Guardando...' : 'Guardar nota') : 'Cerrar'
        }
        guardando={formNota.guardando}
      >
        {citaAbierta && (
          <div className="flex flex-col gap-5">
            <div className="grid gap-2 sm:grid-cols-2">
              <DatoCita icono={CalendarDays} etiqueta="Fecha" valor={fechaLarga(citaAbierta.fecha)} />
              <DatoCita icono={Clock} etiqueta="Horario" valor={rangoHora(citaAbierta)} />
              <DatoCita icono={ClipboardList} etiqueta="Servicio" valor={citaAbierta.servicio} />
              <DatoCita icono={Stethoscope} etiqueta="Odontólogo" valor={citaAbierta.odontologo} />
              <div className="sm:col-span-2">
                <DatoCita icono={Hospital} etiqueta="Clínica" valor={citaAbierta.clinica} />
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-outline-variant pt-5">
              <div>
                <h3 className="font-semibold text-on-surface">Nota clínica</h3>
                {citaAbierta.nota && (
                  <p className="text-xs text-on-surface-variant">
                    Registrada el {fechaRegistro(citaAbierta.nota.fecha_registro)}
                    {citaAbierta.nota.fecha_actualizacion &&
                      ` · actualizada el ${fechaRegistro(citaAbierta.nota.fecha_actualizacion)}`}
                  </p>
                )}
              </div>

              {citaAbierta.puede_editar_nota ? (
                <>
                  <AvisoGeneral mensaje={formNota.errorGeneral} />
                  <div ref={raizNotaRef} className="flex flex-col gap-5">
                    <CampoTexto
                      campo="diagnostico"
                      etiqueta="Diagnóstico"
                      placeholder="Ej. Caries oclusal en pieza 36."
                      formulario={formNota}
                      filas={3}
                    />
                    <CampoTexto
                      campo="tratamiento"
                      etiqueta="Tratamiento realizado"
                      placeholder="Ej. Resina compuesta, anestesia local."
                      formulario={formNota}
                      filas={3}
                    />
                    <CampoTexto
                      campo="observaciones"
                      etiqueta="Observaciones"
                      placeholder="Ej. Revisión en 6 meses."
                      formulario={formNota}
                      filas={3}
                    />
                  </div>
                </>
              ) : citaAbierta.nota ? (
                <div className="flex flex-col gap-4">
                  <TextoClinico titulo="Diagnóstico" texto={citaAbierta.nota.diagnostico} />
                  <TextoClinico titulo="Tratamiento realizado" texto={citaAbierta.nota.tratamiento} />
                  <TextoClinico titulo="Observaciones" texto={citaAbierta.nota.observaciones} />
                </div>
              ) : (
                <p className="rounded-xl bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
                  No se registró una nota clínica para esta consulta.
                </p>
              )}
            </div>
          </div>
        )}
      </ModalGenerico>

      <ToastContainer toasts={toasts} onCerrar={cerrar} />
    </section>
  );
}
