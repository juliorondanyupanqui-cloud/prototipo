import { OperacionesRepository } from '../repositories/operaciones.repository.js';
import { ReservasRepository } from '../repositories/reservas.repository.js';
import { crearError } from '../middlewares/error.middleware.js';
import { METODOS_PAGO, convertirATimestampPeru } from '../utils/motorBackend.js';

const formatearBloqueo = (b) => ({
    id: b.id_bloqueo,
    instalacionId: b.cancha?.codigo_interno,
    instalacionNombre: b.cancha?.nombre,
    fechaProgramada: b.fecha_programada,
    horaInicio: b.hora_inicio,
    horaFin: b.hora_fin,
    inicioTimestamp: Number(b.inicio_timestamp),
    finTimestamp: Number(b.fin_timestamp),
    motivo: b.motivo,
    creadoEn: b.creado_en
});

export const OperacionesService = {
    // --- PAGOS (RN-050 a RN-052) ---
    listarPagos: async () => {
        const pagos = await OperacionesRepository.listarPagos();
        return pagos.map((p) => ({
            id: p.id_pago,
            idReserva: p.id_reserva,
            codigoTicket: p.reserva?.codigo_ticket,
            cancha: p.reserva?.cancha?.nombre,
            cliente: p.reserva?.usuario?.nombre_completo,
            monto: Number(p.monto),
            metodoPago: p.metodo_pago,
            numeroOperacion: p.numero_operacion,
            estadoPago: p.estado_pago,
            motivoAnulacion: p.motivo_anulacion,
            verificadoPor: p.verificador?.nombre_completo || null,
            fechaPago: p.fecha_pago
        }));
    },

    validarPago: async (idParam, { metodoPago, numeroOperacion }, usuarioAuth) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) throw crearError(400, 'INVALID_ID', 'El ID de pago debe ser numérico.');

        const pago = await OperacionesRepository.buscarPagoPorId(idNum);
        if (!pago) throw crearError(404, 'NOT_FOUND', 'Pago no encontrado.');
        if (pago.estado_pago === 'ANULADO') {
            throw crearError(400, 'PAYMENT_VOIDED', 'No se puede validar un pago anulado.');
        }

        const metodoFinal = METODOS_PAGO.includes(metodoPago) ? metodoPago : pago.metodo_pago;

        const actualizado = await OperacionesRepository.validarPagoAtomico(
            idNum,
            pago.id_reserva,
            {
                metodo_pago: metodoFinal,
                numero_operacion: numeroOperacion ? String(numeroOperacion).trim().slice(0, 50) : pago.numero_operacion,
                estado_pago: 'APROBADO',
                verificado_por: usuarioAuth.id
            },
            usuarioAuth.id
        );

        return { ...actualizado, monto: Number(actualizado.monto) };
    },

    anularPago: async (idParam, { motivo }, usuarioAuth) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) throw crearError(400, 'INVALID_ID', 'El ID de pago debe ser numérico.');
        if (!motivo || motivo.trim().length < 5) {
            throw crearError(400, 'REASON_REQUIRED', 'Debes indicar un motivo de al menos 5 caracteres para anular un pago.');
        }

        const pago = await OperacionesRepository.buscarPagoPorId(idNum);
        if (!pago) throw crearError(404, 'NOT_FOUND', 'Pago no encontrado.');

        const anulado = await OperacionesRepository.anularPago(idNum, motivo.trim().slice(0, 200), usuarioAuth.id);
        return { ...anulado, monto: Number(anulado.monto) };
    },

    // --- BLOQUEOS DE HORARIO (RN-012) ---
    listarBloqueos: async (fecha) => {
        const bloqueos = await OperacionesRepository.listarBloqueos(fecha);
        return bloqueos.map(formatearBloqueo);
    },

    crearBloqueo: async ({ instalacionId, fechaProgramada, horaInicio, horaFin, motivo, forzar }, usuarioAuth) => {
        if (!instalacionId || !fechaProgramada || !horaInicio || !horaFin || !motivo) {
            throw crearError(400, 'VALIDATION_ERROR', 'Completa cancha, fecha, hora inicio, hora fin y motivo.');
        }

        const cancha = await ReservasRepository.buscarCanchaPorCodigo(instalacionId);
        if (!cancha) throw crearError(404, 'NOT_FOUND', 'Cancha no encontrada.');

        const inicioMs = convertirATimestampPeru(fechaProgramada, horaInicio);
        let finMs = convertirATimestampPeru(fechaProgramada, horaFin);
        if (finMs <= inicioMs) finMs += 24 * 60 * 60 * 1000; // permite bloqueos nocturnos que cruzan medianoche

        const afectadas = await OperacionesRepository.buscarReservasEnRango(
            cancha.id_cancha,
            BigInt(inicioMs),
            BigInt(finMs)
        );

        if (afectadas.length > 0 && !forzar) {
            throw crearError(
                409,
                'AFFECTED_RESERVATIONS',
                `Existen ${afectadas.length} reserva(s) activa(s) en ese horario. Reprográmalas o reenvía con forzar: true.`,
                afectadas.map((r) => ({
                    codigo: r.codigo_ticket,
                    cliente: r.usuario?.nombre_completo,
                    telefono: r.usuario?.telefono,
                    horario: `${r.hora_inicio} - ${r.hora_fin}`
                }))
            );
        }

        const bloqueo = await OperacionesRepository.crearBloqueo({
            id_cancha: cancha.id_cancha,
            fecha_programada: fechaProgramada,
            hora_inicio: horaInicio,
            hora_fin: horaFin,
            inicio_timestamp: BigInt(inicioMs),
            fin_timestamp: BigInt(finMs),
            motivo: motivo.trim().slice(0, 200),
            creado_por: usuarioAuth.id
        });

        return formatearBloqueo(bloqueo);
    },

    eliminarBloqueo: async (idParam) => {
        const idNum = Number(idParam);
        if (isNaN(idNum)) throw crearError(400, 'INVALID_ID', 'El ID de bloqueo debe ser numérico.');
        await OperacionesRepository.eliminarBloqueo(idNum);
    },

    // --- REPORTES (RN-070) ---
    obtenerResumen: async ({ fechaInicio, fechaFin }) => {
        const { reservas, pagosAprobados } = await OperacionesRepository.obtenerDatosReporte(fechaInicio, fechaFin);

        const ingresosTotales = pagosAprobados.reduce((acc, p) => acc + Number(p.monto), 0);

        const ingresosPorMetodo = {};
        const ingresosPorCancha = {};

        for (const p of pagosAprobados) {
            const metodo = p.metodo_pago;
            const canchaNombre = p.reserva?.cancha?.nombre || 'Sin cancha';
            const monto = Number(p.monto);

            ingresosPorMetodo[metodo] = Number(((ingresosPorMetodo[metodo] || 0) + monto).toFixed(2));
            ingresosPorCancha[canchaNombre] = Number(((ingresosPorCancha[canchaNombre] || 0) + monto).toFixed(2));
        }

        const conteoEstados = reservas.reduce((acc, r) => {
            acc[r.estado] = (acc[r.estado] || 0) + 1;
            return acc;
        }, {});

        const horasVendidas = reservas
            .filter((r) => ['CONFIRMADA', 'COMPLETADA'].includes(r.estado))
            .reduce((acc, r) => acc + Number(r.duracion_horas), 0);

        return {
            rango: { fechaInicio: fechaInicio || 'Todo', fechaFin: fechaFin || 'Todo' },
            totalReservas: reservas.length,
            pendientesValidacion: conteoEstados.PENDIENTE_VALIDACION || 0,
            confirmadas: conteoEstados.CONFIRMADA || 0,
            completadas: conteoEstados.COMPLETADA || 0,
            canceladas: (conteoEstados.CANCELADA_CLIENTE || 0) + (conteoEstados.CANCELADA_COMPLEJO || 0),
            noShows: conteoEstados.NO_SHOW || 0,
            horasVendidas: Number(horasVendidas.toFixed(1)),
            ingresosTotales: Number(ingresosTotales.toFixed(2)),
            ingresosPorMetodo,
            ingresosPorCancha
        };
    }
};