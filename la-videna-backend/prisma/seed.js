import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    const canchas = [
        {
            codigo_interno: 'futsal1',
            nombre: 'Cancha de Futsal 1',
            categoria: 'Futsal',
            precio_hora_dia: 30.0,
            precio_hora_noche: 60.0,
            imagen_url: '/img/futsal1.jpg',
            estado_operativo: 'ACTIVA'
        },
        {
            codigo_interno: 'futsal2',
            nombre: 'Cancha de Futsal 2',
            categoria: 'Futsal',
            precio_hora_dia: 30.0,
            precio_hora_noche: 60.0,
            imagen_url: '/img/futsal2.jpg',
            estado_operativo: 'ACTIVA'
        },
        {
            codigo_interno: 'voley-basquet',
            nombre: 'Cancha de Vóley y Básquet',
            categoria: 'Vóley y básquet',
            precio_hora_dia: 30.0,
            precio_hora_noche: 35.0,
            imagen_url: '/img/voley_basquet.jpg',
            estado_operativo: 'ACTIVA'
        }
    ];

    for (const cancha of canchas) {
        await prisma.cancha.upsert({
            where: { codigo_interno: cancha.codigo_interno },
            update: cancha,
            create: cancha
        });
    }

    const adminHash = await bcrypt.hash('admin123', 10);
    await prisma.usuario.upsert({
        where: { email: 'admin@lavidena.pe' },
        update: {
            nombre_completo: 'Administrador La Videna',
            telefono: '982494280',
            password_hash: adminHash,
            rol: 'ADMIN'
        },
        create: {
            nombre_completo: 'Administrador La Videna',
            telefono: '982494280',
            email: 'admin@lavidena.pe',
            password_hash: adminHash,
            rol: 'ADMIN'
        }
    });

    const encargadoHash = await bcrypt.hash('encargado123', 10);
    await prisma.usuario.upsert({
        where: { email: 'encargado@lavidena.pe' },
        update: {
            nombre_completo: 'Encargado de Turno',
            telefono: '982494281',
            password_hash: encargadoHash,
            rol: 'ENCARGADO'
        },
        create: {
            nombre_completo: 'Encargado de Turno',
            telefono: '982494281',
            email: 'encargado@lavidena.pe',
            password_hash: encargadoHash,
            rol: 'ENCARGADO'
        }
    });

    console.log('Seed completado: 3 canchas, 1 ADMIN y 1 ENCARGADO listos.');
}

main()
    .catch((e) => {
        console.error('Error en seed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });