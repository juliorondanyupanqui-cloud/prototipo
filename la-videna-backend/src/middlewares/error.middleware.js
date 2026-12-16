export const crearError = (statusCode, code, message, detalles = null) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    if (detalles) err.detalles = detalles;
    return err;
};

export const errorHandler = (err, req, res, next) => {
    if (err.code === 'P2002') {
        return res.status(409).json({
            success: false,
            error: 'DUPLICATE_ENTRY',
            message: 'Ya existe un registro con ese dato único.'
        });
    }

    if (err.code === 'P2025') {
        return res.status(404).json({
            success: false,
            error: 'NOT_FOUND',
            message: 'No se encontró el registro solicitado.'
        });
    }

    const status = err.statusCode || 500;
    const respuesta = {
        success: false,
        error: err.code || 'SERVER_ERROR',
        message: err.message || 'Error interno del servidor.'
    };

    if (err.detalles) {
        respuesta.detalles = err.detalles;
    }

    res.status(status).json(respuesta);
};