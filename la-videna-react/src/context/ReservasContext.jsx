// la-videna-react/src/context/ReservasContext.jsx
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import { STORAGE_KEY } from '../utils/motorReservas';
import { CanchasService, ReservasService, OperacionesService } from '../services/api';
import { useAuth } from './AuthContext';

const ReservasContext = createContext();

export function ReservasProvider({ children }) {
    const auth = useAuth() || {};
    const { usuario, token } = auth;

    const [canchas, setCanchas] = useState([]);
    const [reservas, setReservas] = useState([]);
    const [historial, setHistorial] = useState([]);
    const [bloqueos, setBloqueos] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [canchaActiva, setCanchaActiva] = useState('futsal1');
    const [pestanaActiva, setPestanaActiva] = useState('cotizar');

    // Carga centralizada desde PostgreSQL (se reutiliza al iniciar, al hacer login o tras cambios del staff)
    const recargarDatos = useCallback(async () => {
        try {
            const [canchasRes, reservasRes, bloqueosRes] = await Promise.all([
                CanchasService.obtenerTodas().catch(() => []),
                ReservasService.obtenerTodas().catch(() => []),
                OperacionesService.listarBloqueos().catch(() => [])
            ]);

            setCanchas(canchasRes);
            setReservas(reservasRes);
            setBloqueos(bloqueosRes);

            if (token) {
                const historialRes = await ReservasService.obtenerHistorial().catch(() => []);
                setHistorial(historialRes);
            } else {
                setHistorial([]);
            }
        } finally {
            setCargando(false);
        }
    }, [token]);

    useEffect(() => {
        recargarDatos();
    }, [recargarDatos, usuario?.id]);

    // Respaldo de solo lectura en LocalStorage después de cargar
    useEffect(() => {
        if (!cargando) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(reservas));
        }
    }, [reservas, cargando]);

    const manejarSeleccionCancha = (idCancha) => {
        setCanchaActiva(idCancha);
        setPestanaActiva('cotizar');
    };

    const agregarReserva = async (nueva) => {
        const guardada = await ReservasService.crear(nueva);
        setReservas((prev) => [guardada, ...prev]);
        if (token) {
            setHistorial((prev) => [guardada, ...prev]);
        }
        Swal.fire({
            icon: 'success',
            title: '¡Reserva Registrada!',
            text: `Código de ticket: ${guardada.codigo} · Estado: ${guardada.estado.replaceAll('_', ' ')}`,
            confirmButtonColor: '#0f6b2e'
        });
        return guardada;
    };

    const cancelarReserva = async (id, motivoOpcional) => {
        if (!token) {
            Swal.fire({
                icon: 'warning',
                title: 'Inicia sesión',
                text: 'Debes iniciar sesión para cancelar una reserva.',
                confirmButtonColor: '#0f6b2e'
            });
            return false;
        }

        let motivo = motivoOpcional;
        if (!motivo) {
            const { isConfirmed, value } = await Swal.fire({
                title: '¿Cancelar esta reserva?',
                text: 'La reserva no se borra del historial, pero el horario quedará libre.',
                input: 'text',
                inputPlaceholder: 'Motivo de cancelación (opcional)',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#d33',
                cancelButtonColor: '#64748b',
                confirmButtonText: 'Sí, cancelar',
                cancelButtonText: 'Volver'
            });
            if (!isConfirmed) return false;
            motivo = value?.trim() || 'Cancelada desde el portal';
        }

        try {
            const cancelada = await ReservasService.cancelar(id, motivo);
            // Sale de reservas activas (libera el horario) y se actualiza en historial
            setReservas((prev) => prev.filter((item) => item.id !== id));
            setHistorial((prev) =>
                prev.map((item) => (item.id === id ? cancelada : item))
            );
            Swal.fire({
                icon: 'info',
                title: 'Reserva cancelada',
                text: `Registrada como ${cancelada.estado.replaceAll('_', ' ')}. El horario quedó libre.`,
                confirmButtonColor: '#0f6b2e'
            });
            return true;
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'No se pudo cancelar',
                text: error.message,
                confirmButtonColor: '#0f6b2e'
            });
            return false;
        }
    };

    // Conservada temporalmente por compatibilidad de props hasta el Paso 3.2
    const vaciarReservas = async () => {
        Swal.fire({
            icon: 'info',
            title: 'Historial protegido',
            text: 'Por regla de negocio (RN-024), las reservas no se eliminan masivamente; solo se cancelan individualmente con registro de motivo.',
            confirmButtonColor: '#0f6b2e'
        });
    };

    return (
        <ReservasContext.Provider
            value={{
                canchas,
                reservas,
                historial,
                bloqueos,
                cargando,
                canchaActiva,
                setCanchaActiva,
                pestanaActiva,
                setPestanaActiva,
                manejarSeleccionCancha,
                agregarReserva,
                cancelarReserva,
                eliminarReserva: cancelarReserva,
                vaciarReservas,
                recargarDatos
            }}
        >
            {children}
        </ReservasContext.Provider>
    );
}

export const useReservas = () => useContext(ReservasContext);