import { Router } from 'express';
import {
    listarCanchas,
    actualizarCancha,
    listarReservas,
    listarMisReservas,
    crearReserva,
    actualizarEstadoReserva,
    eliminarReserva
} from '../controllers/reservas.controller.js';
import { verificarToken, autenticarOpcional, requerirRol } from '../middlewares/auth.middleware.js';

const router = Router();

// Canchas
router.get('/canchas', autenticarOpcional, listarCanchas);
router.patch('/canchas/:id', verificarToken, requerirRol('ADMIN'), actualizarCancha);

// Reservas
router.get('/reservas', autenticarOpcional, listarReservas);
router.get('/reservas/historial', verificarToken, listarMisReservas);
router.post('/reservas', autenticarOpcional, crearReserva);
router.patch('/reservas/:id/estado', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), actualizarEstadoReserva);
router.delete('/reservas/:id', verificarToken, eliminarReserva);

export default router;