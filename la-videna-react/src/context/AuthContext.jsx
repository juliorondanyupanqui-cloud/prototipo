import { createContext, useContext, useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { AuthService, TOKEN_KEY } from '../services/api';

const USER_KEY = 'videna_usuario';
const AuthContext = createContext();

export function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
    const [usuario, setUsuario] = useState(() => {
        try {
            const guardado = localStorage.getItem(USER_KEY);
            return guardado ? JSON.parse(guardado) : null;
        } catch {
            return null;
        }
    });
    const [cargandoAuth, setCargandoAuth] = useState(Boolean(token));

    // Valida el token activo contra PostgreSQL al recargar la app o cambiar de sesión
    useEffect(() => {
        if (!token) {
            setUsuario(null);
            setCargandoAuth(false);
            return;
        }

        let activo = true;
        const validarSesion = async () => {
            try {
                const perfilActualizado = await AuthService.obtenerPerfil();
                if (!activo) return;
                setUsuario(perfilActualizado);
                localStorage.setItem(USER_KEY, JSON.stringify(perfilActualizado));
            } catch (error) {
                if (!activo) return;
                // Solo cerramos sesión si el backend rechazó el token (401/403)
                if (error.status === 401 || error.status === 403) {
                    localStorage.removeItem(TOKEN_KEY);
                    localStorage.removeItem(USER_KEY);
                    setToken(null);
                    setUsuario(null);
                }
            } finally {
                if (activo) setCargandoAuth(false);
            }
        };

        validarSesion();
        return () => {
            activo = false;
        };
    }, [token]);

    const login = async (email, password) => {
        const res = await AuthService.login({ email, password });
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.usuario));
        setToken(res.token);
        setUsuario(res.usuario);
        Swal.fire({
            icon: 'success',
            title: `¡Bienvenido, ${res.usuario.nombreCompleto}!`,
            text: `Sesión iniciada como ${res.usuario.rol}`,
            timer: 1800,
            showConfirmButton: false
        });
    };

    const registrar = async (datos) => {
        const res = await AuthService.registrar(datos);
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.usuario));
        setToken(res.token);
        setUsuario(res.usuario);
        Swal.fire({
            icon: 'success',
            title: '¡Cuenta creada!',
            text: 'Ya puedes gestionar tus reservas en La Videna.',
            timer: 1800,
            showConfirmButton: false
        });
    };

    const cerrarSesion = () => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setToken(null);
        setUsuario(null);
        Swal.fire({
            icon: 'info',
            title: 'Sesión cerrada',
            timer: 1400,
            showConfirmButton: false
        });
    };

    const esAdmin = usuario?.rol === 'ADMIN';
    const esEncargado = usuario?.rol === 'ENCARGADO';
    const esStaff = esAdmin || esEncargado;

    return (
        <AuthContext.Provider
            value={{
                usuario,
                token,
                cargandoAuth,
                esAdmin,
                esEncargado,
                esStaff,
                login,
                registrar,
                cerrarSesion
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);