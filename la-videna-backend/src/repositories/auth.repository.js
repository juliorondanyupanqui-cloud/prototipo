import prisma from '../config/db.js';

export const AuthRepository = {
    buscarPorEmail: (email) =>
        prisma.usuario.findUnique({ where: { email } }),

    buscarPorTelefono: (telefono) =>
        prisma.usuario.findFirst({ where: { telefono } }),

    buscarPorId: (idUsuario) =>
        prisma.usuario.findUnique({ where: { id_usuario: idUsuario } }),

    activarCuentaInvitado: (idUsuario, data) =>
        prisma.usuario.update({
            where: { id_usuario: idUsuario },
            data
        }),

    crearUsuario: (data) =>
        prisma.usuario.create({ data })
};