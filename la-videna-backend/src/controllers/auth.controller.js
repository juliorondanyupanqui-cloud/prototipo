import { AuthService } from '../services/auth.service.js';

export const registrarUsuario = async (req, res, next) => {
    try {
        const resultado = await AuthService.registrar(req.body);
        res.status(201).json({ success: true, ...resultado });
    } catch (error) {
        next(error);
    }
};

export const iniciarSesion = async (req, res, next) => {
    try {
        const resultado = await AuthService.iniciarSesion(req.body);
        res.json({ success: true, ...resultado });
    } catch (error) {
        next(error);
    }
};

export const obtenerPerfil = async (req, res, next) => {
    try {
        const usuario = await AuthService.obtenerPerfil(req.usuario.id);
        res.json({ success: true, usuario });
    } catch (error) {
        next(error);
    }
};