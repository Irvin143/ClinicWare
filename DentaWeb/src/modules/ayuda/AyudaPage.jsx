import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  LifeBuoy,
  Mail,
  MessageCircle,
  Phone,
  Repeat,
  Search,
  SearchX,
  User,
  X,
} from 'lucide-react';

import { solicitudesCambioApi } from '../../services/api.js';
import { ToastContainer } from '../../components/Toast.jsx';

/* ---------- Constantes (cambia estos datos por los de tu clínica) ---------- */

const CONTACTO = {
  whatsapp: '526671234567', // formato internacional, sin + ni espacios
  telefono: '667 123 4567',
  correo: 'contacto@tuclinica.com',
  horario: 'Lunes a viernes de 9:00 a 18:00 · Sábados de 9:00 a 14:00',
};

const MOTIVOS = [
  { id: 'trato', etiqueta: 'No me siento cómodo con la atención' },
  { id: 'horario', etiqueta: 'Sus horarios no me convienen' },
  { id: 'especialidad', etiqueta: 'Necesito otra especialidad' },
  { id: 'preferencia', etiqueta: 'Prefiero que me atienda otro odontólogo' },
  { id: 'otro', etiqueta: 'Otro motivo' },
];

const PREGUNTAS = [
  {
    id: 'cambiar-odontologo',
    pregunta: '¿Cómo cambio de odontólogo?',
    respuesta:
      'Toca el botón "Cambiar de odontólogo", indica el motivo y envía tu solicitud. El equipo de la clínica la revisa y te confirma el cambio.',
  },
  {
    id: 'citas-pendientes',
    pregunta: 'Si cambio de odontólogo, ¿qué pasa con mis citas pendientes?',
    respuesta:
      'Al confirmar el cambio revisamos tus citas pendientes contigo. Se pueden mantener en el mismo horario si el nuevo odontólogo tiene lugar, o reprogramarse a otro.',
  },
  {
    id: 'agendar',
    pregunta: '¿Cómo agendo una cita?',
    respuesta:
      'Entra a "Mis citas" y toca "Agendar cita". Elige el servicio, el odontólogo, la fecha y la hora disponibles, y confirma.',
  },
  {
    id: 'reagendar-cancelar',
    pregunta: '¿Puedo reagendar o cancelar una cita?',
    respuesta:
      'Sí, mientras la cita esté pendiente. Las citas de urgencia no se pueden reagendar, pero sí cancelar. Si no ves las opciones, contáctanos y te ayudamos.',
  },
  {
    id: 'urgencia',
    pregunta: 'Tengo una urgencia, ¿qué hago?',
    respuesta:
      'Desde "Mis citas" entra a "Agendar cita" y elige la opción de urgencia. Si el dolor es muy fuerte o hay inflamación, llámanos directamente.',
  },
  {
    id: 'historial',
    pregunta: '¿Dónde veo mi historial de citas?',
    respuesta:
      'En "Mis citas" encuentras todas tus citas. Usa el filtro para ver las próximas, las pasadas o las canceladas.',
  },
];

const normalizar = (texto) =>
  String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/* ---------- Toasts (para ToastContainer) ---------- */
// Cada toast: { id, tipo: 'exito' | 'error', mensaje, visible }
function useToasts() {
  const [toasts, setToasts] = useState([]);
  const siguienteId = useRef(0);
  const temporizadores = useRef(new Set());

  const programar = useCallback((fn, ms) => {
    const t = setTimeout(() => {
      temporizadores.current.delete(t);
      fn();
    }, ms);
    temporizadores.current.add(t);
  }, []);

  useEffect(() => {
    const pendientes = temporizadores.current;
    return () => pendientes.forEach(clearTimeout);
  }, []);

  const cerrar = useCallback(
    (id) => {
      setToasts((actuales) => actuales.map((t) => (t.id === id ? { ...t, visible: false } : t)));
      programar(() => setToasts((actuales) => actuales.filter((t) => t.id !== id)), 300);
    },
    [programar],
  );

  const mostrar = useCallback(
    (tipo, mensaje, duracion = 5000) => {
      const id = ++siguienteId.current;
      setToasts((actuales) => [...actuales, { id, tipo, mensaje, visible: false }]);
      programar(() => setToasts((actuales) => actuales.map((t) => (t.id === id ? { ...t, visible: true } : t))), 20);
      programar(() => cerrar(id), duracion);
    },
    [programar, cerrar],
  );

  return { toasts, mostrar, cerrar };
}

/* ---------- Modal: cambiar de odontólogo ---------- */

function ModalCambiarOdontologo({ odontologoActual, cargandoOdontologo, onSolicitar, onError, onCerrar }) {
  const [motivos, setMotivos] = useState([]);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [acuseEnviado, setAcuseEnviado] = useState(false);
  const refCerrar = useRef(null);

  // Escape cierra, y se bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    function alTeclear(e) {
      if (e.key === 'Escape' && !enviando) onCerrar();
    }
    document.addEventListener('keydown', alTeclear);
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    refCerrar.current?.focus();
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = overflowPrevio;
    };
  }, [enviando, onCerrar]);

  const pideComentario = motivos.includes('otro');

  function alternarMotivo(id) {
    setMotivos((actuales) =>
      actuales.includes(id) ? actuales.filter((m) => m !== id) : [...actuales, id],
    );
  }

  async function enviar(e) {
    e.preventDefault();
    if (motivos.length === 0) {
      onError('Elige al menos un motivo.');
      return;
    }
    if (pideComentario && !comentario.trim()) {
      onError('Cuéntanos brevemente cuál es el otro motivo.');
      return;
    }
    setEnviando(true);
    try {
      const resultado = await onSolicitar({ motivos, comentario: comentario.trim() });
      setAcuseEnviado(Boolean(resultado?.acuseEnviado));
      setEnviado(true);
    } catch (err) {
      onError(err?.message || 'No se pudo enviar tu solicitud. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !enviando) onCerrar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-cambiar-odontologo"
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-outline-variant bg-surface shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div>
            <h2 id="titulo-cambiar-odontologo" className="text-lg font-bold text-on-surface">
              Cambiar de odontólogo
            </h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">
              Envía tu solicitud y el equipo de la clínica la revisará.
            </p>
          </div>
          <button
            ref={refCerrar}
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            aria-label="Cerrar"
            className="cursor-pointer rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {enviado ? (
          <div className="flex flex-col items-center gap-3 overflow-y-auto px-5 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-surface-container dark:text-teal-400">
              <CheckCircle2 size={24} aria-hidden="true" />
            </span>
            <p className="text-base font-semibold text-on-surface">Recibimos tu solicitud</p>
            <p className="max-w-sm text-sm text-on-surface-variant">
              El equipo de la clínica la revisará y te contactará para confirmar el cambio y
              revisar tus citas pendientes.
              {acuseEnviado && ' También te enviamos un correo de confirmación.'}
            </p>
            <button
              type="button"
              onClick={onCerrar}
              className="mt-2 cursor-pointer rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700"
            >
              Listo
            </button>
          </div>
        ) : (
          <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-on-surface">Tu odontólogo actual</p>
                <p className="mt-2 flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-4 py-3 text-sm text-on-surface">
                  <User size={16} className="shrink-0 text-outline" aria-hidden="true" />
                  {cargandoOdontologo ? 'Cargando…' : odontologoActual || 'No tienes un odontólogo asignado'}
                </p>
              </div>

              <fieldset className="m-0 border-0 p-0">
                <legend className="text-sm font-semibold text-on-surface">
                  ¿Por qué quieres cambiar?
                </legend>
                <p className="mt-0.5 text-xs text-on-surface-variant">Puedes elegir más de uno.</p>
                <div className="mt-2 space-y-2">
                  {MOTIVOS.map((m) => {
                    const marcado = motivos.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm text-on-surface transition-colors ${
                          marcado
                            ? 'border-teal-600 bg-teal-50 dark:bg-surface-container'
                            : 'border-outline-variant hover:bg-surface-container'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => alternarMotivo(m.id)}
                          className="h-4 w-4 shrink-0 cursor-pointer accent-teal-600"
                        />
                        {m.etiqueta}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <label className="block">
                <span className="text-sm font-semibold text-on-surface">
                  Comentarios {pideComentario ? '' : '(opcional)'}
                </span>
                <textarea
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Cuéntanos más para ayudarte mejor…"
                  className="mt-2 w-full resize-none rounded-xl border border-outline-variant bg-on-primary px-4 py-3 text-base leading-5 text-on-surface placeholder:text-outline outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </label>
            </div>

            <footer className="flex flex-wrap justify-end gap-3 border-t border-outline-variant px-5 py-4">
              <button
                type="button"
                onClick={onCerrar}
                disabled={enviando}
                className="cursor-pointer rounded-xl border border-outline-variant px-5 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando || cargandoOdontologo || !odontologoActual}
                className="cursor-pointer rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {enviando ? 'Enviando…' : 'Enviar solicitud'}
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}

/* ---------- Componentes de la página ---------- */

function TarjetaCambioOdontologo({ onAbrir }) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-600/30 bg-teal-50 p-5 shadow-sm dark:border-teal-400/30 dark:bg-surface-container md:p-6">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
          <Repeat size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-on-surface">¿Quieres cambiar de odontólogo?</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Indícanos el motivo y el equipo de la clínica atenderá tu solicitud.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onAbrir}
        className="flex cursor-pointer items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700"
      >
        <Repeat size={18} aria-hidden="true" />
        Cambiar de odontólogo
      </button>
    </article>
  );
}

function PreguntaFrecuente({ item, abierta, onAlternar }) {
  const idPanel = `faq-panel-${item.id}`;
  const idBoton = `faq-boton-${item.id}`;

  return (
    <li>
      <h3 className="m-0">
        <button
          type="button"
          id={idBoton}
          onClick={() => onAlternar(item.id)}
          aria-expanded={abierta}
          aria-controls={idPanel}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
        >
          <span className="min-w-0">{item.pregunta}</span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`shrink-0 text-on-surface-variant transition-transform ${abierta ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      <div
        id={idPanel}
        role="region"
        aria-labelledby={idBoton}
        hidden={!abierta}
        className="px-5 pb-4 text-sm text-on-surface-variant"
      >
        {item.respuesta}
      </div>
    </li>
  );
}

function TarjetaContacto({ icono: Icono, titulo, children }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container text-teal-700 dark:text-teal-400">
        <Icono size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-on-surface">{titulo}</p>
        <div className="mt-0.5 text-sm break-words text-on-surface-variant">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Página ---------- */
export default function AyudaPage() {
  const [odontologoActual, setOdontologoActual] = useState('');
  const [cargandoOdontologo, setCargandoOdontologo] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [abierta, setAbierta] = useState('cambiar-odontologo');
  const [modalAbierto, setModalAbierto] = useState(false);
  const { toasts, mostrar, cerrar: cerrarToast } = useToasts();

  useEffect(() => {
    const controlador = new AbortController();
    solicitudesCambioApi
      .odontologoActual({ signal: controlador.signal })
      .then((datos) => setOdontologoActual(datos?.odontologoActual ?? ''))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        mostrar('error', error.message || 'No se pudo cargar tu odontólogo actual.');
        setOdontologoActual('');
      })
      .finally(() => {
        if (!controlador.signal.aborted) setCargandoOdontologo(false);
      });
    return () => controlador.abort();
  }, [mostrar]);

  const preguntasFiltradas = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return PREGUNTAS;
    return PREGUNTAS.filter(
      (p) => normalizar(p.pregunta).includes(q) || normalizar(p.respuesta).includes(q),
    );
  }, [busqueda]);

  function alternar(id) {
    setAbierta((actual) => (actual === id ? null : id));
  }

  return (
    <section className="flex min-h-full flex-col gap-6 overflow-x-hidden bg-surface p-4 md:p-8">
      <header className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-teal-700 dark:text-teal-400">
          <LifeBuoy size={22} aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-on-surface">Ayuda</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Resuelve tus dudas o contáctanos directamente.
          </p>
        </div>
      </header>

      <TarjetaCambioOdontologo onAbrir={() => setModalAbierto(true)} />

      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-bold text-on-surface">Preguntas frecuentes</h2>

        <search className="flex items-center rounded-2xl border border-outline-variant bg-on-primary p-2.5 shadow-sm">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar en la ayuda</span>
            <Search
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-outline"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en la ayuda…"
              className="w-full rounded-xl bg-surface py-2.5 pr-4 pl-10 text-base leading-5 text-on-surface placeholder:text-outline outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </label>
        </search>

        <div className="overflow-hidden rounded-2xl border border-outline-variant bg-on-primary shadow-sm">
          {preguntasFiltradas.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-on-surface-variant">
                <SearchX size={22} aria-hidden="true" />
              </span>
              <p className="text-sm font-semibold text-on-surface">
                Ninguna pregunta coincide con la búsqueda.
              </p>
              <p className="text-sm text-on-surface-variant">
                Prueba con otras palabras o contáctanos.
              </p>
            </div>
          ) : (
            <ul className="m-0 list-none divide-y divide-outline-variant p-0">
              {preguntasFiltradas.map((p) => (
                <PreguntaFrecuente
                  key={p.id}
                  item={p}
                  abierta={abierta === p.id}
                  onAlternar={alternar}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-bold text-on-surface">¿Sigues con dudas?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <TarjetaContacto icono={MessageCircle} titulo="WhatsApp">
            <a
              href={`https://wa.me/${CONTACTO.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              Escríbenos
            </a>
          </TarjetaContacto>
          <TarjetaContacto icono={Phone} titulo="Teléfono">
            <a
              href={`tel:${CONTACTO.telefono.replace(/\s/g, '')}`}
              className="font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              {CONTACTO.telefono}
            </a>
          </TarjetaContacto>
          <TarjetaContacto icono={Mail} titulo="Correo">
            <a
              href={`mailto:${CONTACTO.correo}`}
              className="font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              {CONTACTO.correo}
            </a>
          </TarjetaContacto>
          <TarjetaContacto icono={Clock} titulo="Horario de atención">
            {CONTACTO.horario}
          </TarjetaContacto>
        </div>
      </div>

      {modalAbierto && (
        <ModalCambiarOdontologo
          odontologoActual={odontologoActual}
          cargandoOdontologo={cargandoOdontologo}
          onSolicitar={(datos) => solicitudesCambioApi.enviar(datos)}
          onError={(mensaje) => mostrar('error', mensaje)}
          onCerrar={() => setModalAbierto(false)}
        />
      )}

      <ToastContainer toasts={toasts} onCerrar={cerrarToast} />
    </section>
  );
}