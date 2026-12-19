import { useState, useEffect, useMemo, useRef } from 'react';
import { NavLink, Link } from 'react-router-dom';
import Swal from 'sweetalert2';
import { useAuth } from '../context/AuthContext';
import { useReservas } from '../context/ReservasContext';
import { OperacionesService, ReservasService } from '../services/api';

const formatearFechaCorta = (fechaISO) => {
    if (!fechaISO) return '--/--/----';
    return fechaISO.split('-').reverse().join('/');
};

export default function Header() {
    const [menuAbierto, setMenuAbierto] = useState(false);
    const [notificacionesAbiertas, setNotificacionesAbiertas] = useState(false);
    const [aprobandoId, setAprobandoId] = useState(null);
    const [avisoFlotante, setAvisoFlotante] = useState(null);

    const { usuario, esStaff } = useAuth();
    const { historial, recargarDatos } = useReservas();

    const campanaRef = useRef(null);
    const idsVistosRef = useRef(new Set());
    const avisoInicialMostradoRef = useRef(false);
    const sesionStaffRef = useRef(null);

    const pendientes = useMemo(() => {
        if (!esStaff) return [];
        return (historial || []).filter((r) => r.estado === 'PENDIENTE_VALIDACION');
    }, [esStaff, historial]);

    const totalPendientes = pendientes.length;
    const etiquetaContador = totalPendientes > 99 ? '99+' : String(totalPendientes);

    const cerrarMenu = () => setMenuAbierto(false);
    const cerrarTodo = () => {
        setMenuAbierto(false);
        setNotificacionesAbiertas(false);
    };

    // Revisión automática en segundo plano cada 30 segundos solo para ADMIN y ENCARGADO
    useEffect(() => {
        if (!esStaff) return undefined;
        const intervalo = setInterval(() => {
            recargarDatos();
        }, 30000);
        return () => clearInterval(intervalo);
    }, [esStaff, recargarDatos]);

    // Cierre del desplegable al hacer clic fuera o presionar Escape
    useEffect(() => {
        if (!notificacionesAbiertas) return undefined;

        const manejarClickFuera = (event) => {
            if (campanaRef.current && !campanaRef.current.contains(event.target)) {
                setNotificacionesAbiertas(false);
            }
        };

        const manejarTecla = (event) => {
            if (event.key === 'Escape') {
                setNotificacionesAbiertas(false);
            }
        };

        document.addEventListener('mousedown', manejarClickFuera);
        document.addEventListener('keydown', manejarTecla);
        return () => {
            document.removeEventListener('mousedown', manejarClickFuera);
            document.removeEventListener('keydown', manejarTecla);
        };
    }, [notificacionesAbiertas]);

    // Aviso flotante discreto al iniciar sesión o al detectar una nueva reserva pendiente
    useEffect(() => {
        const claveSesion = esStaff ? (usuario?.id ?? 'staff') : null;

        if (!claveSesion) {
            sesionStaffRef.current = null;
            idsVistosRef.current = new Set();
            avisoInicialMostradoRef.current = false;
            return undefined;
        }

        if (sesionStaffRef.current !== claveSesion) {
            sesionStaffRef.current = claveSesion;
            idsVistosRef.current = new Set();
            avisoInicialMostradoRef.current = false;
        }

        const idsActuales = pendientes.map((r) => r.id);
        const nuevosIds = idsActuales.filter((id) => !idsVistosRef.current.has(id));

        if (nuevosIds.length === 0) {
            return undefined;
        }

        for (const id of idsActuales) {
            idsVistosRef.current.add(id);
        }

        const esAvisoInicial = !avisoInicialMostradoRef.current;
        avisoInicialMostradoRef.current = true;

        const timerMostrar = setTimeout(() => {
            setAvisoFlotante({
                tipo: esAvisoInicial ? 'inicio' : 'nueva',
                nuevas: nuevosIds.length,
                total: idsActuales.length
            });
        }, 0);

        const timerOcultar = setTimeout(() => {
            setAvisoFlotante(null);
        }, 9000);

        return () => {
            clearTimeout(timerMostrar);
            clearTimeout(timerOcultar);
        };
    }, [esStaff, usuario?.id, pendientes]);

    const manejarAprobarRapido = async (reserva) => {
        setAprobandoId(reserva.id);
        try {
            const pagoPendiente =
                reserva.pagos?.find((p) => p.estadoPago === 'PENDIENTE') ||
                reserva.pagos?.find((p) => p.estadoPago !== 'ANULADO');

            if (pagoPendiente) {
                await OperacionesService.validarPago(pagoPendiente.id, {
                    metodoPago: pagoPendiente.metodoPago || 'YAPE',
                    numeroOperacion: pagoPendiente.numeroOperacion || ''
                });
            } else {
                await ReservasService.actualizarEstado(reserva.id, {
                    estado: 'CONFIRMADA'
                });
            }

            await recargarDatos();
            window.dispatchEvent(new Event('videna:datos-actualizados'));
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'No se pudo aprobar la reserva',
                text: error.message || 'Inténtalo nuevamente desde el panel operativo.',
                confirmButtonColor: '#0f6b2e'
            });
        } finally {
            setAprobandoId(null);
        }
    };

    const estiloEnlace = ({ isActive }) =>
        `block px-3 py-2 text-sm transition-colors border-b-2 ${
            isActive
                ? 'border-emerald-800 text-emerald-900 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
        }`;

    const estiloEnlaceMovil = ({ isActive }) =>
        `block px-3 py-2 rounded-md text-sm transition-colors ${
            isActive
                ? 'bg-slate-100 text-emerald-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-50 font-medium'
        }`;

    const estiloEnlaceStaff = ({ isActive }) =>
        `inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
            isActive
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-800 border-slate-300 hover:border-slate-400 hover:bg-slate-50'
        }`;

    const enlaces = [
        { to: '/', label: 'Inicio', end: true },
        { to: '/canchas', label: 'Canchas' },
        { to: '/tarifas', label: 'Tarifas' },
        { to: '/reservas', label: 'Reservas' },
        { to: '/contacto', label: 'Contacto' }
    ];

    const mostrarAvisoFlotante = esStaff && avisoFlotante && totalPendientes > 0;

    return (
        <>
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                    {/* Marca / Logo */}
                    <Link
                        to="/"
                        onClick={cerrarTodo}
                        className="flex flex-col leading-tight group shrink-0"
                    >
                        <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">
                            Complejo Deportivo
                        </span>
                        <span className="text-xl font-extrabold tracking-tight text-[#0a140f] group-hover:text-emerald-800 transition">
                            La Videna
                        </span>
                    </Link>

                    {/* Navegación + controles derecha */}
                    <div className="flex items-center gap-2">
                        {/* Navegación escritorio */}
                        <nav className="hidden md:block" aria-label="Navegación principal">
                            <ul className="flex items-center gap-1">
                                {enlaces.map((item) => (
                                    <li key={item.to}>
                                        <NavLink
                                            to={item.to}
                                            end={item.end}
                                            onClick={cerrarTodo}
                                            className={estiloEnlace}
                                        >
                                            {item.label}
                                        </NavLink>
                                    </li>
                                ))}
                                {esStaff && (
                                    <li className="ml-2">
                                        <NavLink
                                            to="/panel"
                                            onClick={cerrarTodo}
                                            className={estiloEnlaceStaff}
                                        >
                                            <span>Panel operativo</span>
                                            {totalPendientes > 0 && (
                                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold leading-none">
                                                    {etiquetaContador}
                                                </span>
                                            )}
                                        </NavLink>
                                    </li>
                                )}
                            </ul>
                        </nav>

                        {/* Campana de validación rápida (ADMIN y ENCARGADO, escritorio y móvil) */}
                        {esStaff && (
                            <div ref={campanaRef} className="sm:relative">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuAbierto(false);
                                        setNotificacionesAbiertas((prev) => !prev);
                                    }}
                                    aria-label={`Reservas pendientes de validación (${totalPendientes})`}
                                    aria-expanded={notificacionesAbiertas}
                                    aria-haspopup="true"
                                    className={`relative p-2 rounded-md border transition-colors cursor-pointer ${
                                        notificacionesAbiertas
                                            ? 'bg-slate-100 border-slate-300 text-slate-900'
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900'
                                    }`}
                                >
                                    <svg
                                        className="w-5 h-5"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.75}
                                            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
                                        />
                                    </svg>
                                    {totalPendientes > 0 && (
                                        <span className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold leading-none ring-2 ring-white">
                                            {etiquetaContador}
                                        </span>
                                    )}
                                </button>

                                {notificacionesAbiertas && (
                                    <div
                                        role="region"
                                        aria-label="Reservas pendientes de validación"
                                        className="absolute left-4 right-4 top-full mt-1.5 sm:left-auto sm:right-0 sm:mt-2 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden z-50"
                                    >
                                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-sm font-semibold text-slate-900">
                                                    Pendientes de validación
                                                </h3>
                                                <span className="text-xs font-medium text-slate-600 bg-slate-200/80 px-1.5 py-0.5 rounded">
                                                    {totalPendientes}
                                                </span>
                                            </div>
                                            <Link
                                                to="/panel"
                                                onClick={cerrarTodo}
                                                className="text-xs font-medium text-emerald-800 hover:text-emerald-900 hover:underline"
                                            >
                                                Ver panel
                                            </Link>
                                        </div>

                                        {totalPendientes === 0 ? (
                                            <div className="px-4 py-8 text-center text-sm text-slate-500">
                                                No hay reservas pendientes por validar.
                                            </div>
                                        ) : (
                                            <ul className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                                                {pendientes.map((r) => {
                                                    const pago =
                                                        r.pagos?.find((p) => p.estadoPago === 'PENDIENTE') ||
                                                        r.pagos?.[0];
                                                    const monto = Number(
                                                        r.facturacion?.precioTotal ?? pago?.monto ?? 0
                                                    );
                                                    const enProceso = aprobandoId === r.id;

                                                    return (
                                                        <li
                                                            key={r.id}
                                                            className="p-3.5 hover:bg-slate-50/70 transition-colors"
                                                        >
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="min-w-0">
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        <span className="font-mono text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 px-1.5 py-0.5 rounded">
                                                                            {r.codigo}
                                                                        </span>
                                                                        <span className="text-sm font-semibold text-slate-900 truncate">
                                                                            {r.detallesReserva?.instalacionNombre}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-xs text-slate-600 mt-1">
                                                                        {formatearFechaCorta(
                                                                            r.detallesReserva?.fechaProgramada
                                                                        )}{' '}
                                                                        · {r.detallesReserva?.horaInicio} a{' '}
                                                                        {r.detallesReserva?.horaFin}
                                                                    </p>
                                                                    <p className="text-xs text-slate-700 mt-0.5">
                                                                        {r.cliente?.nombreCompleto}
                                                                        {r.cliente?.telefono
                                                                            ? ` (${r.cliente.telefono})`
                                                                            : ''}
                                                                    </p>
                                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                                        {pago?.metodoPago || 'YAPE'} ·{' '}
                                                                        {pago?.numeroOperacion
                                                                            ? `Op. ${pago.numeroOperacion}`
                                                                            : 'Sin n.º de operación'}
                                                                    </p>
                                                                </div>

                                                                <div className="flex flex-col items-end gap-2 shrink-0">
                                                                    <span className="text-sm font-semibold text-slate-900">
                                                                        S/ {monto.toFixed(2)}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        disabled={enProceso}
                                                                        onClick={() => manejarAprobarRapido(r)}
                                                                        className="bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                                    >
                                                                        {enProceso ? 'Aprobando...' : 'Aprobar'}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Botón hamburguesa (solo móvil) */}
                        <button
                            type="button"
                            onClick={() => {
                                setNotificacionesAbiertas(false);
                                setMenuAbierto((prev) => !prev);
                            }}
                            aria-label="Abrir o cerrar el menú"
                            aria-expanded={menuAbierto}
                            className="md:hidden p-2 rounded-md text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-700 transition-colors cursor-pointer"
                        >
                            {menuAbierto ? (
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            ) : (
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>

                {/* Menú desplegable móvil */}
                {menuAbierto && (
                    <nav
                        className="md:hidden bg-white border-t border-slate-200 px-4 py-3 shadow-lg"
                        aria-label="Navegación móvil"
                    >
                        <ul className="flex flex-col gap-1">
                            {enlaces.map((item) => (
                                <li key={item.to}>
                                    <NavLink
                                        to={item.to}
                                        end={item.end}
                                        onClick={cerrarMenu}
                                        className={estiloEnlaceMovil}
                                    >
                                        {item.label}
                                    </NavLink>
                                </li>
                            ))}
                            {esStaff && (
                                <li className="pt-1">
                                    <NavLink
                                        to="/panel"
                                        onClick={cerrarMenu}
                                        className={(args) => `${estiloEnlaceStaff(args)} w-full`}
                                    >
                                        <span>Panel operativo</span>
                                        {totalPendientes > 0 && (
                                            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold leading-none">
                                                {etiquetaContador}
                                            </span>
                                        )}
                                    </NavLink>
                                </li>
                            )}
                        </ul>
                    </nav>
                )}
            </header>

            {/* Aviso flotante discreto en esquina inferior derecha */}
            {mostrarAvisoFlotante && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-sm bg-white border border-slate-200 border-l-4 border-l-red-600 rounded-md shadow-lg p-4"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-sm font-semibold text-slate-900">
                                {avisoFlotante.tipo === 'nueva'
                                    ? avisoFlotante.nuevas === 1
                                        ? 'Nueva reserva recibida'
                                        : `${avisoFlotante.nuevas} nuevas reservas recibidas`
                                    : 'Reservas por validar'}
                            </p>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {totalPendientes === 1
                                    ? 'Hay 1 reserva esperando validación de pago.'
                                    : `Hay ${totalPendientes} reservas esperando validación de pago.`}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setAvisoFlotante(null)}
                            aria-label="Cerrar aviso"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setAvisoFlotante(null);
                                setNotificacionesAbiertas(true);
                            }}
                            className="bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                        >
                            Revisar ahora
                        </button>
                        <Link
                            to="/panel"
                            onClick={() => {
                                setAvisoFlotante(null);
                                cerrarTodo();
                            }}
                            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium px-3 py-1.5 rounded-md transition-colors"
                        >
                            Ir al panel
                        </Link>
                    </div>
                </div>
            )}
        </>
    );
}
