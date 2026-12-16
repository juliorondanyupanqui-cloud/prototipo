import jwt from 'jsonwebtoken';

const obtenerSecreto = () => process.env.JWT_SECRET || 'la_videna_secreto_2026';

export const verificarToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            error: 'UNAUTHORIZED',
            message: 'Acceso denegado. Inicia sesión para continuar.'
        });
    }

    const token = authHeader.split(' ')[1];
    try {
        req.usuario = jwt.verify(token, obtenerSecreto());
        next();
    } catch {
        return res.status(403).json({
            success: false,
            error: 'INVALID_TOKEN',
            message: 'Tu sesión expiró o el token es inválido.'
        });
    }
};

// Permite rutas híbridas: si viene token válido identifica al usuario; si no, continúa como invitado
export const autenticarOpcional = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
            req.usuario = jwt.verify(token, obtenerSecreto());
        } catch {
            req.usuario = null;
        }
    } else {
        req.usuario = null;
    }
    next();
};

export const requerirRol = (...rolesPermitidos) => (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
        return res.status(403).json({
            success: false,
            error: 'FORBIDDEN',
            message: 'No tienes permisos para realizar esta acción.'
        });
    }
    next();
};