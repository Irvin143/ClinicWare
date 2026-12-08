import { getAuth } from "../config/permisos.js";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3001"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, { status, data } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function obtenerToken() {
  return getAuth()?.token ?? null;
}

export async function apiRequest(endpoint, options = {}) {
  const {
    body,
    query,
    headers = {},
    ...requestOptions
  } = options;

  const url = new URL(`${API_URL}${endpoint}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const requestBody = body === undefined
    ? undefined
    : typeof body === "string"
      ? body
      : JSON.stringify(body);

  const token = obtenerToken();

  let response;
  try {
    response = await fetch(url, {
      ...requestOptions,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: requestBody,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new ApiError(
        "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo."
      );
    }
    throw err;
  }

  const responseText = await response.text();
  let data = null;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }

  if (!response.ok) {
    const message = typeof data === "object" && data?.error
      ? data.error
      : typeof data === "object" && data?.message
        ? data.message
        : response.statusText || "Error en la solicitud";

    throw new ApiError(message, {
      status: response.status,
      data,
    });
  }

  return data;
}

export const authApi = {
  login(payload) {
    return apiRequest("/api/login/login", {
      method: "POST",
      body: payload,
    });
  },

  register(payload) {
    return apiRequest("/api/login/registrar", {
      method: "POST",
      body: payload,
    });
  },

  cambiarPassword(payload) {
    return apiRequest("/api/login/cambiar-contrasena", {
      method: "POST",
      body: payload,
    });
  },
};

export const clinicasApi = {
  listar(signal) {
    return apiRequest("/api/clinicas", { method: "GET", signal });
  },
  listarSedes(id) {
    return apiRequest(`/api/clinicas/por-servicio/${id}`, { method: "GET" });
  },

  crear(payload) {
    return apiRequest("/api/clinicas", { method: "POST", body: payload });
  },

  actualizar(id, payload) {
    return apiRequest(`/api/clinicas/${id}`, { method: "PUT", body: payload });
  },

  eliminar(id) {
    return apiRequest(`/api/clinicas/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/clinicas/${id}/reactivar`, { method: "PATCH" });
  },
};

export const usuariosApi = {
  listar(signal) {
    return apiRequest("/api/usuarios", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/usuarios", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/usuarios/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/usuarios/${id}`, { method: "DELETE" });
  },
  reactivar(id) {
    return apiRequest(`/api/usuarios/${id}/reactivar`, { method: "PATCH" });
  },
};

export const pacientesApi = {
  listar(signal) {
    return apiRequest("/api/pacientes", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/pacientes", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/pacientes/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/pacientes/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/pacientes/${id}/reactivar`, { method: "PUT" });
  },
  borrar(id) {
    return apiRequest(`/api/pacientes/${id}/forzar`, { method: "DELETE" });
  }
};

export const odontologosApi = {
  listar(signal) {
    return apiRequest("/api/odontologos", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/odontologos", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/odontologos/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/odontologos/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/odontologos/${id}/reactivar`, { method: "PATCH" });
  },

  // Especialidades disponibles para asignar
  catalogoPerfil() {
    return apiRequest("/api/odontologos/perfil/catalogo", { method: "GET" });
  },
  // { ids_especialidades: [...], horarios: [...] } de un odontólogo
  obtenerPerfil(id) {
    return apiRequest(`/api/odontologos/${id}/perfil`, { method: "GET" });
  },
  // payload: { ids_especialidades: [...], horarios: [...] }
  guardarPerfil(id, payload) {
    return apiRequest(`/api/odontologos/${id}/perfil`, { method: "PUT", body: payload });
  },
};

export const especialidadesApi = {
  listar(signal) {
    return apiRequest("/api/especialidades", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/especialidades", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/especialidades/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/especialidades/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/especialidades/${id}/reactivar`, { method: "PUT" });
  },
};

export const consultoriosApi = {
  listar(signal) {
    return apiRequest("/api/consultorios", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/consultorios", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/consultorios/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/consultorios/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/consultorios/${id}/reactivar`, { method: "PATCH" });
  },
};

export const estudiosApi = {
  listar(signal) {
    return apiRequest("/api/estudios", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/estudios", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/estudios/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/estudios/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/estudios/${id}/reactivar`, { method: "PUT" });
  },
};

export const rolesApi = {
  listar(signal) {
    return apiRequest("/api/roles", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/roles", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/roles/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/roles/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/roles/${id}/reactivar`, { method: "PATCH" });
  },
};

export const paquetesApi = {
  listar(signal) {
    return apiRequest("/api/paquetes-roles", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/paquetes-roles", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/paquetes-roles/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/paquetes-roles/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/paquetes-roles/${id}/reactivar`, { method: "PATCH" });
  },
};

export const serviciosApi = {
  listar(signal) {
    return apiRequest("/api/servicios", { method: "GET", signal });
  },
  listarCatalogo() {
    return apiRequest("/api/servicios/catalogo", { method: "GET" });
  },

  crear(payload) {
    return apiRequest("/api/servicios", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/servicios/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/servicios/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/servicios/${id}/reactivar`, { method: "PATCH" });
  },
};

export const tiposCitaApi = {
  listar(signal) {
    return apiRequest("/api/tipos-cita", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/tipos-cita", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/tipos-cita/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/tipos-cita/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/tipos-cita/${id}/reactivar`, { method: "PATCH" });
  },
};

export const tiposUsuarioApi = {
  listar(signal) {
    return apiRequest("/api/tipos-usuario", { method: "GET", signal });
  },
  crear(payload) {
    return apiRequest("/api/tipos-usuario", { method: "POST", body: payload });
  },
  actualizar(id, payload) {
    return apiRequest(`/api/tipos-usuario/${id}`, { method: "PUT", body: payload });
  },
  eliminar(id) {
    return apiRequest(`/api/tipos-usuario/${id}`, { method: "DELETE" });
  },

  reactivar(id) {
    return apiRequest(`/api/tipos-usuario/${id}/reactivar`, { method: "PATCH" });
  },
};

export const agendarCitasApi = {
  sedes(idServicio) {
    return apiRequest("/api/agendar/sedes", { method: "GET", query: { idservicio: idServicio } });
  },
  odontologoFijo(idServicio) {
    return apiRequest("/api/agendar/odontologo-fijo", { method: "GET", query: { idservicio: idServicio } });
  },
  horarios(idSede, fecha, idServicio, idOdontologo) {
    return apiRequest("/api/agendar/disponibilidad", {
      method: "GET",
      query: { idsede: idSede, fecha, idservicio: idServicio, idodontologo: idOdontologo },
    });
  },
  dias(idSede, dias, idOdontologo, idServicio) {
    return apiRequest("/api/agendar/dias-disponibles", {
      method: "GET",
      query: { idsede: idSede, dias, idodontologo: idOdontologo, idservicio: idServicio },
    });
  },
  odontologoPropuesto(idSede, fecha, hora, idServicio) {
    return apiRequest("/api/agendar/odontologo-propuesto", {
      method: "GET",
      query: { idsede: idSede, fecha, hora, idservicio: idServicio },
    });
  },
  crear(payload) {
    return apiRequest("/api/agendar/citas", { method: "POST", body: payload });
  },
};

export const urgenciasApi = {
  // Sedes que pueden recibir una urgencia: [{ id_sede, nombre, direccion }]
  sedes() {
    return apiRequest("/api/urgencias/sedes", { method: "GET" });
  },

  // Agenda la urgencia como una cita en el primer espacio libre de hoy.
  // payload: { id_sede, motivo, sintomas, hora_llegada }  (hora_llegada null = lo antes posible)
  // Devuelve { id_cita, fecha, hora, hora_fin, odontologo, sede }
  crear(payload) {
    return apiRequest("/api/urgencias", { method: "POST", body: payload });
  },
};

export const citasApi = {
  listar(options = {}) {
    const { desde, hasta, estado, idclinica, idodontologo, query, ...rest } = options;
    return apiRequest("/api/citas", {
      method: "GET",
      query: query ?? { desde, hasta, estado, idclinica, idodontologo },
      ...rest,
    });
  },
  cancelar(id) {
    return apiRequest(`/api/citas/${id}/cancelar`, { method: "PATCH" });
  },
  reagendar(id, payload) {
    return apiRequest(`/api/citas/${id}/reagendar`, { method: "PATCH", body: payload });
  },
  cambiarEstado(id, estado) {
    return apiRequest(`/api/citas/${id}/estado`, { method: "PATCH", body: { estado } });
  },
  marcarLlegada(id, enSala) {
    return apiRequest(`/api/citas/${id}/llegada`, { method: "PATCH", body: { en_sala: enSala } });
  },
  miDia() {
    return apiRequest('/api/citas/mi-dia', { method: 'GET' });
  },
  avisarCincoMin(id) {
    return apiRequest(`/api/citas/${id}/aviso-5min`, { method: 'PATCH' });
  },
};
export const salaApi = {
  faltan5() {
    return apiRequest("/api/sala/consulta/faltan-5", { method: "POST" });
  },
  terminar() {
    return apiRequest("/api/sala/consulta/terminar", { method: "POST" });
  },
  llamarSiguiente() {
    return apiRequest("/api/sala/consulta/llamar-siguiente", { method: "POST" });
  },
  iniciarConsulta() {
    return apiRequest("/api/sala/consulta/iniciar-consulta", { method: "POST" });
  },
  noSePresento() {
    return apiRequest("/api/sala/consulta/no-se-presento", { method: "POST" });
  },
  estado() {
    return apiRequest("/api/sala/consulta/estado", { method: "GET" });
  },
  crearTokenPantalla(idClinica) {
    return apiRequest("/api/sala/pantalla-token", { method: "POST", body: { idClinica } });
  },
  // EventSource no admite headers, por eso la clave va en la URL
  urlEventos(idClinica, key) {
    return `${API_URL}/api/sala/${idClinica}/eventos?key=${encodeURIComponent(key)}`;
  },
  misClinicas() {
    return apiRequest("/api/sala/mis-clinicas", { method: "GET" });
  },
};

export const expedientesApi = {
  // { paciente, id_expediente, fecha_apertura, antecedentes_medicos, alergias, puede_editar, citas: [...], estudios: [...] }
  obtener(idPaciente) {
    return apiRequest(`/api/expedientes/${idPaciente}`, { method: "GET" });
  },
  // payload: { antecedentes_medicos?, alergias? }
  actualizar(idPaciente, payload) {
    return apiRequest(`/api/expedientes/${idPaciente}`, { method: "PUT", body: payload });
  },
  // payload: { diagnostico?, tratamiento?, observaciones? }
  guardarNota(idCita, payload) {
    return apiRequest(`/api/expedientes/citas/${idCita}/nota`, { method: "PUT", body: payload });
  },
  // { nombre, mime, contenido (base64) }
  descargarEstudio(id) {
    return apiRequest(`/api/expedientes/estudios/${id}`, { method: "GET" });
  },
};

export const misEstudiosApi = {
  // [{ id, id_estudio, estudio, fecha_expedicion, nombre_archivo, mime, tamano, fecha_subida }]
  listar() {
    return apiRequest("/api/mis-estudios", { method: "GET" });
  },
  // Tipos de estudio activos para el select: [{ id, nombre }]
  tipos() {
    return apiRequest("/api/mis-estudios/tipos", { method: "GET" });
  },
  // payload: { id_estudio, nombre_archivo, mime, fecha_expedicion, contenido_base64 (sin prefijo data:) }
  // Devuelve 201 con los metadatos del estudio creado
  subir(payload) {
    return apiRequest("/api/mis-estudios", { method: "POST", body: payload });
  },
  // { nombre, mime, contenido (base64) }
  descargar(id) {
    return apiRequest(`/api/mis-estudios/${id}`, { method: "GET" });
  },
  // Baja lógica; responde 204 sin cuerpo
  eliminar(id) {
    return apiRequest(`/api/mis-estudios/${id}`, { method: "DELETE" });
  },
};

export const solicitudesCambioApi = {
  // { odontologoActual: 'Dr. Juan Pérez' | null }
  odontologoActual(options = {}) {
    return apiRequest("/api/solicitudes-cambio/actual", { method: "GET", ...options });
  },
  
  enviar(payload) {
    return apiRequest("/api/solicitudes-cambio/", { method: "POST", body: payload });
  },
};