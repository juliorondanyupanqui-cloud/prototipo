import { useAuth } from '../context/AuthContext';
import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import Swal from 'sweetalert2';
import {
    REGEX_CELULAR_PERU,
    obtenerFechaLocalISO,
    calcularCotizacion,
    generarUrlWhatsApp,
    imprimirTicketReserva
} from '../utils/motorReservas';

const DURACIONES_RAPIDAS = [1, 1.5, 2, 3];

const obtenerHoraActual = () => {
    const ahora = new Date();
    return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
};

const CLASE_INPUT_BASE =
    'w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400 transition focus:outline-none focus:ring-2';

const obtenerClaseInput = (estado = 'normal') => {
    if (estado === 'error') {
        return `${CLASE_INPUT_BASE} border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-red-500/25`;
    }
    if (estado === 'valido') {
        return `${CLASE_INPUT_BASE} border-emerald-600 bg-emerald-50/30 focus:border-emerald-700 focus:ring-emerald-500/25`;
    }
    return `${CLASE_INPUT_BASE} border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/25`;
};

export default function PortalReservas({
    reservas,
    canchaActiva,
    setCanchaActiva,
    pestanaActiva,
    setPestanaActiva,
    onAgregarReserva,
    onEliminarReserva,
    onVaciarReservas
}) {
    const { usuario } = useAuth();

    const reservasVisibles = !usuario
        ? []
        : usuario.rol === 'ADMIN'
            ? reservas
            : reservas.filter(
                (r) =>
                    r.cliente?.telefono === usuario.telefono ||
                    r.cliente?.nombreCompleto?.toLowerCase() === usuario.nombreCompleto?.toLowerCase()
            );

    const hoyISO = useMemo(() => obtenerFechaLocalISO(), []);

    // ---------- React Hook Form (S17) ----------
    const {
        register,
        handleSubmit,
        watch,
        setValue,
        formState: { errors, isSubmitting }
    } = useForm({
        mode: 'onTouched',
        defaultValues: {
            nombre: '',
            celular: '',
            fecha: hoyISO,
            horaInicio: '19:00',
            duracion: 2,
            comentarios: ''
        }
    });

    const [celular = '', fecha, horaInicio, duracion] = watch([
        'celular',
        'fecha',
        'horaInicio',
        'duracion'
    ]);

    const [ultimaCreada, setUltimaCreada] = useState(null);
    const [filtroFecha, setFiltroFecha] = useState(hoyISO);
    const [filtroCancha, setFiltroCancha] = useState('todas');

    // Si hay sesión iniciada autocompleta; al cerrar sesión limpia los campos
    useEffect(() => {
        if (usuario) {
            setValue('nombre', usuario.nombreCompleto || usuario.nombre_completo || '');
            setValue('celular', usuario.telefono || '');
        } else {
            setValue('nombre', '');
            setValue('celular', '');
            setValue('comentarios', '');
        }
    }, [usuario, setValue]);

    // Al cambiar cancha, fecha u hora se oculta el aviso de la última reserva creada
    useEffect(() => {
        setUltimaCreada(null);
    }, [canchaActiva, fecha, horaInicio]);

    // El celular solo acepta números (máx. 9) antes de pasar a React Hook Form
    const registroCelular = register('celular', {
        required: 'El celular es obligatorio.',
        pattern: {
            value: REGEX_CELULAR_PERU,
            message: 'Debe iniciar con 9 y tener 9 dígitos.'
        }
    });

    const manejarCambioCelular = (e) => {
        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 9);
        registroCelular.onChange(e);
    };

    const estadoCelular = useMemo(() => {
        if (celular.length === 0) {
            return {
                valido: false,
                estadoInput: 'normal',
                claseTexto: 'text-xs text-slate-500',
                mensaje: 'Debe iniciar con 9 y tener 9 dígitos.'
            };
        }
        if (!celular.startsWith('9')) {
            return {
                valido: false,
                estadoInput: 'error',
                claseTexto: 'text-xs font-medium text-red-600',
                mensaje: '✖ En Perú los celulares deben empezar con el número 9.'
            };
        }
        if (celular.length < 9) {
            return {
                valido: false,
                estadoInput: 'error',
                claseTexto: 'text-xs font-medium text-red-600',
                mensaje: `Faltan ${9 - celular.length} dígito(s) (${celular.length}/9).`
            };
        }
        return {
            valido: true,
            estadoInput: 'valido',
            claseTexto: 'text-xs font-semibold text-emerald-700',
            mensaje: '✔ Número de celular peruano válido.'
        };
    }, [celular]);

    const cotizacion = useMemo(() => {
        return calcularCotizacion(canchaActiva, fecha, horaInicio, parseFloat(duracion), reservas);
    }, [canchaActiva, fecha, horaInicio, duracion, reservas]);

    // Validación de hora pasada para hoy
    const horaActualStr = obtenerHoraActual();
    const esFechaPasada = Boolean(fecha && horaInicio && fecha === hoyISO && horaInicio < horaActualStr);

    const onSubmit = async (datos) => {
        if (!cotizacion || cotizacion.conflicto) {
            Swal.fire({
                icon: 'warning',
                title: 'Horario no disponible',
                text: 'Existe un cruce de horario con otra reserva. Elige otra hora o cancha.',
                confirmButtonColor: '#0f6b2e'
            });
            return;
        }

        const { nombre, celular, fecha, horaInicio, duracion, comentarios } = datos;

        const codigoCorto = 'VID-' + Math.random().toString(36).substring(2, 6).toUpperCase();
        const nuevaReserva = {
            id: crypto.randomUUID(),
            codigo: codigoCorto,
            cliente: {
                nombreCompleto: nombre.trim(),
                telefono: celular
            },
            detallesReserva: {
                instalacionId: canchaActiva,
                instalacionNombre: cotizacion.nombreCancha,
                fechaProgramada: fecha,
                horaInicio,
                horaFin: cotizacion.horaFinFormateada,
                terminaDiaSiguiente: cotizacion.cruzoMedianoche,
                duracionHoras: parseFloat(duracion),
                inicioTimestamp: cotizacion.inicioTimestamp,
                finTimestamp: cotizacion.finTimestamp,
                notasAdicionales: comentarios.trim() || 'Ninguna'
            },
            facturacion: {
                tarifaPorHora: { dia: cotizacion.tarifaDia, noche: cotizacion.tarifaNoche },
                desgloseHoras: { horasDia: cotizacion.horasDia, horasNoche: cotizacion.horasNoche },
                subtotales: { dia: cotizacion.subtotalDia, noche: cotizacion.subtotalNoche },
                precioTotal: cotizacion.precioTotal,
                modalidadPago: '100% Pago Total',
                moneda: 'PEN'
            },
            estado: 'Pago Total (100%) por Validar',
            auditoria: { fechaCreacion: new Date().toISOString() }
        };

        await onAgregarReserva(nuevaReserva);
        setUltimaCreada(nuevaReserva);
        setFiltroFecha(fecha);
    };

    const reservasOcupacion = useMemo(() => {
        return reservas
            .filter((r) => r.detallesReserva.fechaProgramada === filtroFecha)
            .filter((r) => filtroCancha === 'todas' || r.detallesReserva.instalacionId === filtroCancha)
            .sort((a, b) => a.detallesReserva.inicioTimestamp - b.detallesReserva.inicioTimestamp);
    }, [reservas, filtroFecha, filtroCancha]);

    const sumaTotalVisible = useMemo(() => {
        return reservasVisibles.reduce((acc, r) => acc + Number(r.facturacion?.precioTotal ?? 0), 0);
    }, [reservasVisibles]);

    return (
        <section
            id="reservas"
            aria-labelledby="titulo-reservas"
            className="bg-slate-100 py-14 px-4 sm:px-6"
        >
            <div className="max-w-6xl mx-auto">
                {/* Encabezado */}
                <div className="text-center max-w-2xl mx-auto mb-10">
                    <h2
                        id="titulo-reservas"
                        className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
                    >
                        Portal de Reservas
                    </h2>
                    <p className="mt-2 text-slate-600">
                        Cotiza tu partido en tiempo real, verifica cruces de horario y gestiona tus alquileres.
                    </p>
                </div>

                {/* Contenedor principal del Portal */}
                <div
                    id="formulario-reserva"
                    className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
                >
                    {/* Barra de pestañas */}
                    <div
                        role="tablist"
                        className="grid grid-cols-1 sm:grid-cols-3 bg-slate-50 border-b border-slate-200"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={pestanaActiva === 'cotizar'}
                            onClick={() => setPestanaActiva('cotizar')}
                            className={`px-5 py-4 text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer border-b-2 ${
                                pestanaActiva === 'cotizar'
                                    ? 'bg-white text-emerald-800 border-emerald-600'
                                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <span>⚡ 1. Cotizar y Reservar</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={pestanaActiva === 'ocupacion'}
                            onClick={() => setPestanaActiva('ocupacion')}
                            className={`px-5 py-4 text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer border-b-2 ${
                                pestanaActiva === 'ocupacion'
                                    ? 'bg-white text-emerald-800 border-emerald-600'
                                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <span>📅 2. Horarios Ocupados</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={pestanaActiva === 'historial'}
                            onClick={() => setPestanaActiva('historial')}
                            className={`px-5 py-4 text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer border-b-2 ${
                                pestanaActiva === 'historial'
                                    ? 'bg-white text-emerald-800 border-emerald-600'
                                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <span>📋 3. Mis Reservas</span>
                            <span
                                className={`text-xs font-extrabold px-2 py-0.5 rounded-full ${
                                    pestanaActiva === 'historial'
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                }`}
                            >
                                {reservasVisibles.length}
                            </span>
                        </button>
                    </div>

                    {/* PESTAÑA 1: COTIZAR Y RESERVAR */}
                    {pestanaActiva === 'cotizar' && (
                        <div className="p-5 sm:p-8">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                                <h3 className="text-xl font-bold text-[#0a140f] flex items-center gap-2.5">
                                    <span className="w-1.5 h-6 bg-emerald-600 rounded-full" aria-hidden="true" />
                                    Configura tu partido
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    <span className="inline-flex items-center bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold px-3 py-1 rounded-full">
                                        ☀ Turno Día: 06:00 a 17:59
                                    </span>
                                    <span className="inline-flex items-center bg-slate-900 text-emerald-300 text-xs font-bold px-3 py-1 rounded-full">
                                        ☾ Turno Noche: 18:00 a 05:59
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                                {/* Formulario */}
                                <form
                                    onSubmit={handleSubmit(onSubmit)}
                                    noValidate
                                    className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4"
                                >
                                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                                        <label htmlFor="nombre" className="text-sm font-semibold text-slate-700">
                                            Nombre completo del responsable
                                        </label>
                                        <input
                                            type="text"
                                            id="nombre"
                                            className={obtenerClaseInput(errors.nombre ? 'error' : 'normal')}
                                            placeholder="Ej.: Julio César Rondán"
                                            aria-invalid={errors.nombre ? 'true' : 'false'}
                                            {...register('nombre', {
                                                required: 'El nombre del responsable es obligatorio.',
                                                validate: (v) => v.trim().length >= 3 || 'Escribe al menos 3 letras.',
                                                maxLength: { value: 80, message: 'Máximo 80 caracteres.' }
                                            })}
                                        />
                                        {errors.nombre && (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.nombre.message}
                                            </small>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="celular" className="text-sm font-semibold text-slate-700">
                                            WhatsApp / Celular (9 dígitos)
                                        </label>
                                        <input
                                            type="tel"
                                            id="celular"
                                            className={obtenerClaseInput(errors.celular ? 'error' : estadoCelular.estadoInput)}
                                            inputMode="numeric"
                                            maxLength={9}
                                            placeholder="Ej.: 982494280"
                                            aria-invalid={errors.celular ? 'true' : 'false'}
                                            {...registroCelular}
                                            onChange={manejarCambioCelular}
                                        />
                                        {errors.celular ? (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.celular.message}
                                            </small>
                                        ) : (
                                            <small className={estadoCelular.claseTexto}>{estadoCelular.mensaje}</small>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="tipo-cancha" className="text-sm font-semibold text-slate-700">
                                            Instalación deportiva
                                        </label>
                                        <select
                                            id="tipo-cancha"
                                            value={canchaActiva}
                                            onChange={(e) => setCanchaActiva(e.target.value)}
                                            required
                                            className={obtenerClaseInput('normal')}
                                        >
                                            <option value="">Selecciona una cancha</option>
                                            <option value="futsal1">Cancha de Futsal 1 (Día S/30 · Noche S/60)</option>
                                            <option value="futsal2">Cancha de Futsal 2 (Día S/30 · Noche S/60)</option>
                                            <option value="voley-basquet">Vóley y Básquet (Día S/30 · Noche S/35)</option>
                                        </select>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="fecha" className="text-sm font-semibold text-slate-700">
                                            Fecha del partido
                                        </label>
                                        <input
                                            type="date"
                                            id="fecha"
                                            min={hoyISO}
                                            className={obtenerClaseInput(errors.fecha ? 'error' : 'normal')}
                                            aria-invalid={errors.fecha ? 'true' : 'false'}
                                            {...register('fecha', {
                                                required: 'Elige la fecha del partido.',
                                                validate: (v) => v >= obtenerFechaLocalISO() || 'La fecha no puede ser anterior a hoy.',
                                                deps: ['horaInicio']
                                            })}
                                        />
                                        {errors.fecha && (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.fecha.message}
                                            </small>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="hora-inicio" className="text-sm font-semibold text-slate-700">
                                            Hora de inicio (Atención 24h)
                                        </label>
                                        <input
                                            type="time"
                                            id="hora-inicio"
                                            min={fecha === hoyISO ? horaActualStr : undefined}
                                            className={obtenerClaseInput(errors.horaInicio || esFechaPasada ? 'error' : 'normal')}
                                            aria-invalid={errors.horaInicio || esFechaPasada ? 'true' : 'false'}
                                            {...register('horaInicio', {
                                                required: 'Elige la hora de inicio.',
                                                validate: (v, valores) =>
                                                    valores.fecha !== obtenerFechaLocalISO() ||
                                                    v >= obtenerHoraActual() ||
                                                    'Esa hora ya pasó hoy.'
                                            })}
                                        />
                                        {errors.horaInicio && !esFechaPasada && (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.horaInicio.message}
                                            </small>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                                        <label htmlFor="duracion" className="text-sm font-semibold text-slate-700">
                                            Duración del alquiler (horas)
                                        </label>
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <div className="flex flex-wrap gap-2">
                                                {DURACIONES_RAPIDAS.map((h) => {
                                                    const activo = parseFloat(duracion) === h;
                                                    return (
                                                        <button
                                                            key={h}
                                                            type="button"
                                                            onClick={() => setValue('duracion', h, { shouldValidate: true })}
                                                            className={`px-4 py-2 rounded-lg text-sm font-bold border transition cursor-pointer ${
                                                                activo
                                                                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                                                                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                                                            }`}
                                                        >
                                                            {h}h
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <input
                                                type="number"
                                                id="duracion"
                                                min="1"
                                                max="24"
                                                step="0.5"
                                                className={`${obtenerClaseInput(errors.duracion ? 'error' : 'normal')} !w-28`}
                                                aria-invalid={errors.duracion ? 'true' : 'false'}
                                                {...register('duracion', {
                                                    valueAsNumber: true,
                                                    required: 'Indica la duración.',
                                                    min: { value: 1, message: 'La duración mínima es 1 hora.' },
                                                    max: { value: 24, message: 'La duración máxima es 24 horas.' },
                                                    validate: (v) =>
                                                        (!isNaN(v) && Number.isInteger(v * 2)) || 'Usa bloques de media hora (ej.: 1.5).'
                                                })}
                                            />
                                        </div>
                                        {errors.duracion && (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.duracion.message}
                                            </small>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                                        <label htmlFor="comentarios" className="text-sm font-semibold text-slate-700">
                                            Notas o requerimientos{' '}
                                            <span className="text-xs font-normal text-slate-400">(opcional)</span>
                                        </label>
                                        <textarea
                                            id="comentarios"
                                            rows="2"
                                            placeholder="Ej.: Campeonato relámpago, préstamo de chalecos..."
                                            className={obtenerClaseInput(errors.comentarios ? 'error' : 'normal')}
                                            {...register('comentarios', {
                                                maxLength: { value: 200, message: 'Máximo 200 caracteres.' }
                                            })}
                                        />
                                        {errors.comentarios && (
                                            <small className="text-xs font-medium text-red-600" role="alert">
                                                ✖ {errors.comentarios.message}
                                            </small>
                                        )}
                                    </div>

                                    {cotizacion?.conflicto && (
                                        <div className="sm:col-span-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl p-3.5 font-medium">
                                            ⚠ Cruce de horario: Esta cancha ya está reservada de{' '}
                                            <strong>{cotizacion.conflicto.detallesReserva.horaInicio}</strong> a{' '}
                                            <strong>{cotizacion.conflicto.detallesReserva.horaFin}</strong> (
                                            {cotizacion.conflicto.cliente.nombreCompleto}).
                                        </div>
                                    )}

                                    {esFechaPasada && (
                                        <div className="sm:col-span-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl p-3.5 font-medium">
                                            ⚠ Horario inválido: No puedes reservar a las <strong>{horaInicio}</strong>{' '}
                                            porque esa hora ya pasó hoy (son las {horaActualStr}).
                                        </div>
                                    )}

                                    <div className="sm:col-span-2 pt-2">
                                        <button
                                            type="submit"
                                            disabled={!cotizacion || Boolean(cotizacion.conflicto) || esFechaPasada || isSubmitting}
                                            className="w-full bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold py-3.5 px-6 rounded-xl shadow-sm transition cursor-pointer"
                                        >
                                            {isSubmitting ? 'Registrando...' : 'Confirmar y registrar reserva'}
                                        </button>
                                    </div>
                                </form>

                                {/* Ticket de cotización en vivo */}
                                <aside
                                    aria-live="polite"
                                    className="lg:col-span-5 bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
                                >
                                    <div className="bg-[#0a140f] text-white p-5">
                                        <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-emerald-400 mb-1">
                                            Cotización en tiempo real
                                        </span>
                                        <h4 className="text-lg font-extrabold">
                                            {cotizacion ? cotizacion.nombreCancha : 'Selecciona una cancha'}
                                        </h4>
                                        <p className="text-xs text-slate-300 mt-1">
                                            {cotizacion
                                                ? `Tarifa por hora: Día S/ ${cotizacion.tarifaDia} · Noche S/ ${cotizacion.tarifaNoche}`
                                                : 'Completa cancha, hora y duración (mín. 1h)'}
                                        </p>
                                    </div>

                                    <div className="p-5 divide-y divide-slate-200 text-sm">
                                        <div className="py-2.5 flex justify-between items-center gap-2">
                                            <span className="text-slate-600">Estado del horario</span>
                                            <strong
                                                className={
                                                    !cotizacion
                                                        ? 'text-slate-500'
                                                        : cotizacion.conflicto
                                                            ? 'text-red-600 bg-red-50 px-2.5 py-0.5 rounded-full text-xs'
                                                            : 'text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full text-xs'
                                                }
                                            >
                                                {!cotizacion ? 'Pendiente' : cotizacion.conflicto ? 'Horario Ocupado' : '✔ Disponible'}
                                            </strong>
                                        </div>

                                        <div className="py-2.5 flex justify-between items-center gap-2">
                                            <span className="text-slate-600">Fecha programada</span>
                                            <strong className="text-slate-900">
                                                {fecha ? fecha.split('-').reverse().join('/') : '--/--/----'}
                                            </strong>
                                        </div>

                                        <div className="py-2.5 flex justify-between items-center gap-2">
                                            <span className="text-slate-600">Horario calculado</span>
                                            <strong className="text-slate-900">
                                                {cotizacion
                                                    ? `${horaInicio} a ${cotizacion.horaFinFormateada}${cotizacion.cruzoMedianoche ? ' (+1 día)' : ''}`
                                                    : '--:-- a --:--'}
                                            </strong>
                                        </div>

                                        <div className="py-2.5 flex justify-between items-center gap-2">
                                            <span className="text-slate-600">Horas Turno Día (☀)</span>
                                            <strong className="text-slate-900 text-right">
                                                {cotizacion
                                                    ? `${cotizacion.horasDia} h × S/ ${cotizacion.tarifaDia} = S/ ${cotizacion.subtotalDia.toFixed(2)}`
                                                    : '0 h (S/ 0.00)'}
                                            </strong>
                                        </div>

                                        <div className="py-2.5 flex justify-between items-center gap-2">
                                            <span className="text-slate-600">Horas Turno Noche (☾)</span>
                                            <strong className="text-slate-900 text-right">
                                                {cotizacion
                                                    ? `${cotizacion.horasNoche} h × S/ ${cotizacion.tarifaNoche} = S/ ${cotizacion.subtotalNoche.toFixed(2)}`
                                                    : '0 h (S/ 0.00)'}
                                            </strong>
                                        </div>
                                    </div>

                                    <div className="bg-emerald-50 border-t border-emerald-100 px-5 py-4 flex items-center justify-between">
                                        <span className="text-sm font-bold text-emerald-950">Pago Total (100%)</span>
                                        <strong className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                                            S/ {cotizacion ? cotizacion.precioTotal.toFixed(2) : '0.00'}
                                        </strong>
                                    </div>

                                    {ultimaCreada && (
                                        <div className="m-4 bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-sm text-emerald-950">
                                            <p className="font-bold text-emerald-800">
                                                ✔ ¡Reserva {ultimaCreada.codigo} registrada!
                                            </p>
                                            <p className="mt-1 text-xs sm:text-sm">
                                                Monto total a cancelar (100%):{' '}
                                                <strong>S/ {ultimaCreada.facturacion.precioTotal.toFixed(2)}</strong>.
                                            </p>
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                <a
                                                    href={generarUrlWhatsApp(ultimaCreada)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg transition"
                                                >
                                                    📲 Enviar pago por WhatsApp
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => imprimirTicketReserva(ultimaCreada)}
                                                    className="inline-flex items-center justify-center bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-lg transition cursor-pointer"
                                                >
                                                    🖨️ Descargar Ticket PDF
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </aside>
                            </div>
                        </div>
                    )}

                    {/* PESTAÑA 2: HORARIOS OCUPADOS */}
                    {pestanaActiva === 'ocupacion' && (
                        <div className="p-5 sm:p-8">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                                <div>
                                    <h3 className="text-xl font-bold text-[#0a140f]">
                                        Horarios reservados del día
                                    </h3>
                                    <p className="text-sm text-slate-500 mt-1">
                                        Revisa qué bloques ya están ocupados antes de agendar tu encuentro.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-3">
                                    <input
                                        type="date"
                                        value={filtroFecha}
                                        onChange={(e) => setFiltroFecha(e.target.value)}
                                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                    />
                                    <select
                                        value={filtroCancha}
                                        onChange={(e) => setFiltroCancha(e.target.value)}
                                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                                    >
                                        <option value="todas">Todas las canchas</option>
                                        <option value="futsal1">Cancha de Futsal 1</option>
                                        <option value="futsal2">Cancha de Futsal 2</option>
                                        <option value="voley-basquet">Vóley y Básquet</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                {reservasOcupacion.length === 0 ? (
                                    <div className="bg-emerald-50/70 border border-dashed border-emerald-300 rounded-2xl p-8 text-center text-emerald-900">
                                        <p className="font-medium">
                                            🎉 Todas las instalaciones están 100% libres en la fecha seleccionada (
                                            <strong>{filtroFecha.split('-').reverse().join('/')}</strong>).
                                        </p>
                                    </div>
                                ) : (
                                    reservasOcupacion.map((r) => (
                                        <div
                                            key={r.id}
                                            className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-emerald-300 transition"
                                        >
                                            <div>
                                                <strong className="text-slate-900 block">
                                                    {r.detallesReserva.instalacionNombre}
                                                </strong>
                                                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                                    Reservado por: <span className="font-medium text-slate-700">{r.cliente.nombreCompleto}</span> · Código:{' '}
                                                    <span className="font-mono font-bold text-slate-700">{r.codigo}</span>
                                                </p>
                                            </div>
                                            <span className="inline-flex items-center self-start sm:self-center bg-slate-900 text-emerald-300 text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap">
                                                ⏰ {r.detallesReserva.horaInicio} a {r.detallesReserva.horaFin}
                                                {r.detallesReserva.terminaDiaSiguiente ? ' (+1d)' : ''}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* PESTAÑA 3: HISTORIAL / MIS RESERVAS */}
                    {pestanaActiva === 'historial' && (
                        <div className="p-5 sm:p-8">
                            {!usuario ? (
                                <div className="bg-emerald-50/50 border-2 border-dashed border-emerald-600/50 rounded-2xl px-6 py-10 text-center max-w-xl mx-auto">
                                    <h3 className="text-xl font-extrabold text-[#0a140f] mb-2">
                                        🔒 Inicia sesión para ver tus reservas
                                    </h3>
                                    <p className="text-sm text-slate-600 leading-relaxed">
                                        Por privacidad, el historial de reservas solo es visible para usuarios autenticados. Usa el botón{' '}
                                        <strong className="text-slate-900">"Iniciar Sesión / Registrarse"</strong> en la barra superior.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                                        <div>
                                            <h3 className="text-xl font-bold text-[#0a140f]">
                                                {usuario.rol === 'ADMIN'
                                                    ? 'Todas las reservas del complejo (Admin)'
                                                    : 'Mis reservas guardadas'}
                                            </h3>
                                            <p className="text-sm text-slate-500 mt-1">
                                                Descarga tu ticket PDF o envía tu comprobante de pago del 100% por WhatsApp.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3">
                                            <span className="bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full">
                                                Total acumulado (100%): S/ {sumaTotalVisible.toFixed(2)}
                                            </span>
                                            {usuario.rol === 'ADMIN' && reservasVisibles.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={onVaciarReservas}
                                                    className="border border-red-300 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600 text-xs font-bold px-3.5 py-1.5 rounded-lg transition cursor-pointer"
                                                >
                                                    Vaciar todo
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {reservasVisibles.length === 0 ? (
                                        <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-8 text-center text-slate-600">
                                            <p>
                                                Aún no tienes reservas registradas con tu cuenta (
                                                <strong>{usuario.telefono}</strong>).
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            {[...reservasVisibles].reverse().map((r) => {
                                                const hDia = r.facturacion?.desgloseHoras?.horasDia ?? r.facturacion?.horasDia ?? 0;
                                                const hNoche = r.facturacion?.desgloseHoras?.horasNoche ?? r.facturacion?.horasNoche ?? 0;
                                                const total = Number(r.facturacion?.precioTotal ?? 0);

                                                return (
                                                    <article
                                                        key={r.id}
                                                        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4"
                                                    >
                                                        <div>
                                                            <div className="flex items-start justify-between gap-3 pb-3 mb-3 border-b border-slate-100">
                                                                <h4 className="font-bold text-slate-900 text-base">
                                                                    {r.detallesReserva?.instalacionNombre || 'Instalación'}
                                                                </h4>
                                                                <span className="font-mono text-xs font-bold bg-slate-900 text-emerald-300 px-2.5 py-1 rounded-md shrink-0">
                                                                    {r.codigo}
                                                                </span>
                                                            </div>

                                                            <div className="space-y-1.5 text-sm text-slate-600">
                                                                <p>
                                                                    <strong className="text-slate-800">Cliente:</strong>{' '}
                                                                    {r.cliente?.nombreCompleto} ({r.cliente?.telefono})
                                                                </p>
                                                                <p>
                                                                    <strong className="text-slate-800">Fecha:</strong>{' '}
                                                                    {r.detallesReserva?.fechaProgramada?.split('-').reverse().join('/')} ·{' '}
                                                                    <strong className="text-slate-800">Horario:</strong>{' '}
                                                                    {r.detallesReserva?.horaInicio} a {r.detallesReserva?.horaFin}
                                                                </p>
                                                                <p>
                                                                    <strong className="text-slate-800">
                                                                        Desglose ({r.detallesReserva?.duracionHoras}h):
                                                                    </strong>{' '}
                                                                    ☀ Día {hDia}h | ☾ Noche {hNoche}h
                                                                </p>
                                                                <p>
                                                                    <strong className="text-slate-800">Estado:</strong>{' '}
                                                                    <span className="inline-block bg-amber-100 text-amber-900 text-xs font-semibold px-2 py-0.5 rounded">
                                                                        {r.estado}
                                                                    </span>
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                                                            <strong className="text-xl font-extrabold text-emerald-700">
                                                                S/ {total.toFixed(2)}
                                                            </strong>
                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => imprimirTicketReserva(r)}
                                                                    className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
                                                                >
                                                                    🖨️ Ticket
                                                                </button>
                                                                <a
                                                                    href={generarUrlWhatsApp(r)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
                                                                >
                                                                    WhatsApp
                                                                </a>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onEliminarReserva(r.id)}
                                                                    className="border border-red-300 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600 text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
                                                                >
                                                                    Anular
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Aviso de pago Yape / Plin */}
                <aside className="mt-8 bg-[#0a140f] text-white rounded-2xl p-6 sm:p-7 border border-emerald-800/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h3 className="text-lg font-extrabold text-emerald-400">
                            Pago total para confirmar reserva (100%)
                        </h3>
                        <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                            Toda reserva se confirma con el pago del 100% del monto cotizado vía Yape o Plin al número oficial{' '}
                            <strong className="text-white">982 494 280</strong>.
                        </p>
                    </div>
                    <span className="inline-flex items-center justify-center bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-mono font-bold px-4 py-2 rounded-xl text-sm shrink-0">
                        📱 982 494 280
                    </span>
                </aside>
            </div>
        </section>
    );
}