import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import Swal from 'sweetalert2';
import { useAuth } from '../context/AuthContext';
import { useReservas } from '../context/ReservasContext';
import {
    CANCHAS,
    REGEX_CELULAR_PERU,
    obtenerFechaLocalISO,
    generarUrlWhatsApp,
    imprimirTicketReserva
} from '../utils/motorReservas';

const DURACIONES_RAPIDAS = [1, 1.5, 2, 3, 4];

const ESTADOS_ESTILO = {
    PENDIENTE_VALIDACION: {
        texto: 'Pendiente de validación',
        clase: 'bg-amber-100 text-amber-900 border border-amber-200'
    },
    CONFIRMADA: {
        texto: 'Confirmada',
        clase: 'bg-emerald-100 text-emerald-900 border border-emerald-200'
    },
    COMPLETADA: {
        texto: 'Completada',
        clase: 'bg-sky-100 text-sky-900 border border-sky-200'
    },
    CANCELADA_CLIENTE: {
        texto: 'Cancelada por cliente',
        clase: 'bg-red-100 text-red-800 border border-red-200'
    },
    CANCELADA_COMPLEJO: {
        texto: 'Cancelada por complejo',
        clase: 'bg-red-100 text-red-800 border border-red-200'
    },
    NO_SHOW: {
        texto: 'No asistió (No-Show)',
        clase: 'bg-purple-100 text-purple-900 border border-purple-200'
    },
    EXPIRADA: {
        texto: 'Expirada',
        clase: 'bg-slate-200 text-slate-700 border border-slate-300'
    }
};

const obtenerHoraActual = () => {
    const ahora = new Date();
    return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
};

const obtenerFechaMaxClienteISO = () => {
    const limite = new Date();
    limite.setDate(limite.getDate() + 30);
    const yyyy = limite.getFullYear();
    const mm = String(limite.getMonth() + 1).padStart(2, '0');
    const dd = String(limite.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

// Cotizador en vivo sincronizado con la lógica del servidor (bloques de 30 min, UTC-5)
const calcularCotizacionEnVivo = (canchaObj, fechaStr, horaInicioStr, duracionHoras, reservas, bloqueos) => {
    if (!canchaObj || !fechaStr || !horaInicioStr || isNaN(duracionHoras) || duracionHoras < 1) {
        return null;
    }

    const [horaIni, minIni] = String(horaInicioStr).split(':').map(Number);
    if (isNaN(horaIni) || isNaN(minIni)) return null;

    const pasos = Math.round(duracionHoras * 2);
    let horasDia = 0;
    let horasNoche = 0;

    for (let i = 0; i < pasos; i++) {
        const minutosTotales = (horaIni * 60 + minIni + i * 30) % 1440;
        const horaBloque = Math.floor(minutosTotales / 60);
        if (horaBloque >= 6 && horaBloque < 18) {
            horasDia += 0.5;
        } else {
            horasNoche += 0.5;
        }
    }

    const minutosFinTotales = horaIni * 60 + minIni + Math.round(duracionHoras * 60);
    const cruzoMedianoche = minutosFinTotales >= 1440;
    const minutosFinDia = minutosFinTotales % 1440;
    const hhFin = String(Math.floor(minutosFinDia / 60)).padStart(2, '0');
    const mmFin = String(minutosFinDia % 60).padStart(2, '0');

    const inicioTimestamp = new Date(`${fechaStr}T${horaInicioStr}:00-05:00`).getTime();
    const finTimestamp = inicioTimestamp + Math.round(duracionHoras * 3600000);

    const tarifaDia = Number(canchaObj.dia);
    const tarifaNoche = Number(canchaObj.noche);
    const subtotalDia = Number((horasDia * tarifaDia).toFixed(2));
    const subtotalNoche = Number((horasNoche * tarifaNoche).toFixed(2));
    const precioTotal = Number((subtotalDia + subtotalNoche).toFixed(2));

    const conflictoReserva = (reservas || []).find((r) => {
        if (r.detallesReserva?.instalacionId !== canchaObj.id) return false;
        return inicioTimestamp < r.detallesReserva.finTimestamp && finTimestamp > r.detallesReserva.inicioTimestamp;
    });

    const conflictoBloqueo = (bloqueos || []).find((b) => {
        if (b.instalacionId !== canchaObj.id) return false;
        return inicioTimestamp < b.finTimestamp && finTimestamp > b.inicioTimestamp;
    });

    return {
        nombreCancha: canchaObj.nombre,
        tarifaDia,
        tarifaNoche,
        horasDia,
        horasNoche,
        subtotalDia,
        subtotalNoche,
        precioTotal,
        horaFinFormateada: `${hhFin}:${mmFin}`,
        cruzoMedianoche,
        inicioTimestamp,
        finTimestamp,
        conflicto: conflictoReserva || null,
        conflictoBloqueo: conflictoBloqueo || null
    };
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
    reservas: reservasProp,
    canchaActiva: canchaActivaProp,
    setCanchaActiva: setCanchaActivaProp,
    pestanaActiva: pestanaActivaProp,
    setPestanaActiva: setPestanaActivaProp,
    onAgregarReserva,
    onEliminarReserva
}) {
    const { usuario, esStaff } = useAuth();
    const ctx = useReservas();

    // Usa datos reales del contexto y mantiene compatibilidad con props existentes
    const reservas = reservasProp ?? ctx.reservas;
    const canchaActiva = canchaActivaProp ?? ctx.canchaActiva;
    const setCanchaActiva = setCanchaActivaProp ?? ctx.setCanchaActiva;
    const pestanaActiva = pestanaActivaProp ?? ctx.pestanaActiva;
    const setPestanaActiva = setPestanaActivaProp ?? ctx.setPestanaActiva;
    const agregarReserva = onAgregarReserva ?? ctx.agregarReserva;
    const cancelarReserva = onEliminarReserva ?? ctx.cancelarReserva;
    const { canchas, historial, bloqueos } = ctx;

    const listaCanchas = useMemo(() => {
        if (canchas && canchas.length > 0) {
            return canchas.map((c) => ({
                id: c.codigo_interno,
                nombre: c.nombre,
                dia: Number(c.precio_hora_dia),
                noche: Number(c.precio_hora_noche)
            }));
        }
        return Object.values(CANCHAS);
    }, [canchas]);

    const canchaSeleccionadaObj = useMemo(
        () => listaCanchas.find((c) => c.id === canchaActiva) || null,
        [listaCanchas, canchaActiva]
    );

    // Historial completo desde el servidor (GET /reservas/historial)
    const reservasVisibles = !usuario ? [] : historial;

    const hoyISO = useMemo(() => obtenerFechaLocalISO(), []);
    const fechaMaxISO = useMemo(() => (esStaff ? undefined : obtenerFechaMaxClienteISO()), [esStaff]);
    const maxHorasPermitidas = esStaff ? 24 : 4;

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
            metodoPago: 'YAPE',
            numeroOperacion: '',
            pagoInmediato: false,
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

    // Autocompleta si hay sesión; limpia si cierra sesión
    useEffect(() => {
        if (usuario) {
            setValue('nombre', usuario.nombreCompleto || usuario.nombre_completo || '');
            setValue('celular', usuario.telefono || '');
        } else {
            setValue('nombre', '');
            setValue('celular', '');
            setValue('comentarios', '');
            setValue('numeroOperacion', '');
            setValue('pagoInmediato', false);
        }
    }, [usuario, setValue]);

    useEffect(() => {
        setUltimaCreada(null);
    }, [canchaActiva, fecha, horaInicio]);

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
        return calcularCotizacionEnVivo(
            canchaSeleccionadaObj,
            fecha,
            horaInicio,
            parseFloat(duracion),
            reservas,
            bloqueos
        );
    }, [canchaSeleccionadaObj, fecha, horaInicio, duracion, reservas, bloqueos]);

    const horaActualStr = obtenerHoraActual();
    const esFechaPasada = Boolean(fecha && horaInicio && fecha === hoyISO && horaInicio < horaActualStr);
    const tieneBloqueoOConflicto = Boolean(cotizacion?.conflicto || cotizacion?.conflictoBloqueo);

    const onSubmit = async (datos) => {
        if (!cotizacion || tieneBloqueoOConflicto) {
            Swal.fire({
                icon: 'warning',
                title: 'Horario no disponible',
                text: cotizacion?.conflictoBloqueo
                    ? `La cancha está bloqueada por: ${cotizacion.conflictoBloqueo.motivo}.`
                    : 'Existe un cruce de horario con otra reserva. Elige otra hora o cancha.',
                confirmButtonColor: '#0f6b2e'
            });
            return;
        }

        const {
            nombre,
            celular: tel,
            fecha: fechaForm,
            horaInicio: horaForm,
            duracion: durForm,
            metodoPago,
            numeroOperacion,
            pagoInmediato,
            comentarios
        } = datos;

        const codigoCorto = 'VID-' + Math.random().toString(36).substring(2, 6).toUpperCase();
        const payload = {
            codigo: codigoCorto,
            metodoPago,
            numeroOperacion: numeroOperacion?.trim() || undefined,
            pagoInmediato: Boolean(esStaff && pagoInmediato),
            cliente: {
                nombreCompleto: nombre.trim(),
                telefono: tel
            },
            detallesReserva: {
                instalacionId: canchaActiva,
                instalacionNombre: cotizacion.nombreCancha,
                fechaProgramada: fechaForm,
                horaInicio: horaForm,
                horaFin: cotizacion.horaFinFormateada,
                terminaDiaSiguiente: cotizacion.cruzoMedianoche,
                duracionHoras: parseFloat(durForm),
                inicioTimestamp: cotizacion.inicioTimestamp,
                finTimestamp: cotizacion.finTimestamp,
                notasAdicionales: comentarios.trim() || 'Ninguna'
            },
            facturacion: {
                precioTotal: cotizacion.precioTotal,
                moneda: 'PEN'
            }
        };

        try {
            const guardada = await agregarReserva(payload);
            setUltimaCreada(guardada || payload);
            setFiltroFecha(fechaForm);
            setValue('comentarios', '');
            setValue('numeroOperacion', '');
            setValue('pagoInmediato', false);
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'No se pudo registrar la reserva',
                text: error.message || 'Verifica los datos e inténtalo nuevamente.',
                confirmButtonColor: '#0f6b2e'
            });
        }
    };

    const reservasOcupacion = useMemo(() => {
        return reservas
            .filter((r) => r.detallesReserva?.fechaProgramada === filtroFecha)
            .filter((r) => filtroCancha === 'todas' || r.detallesReserva?.instalacionId === filtroCancha)
            .sort((a, b) => a.detallesReserva.inicioTimestamp - b.detallesReserva.inicioTimestamp);
    }, [reservas, filtroFecha, filtroCancha]);

    const bloqueosOcupacion = useMemo(() => {
        return (bloqueos || [])
            .filter((b) => b.fechaProgramada === filtroFecha)
            .filter((b) => filtroCancha === 'todas' || b.instalacionId === filtroCancha)
            .sort((a, b) => a.inicioTimestamp - b.inicioTimestamp);
    }, [bloqueos, filtroFecha, filtroCancha]);

    const sumaTotalVisible = useMemo(() => {
        return reservasVisibles
            .filter((r) => ['PENDIENTE_VALIDACION', 'CONFIRMADA', 'COMPLETADA'].includes(r.estado))
            .reduce((acc, r) => acc + Number(r.facturacion?.precioTotal ?? 0), 0);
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
                        Cotiza tu partido en tiempo real, verifica cruces o bloqueos y gestiona tus alquileres.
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
                            className={`px-5 py-3.5 text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer border-b-2 ${
                                pestanaActiva === 'cotizar'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Cotizar y reservar</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={pestanaActiva === 'ocupacion'}
                            onClick={() => setPestanaActiva('ocupacion')}
                            className={`px-5 py-3.5 text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer border-b-2 ${
                                pestanaActiva === 'ocupacion'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>Horarios ocupados</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={pestanaActiva === 'historial'}
                            onClick={() => setPestanaActiva('historial')}
                            className={`px-5 py-3.5 text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer border-b-2 ${
                                pestanaActiva === 'historial'
                                    ? 'bg-white text-emerald-900 font-semibold border-emerald-800'
                                    : 'text-slate-600 font-medium border-transparent hover:text-slate-900 hover:bg-slate-100/70'
                            }`}
                        >
                            <span>{esStaff ? 'Historial del complejo' : 'Mis reservas'}</span>
                            <span
                                className={`text-xs font-medium px-2 py-0.5 rounded ${
                                    pestanaActiva === 'historial'
                                        ? 'bg-emerald-100 text-emerald-900'
                                        : 'bg-slate-200/80 text-slate-600'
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
                                            {listaCanchas.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.nombre} (Día S/{c.dia} · Noche S/{c.noche})
                                                </option>
                                            ))}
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
                                            max={fechaMaxISO}
                                            className={obtenerClaseInput(errors.fecha ? 'error' : 'normal')}
                                            aria-invalid={errors.fecha ? 'true' : 'false'}
                                            {...register('fecha', {
                                                required: 'Elige la fecha del partido.',
                                                validate: (v) => {
                                                    if (v < obtenerFechaLocalISO()) return 'La fecha no puede ser anterior a hoy.';
                                                    if (!esStaff && fechaMaxISO && v > fechaMaxISO) {
                                                        return 'Máximo 30 días de anticipación.';
                                                    }
                                                    return true;
                                                },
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
                                            Duración del alquiler (horas · máx. {maxHorasPermitidas}h)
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
                                                            className={`px-3.5 py-1.5 rounded-md text-sm font-medium border transition-colors cursor-pointer ${
                                                                activo
                                                                    ? 'bg-slate-900 text-white border-slate-900'
                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-slate-400'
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
                                                max={maxHorasPermitidas}
                                                step="0.5"
                                                className={`${obtenerClaseInput(errors.duracion ? 'error' : 'normal')} !w-28`}
                                                aria-invalid={errors.duracion ? 'true' : 'false'}
                                                {...register('duracion', {
                                                    valueAsNumber: true,
                                                    required: 'Indica la duración.',
                                                    min: { value: 1, message: 'La duración mínima es 1 hora.' },
                                                    max: {
                                                        value: maxHorasPermitidas,
                                                        message: `La duración máxima permitida es ${maxHorasPermitidas} horas.`
                                                    },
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

                                    {/* Medio de pago y operación */}
                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="metodo-pago" className="text-sm font-semibold text-slate-700">
                                            Método de pago (100%)
                                        </label>
                                        <select
                                            id="metodo-pago"
                                            className={obtenerClaseInput('normal')}
                                            {...register('metodoPago')}
                                        >
                                            <option value="YAPE">Yape (982 494 280)</option>
                                            <option value="PLIN">Plin (982 494 280)</option>
                                            {esStaff && <option value="EFECTIVO">Efectivo en caja</option>}
                                        </select>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="numero-operacion" className="text-sm font-semibold text-slate-700">
                                            N.º de operación{' '}
                                            <span className="text-xs font-normal text-slate-400">(opcional)</span>
                                        </label>
                                        <input
                                            type="text"
                                            id="numero-operacion"
                                            maxLength={50}
                                            placeholder="Ej.: 04581293"
                                            className={obtenerClaseInput('normal')}
                                            {...register('numeroOperacion')}
                                        />
                                    </div>

                                    {esStaff && (
                                        <div className="sm:col-span-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-3">
                                            <input
                                                type="checkbox"
                                                id="pago-inmediato"
                                                className="w-4 h-4 accent-emerald-700 cursor-pointer"
                                                {...register('pagoInmediato')}
                                            />
                                            <label
                                                htmlFor="pago-inmediato"
                                                className="text-xs sm:text-sm font-semibold text-emerald-950 cursor-pointer"
                                            >
                                                Pago verificado en mostrador (confirmar reserva y aprobar pago inmediatamente)
                                            </label>
                                        </div>
                                    )}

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

                                    {cotizacion?.conflictoBloqueo && (
                                        <div className="sm:col-span-2 bg-amber-50 border border-amber-300 text-amber-950 text-sm rounded-xl p-3.5 font-medium">
                                            🚧 Cancha bloqueada de{' '}
                                            <strong>{cotizacion.conflictoBloqueo.horaInicio}</strong> a{' '}
                                            <strong>{cotizacion.conflictoBloqueo.horaFin}</strong>:{' '}
                                            {cotizacion.conflictoBloqueo.motivo}.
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
                                            disabled={!cotizacion || tieneBloqueoOConflicto || esFechaPasada || isSubmitting}
                                            className="w-full bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-semibold py-3 px-5 rounded-md transition-colors cursor-pointer"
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
                                                        : cotizacion.conflictoBloqueo
                                                            ? 'text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full text-xs'
                                                            : cotizacion.conflicto
                                                                ? 'text-red-600 bg-red-50 px-2.5 py-0.5 rounded-full text-xs'
                                                                : 'text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full text-xs'
                                                }
                                            >
                                                {!cotizacion
                                                    ? 'Pendiente'
                                                    : cotizacion.conflictoBloqueo
                                                        ? '🚧 Bloqueado'
                                                        : cotizacion.conflicto
                                                            ? 'Horario Ocupado'
                                                            : '✔ Disponible'}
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
                                                <strong>S/ {Number(ultimaCreada.facturacion?.precioTotal ?? 0).toFixed(2)}</strong>.
                                            </p>
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                <a
                                                    href={generarUrlWhatsApp(ultimaCreada)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center justify-center bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium px-3.5 py-2 rounded-md transition-colors"
                                                >
                                                    Enviar pago por WhatsApp
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => imprimirTicketReserva(ultimaCreada)}
                                                    className="inline-flex items-center justify-center bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-medium px-3.5 py-2 rounded-md transition-colors cursor-pointer"
                                                >
                                                    Descargar ticket PDF
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </aside>
                            </div>
                        </div>
                    )}

                    {/* PESTAÑA 2: HORARIOS OCUPADOS Y BLOQUEOS */}
                    {pestanaActiva === 'ocupacion' && (
                        <div className="p-5 sm:p-8">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                                <div>
                                    <h3 className="text-xl font-bold text-[#0a140f]">
                                        Horarios ocupados y bloqueos del día
                                    </h3>
                                    <p className="text-sm text-slate-500 mt-1">
                                        Revisa qué bloques ya están reservados o cerrados por mantenimiento/clima.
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
                                        {listaCanchas.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.nombre}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                {/* Bloqueos operativos del día */}
                                {bloqueosOcupacion.map((b) => (
                                    <div
                                        key={`blq-${b.id}`}
                                        className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                    >
                                        <div>
                                            <strong className="text-amber-950 block">
                                                🚧 {b.instalacionNombre} (Bloqueo operativo)
                                            </strong>
                                            <p className="text-xs sm:text-sm text-amber-900 mt-0.5">
                                                Motivo: <span className="font-semibold">{b.motivo}</span>
                                            </p>
                                        </div>
                                        <span className="inline-flex items-center self-start sm:self-center bg-amber-900 text-amber-100 text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap">
                                            🚫 {b.horaInicio} a {b.horaFin}
                                        </span>
                                    </div>
                                ))}

                                {/* Reservas activas del día */}
                                {reservasOcupacion.length === 0 && bloqueosOcupacion.length === 0 ? (
                                    <div className="bg-emerald-50/70 border border-dashed border-emerald-300 rounded-2xl p-8 text-center text-emerald-900">
                                        <p className="font-medium">
                                            🎉 Todas las instalaciones están 100% libres en la fecha seleccionada (
                                            <strong>{filtroFecha.split('-').reverse().join('/')}</strong>).
                                        </p>
                                    </div>
                                ) : (
                                    reservasOcupacion.map((r) => {
                                        const badge = ESTADOS_ESTILO[r.estado] || {
                                            texto: r.estado,
                                            clase: 'bg-slate-200 text-slate-700'
                                        };
                                        return (
                                            <div
                                                key={r.id}
                                                className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-emerald-300 transition"
                                            >
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <strong className="text-slate-900">
                                                            {r.detallesReserva.instalacionNombre}
                                                        </strong>
                                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badge.clase}`}>
                                                            {badge.texto}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                                        Reservado por:{' '}
                                                        <span className="font-medium text-slate-700">
                                                            {r.cliente.nombreCompleto}
                                                        </span>{' '}
                                                        · Código:{' '}
                                                        <span className="font-mono font-bold text-slate-700">{r.codigo}</span>
                                                    </p>
                                                </div>
                                                <span className="inline-flex items-center self-start sm:self-center bg-slate-900 text-emerald-300 text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap">
                                                    ⏰ {r.detallesReserva.horaInicio} a {r.detallesReserva.horaFin}
                                                    {r.detallesReserva.terminaDiaSiguiente ? ' (+1d)' : ''}
                                                </span>
                                            </div>
                                        );
                                    })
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
                                                {esStaff
                                                    ? `Historial completo del complejo (${usuario.rol})`
                                                    : 'Mis reservas guardadas'}
                                            </h3>
                                            <p className="text-sm text-slate-500 mt-1">
                                                Descarga tu ticket PDF, revisa el estado de tu pago o cancela dentro del plazo permitido.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3">
                                            <span className="bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full">
                                                Total vigente: S/ {sumaTotalVisible.toFixed(2)}
                                            </span>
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
                                            {reservasVisibles.map((r) => {
                                                const hDia = r.facturacion?.desgloseHoras?.horasDia ?? r.facturacion?.horasDia ?? 0;
                                                const hNoche = r.facturacion?.desgloseHoras?.horasNoche ?? r.facturacion?.horasNoche ?? 0;
                                                const total = Number(r.facturacion?.precioTotal ?? 0);
                                                const badge = ESTADOS_ESTILO[r.estado] || {
                                                    texto: r.estado,
                                                    clase: 'bg-amber-100 text-amber-900'
                                                };
                                                const puedeCancelar = ['PENDIENTE_VALIDACION', 'CONFIRMADA'].includes(r.estado);
                                                const pagoPrincipal = r.pagos?.[0];
                                                const tieneNotas =
                                                    r.detallesReserva?.notasAdicionales &&
                                                    r.detallesReserva.notasAdicionales !== 'Ninguna';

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
                                                                {pagoPrincipal && (
                                                                    <p>
                                                                        <strong className="text-slate-800">Pago:</strong>{' '}
                                                                        {pagoPrincipal.metodoPago} ({pagoPrincipal.estadoPago})
                                                                        {pagoPrincipal.numeroOperacion
                                                                            ? ` · Op. ${pagoPrincipal.numeroOperacion}`
                                                                            : ''}
                                                                    </p>
                                                                )}
                                                                {tieneNotas && (
                                                                    <p>
                                                                        <strong className="text-slate-800">Notas:</strong>{' '}
                                                                        {r.detallesReserva.notasAdicionales}
                                                                    </p>
                                                                )}
                                                                <p>
                                                                    <strong className="text-slate-800">Estado:</strong>{' '}
                                                                    <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${badge.clase}`}>
                                                                        {badge.texto}
                                                                    </span>
                                                                </p>
                                                                {r.motivoCancelacion && (
                                                                    <p className="text-xs text-red-700 bg-red-50 rounded-lg px-2.5 py-1.5">
                                                                        <strong>Motivo:</strong> {r.motivoCancelacion}
                                                                    </p>
                                                                )}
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
                                                                    className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                                >
                                                                    Ticket PDF
                                                                </button>
                                                                <a
                                                                    href={generarUrlWhatsApp(r)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium px-3 py-1.5 rounded-md transition-colors"
                                                                >
                                                                    WhatsApp
                                                                </a>
                                                                {puedeCancelar && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => cancelarReserva(r.id)}
                                                                        className="bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 text-xs font-medium px-3 py-1.5 rounded-md transition-colors cursor-pointer"
                                                                    >
                                                                        Cancelar
                                                                    </button>
                                                                )}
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