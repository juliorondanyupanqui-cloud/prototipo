import { Router } from 'express';
import {
    listarPagos,
    validarPago,
    anularPago,
    listarBloqueos,
    crearBloqueo,
    eliminarBloqueo,
    obtenerResumenReporte
} from '../controllers/operaciones.controller.js';
import { verificarToken, requerirRol } from '../middlewares/auth.middleware.js';

const router = Router();

// Pagos
router.get('/pagos', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), listarPagos);
router.patch('/pagos/:id/validar', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), validarPago);
router.patch('/pagos/:id/anular', verificarToken, requerirRol('ADMIN'), anularPago);

// Bloqueos de horario
router.get('/bloqueos', listarBloqueos);
router.post('/bloqueos', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), crearBloqueo);
router.delete('/bloqueos/:id', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), eliminarBloqueo);

// Reportes
router.get('/reportes/resumen', verificarToken, requerirRol('ADMIN', 'ENCARGADO'), obtenerResumenReporte);

export default router;