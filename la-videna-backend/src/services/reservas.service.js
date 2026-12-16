import { ReservasRepository } from '../repositories/reservas.repository.js';
import { crearError } from '../middlewares/error.middleware.js';
import {
    REGEX_CELULAR_PERU,
    ESTADOS_RESERVA,
    ESTADOS_LIBERADOS,
    METODOS_PAGO,
    calcularTarifaServidor
} from '../utils/motorBackend.js';

const esPersonal = (usuarioAuth) =>
    usuarioAuth && ['ADMIN', 'ENCARGADO'].includes(usuarioAuth.rol);

const formatearReserva = (r, mostrarContacto = true) => {
    const precioTotal = Number(r.precio_total || 0);
    const duracion = Number(r.duracion_horas || 1);
    const tarifaDia = Number(r.cancha?.precio_hora_dia || 30);
    const tarifaNoche = Number(r.cancha?.precio_hora_noche || 60);

    const desglose = calcularTarifaServidor(
        r.fecha_programada,
        r.hora_inicio,
        duracion,
        tarifaDia,
        tarifaNoche
    );

    return {
        id: r.id_reserva,
        codigo: r.codigo_ticket,
        estado: r.estado,
        motivoCancelacion: r.motivo_cancelacion || null,
        cliente: {
            id: r.id_usuario,
            nombreCompleto: r.usuario?.nombre_completo || 'Cliente',
            telefono: mostrarContacto ? (r.usuario?.telefono || '900000000') : '*********'
        },
        detallesReserva: {
            instalacionId: r.cancha?.codigo_interno || 'futsal1',
            instalacionNombre: r.cancha?.nombre || 'Cancha La Videna',
            fechaProgramada: r.fecha_programada,
            horaInicio: r.hora_inicio,
            horaFin: r.hora_fin,
            terminaDiaSiguiente: desglose.cruzoMedianoche,
            duracionHoras: duracion,
            inicioTimestamp: Number(r.inicio_timestamp),
            finTimestamp: Number(r.fin_timestamp),
            notasAdicionales: r.notas_adicionales || 'Ninguna'
        },
        facturacion: {
            desgloseHoras: {
                horasDia: desglose.horasDia,
                horasNoche: desglose.horasNoche
            },
            horasDia: desglose.horasDia,
            horasNoche: desglose.horasNoche,
            costoDia: desglose.subtotalDia,
            costoNoche: desglose.subtotalNoche,
            precioTotal,
            moneda: 'PEN'
        },
        pagos: (r.pagos || []).map((p) => ({
            id: p.id_pago,
            monto: Number(p.monto),
            metodoPago: p.metodo_pago,
            numeroOperacion: p.numero_operacion,
            estadoPago: p.estado_pago,
            motivoAnulacion: p.motivo_anulacion,
            fechaPago: p.fecha_pago
        })),
        auditoria: {
            fechaCreacion: r.creado_en,
            fechaCreacionFormateada: new Date(r.creado_en).toLocaleString('es-PE')
        }
    };
};

export const ReservasService = {
    listarCanchas: async (usuarioAuth, incluirInactivas = false) => {
        const soloActivas = !(incluirInactivas && usuarioAuth?.rol === 'ADMIN');
        const canchas = await ReservasRepository.listarCanchas(soloActivas);
        return canchas.map((c) => ({
            ...c,
            precio_hora_dia: Number(c.precio_hora_dia),
            precio_hora_noche: Number(c.precio_hora_noche)
        }));
    },

    actualizarCancha: async (idParam, { precio_hora_dia, precio_hora_noche, estado_operativo }) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) {
            throw crearError(400, 'INVALID_ID', 'El ID de cancha debe ser numérico.');
        }

        const data = {};
        if (precio_hora_dia !== undefined) {
            if (Number(precio_hora_dia) <= 0) throw crearError(400, 'VALIDATION_ERROR', 'La tarifa de día debe ser mayor a 0.');
            data.precio_hora_dia = Number(precio_hora_dia);
        }
        if (precio_hora_noche !== undefined) {
            if (Number(precio_hora_noche) <= 0) throw crearError(400, 'VALIDATION_ERROR', 'La tarifa de noche debe ser mayor a 0.');
            data.precio_hora_noche = Number(precio_hora_noche);
        }
        if (estado_operativo !== undefined) {
            if (!['ACTIVA', 'INACTIVA'].includes(estado_operativo)) {
                throw crearError(400, 'VALIDATION_ERROR', 'El estado operativo debe ser ACTIVA o INACTIVA.');
            }
            data.estado_operativo = estado_operativo;
        }

        if (Object.keys(data).length === 0) {
            throw crearError(400, 'VALIDATION_ERROR', 'No se enviaron campos válidos para actualizar.');
        }

        return ReservasRepository.actualizarCancha(idNum, data);
    },

    listarReservas: async (usuarioAuth, incluirCanceladas = false) => {
        const staff = esPersonal(usuarioAuth);

        // Por defecto devuelve reservas activas para que el cotizador y horarios ocupados no marquen cruces con canceladas
        const where = (incluirCanceladas && staff)
            ? undefined
            : { estado: { notIn: ESTADOS_LIBERADOS } };

        const reservas = await ReservasRepository.listarReservas(where);

        return reservas.map((r) => {
            const esDueno = usuarioAuth && r.id_usuario === usuarioAuth.id;
            return formatearReserva(r, Boolean(staff || esDueno));
        });
    },

    listarMisReservas: async (usuarioAuth) => {
        const staff = esPersonal(usuarioAuth);
        const where = staff ? undefined : { id_usuario: usuarioAuth.id };
        const reservas = await ReservasRepository.listarReservas(where);
        return reservas.map((r) => formatearReserva(r, true));
    },

    crearReserva: async (body, usuarioAuth) => {
        const d = body?.detallesReserva;
        const c = body?.cliente;

        if (!d || !c || !d.instalacionId || !d.fechaProgramada || !d.horaInicio || !c.nombreCompleto || !c.telefono) {
            throw crearError(400, 'VALIDATION_ERROR', 'Datos incompletos del cliente o de la reserva.');
        }

        const telefonoLimpio = String(c.telefono).trim();
        if (!REGEX_CELULAR_PERU.test(telefonoLimpio)) {
            throw crearError(400, 'VALIDATION_ERROR', 'El celular debe iniciar con 9 y tener 9 dígitos.');
        }

        const staff = esPersonal(usuarioAuth);
        const duracion = Number(d.duracionHoras);
        const maxHoras = staff ? 24 : 4;

        if (isNaN(duracion) || duracion < 1 || duracion > maxHoras || !Number.isInteger(duracion * 2)) {
            throw crearError(
                400,
                'INVALID_DURATION',
                `La duración debe ser entre 1 y ${maxHoras} horas en bloques de media hora (0.5h).`
            );
        }

        const canchaDB = await ReservasRepository.buscarCanchaPorCodigo(d.instalacionId);
        if (!canchaDB) {
            throw crearError(404, 'NOT_FOUND', `La cancha '${d.instalacionId}' no existe en la base de datos.`);
        }
        if (canchaDB.estado_operativo !== 'ACTIVA') {
            throw crearError(400, 'COURT_INACTIVE', 'Esta cancha se encuentra temporalmente inactiva.');
        }

        const calculo = calcularTarifaServidor(
            d.fechaProgramada,
            d.horaInicio,
            duracion,
            canchaDB.precio_hora_dia,
            canchaDB.precio_hora_noche
        );

        if (isNaN(calculo.inicioTimestamp)) {
            throw crearError(400, 'INVALID_DATETIME', 'Fecha u hora de inicio con formato inválido.');
        }

        const ahora = Date.now();
        const anticipacionMinMs = staff ? -2 * 60 * 1000 : 15 * 60 * 1000;
        const maxAnticipacionMs = 30 * 24 * 60 * 60 * 1000;

        if (calculo.inicioTimestamp < ahora + anticipacionMinMs) {
            throw crearError(
                400,
                'PAST_DATETIME',
                staff
                    ? 'No es posible registrar una reserva en una fecha u hora que ya pasó.'
                    : 'Debes reservar con al menos 15 minutos de anticipación.'
            );
        }

        if (!staff && calculo.inicioTimestamp > ahora + maxAnticipacionMs) {
            throw crearError(400, 'TOO_FAR_AHEAD', 'Solo se permite reservar con un máximo de 30 días de anticipación.');
        }

        const pagoInmediato = Boolean(staff && body?.pagoInmediato);
        const metodoPago = METODOS_PAGO.includes(body?.metodoPago) ? body.metodoPago : 'YAPE';
        const codigoTicket = String(body.codigo || `VID-${Math.random().toString(36).substring(2, 6).toUpperCase()}`).slice(0, 25);

        const resultado = await ReservasRepository.crearReservaAtomica({
            canchaId: canchaDB.id_cancha,
            cliente: {
                nombreCompleto: c.nombreCompleto.trim(),
                telefono: telefonoLimpio
            },
            datosReserva: {
                codigo_ticket: codigoTicket,
                fecha_programada: d.fechaProgramada,
                hora_inicio: d.horaInicio,
                hora_fin: calculo.horaFin,
                duracion_horas: duracion,
                inicio_timestamp: BigInt(calculo.inicioTimestamp),
                fin_timestamp: BigInt(calculo.finTimestamp),
                precio_total: calculo.precioTotal,
                estado: pagoInmediato ? 'CONFIRMADA' : 'PENDIENTE_VALIDACION',
                notas_adicionales: d.notasAdicionales && d.notasAdicionales !== 'Ninguna'
                    ? String(d.notasAdicionales).trim().slice(0, 200)
                    : null,
                actualizado_por: usuarioAuth?.id || null
            },
            datosPago: {
                monto: calculo.precioTotal,
                metodo_pago: metodoPago,
                numero_operacion: body?.numeroOperacion ? String(body.numeroOperacion).trim().slice(0, 50) : null,
                estado_pago: pagoInmediato ? 'APROBADO' : 'PENDIENTE',
                verificado_por: pagoInmediato ? usuarioAuth.id : null
            }
        });

        if (resultado.tipoConflicto === 'RESERVA') {
            throw crearError(
                409,
                'SCHEDULE_CONFLICT',
                `Cruce de horario con la reserva ${resultado.conflicto.codigo_ticket} (${resultado.conflicto.hora_inicio} - ${resultado.conflicto.hora_fin}).`
            );
        }

        if (resultado.tipoConflicto === 'BLOQUEO') {
            throw crearError(
                409,
                'COURT_BLOCKED',
                `La cancha está bloqueada de ${resultado.conflicto.hora_inicio} a ${resultado.conflicto.hora_fin} (${resultado.conflicto.motivo}).`
            );
        }

        return formatearReserva(resultado.reserva, true);
    },

    actualizarEstado: async (idParam, { estado, motivo }, usuarioAuth) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) {
            throw crearError(400, 'INVALID_ID', 'El ID de reserva debe ser numérico.');
        }
        if (!ESTADOS_RESERVA.includes(estado)) {
            throw crearError(400, 'INVALID_STATUS', `Estado inválido. Permitidos: ${ESTADOS_RESERVA.join(', ')}`);
        }

        const existente = await ReservasRepository.buscarReservaPorId(idNum);
        if (!existente) {
            throw crearError(404, 'NOT_FOUND', 'No se encontró la reserva solicitada.');
        }

        const incrementarNoShow = estado === 'NO_SHOW' && existente.estado !== 'NO_SHOW';

        const actualizada = await ReservasRepository.actualizarEstadoConNoShow(
            idNum,
            {
                estado,
                motivo_cancelacion: motivo ? String(motivo).trim().slice(0, 200) : existente.motivo_cancelacion,
                actualizado_por: usuarioAuth.id
            },
            incrementarNoShow,
            existente.id_usuario
        );

        return formatearReserva(actualizada, true);
    },

    // Cancelación lógica (RN-024 y RN-031): nunca borra el registro de PostgreSQL
    cancelarReserva: async (idParam, motivo, usuarioAuth) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) {
            throw crearError(400, 'INVALID_ID', 'El ID de reserva debe ser numérico.');
        }

        const existente = await ReservasRepository.buscarReservaPorId(idNum);
        if (!existente) {
            throw crearError(404, 'NOT_FOUND', 'No se encontró la reserva solicitada.');
        }

        const staff = esPersonal(usuarioAuth);
        const esDueno = existente.id_usuario === usuarioAuth.id;

        if (!staff && !esDueno) {
            throw crearError(403, 'FORBIDDEN', 'Solo puedes cancelar tus propias reservas.');
        }

        // Si el cliente ya confirmó su pago y faltan menos de 12 h, bloquea la cancelación web (RN-031)
        const horasRestantes = (Number(existente.inicio_timestamp) - Date.now()) / 3600000;
        if (!staff && existente.estado === 'CONFIRMADA' && horasRestantes < 12) {
            throw crearError(
                400,
                'LATE_CANCELLATION',
                'No se puede cancelar una reserva confirmada con menos de 12 horas de anticipación.'
            );
        }

        const nuevoEstado = staff ? 'CANCELADA_COMPLEJO' : 'CANCELADA_CLIENTE';
        const actualizada = await ReservasRepository.actualizarEstadoConNoShow(
            idNum,
            {
                estado: nuevoEstado,
                motivo_cancelacion: motivo ? String(motivo).trim().slice(0, 200) : 'Cancelada desde el portal',
                actualizado_por: usuarioAuth.id
            },
            false,
            null
        );

        return formatearReserva(actualizada, true);
    }
};