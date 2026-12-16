import prisma from '../config/db.js';
import { ESTADOS_LIBERADOS } from '../utils/motorBackend.js';

export const OperacionesRepository = {
    // --- PAGOS ---
    listarPagos: () =>
        prisma.pago.findMany({
            include: {
                reserva: { include: { cancha: true, usuario: true } },
                verificador: true
            },
            orderBy: { fecha_pago: 'desc' }
        }),

    buscarPagoPorId: (idPago) =>
        prisma.pago.findUnique({
            where: { id_pago: idPago },
            include: { reserva: true }
        }),

    validarPagoAtomico: (idPago, idReserva, dataPago, idVerificador) =>
        prisma.$transaction(async (tx) => {
            const pago = await tx.pago.update({
                where: { id_pago: idPago },
                data: dataPago
            });

            await tx.reserva.update({
                where: { id_reserva: idReserva },
                data: {
                    estado: 'CONFIRMADA',
                    actualizado_por: idVerificador
                }
            });

            return pago;
        }),

    anularPago: (idPago, motivo, idAdmin) =>
        prisma.pago.update({
            where: { id_pago: idPago },
            data: {
                estado_pago: 'ANULADO',
                motivo_anulacion: motivo,
                verificado_por: idAdmin
            }
        }),

    // --- BLOQUEOS DE HORARIO ---
    listarBloqueos: (fecha) =>
        prisma.bloqueoHorario.findMany({
            where: fecha ? { fecha_programada: fecha } : undefined,
            include: { cancha: true, creador: true },
            orderBy: { inicio_timestamp: 'asc' }
        }),

    buscarReservasEnRango: (idCancha, inicioTs, finTs) =>
        prisma.reserva.findMany({
            where: {
                id_cancha: idCancha,
                estado: { notIn: ESTADOS_LIBERADOS },
                AND: [
                    { inicio_timestamp: { lt: finTs } },
                    { fin_timestamp: { gt: inicioTs } }
                ]
            },
            include: { usuario: true }
        }),

    crearBloqueo: (data) =>
        prisma.bloqueoHorario.create({
            data,
            include: { cancha: true }
        }),

    eliminarBloqueo: (idBloqueo) =>
        prisma.bloqueoHorario.delete({
            where: { id_bloqueo: idBloqueo }
        }),

    // --- REPORTES ---
    obtenerDatosReporte: async (fechaInicio, fechaFin) => {
        const whereFecha = fechaInicio && fechaFin
            ? { fecha_programada: { gte: fechaInicio, lte: fechaFin } }
            : undefined;

        const [reservas, pagosAprobados] = await Promise.all([
            prisma.reserva.findMany({
                where: whereFecha,
                include: { cancha: true }
            }),
            prisma.pago.findMany({
                where: {
                    estado_pago: 'APROBADO',
                    reserva: whereFecha
                },
                include: { reserva: { include: { cancha: true } } }
            })
        ]);

        return { reservas, pagosAprobados };
    }
};