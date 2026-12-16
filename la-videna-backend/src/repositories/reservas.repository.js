import prisma from '../config/db.js';
import { ESTADOS_LIBERADOS } from '../utils/motorBackend.js';

export const ReservasRepository = {
    listarCanchas: (soloActivas = true) =>
        prisma.cancha.findMany({
            where: soloActivas ? { estado_operativo: 'ACTIVA' } : undefined,
            orderBy: { id_cancha: 'asc' }
        }),

    buscarCanchaPorCodigo: (codigoInterno) =>
        prisma.cancha.findUnique({ where: { codigo_interno: codigoInterno } }),

    buscarCanchaPorId: (idCancha) =>
        prisma.cancha.findUnique({ where: { id_cancha: idCancha } }),

    actualizarCancha: (idCancha, data) =>
        prisma.cancha.update({
            where: { id_cancha: idCancha },
            data
        }),

    listarReservas: (where = undefined) =>
        prisma.reserva.findMany({
            where,
            include: { usuario: true, cancha: true, pagos: true },
            orderBy: { creado_en: 'desc' }
        }),

    buscarReservaPorId: (idReserva) =>
        prisma.reserva.findUnique({
            where: { id_reserva: idReserva },
            include: { usuario: true, cancha: true, pagos: true }
        }),

    // Transacción atómica (RN-012, RN-021, RN-050): valida cruces, crea reserva y registra pago inicial
    crearReservaAtomica: ({ canchaId, cliente, datosReserva, datosPago }) =>
        prisma.$transaction(async (tx) => {
            const conflictoReserva = await tx.reserva.findFirst({
                where: {
                    id_cancha: canchaId,
                    estado: { notIn: ESTADOS_LIBERADOS },
                    AND: [
                        { inicio_timestamp: { lt: datosReserva.fin_timestamp } },
                        { fin_timestamp: { gt: datosReserva.inicio_timestamp } }
                    ]
                }
            });

            if (conflictoReserva) {
                return { tipoConflicto: 'RESERVA', conflicto: conflictoReserva };
            }

            const conflictoBloqueo = await tx.bloqueoHorario.findFirst({
                where: {
                    id_cancha: canchaId,
                    AND: [
                        { inicio_timestamp: { lt: datosReserva.fin_timestamp } },
                        { fin_timestamp: { gt: datosReserva.inicio_timestamp } }
                    ]
                }
            });

            if (conflictoBloqueo) {
                return { tipoConflicto: 'BLOQUEO', conflicto: conflictoBloqueo };
            }

            let usuarioDB = await tx.usuario.findFirst({
                where: { telefono: cliente.telefono }
            });

            if (!usuarioDB) {
                usuarioDB = await tx.usuario.create({
                    data: {
                        nombre_completo: cliente.nombreCompleto,
                        telefono: cliente.telefono,
                        rol: 'CLIENTE'
                    }
                });
            }

            const reservaCreada = await tx.reserva.create({
                data: {
                    ...datosReserva,
                    id_usuario: usuarioDB.id_usuario,
                    id_cancha: canchaId,
                    pagos: {
                        create: datosPago
                    }
                },
                include: { usuario: true, cancha: true, pagos: true }
            });

            return { tipoConflicto: null, reserva: reservaCreada };
        }),

    actualizarEstadoConNoShow: (idReserva, dataReserva, incrementarNoShow, idUsuarioCliente) =>
        prisma.$transaction(async (tx) => {
            const actualizada = await tx.reserva.update({
                where: { id_reserva: idReserva },
                data: dataReserva,
                include: { usuario: true, cancha: true, pagos: true }
            });

            if (incrementarNoShow && idUsuarioCliente) {
                await tx.usuario.update({
                    where: { id_usuario: idUsuarioCliente },
                    data: { no_shows: { increment: 1 } }
                });
            }

            return actualizada;
        })
};