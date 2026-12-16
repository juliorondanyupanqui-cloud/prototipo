import { ReservasService } from '../services/reservas.service.js';

export const listarCanchas = async (req, res, next) => {
    try {
        const incluirInactivas = req.query.todas === 'true';
        const canchas = await ReservasService.listarCanchas(req.usuario, incluirInactivas);
        res.json({ success: true, data: canchas });
    } catch (error) {
        next(error);
    }
};

export const actualizarCancha = async (req, res, next) => {
    try {
        const cancha = await ReservasService.actualizarCancha(req.params.id, req.body);
        res.json({ success: true, message: 'Cancha actualizada correctamente.', data: cancha });
    } catch (error) {
        next(error);
    }
};

export const listarReservas = async (req, res, next) => {
    try {
        const incluirCanceladas = req.query.todas === 'true';
        const reservas = await ReservasService.listarReservas(req.usuario, incluirCanceladas);
        res.json({ success: true, data: reservas });
    } catch (error) {
        next(error);
    }
};

export const listarMisReservas = async (req, res, next) => {
    try {
        const reservas = await ReservasService.listarMisReservas(req.usuario);
        res.json({ success: true, data: reservas });
    } catch (error) {
        next(error);
    }
};

export const crearReserva = async (req, res, next) => {
    try {
        const reserva = await ReservasService.crearReserva(req.body, req.usuario);
        res.status(201).json({
            success: true,
            message: 'Reserva registrada exitosamente en PostgreSQL.',
            data: reserva
        });
    } catch (error) {
        next(error);
    }
};

export const actualizarEstadoReserva = async (req, res, next) => {
    try {
        const reserva = await ReservasService.actualizarEstado(req.params.id, req.body, req.usuario);
        res.json({
            success: true,
            message: `Estado actualizado a ${reserva.estado}.`,
            data: reserva
        });
    } catch (error) {
        next(error);
    }
};

export const eliminarReserva = async (req, res, next) => {
    try {
        const reserva = await ReservasService.cancelarReserva(req.params.id, req.body?.motivo, req.usuario);
        res.json({
            success: true,
            message: `Reserva marcada como ${reserva.estado}.`,
            data: reserva
        });
    } catch (error) {
        next(error);
    }
};