import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthRepository } from '../repositories/auth.repository.js';
import { crearError } from '../middlewares/error.middleware.js';
import { REGEX_CELULAR_PERU, REGEX_EMAIL } from '../utils/motorBackend.js';

const obtenerSecreto = () => process.env.JWT_SECRET || 'la_videna_secreto_2026';

const firmarToken = (usuario) =>
    jwt.sign(
        { id: usuario.id_usuario, rol: usuario.rol, email: usuario.email },
        obtenerSecreto(),
        { expiresIn: '24h' }
    );

const formatearUsuario = (usuario) => ({
    id: usuario.id_usuario,
    nombreCompleto: usuario.nombre_completo,
    telefono: usuario.telefono,
    email: usuario.email,
    rol: usuario.rol,
    noShows: usuario.no_shows
});

export const AuthService = {
    registrar: async ({ nombreCompleto, telefono, email, password }) => {
        if (!nombreCompleto || !telefono || !email || !password) {
            throw crearError(400, 'VALIDATION_ERROR', 'Todos los campos son obligatorios.');
        }

        const nombreLimpio = nombreCompleto.trim();
        const telefonoLimpio = String(telefono).trim();
        const emailLimpio = email.trim().toLowerCase();

        if (nombreLimpio.length < 3) {
            throw crearError(400, 'VALIDATION_ERROR', 'El nombre debe tener al menos 3 caracteres.');
        }
        if (!REGEX_CELULAR_PERU.test(telefonoLimpio)) {
            throw crearError(400, 'VALIDATION_ERROR', 'El celular debe iniciar con 9 y tener 9 dígitos.');
        }
        if (!REGEX_EMAIL.test(emailLimpio)) {
            throw crearError(400, 'VALIDATION_ERROR', 'El correo electrónico no es válido.');
        }
        if (password.length < 6) {
            throw crearError(400, 'VALIDATION_ERROR', 'La contraseña debe tener al menos 6 caracteres.');
        }

        const existeEmail = await AuthRepository.buscarPorEmail(emailLimpio);
        if (existeEmail) {
            throw crearError(409, 'EMAIL_EXISTS', 'Ese correo electrónico ya tiene una cuenta activa.');
        }

        const existeTelefono = await AuthRepository.buscarPorTelefono(telefonoLimpio);
        if (existeTelefono && existeTelefono.password_hash) {
            throw crearError(409, 'PHONE_EXISTS', 'Ese número de celular ya está registrado. Inicia sesión.');
        }

        const password_hash = await bcrypt.hash(password, 10);
        let usuarioFinal;

        if (existeTelefono && !existeTelefono.password_hash) {
            // Conserva el historial si el cliente reservó antes como invitado
            usuarioFinal = await AuthRepository.activarCuentaInvitado(existeTelefono.id_usuario, {
                nombre_completo: nombreLimpio,
                email: emailLimpio,
                password_hash,
                rol: existeTelefono.rol || 'CLIENTE'
            });
        } else {
            usuarioFinal = await AuthRepository.crearUsuario({
                nombre_completo: nombreLimpio,
                telefono: telefonoLimpio,
                email: emailLimpio,
                password_hash,
                rol: 'CLIENTE'
            });
        }

        return {
            token: firmarToken(usuarioFinal),
            usuario: formatearUsuario(usuarioFinal)
        };
    },

    iniciarSesion: async ({ email, password }) => {
        if (!email || !password) {
            throw crearError(400, 'VALIDATION_ERROR', 'Ingresa correo y contraseña.');
        }

        const emailLimpio = email.trim().toLowerCase();
        const usuario = await AuthRepository.buscarPorEmail(emailLimpio);

        if (!usuario || !usuario.password_hash) {
            throw crearError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
        }

        const esValida = await bcrypt.compare(password, usuario.password_hash);
        if (!esValida) {
            throw crearError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
        }

        return {
            token: firmarToken(usuario),
            usuario: formatearUsuario(usuario)
        };
    },

    obtenerPerfil: async (idUsuario) => {
        const usuario = await AuthRepository.buscarPorId(idUsuario);
        if (!usuario) {
            throw crearError(404, 'NOT_FOUND', 'Usuario no encontrado.');
        }
        return formatearUsuario(usuario);
    }
};