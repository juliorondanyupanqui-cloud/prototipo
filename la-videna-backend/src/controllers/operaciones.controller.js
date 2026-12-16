import { OperacionesService } from '../services/operaciones.service.js';

export const listarPagos = async (req, res, next) => {
    try {
        const data = await OperacionesService.listarPagos();
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const validarPago = async (req, res, next) => {
    try {
        const data = await OperacionesService.validarPago(req.params.id, req.body, req.usuario);
        res.json({ success: true, message: 'Pago aprobado y reserva confirmada.', data });
    } catch (error) {
        next(error);
    }
};

export const anularPago = async (req, res, next) => {
    try {
        const data = await OperacionesService.anularPago(req.params.id, req.body, req.usuario);
        res.json({ success: true, message: 'Pago anulado con registro de motivo.', data });
    } catch (error) {
        next(error);
    }
};

export const listarBloqueos = async (req, res, next) => {
    try {
        const data = await OperacionesService.listarBloqueos(req.query.fecha);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const crearBloqueo = async (req, res, next) => {
    try {
        const data = await OperacionesService.crearBloqueo(req.body, req.usuario);
        res.status(201).json({ success: true, message: 'Horario bloqueado correctamente.', data });
    } catch (error) {
        next(error);
    }
};

export const eliminarBloqueo = async (req, res, next) => {
    try {
        await OperacionesService.eliminarBloqueo(req.params.id);
        res.json({ success: true, message: 'Bloqueo de horario eliminado.' });
    } catch (error) {
        next(error);
    }
};

export const obtenerResumenReporte = async (req, res, next) => {
    try {
        const data = await OperacionesService.obtenerResumen(req.query);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};