// src/services/api.js
import axios from 'axios';
import { STORAGE_KEY } from '../utils/motorReservas';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1',
    timeout: 15000,
    headers: { 'Content-Type': 'application/json' }
});

// Adjunta el token JWT automáticamente si existe una sesión iniciada
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

export const ReservasService = {
    async obtenerTodas() {
        try {
            const { data } = await api.get('/reservas');
            return data.data;
        } catch (error) {
            if (!error.response) {
                return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
            }
            throw error;
        }
    },

    async crear(nuevaReserva) {
        try {
            const { data } = await api.post('/reservas', nuevaReserva);
            return data.data;
        } catch (error) {
            // Si el servidor respondió con un error de validación (ej. horario ocupado), lo lanzamos para mostrar alerta
            if (error.response) {
                throw new Error(error.response.data?.message || 'No se pudo registrar la reserva.');
            }
            // Fallback offline a LocalStorage solo si el servidor Node está apagado
            const actuales = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
            const reservaLocal = { ...nuevaReserva, id: Date.now().toString() };
            localStorage.setItem(STORAGE_KEY, JSON.stringify([...actuales, reservaLocal]));
            return reservaLocal;
        }
    },

    async eliminar(id) {
        try {
            await api.delete(`/reservas/${id}`);
            return true;
        } catch (error) {
            if (error.response) {
                throw new Error(error.response.data?.message || 'No se pudo cancelar la reserva.');
            }
            const actuales = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
            localStorage.setItem(STORAGE_KEY, JSON.stringify(actuales.filter((r) => r.id !== id)));
            return true;
        }
    }
};

export const AuthService = {
    async login(credenciales) {
        const { data } = await api.post('/auth/login', credenciales);
        return data;
    },
    async registrar(datos) {
        const { data } = await api.post('/auth/registro', datos);
        return data;
    }
};

export default api;