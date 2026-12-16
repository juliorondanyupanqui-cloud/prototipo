export const REGEX_CELULAR_PERU = /^9\d{8}$/;
export const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ESTADOS_RESERVA = [
    'PENDIENTE_VALIDACION',
    'CONFIRMADA',
    'COMPLETADA',
    'CANCELADA_CLIENTE',
    'CANCELADA_COMPLEJO',
    'NO_SHOW',
    'EXPIRADA'
];

// Estados que NO bloquean la cancha en el calendario
export const ESTADOS_LIBERADOS = [
    'CANCELADA',
    'CANCELADA_CLIENTE',
    'CANCELADA_COMPLEJO',
    'NO_SHOW',
    'EXPIRADA'
];

export const METODOS_PAGO = ['YAPE', 'PLIN', 'EFECTIVO'];

export const convertirATimestampPeru = (fechaStr, horaStr) => {
    return new Date(`${fechaStr}T${horaStr}:00-05:00`).getTime();
};

export const calcularTarifaServidor = (fechaStr, horaInicioStr, duracionHoras, precioDia, precioNoche) => {
    const [horaIni, minIni] = String(horaInicioStr).split(':').map(Number);
    const duracion = Number(duracionHoras);
    const pasos = Math.round(duracion * 2); // bloques de 30 minutos

    let horasDia = 0;
    let horasNoche = 0;

    for (let i = 0; i < pasos; i++) {
        const minutosTotales = (horaIni * 60 + minIni + i * 30) % 1440;
        const horaBloque = Math.floor(minutosTotales / 60);
        if (horaBloque >= 6 && horaBloque < 18) {
            horasDia += 0.5;
        } else {
            horasNoche += 0.5;
        }
    }

    const minutosFinTotales = horaIni * 60 + minIni + Math.round(duracion * 60);
    const cruzoMedianoche = minutosFinTotales >= 1440;
    const minutosFinDia = minutosFinTotales % 1440;
    const hhFin = String(Math.floor(minutosFinDia / 60)).padStart(2, '0');
    const mmFin = String(minutosFinDia % 60).padStart(2, '0');

    const inicioTimestamp = convertirATimestampPeru(fechaStr, horaInicioStr);
    const finTimestamp = inicioTimestamp + Math.round(duracion * 3600000);

    const tarifaDia = Number(precioDia);
    const tarifaNoche = Number(precioNoche);
    const subtotalDia = Number((horasDia * tarifaDia).toFixed(2));
    const subtotalNoche = Number((horasNoche * tarifaNoche).toFixed(2));
    const precioTotal = Number((subtotalDia + subtotalNoche).toFixed(2));

    return {
        horaFin: `${hhFin}:${mmFin}`,
        cruzoMedianoche,
        inicioTimestamp,
        finTimestamp,
        horasDia,
        horasNoche,
        subtotalDia,
        subtotalNoche,
        precioTotal
    };
};