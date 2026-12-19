import { useState, useEffect, useCallback, useMemo } from 'react';
import Swal from 'sweetalert2';
import { useAuth } from '../context/AuthContext';
import { useReservas } from '../context/ReservasContext';
import { CanchasService, ReservasService, OperacionesService } from '../services/api';
import { obtenerFechaLocalISO } from '../utils/motorReservas';

const BADGE_PAGO = {
    PENDIENTE: 'bg-amber-100 text-amber-900 border border-amber-200',
    APROBADO: 'bg-emerald-100 text-emerald-900 border border-emerald-200',
    ANULADO: 'bg-red-100 text-red-800 border border-red-200'
};

const BADGE_RESERVA = {
    PENDIENTE_VALIDACION: 'bg-amber-100 text-amber-900 border border-amber-200',
    CONFIRMADA: 'bg-emerald-100 text-emerald-900 border border-emerald-200',
    COMPLETADA: 'bg-sky-100 text-sky-900 border border-sky-200',
    CANCELADA_CLIENTE: 'bg-red-100 text-red-800 border border-red-200',
    CANCELADA_COMPLEJO: 'bg-red-100 text-red-800 border border-red-200',
    NO_SHOW: 'bg-purple-100 text-purple-900 border border-purple-200',
    EXPIRADA: 'bg-slate-200 text-slate-700 border border-slate-300'
};

export default function PanelOperativo() {
    const { usuario, esAdmin } = useAuth();
    const { canchas, historial, bloqueos, recargarDatos } = useReservas();

    const hoyISO = useMemo(() => obtenerFechaLocalISO(), []);
    const [tab, setTab] = useState('pagos');

    // Estado de Pagos
    const [pagos, setPagos] = useState([]);
    const [cargandoPagos, setCargandoPagos] = useState(true);
    const [filtroPago, setFiltroPago] = useState('PENDIENTE');

    // Estado de Control de Reservas
    const [filtroEstadoRes, setFiltroEstadoRes] = useState('ACTIVAS');
    const [busquedaRes, setBusquedaRes] = useState('');

    // Estado de Bloqueos
    const [formBloqueo, setFormBloqueo] = useState({
        instalacionId: 'futsal1',
        fechaProgramada: hoyISO,
        horaInicio: '14:00',
        horaFin: '16:00',
        motivo: ''
    });
    const [guardandoBloqueo, setGuardandoBloqueo] = useState(false);

    // Estado de Reportes y Tarifas
    const [fechaInicioRep, setFechaInicioRep] = useState('');
    const [fechaFinRep, setFechaFinRep] = useState('');
    const [resumen, setResumen] = useState(null);
    const [cargandoReporte, setCargandoReporte] = useState(false);

    // Gestión de canchas (solo ADMIN: incluye inactivas)
    const [canchasAdmin, setCanchasAdmin] = useState([]);
    const [edicionCanchas, setEdicionCanchas] = useState({});

    const cargarPagos = useCallback(async () => {
        setCargandoPagos(true);
        try {
            const lista = await OperacionesService.listarPagos();
            setPagos(lista);
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        } finally {
            setCargandoPagos(false);
        }
    }, []);

    const cargarReporte = useCallback(async (inicio = fechaInicioRep, fin = fechaFinRep) => {
        setCargandoReporte(true);
        try {
            const data = await OperacionesService.obtenerResumen({
                fechaInicio: inicio || undefined,
                fechaFin: fin || undefined
            });
            setResumen(data);
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        } finally {
            setCargandoReporte(false);
        }
    }, [fechaInicioRep, fechaFinRep]);

    const cargarCanchasAdmin = useCallback(async () => {
        if (!esAdmin) return;
        try {
            const todas = await CanchasService.obtenerTodas(true);
            setCanchasAdmin(todas);
            const inicial = {};
            for (const c of todas) {
                inicial[c.id_cancha] = {
                    precio_hora_dia: Number(c.precio_hora_dia),
                    precio_hora_noche: Number(c.precio_hora_noche),
                    estado_operativo: c.estado_operativo
                };
            }
            setEdicionCanchas(inicial);
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    }, [esAdmin]);

    useEffect(() => {
        cargarPagos();
        cargarReporte('', '');
        cargarCanchasAdmin();
    }, [cargarPagos, cargarReporte, cargarCanchasAdmin]);

    useEffect(() => {
        const sincronizarPanel = () => {
            cargarPagos();
            cargarReporte();
        };
        window.addEventListener('videna:datos-actualizados', sincronizarPanel);
        return () => window.removeEventListener('videna:datos-actualizados', sincronizarPanel);
    }, [cargarPagos, cargarReporte]);

    // ---------------- ACCIONES DE PAGOS ----------------
    const manejarValidarPago = async (pago) => {
        const { isConfirmed, value } = await Swal.fire({
            title: `Validar pago ${pago.codigoTicket}`,
            html: `
                <div style="text-align:left;font-size:14px;display:flex;flex-direction:column;gap:10px;">
                    <p><strong>Cliente:</strong> ${pago.cliente || 'Cliente'} · <strong>Monto:</strong> S/ ${pago.monto.toFixed(2)}</p>
                    <label style="font-weight:600;">Método de pago:</label>
                    <select id="swal-metodo" class="swal2-input" style="margin:0;width:100%;">
                        <option value="YAPE" ${pago.metodoPago === 'YAPE' ? 'selected' : ''}>YAPE</option>
                        <option value="PLIN" ${pago.metodoPago === 'PLIN' ? 'selected' : ''}>PLIN</option>
                        <option value="EFECTIVO" ${pago.metodoPago === 'EFECTIVO' ? 'selected' : ''}>EFECTIVO</option>
                    </select>
                    <label style="font-weight:600;">N.º de operación (opcional en efectivo):</label>
                    <input id="swal-operacion" class="swal2-input" style="margin:0;width:100%;" placeholder="Ej.: 04581293" value="${pago.numeroOperacion || ''}" />
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Aprobar pago y confirmar reserva',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#0f6b2e',
            preConfirm: () => ({
                metodoPago: document.getElementById('swal-metodo').value,
                numeroOperacion: document.getElementById('swal-operacion').value.trim()
            })
        });

        if (!isConfirmed) return;

        try {
            await OperacionesService.validarPago(pago.id, value);
            await Promise.all([cargarPagos(), cargarReporte(), recargarDatos()]);
            Swal.fire({
                icon: 'success',
                title: 'Pago aprobado',
                text: `La reserva ${pago.codigoTicket} pasó a estado CONFIRMADA.`,
                timer: 1800,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('No se pudo validar', error.message, 'error');
        }
    };

    const manejarAnularPago = async (pago) => {
        const { isConfirmed, value: motivo } = await Swal.fire({
            title: `Anular pago ${pago.codigoTicket}`,
            text: 'Solo el administrador puede anular pagos registrados. Indica el motivo obligatorio:',
            input: 'text',
            inputPlaceholder: 'Ej.: Comprobante duplicado o monto incorrecto',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Anular pago',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#dc2626',
            inputValidator: (v) => {
                if (!v || v.trim().length < 5) {
                    return 'Escribe un motivo de al menos 5 caracteres.';
                }
            }
        });

        if (!isConfirmed) return;

        try {
            await OperacionesService.anularPago(pago.id, motivo.trim());
            await Promise.all([cargarPagos(), cargarReporte(), recargarDatos()]);
            Swal.fire('Pago anulado', 'Se registró la anulación en auditoría.', 'info');
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    };

    // ---------------- ACCIONES DE CONTROL DE RESERVAS ----------------
    const manejarCambioEstadoReserva = async (reserva, nuevoEstado) => {
        const etiquetas = {
            COMPLETADA: 'Marcar partido como COMPLETADO',
            NO_SHOW: 'Registrar NO-SHOW (inasistencia del cliente)',
            EXPIRADA: 'Marcar como EXPIRADA (sin pago a tiempo)',
            CANCELADA_COMPLEJO: 'Cancelar por el complejo'
        };

        const requiereMotivo = ['NO_SHOW', 'EXPIRADA', 'CANCELADA_COMPLEJO'].includes(nuevoEstado);

        const { isConfirmed, value: motivo } = await Swal.fire({
            title: etiquetas[nuevoEstado] || nuevoEstado,
            text: `Ticket ${reserva.codigo} · ${reserva.cliente?.nombreCompleto} (${reserva.detallesReserva?.horaInicio} - ${reserva.detallesReserva?.horaFin})`,
            input: requiereMotivo ? 'text' : undefined,
            inputPlaceholder: 'Motivo u observación (opcional)',
            icon: nuevoEstado === 'COMPLETADA' ? 'question' : 'warning',
            showCancelButton: true,
            confirmButtonText: 'Confirmar cambio',
            cancelButtonText: 'Volver',
            confirmButtonColor: nuevoEstado === 'COMPLETADA' ? '#0f6b2e' : '#b91c1c'
        });

        if (!isConfirmed) return;

        try {
            await ReservasService.actualizarEstado(reserva.id, {
                estado: nuevoEstado,
                motivo: motivo?.trim() || undefined
            });
            await Promise.all([recargarDatos(), cargarReporte()]);
            Swal.fire({
                icon: 'success',
                title: 'Estado actualizado',
                text: `La reserva ${reserva.codigo} ahora figura como ${nuevoEstado.replaceAll('_', ' ')}.`,
                timer: 1700,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    };

    // ---------------- ACCIONES DE BLOQUEOS ----------------
    const manejarCrearBloqueo = async (e) => {
        e.preventDefault();
        if (!formBloqueo.motivo.trim()) {
            Swal.fire('Falta el motivo', 'Indica el motivo del bloqueo (ej. Lluvia intensa, mantenimiento).', 'warning');
            return;
        }

        setGuardandoBloqueo(true);
        try {
            await OperacionesService.crearBloqueo({
                ...formBloqueo,
                motivo: formBloqueo.motivo.trim(),
                forzar: false
            });
            setFormBloqueo((prev) => ({ ...prev, motivo: '' }));
            await recargarDatos();
            Swal.fire({
                icon: 'success',
                title: 'Horario bloqueado',
                text: 'La cancha quedó cerrada en el rango seleccionado.',
                timer: 1700,
                showConfirmButton: false
            });
        } catch (error) {
            // Si el backend detectó reservas afectadas (409), pregunta si forzar
            if (error.code === 'AFFECTED_RESERVATIONS' && Array.isArray(error.detalles)) {
                const filas = error.detalles
                    .map((r) => `<li><strong>${r.codigo}</strong> · ${r.cliente} (${r.telefono}) — ${r.horario}</li>`)
                    .join('');
                const { isConfirmed } = await Swal.fire({
                    icon: 'warning',
                    title: 'Hay reservas activas en ese horario',
                    html: `
                        <p style="font-size:14px;margin-bottom:8px;">Comunícate con los clientes para reprogramar o confirma si deseas forzar el bloqueo:</p>
                        <ul style="text-align:left;font-size:13px;padding-left:18px;margin:0;">${filas}</ul>
                    `,
                    showCancelButton: true,
                    confirmButtonText: 'Forzar bloqueo igualmente',
                    cancelButtonText: 'Cancelar',
                    confirmButtonColor: '#d97706'
                });

                if (isConfirmed) {
                    try {
                        await OperacionesService.crearBloqueo({
                            ...formBloqueo,
                            motivo: formBloqueo.motivo.trim(),
                            forzar: true
                        });
                        setFormBloqueo((prev) => ({ ...prev, motivo: '' }));
                        await recargarDatos();
                        Swal.fire('Bloqueo aplicado', 'Recuerda contactar a las reservas afectadas.', 'success');
                    } catch (errForzado) {
                        Swal.fire('Error', errForzado.message, 'error');
                    }
                }
            } else {
                Swal.fire('No se pudo bloquear', error.message, 'error');
            }
        } finally {
            setGuardandoBloqueo(false);
        }
    };

    const manejarEliminarBloqueo = async (bloqueo) => {
        const { isConfirmed } = await Swal.fire({
            title: '¿Levantar este bloqueo?',
            text: `${bloqueo.instalacionNombre} (${bloqueo.fechaProgramada} de ${bloqueo.horaInicio} a ${bloqueo.horaFin})`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, liberar horario',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#0f6b2e'
        });

        if (!isConfirmed) return;

        try {
            await OperacionesService.eliminarBloqueo(bloqueo.id);
            await recargarDatos();
            Swal.fire({
                icon: 'success',
                title: 'Bloqueo eliminado',
                timer: 1400,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('Error', error.message, 'error');
        }
    };

    // ---------------- ACCIONES DE TARIFAS (SOLO ADMIN) ----------------
    const manejarGuardarCancha = async (idCancha) => {
        const datos = edicionCanchas[idCancha];
        if (!datos) return;
        try {
            await CanchasService.actualizar(idCancha, {
                precio_hora_dia: Number(datos.precio_hora_dia),
                precio_hora_noche: Number(datos.precio_hora_noche),
                estado_operativo: datos.estado_operativo
            });
            await Promise.all([cargarCanchasAdmin(), recargarDatos()]);
            Swal.fire({
                icon: 'success',
                title: 'Cancha actualizada',
                text: 'Las nuevas tarifas y estado ya rigen en el catálogo y cotizador.',
                timer: 1700,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('Error al guardar', error.message, 'error');
        }
    };

    // ---------------- LISTAS FILTRADAS ----------------
    const pagosFiltrados = useMemo(() => {
        if (filtroPago === 'TODOS') return pagos;
        return pagos.filter((p) => p.estadoPago === filtroPago);
    }, [pagos, filtroPago]);

    const pagosPendientesCount = useMemo(
        () => pagos.filter((p) => p.estadoPago === 'PENDIENTE').length,
        [pagos]
    );

    const reservasFiltradas = useMemo(() => {
        const q = busquedaRes.trim().toLowerCase();
        return (historial || []).filter((r) => {
            const pasaEstado =
                filtroEstadoRes === 'TODAS'
                    ? true
                    : filtroEstadoRes === 'ACTIVAS'
                        ? ['PENDIENTE_VALIDACION', 'CONFIRMADA'].includes(r.estado)
                        : r.estado === filtroEstadoRes;

            const pasaBusqueda =
                !q ||
                r.codigo?.toLowerCase().includes(q) ||
                r.cliente?.nombreCompleto?.toLowerCase().includes(q) ||
                r.cliente?.telefono?.includes(q);

            return pasaEstado && pasaBusqueda;
        });
    }, [historial, filtroEstadoRes, busquedaRes]);

    return (
        <section className="bg-slate-100 py-12 px-4 sm:px-6 min-h-[75vh]">
            <div className="max-w-6xl mx-auto">
                {/* Cabecera del Panel */}
                <div className="bg-[#0a140f] text-white rounded-2xl p-6 sm:p-8 mb-8 shadow-sm border border-emerald-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <span className="inline-block bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-2">
                            Gestión Interna · {usuario?.rol}
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                            Panel Operativo La Videna
                        </h1>
                        <p className="text-sm text-slate-300 mt-1">
                            Valida comprobantes Yape/Plin, controla asistencias, bloquea horarios y consulta ingresos reales.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            cargarPagos();
                            cargarReporte();
                            cargarCanchasAdmin();
                            recargarDatos();
                        }}
                        className="self-start sm:self-center border border-white/25 hover:border-white/50 hover:bg-white/10 text-slate-100 text-xs sm:text-sm font-medium px-3.5 py-2 rounded-md transition-colors cursor-pointer"
                    >
                        Actualizar datos
                    </button>
                </div>

                {/* Navegación interna */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="grid grid-cols-2 lg:grid-cols-4 bg-slate-50 border-b border-slate-200">
                        <button
                            type="button"
                            onClick={() => setTab('pagos')}
                            className={`px-4 py-3.5 text-sm flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                                tab === 'pagos'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Pagos</span>
                            {pagosPendientesCount > 0 && (
                                <span className="bg-amber-100 text-amber-900 text-xs font-semibold px-2 py-0.5 rounded">
                                    {pagosPendientesCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setTab('reservas')}
                            className={`px-4 py-3.5 text-sm flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                                tab === 'reservas'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Control de turnos</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setTab('bloqueos')}
                            className={`px-4 py-3.5 text-sm flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                                tab === 'bloqueos'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Bloqueos ({bloqueos.length})</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setTab('reportes')}
                            className={`px-4 py-3.5 text-sm flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                                tab === 'reportes'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Reportes{esAdmin ? ' y tarifas' : ''}</span>
                        </button>
                    </div>

                    {/* ---------------- TAB 1: PAGOS ---------------- */}
                    {tab === 'pagos' && (
                        <div className="p-5 sm:p-8">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900">Validación de Pagos (100%)</h2>
                                    <p className="text-sm text-slate-500">
                                        Al aprobar un pago pendiente, la reserva asociada se confirma automáticamente.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { id: 'PENDIENTE', label: 'Pendientes' },
                                        { id: 'APROBADO', label: 'Aprobados' },
                                        { id: 'ANULADO', label: 'Anulados' },
                                        { id: 'TODOS', label: 'Todos' }
                                    ].map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => setFiltroPago(item.id)}
                                            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                                                filtroPago === item.id
                                                    ? 'bg-slate-900 text-white border-slate-900'
                                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                                            }`}
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {cargandoPagos ? (
                                <p className="text-sm text-slate-500 py-8 text-center">Cargando pagos...</p>
                            ) : pagosFiltrados.length === 0 ? (
                                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-600 text-sm">
                                    No hay pagos en estado <strong>{filtroPago}</strong>.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {pagosFiltrados.map((p) => (
                                        <div
                                            key={p.id}
                                            className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                        >
                                            <div className="space-y-1 text-sm">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-xs font-bold bg-slate-900 text-emerald-300 px-2.5 py-0.5 rounded">
                                                        {p.codigoTicket || `Reserva #${p.idReserva}`}
                                                    </span>
                                                    <strong className="text-slate-900">{p.cancha}</strong>
                                                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${BADGE_PAGO[p.estadoPago] || 'bg-slate-200'}`}>
                                                        {p.estadoPago}
                                                    </span>
                                                </div>
                                                <p className="text-slate-600">
                                                    Cliente: <strong className="text-slate-800">{p.cliente}</strong> · Método:{' '}
                                                    <strong>{p.metodoPago}</strong>
                                                    {p.numeroOperacion ? ` · Op. ${p.numeroOperacion}` : ''}
                                                </p>
                                                {p.verificadoPor && (
                                                    <p className="text-xs text-slate-500">
                                                        Verificado por: {p.verificadoPor}
                                                    </p>
                                                )}
                                                {p.motivoAnulacion && (
                                                    <p className="text-xs text-red-700">
                                                        Motivo anulación: {p.motivoAnulacion}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-3">
                                                <strong className="text-lg font-extrabold text-emerald-700 mr-2">
                                                    S/ {Number(p.monto).toFixed(2)}
                                                </strong>
                                                {p.estadoPago === 'PENDIENTE' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => manejarValidarPago(p)}
                                                        className="bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium px-3.5 py-1.5 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Validar pago
                                                    </button>
                                                )}
                                                {esAdmin && p.estadoPago !== 'ANULADO' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => manejarAnularPago(p)}
                                                        className="bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Anular
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ---------------- TAB 2: CONTROL DE TURNOS ---------------- */}
                    {tab === 'reservas' && (
                        <div className="p-5 sm:p-8">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900">Control Operativo de Reservas</h2>
                                    <p className="text-sm text-slate-500">
                                        Registra partidos completados, inasistencias (No-Show) o vencimientos.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <input
                                        type="text"
                                        value={busquedaRes}
                                        onChange={(e) => setBusquedaRes(e.target.value)}
                                        placeholder="Buscar ticket, cliente o celular..."
                                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                    />
                                    <select
                                        value={filtroEstadoRes}
                                        onChange={(e) => setFiltroEstadoRes(e.target.value)}
                                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                    >
                                        <option value="ACTIVAS">Activas (Pendientes y Confirmadas)</option>
                                        <option value="PENDIENTE_VALIDACION">Pendiente validación</option>
                                        <option value="CONFIRMADA">Confirmadas</option>
                                        <option value="COMPLETADA">Completadas</option>
                                        <option value="NO_SHOW">No-Show</option>
                                        <option value="TODAS">Todas</option>
                                    </select>
                                </div>
                            </div>

                            {reservasFiltradas.length === 0 ? (
                                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-600 text-sm">
                                    No se encontraron reservas con el filtro actual.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {reservasFiltradas.map((r) => (
                                        <div
                                            key={r.id}
                                            className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                        >
                                            <div className="space-y-1 text-sm">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-xs font-bold bg-slate-900 text-emerald-300 px-2.5 py-0.5 rounded">
                                                        {r.codigo}
                                                    </span>
                                                    <strong className="text-slate-900">
                                                        {r.detallesReserva?.instalacionNombre}
                                                    </strong>
                                                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${BADGE_RESERVA[r.estado] || 'bg-slate-200'}`}>
                                                        {r.estado.replaceAll('_', ' ')}
                                                    </span>
                                                </div>
                                                <p className="text-slate-600">
                                                    {r.cliente?.nombreCompleto} ({r.cliente?.telefono}) ·{' '}
                                                    <strong>{r.detallesReserva?.fechaProgramada?.split('-').reverse().join('/')}</strong>{' '}
                                                    de <strong>{r.detallesReserva?.horaInicio}</strong> a{' '}
                                                    <strong>{r.detallesReserva?.horaFin}</strong> · S/{' '}
                                                    {Number(r.facturacion?.precioTotal ?? 0).toFixed(2)}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap gap-2">
                                                {r.estado === 'CONFIRMADA' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => manejarCambioEstadoReserva(r, 'COMPLETADA')}
                                                            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                        >
                                                            Completada
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => manejarCambioEstadoReserva(r, 'NO_SHOW')}
                                                            className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                        >
                                                            No-Show
                                                        </button>
                                                    </>
                                                )}
                                                {r.estado === 'PENDIENTE_VALIDACION' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => manejarCambioEstadoReserva(r, 'EXPIRADA')}
                                                        className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Marcar expirada
                                                    </button>
                                                )}
                                                {['PENDIENTE_VALIDACION', 'CONFIRMADA'].includes(r.estado) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => manejarCambioEstadoReserva(r, 'CANCELADA_COMPLEJO')}
                                                        className="bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Cancelar
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ---------------- TAB 3: BLOQUEOS DE HORARIO ---------------- */}
                    {tab === 'bloqueos' && (
                        <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                            <form
                                onSubmit={manejarCrearBloqueo}
                                className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4"
                            >
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">Bloquear Horario</h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Impide reservas por lluvia, mantenimiento o torneos internos.
                                    </p>
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-semibold text-slate-700">Cancha</label>
                                    <select
                                        value={formBloqueo.instalacionId}
                                        onChange={(e) => setFormBloqueo({ ...formBloqueo, instalacionId: e.target.value })}
                                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                                    >
                                        {(canchas.length > 0
                                            ? canchas
                                            : [
                                                  { codigo_interno: 'futsal1', nombre: 'Cancha de Futsal 1' },
                                                  { codigo_interno: 'futsal2', nombre: 'Cancha de Futsal 2' },
                                                  { codigo_interno: 'voley-basquet', nombre: 'Cancha de Vóley y Básquet' }
                                              ]
                                        ).map((c) => (
                                            <option key={c.codigo_interno} value={c.codigo_interno}>
                                                {c.nombre}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-semibold text-slate-700">Fecha</label>
                                    <input
                                        type="date"
                                        min={hoyISO}
                                        value={formBloqueo.fechaProgramada}
                                        onChange={(e) => setFormBloqueo({ ...formBloqueo, fechaProgramada: e.target.value })}
                                        required
                                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="flex flex-col gap-1">
                                        <label className="text-xs font-semibold text-slate-700">Hora inicio</label>
                                        <input
                                            type="time"
                                            value={formBloqueo.horaInicio}
                                            onChange={(e) => setFormBloqueo({ ...formBloqueo, horaInicio: e.target.value })}
                                            required
                                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label className="text-xs font-semibold text-slate-700">Hora fin</label>
                                        <input
                                            type="time"
                                            value={formBloqueo.horaFin}
                                            onChange={(e) => setFormBloqueo({ ...formBloqueo, horaFin: e.target.value })}
                                            required
                                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-semibold text-slate-700">Motivo del cierre</label>
                                    <input
                                        type="text"
                                        maxLength={200}
                                        placeholder="Ej.: Lluvia intensa en Puerto Maldonado / Cambio de malla"
                                        value={formBloqueo.motivo}
                                        onChange={(e) => setFormBloqueo({ ...formBloqueo, motivo: e.target.value })}
                                        required
                                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={guardandoBloqueo}
                                    className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-medium py-2.5 px-4 rounded-md text-sm transition-colors cursor-pointer"
                                >
                                    {guardandoBloqueo ? 'Guardando...' : 'Registrar bloqueo'}
                                </button>
                            </form>

                            <div className="lg:col-span-7 space-y-3">
                                <h2 className="text-lg font-bold text-slate-900">Bloqueos Registrados</h2>
                                {bloqueos.length === 0 ? (
                                    <div className="bg-emerald-50/60 border border-dashed border-emerald-300 rounded-xl p-8 text-center text-sm text-emerald-900">
                                        No existen bloqueos de horario activos en este momento.
                                    </div>
                                ) : (
                                    bloqueos.map((b) => (
                                        <div
                                            key={b.id}
                                            className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                        >
                                            <div className="text-sm">
                                                <strong className="text-amber-950 block">{b.instalacionNombre}</strong>
                                                <p className="text-amber-900">
                                                    {b.fechaProgramada.split('-').reverse().join('/')} ·{' '}
                                                    <strong>
                                                        {b.horaInicio} a {b.horaFin}
                                                    </strong>
                                                </p>
                                                <p className="text-xs text-amber-800 mt-0.5">Motivo: {b.motivo}</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => manejarEliminarBloqueo(b)}
                                                className="self-start sm:self-center border border-red-200 bg-white text-red-700 hover:bg-red-50 hover:border-red-300 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                            >
                                                Quitar bloqueo
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* ---------------- TAB 4: REPORTES Y TARIFAS ---------------- */}
                    {tab === 'reportes' && (
                        <div className="p-5 sm:p-8 space-y-10">
                            {/* Sección Reporte Financiero y Operativo */}
                            <div>
                                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-900">Resumen de Ingresos y Ocupación</h2>
                                        <p className="text-sm text-slate-500">
                                            Calculado exclusivamente con pagos aprobados en PostgreSQL.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-end gap-2">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600">Desde</label>
                                            <input
                                                type="date"
                                                value={fechaInicioRep}
                                                onChange={(e) => setFechaInicioRep(e.target.value)}
                                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600">Hasta</label>
                                            <input
                                                type="date"
                                                value={fechaFinRep}
                                                onChange={(e) => setFechaFinRep(e.target.value)}
                                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => cargarReporte(fechaInicioRep, fechaFinRep)}
                                            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2 rounded-md transition-colors cursor-pointer"
                                        >
                                            Filtrar
                                        </button>
                                        {(fechaInicioRep || fechaFinRep) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFechaInicioRep('');
                                                    setFechaFinRep('');
                                                    cargarReporte('', '');
                                                }}
                                                className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium px-3 py-2 rounded-md transition-colors cursor-pointer"
                                            >
                                                Ver todo
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {cargandoReporte || !resumen ? (
                                    <p className="text-sm text-slate-500">Calculando indicadores...</p>
                                ) : (
                                    <>
                                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                                            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                                                <span className="text-xs font-semibold text-emerald-800">Ingresos Aprobados</span>
                                                <strong className="block text-2xl font-extrabold text-emerald-700 mt-1">
                                                    S/ {Number(resumen.ingresosTotales || 0).toFixed(2)}
                                                </strong>
                                            </div>
                                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                                <span className="text-xs font-semibold text-slate-600">Horas Vendidas</span>
                                                <strong className="block text-2xl font-extrabold text-slate-900 mt-1">
                                                    {resumen.horasVendidas} h
                                                </strong>
                                            </div>
                                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                                                <span className="text-xs font-semibold text-amber-800">Pendientes de Pago</span>
                                                <strong className="block text-2xl font-extrabold text-amber-700 mt-1">
                                                    {resumen.pendientesValidacion}
                                                </strong>
                                            </div>
                                            <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                                                <span className="text-xs font-semibold text-purple-800">Canceladas / No-Show</span>
                                                <strong className="block text-2xl font-extrabold text-purple-800 mt-1">
                                                    {resumen.canceladas} / {resumen.noShows}
                                                </strong>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                                <h3 className="text-sm font-bold text-slate-800 mb-3">Ingresos por Método de Pago</h3>
                                                {Object.keys(resumen.ingresosPorMetodo || {}).length === 0 ? (
                                                    <p className="text-xs text-slate-500">Sin pagos aprobados en el rango.</p>
                                                ) : (
                                                    <ul className="space-y-2 text-sm">
                                                        {Object.entries(resumen.ingresosPorMetodo).map(([metodo, monto]) => (
                                                            <li key={metodo} className="flex justify-between">
                                                                <span className="text-slate-600">{metodo}</span>
                                                                <strong className="text-slate-900">S/ {Number(monto).toFixed(2)}</strong>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>

                                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                                <h3 className="text-sm font-bold text-slate-800 mb-3">Ingresos por Instalación</h3>
                                                {Object.keys(resumen.ingresosPorCancha || {}).length === 0 ? (
                                                    <p className="text-xs text-slate-500">Sin pagos aprobados en el rango.</p>
                                                ) : (
                                                    <ul className="space-y-2 text-sm">
                                                        {Object.entries(resumen.ingresosPorCancha).map(([nombre, monto]) => (
                                                            <li key={nombre} className="flex justify-between">
                                                                <span className="text-slate-600">{nombre}</span>
                                                                <strong className="text-slate-900">S/ {Number(monto).toFixed(2)}</strong>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Sección Gestión de Tarifas (SOLO ADMIN) */}
                            {esAdmin && (
                                <div className="pt-8 border-t border-slate-200">
                                    <h2 className="text-xl font-bold text-slate-900 mb-1">
                                        Tarifas y Estado de Canchas (Solo Admin)
                                    </h2>
                                    <p className="text-sm text-slate-500 mb-5">
                                        Los cambios aquí actualizan automáticamente el catálogo, la tabla de tarifas y el cotizador.
                                    </p>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {canchasAdmin.map((c) => {
                                            const ed = edicionCanchas[c.id_cancha] || {
                                                precio_hora_dia: c.precio_hora_dia,
                                                precio_hora_noche: c.precio_hora_noche,
                                                estado_operativo: c.estado_operativo
                                            };
                                            return (
                                                <div
                                                    key={c.id_cancha}
                                                    className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <strong className="text-slate-900 text-sm">{c.nombre}</strong>
                                                        <span
                                                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                                                ed.estado_operativo === 'ACTIVA'
                                                                    ? 'bg-emerald-100 text-emerald-800'
                                                                    : 'bg-red-100 text-red-800'
                                                            }`}
                                                        >
                                                            {ed.estado_operativo}
                                                        </span>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className="block text-[11px] font-semibold text-slate-600">
                                                                ☀ Día (S/)
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                step="1"
                                                                value={ed.precio_hora_dia}
                                                                onChange={(e) =>
                                                                    setEdicionCanchas((prev) => ({
                                                                        ...prev,
                                                                        [c.id_cancha]: {
                                                                            ...ed,
                                                                            precio_hora_dia: e.target.value
                                                                        }
                                                                    }))
                                                                }
                                                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[11px] font-semibold text-slate-600">
                                                                ☾ Noche (S/)
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                step="1"
                                                                value={ed.precio_hora_noche}
                                                                onChange={(e) =>
                                                                    setEdicionCanchas((prev) => ({
                                                                        ...prev,
                                                                        [c.id_cancha]: {
                                                                            ...ed,
                                                                            precio_hora_noche: e.target.value
                                                                        }
                                                                    }))
                                                                }
                                                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div>
                                                        <label className="block text-[11px] font-semibold text-slate-600">
                                                            Estado operativo
                                                        </label>
                                                        <select
                                                            value={ed.estado_operativo}
                                                            onChange={(e) =>
                                                                setEdicionCanchas((prev) => ({
                                                                    ...prev,
                                                                    [c.id_cancha]: {
                                                                        ...ed,
                                                                        estado_operativo: e.target.value
                                                                    }
                                                                }))
                                                            }
                                                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
                                                        >
                                                            <option value="ACTIVA">ACTIVA</option>
                                                            <option value="INACTIVA">INACTIVA</option>
                                                        </select>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => manejarGuardarCancha(c.id_cancha)}
                                                        className="w-full bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium py-2 px-3 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Guardar cambios
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}