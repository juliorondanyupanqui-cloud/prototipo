// src/services/api.js
import axios from 'axios';
import { STORAGE_KEY } from '../utils/motorReservas';

export const TOKEN_KEY = 'videna_token';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1',
    timeout: 15000,
    headers: { 'Content-Type': 'application/json' }
});

// Adjunta automáticamente el JWT en cada petición si el usuario inició sesión
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Normaliza los errores del backend conservando código y detalles (ej. reservas afectadas por un bloqueo)
const extraerError = (error, mensajePorDefecto) => {
    const mensaje = error.response?.data?.message || mensajePorDefecto;
    const err = new Error(mensaje);
    err.status = error.response?.status;
    err.code = error.response?.data?.error;
    err.detalles = error.response?.data?.detalles || null;
    err.response = error.response;
    return err;
};

export const AuthService = {
    async login(credenciales) {
        try {
            const { data } = await api.post('/auth/login', credenciales);
            return data;
        } catch (error) {
            throw extraerError(error, 'No se pudo iniciar sesión.');
        }
    },

    async registrar(datos) {
        try {
            const { data } = await api.post('/auth/registro', datos);
            return data;
        } catch (error) {
            throw extraerError(error, 'No se pudo crear la cuenta.');
        }
    },

    async obtenerPerfil() {
        try {
            const { data } = await api.get('/auth/perfil');
            return data.usuario;
        } catch (error) {
            throw extraerError(error, 'Sesión no válida o expirada.');
        }
    }
};

export const CanchasService = {
    async obtenerTodas(incluirInactivas = false) {
        try {
            const { data } = await api.get('/canchas', {
                params: incluirInactivas ? { todas: 'true' } : undefined
            });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo cargar el catálogo de canchas.');
        }
    },

    async actualizar(id, datos) {
        try {
            const { data } = await api.patch(`/canchas/${id}`, datos);
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo actualizar la cancha.');
        }
    }
};

export const ReservasService = {
    async obtenerTodas(incluirCanceladas = false) {
        try {
            const { data } = await api.get('/reservas', {
                params: incluirCanceladas ? { todas: 'true' } : undefined
            });
            return data.data;
        } catch (error) {
            if (!error.response) {
                return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
            }
            throw extraerError(error, 'No se pudieron obtener las reservas.');
        }
    },

    async obtenerHistorial() {
        try {
            const { data } = await api.get('/reservas/historial');
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo cargar tu historial de reservas.');
        }
    },

    async crear(nuevaReserva) {
        try {
            const { data } = await api.post('/reservas', nuevaReserva);
            return data.data;
        } catch (error) {
            if (!error.response) {
                throw new Error('No hay conexión con el servidor. Verifica que el backend esté encendido.');
            }
            throw extraerError(error, 'No se pudo registrar la reserva.');
        }
    },

    async actualizarEstado(id, { estado, motivo }) {
        try {
            const { data } = await api.patch(`/reservas/${id}/estado`, { estado, motivo });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo actualizar el estado de la reserva.');
        }
    },

    // Cancelación lógica (RN-024): marca la reserva como CANCELADA_CLIENTE o CANCELADA_COMPLEJO
    async cancelar(id, motivo = 'Cancelada desde el portal') {
        try {
            const { data } = await api.delete(`/reservas/${id}`, {
                data: { motivo }
            });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo cancelar la reserva.');
        }
    },

    // Alias para compatibilidad temporal con llamadas antiguas
    eliminar(id, motivo) {
        return this.cancelar(id, motivo);
    }
};

export const OperacionesService = {
    async listarPagos() {
        try {
            const { data } = await api.get('/pagos');
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudieron cargar los pagos.');
        }
    },

    async validarPago(id, { metodoPago, numeroOperacion }) {
        try {
            const { data } = await api.patch(`/pagos/${id}/validar`, {
                metodoPago,
                numeroOperacion
            });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo validar el pago.');
        }
    },

    async anularPago(id, motivo) {
        try {
            const { data } = await api.patch(`/pagos/${id}/anular`, { motivo });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo anular el pago.');
        }
    },

    async listarBloqueos(fecha) {
        try {
            const { data } = await api.get('/bloqueos', {
                params: fecha ? { fecha } : undefined
            });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudieron cargar los bloqueos de horario.');
        }
    },

    async crearBloqueo(datos) {
        try {
            const { data } = await api.post('/bloqueos', datos);
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo bloquear el horario.');
        }
    },

    async eliminarBloqueo(id) {
        try {
            await api.delete(`/bloqueos/${id}`);
            return true;
        } catch (error) {
            throw extraerError(error, 'No se pudo eliminar el bloqueo.');
        }
    },

    async obtenerResumen({ fechaInicio, fechaFin } = {}) {
        try {
            const { data } = await api.get('/reportes/resumen', {
                params: {
                    ...(fechaInicio ? { fechaInicio } : {}),
                    ...(fechaFin ? { fechaFin } : {})
                }
            });
            return data.data;
        } catch (error) {
            throw extraerError(error, 'No se pudo generar el reporte.');
        }
    }
};

export default api;