import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes.js';
import reservasRoutes from './routes/reservas.routes.js';
import operacionesRoutes from './routes/operaciones.routes.js';
import { errorHandler } from './middlewares/error.middleware.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

const origenesPermitidos = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim());

app.use(
    cors({
        origin: (origin, callback) => {
            // Permite Postman, curl o pruebas directas del servidor (sin header origin)
            if (!origin || origenesPermitidos.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error(`Origen no permitido por CORS: ${origin}`));
        },
        credentials: true
    })
);
app.use(express.json());

// Salud del servidor (útil para Render / Railway)
app.get('/api/v1/health', (req, res) => {
    res.json({ success: true, status: 'ok', service: 'La Videna API REST v1' });
});

// Rutas de la API
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', reservasRoutes);
app.use('/api/v1', operacionesRoutes);

// Ruta no encontrada
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'ROUTE_NOT_FOUND',
        message: `La ruta ${req.method} ${req.originalUrl} no existe.`
    });
});

// Middleware global de errores
app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`Servidor Backend La Videna corriendo en http://localhost:${PORT}/api/v1`);
});