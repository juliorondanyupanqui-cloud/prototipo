import { useMemo } from 'react';
import { CANCHAS } from '../utils/motorReservas';
import { useReservas } from '../context/ReservasContext';

export default function CatalogoCanchas({ onSeleccionarCancha }) {
    const { canchas } = useReservas();

    // Normaliza las canchas reales de PostgreSQL conservando las descripciones base
    const listaCanchas = useMemo(() => {
        if (canchas && canchas.length > 0) {
            return canchas.map((c) => {
                const base = CANCHAS[c.codigo_interno] || {};
                return {
                    id: c.codigo_interno,
                    nombre: c.nombre,
                    categoria: c.categoria,
                    descripcion:
                        base.descripcion ||
                        'Instalación deportiva techada disponible las 24 horas en Complejo La Videna.',
                    imagen: c.imagen_url || base.imagen || '/img/futsal1.jpg',
                    dia: Number(c.precio_hora_dia),
                    noche: Number(c.precio_hora_noche)
                };
            });
        }
        return Object.values(CANCHAS);
    }, [canchas]);

    const canchasFutsal = listaCanchas.filter((c) =>
        c.categoria.toLowerCase().includes('futsal')
    );
    const otrasCanchas = listaCanchas.filter(
        (c) => !c.categoria.toLowerCase().includes('futsal')
    );

    return (
        <section
            id="canchas"
            aria-labelledby="titulo-canchas"
            className="bg-slate-100 py-16 px-4 sm:px-6"
        >
            <div className="max-w-6xl mx-auto">
                {/* Encabezado de sección */}
                <div className="text-center max-w-2xl mx-auto mb-12">
                    <h2
                        id="titulo-canchas"
                        className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
                    >
                        Nuestras canchas
                    </h2>
                    <p className="mt-3 text-slate-600">
                        Conoce las instalaciones disponibles y selecciona una para cotizar tu reserva al instante.
                    </p>
                </div>

                {/* Grupo: Canchas de futsal */}
                {canchasFutsal.length > 0 && (
                    <div className="mb-12">
                        <h3 className="text-xl font-bold text-[#0a140f] mb-6 flex items-center gap-3">
                            <span className="w-1.5 h-6 bg-emerald-600 rounded-full" aria-hidden="true" />
                            Canchas de futsal
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {canchasFutsal.map((cancha) => (
                                <article
                                    key={cancha.id}
                                    className="group bg-white rounded-2xl shadow-sm hover:shadow-xl border border-slate-200 overflow-hidden flex flex-col transition duration-300"
                                >
                                    <div className="relative h-56 sm:h-64 overflow-hidden bg-slate-200">
                                        <img
                                            src={cancha.imagen}
                                            loading="lazy"
                                            alt={cancha.nombre}
                                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                                        />
                                        <span className="absolute top-4 left-4 bg-[#0a140f]/85 backdrop-blur-sm text-emerald-300 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                                            {cancha.categoria}
                                        </span>
                                    </div>

                                    <div className="p-6 flex-1 flex flex-col justify-between">
                                        <div>
                                            <h4 className="text-xl font-bold text-slate-900">
                                                {cancha.nombre}
                                            </h4>
                                            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                                                {cancha.descripcion}
                                            </p>
                                        </div>

                                        <div className="mt-6">
                                            <ul className="grid grid-cols-2 gap-3 mb-5">
                                                <li className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex flex-col">
                                                    <span className="text-xs font-semibold text-emerald-800">
                                                        ☀ Día
                                                    </span>
                                                    <span className="text-lg font-extrabold text-emerald-700 mt-0.5">
                                                        S/ {cancha.dia}
                                                    </span>
                                                </li>
                                                <li className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col">
                                                    <span className="text-xs font-semibold text-slate-300">
                                                        ☾ Noche
                                                    </span>
                                                    <span className="text-lg font-extrabold text-white mt-0.5">
                                                        S/ {cancha.noche}
                                                    </span>
                                                </li>
                                            </ul>

                                            <button
                                                type="button"
                                                onClick={() => onSeleccionarCancha(cancha.id)}
                                                className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold py-3 px-4 rounded-xl shadow-sm transition cursor-pointer"
                                            >
                                                Reservar {cancha.nombre.replace('Cancha de ', '')}
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                )}

                {/* Grupo: Vóley y básquet (tarjeta ancha) */}
                {otrasCanchas.length > 0 && (
                    <div>
                        <h3 className="text-xl font-bold text-[#0a140f] mb-6 flex items-center gap-3">
                            <span className="w-1.5 h-6 bg-emerald-600 rounded-full" aria-hidden="true" />
                            Vóley y básquet
                        </h3>

                        <div className="space-y-6">
                            {otrasCanchas.map((canchaVoley) => (
                                <article
                                    key={canchaVoley.id}
                                    className="group bg-white rounded-2xl shadow-sm hover:shadow-xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 transition duration-300"
                                >
                                    <div className="relative h-64 lg:h-auto lg:col-span-5 overflow-hidden bg-slate-200">
                                        <img
                                            src={canchaVoley.imagen}
                                            loading="lazy"
                                            alt={canchaVoley.nombre}
                                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                                        />
                                        <span className="absolute top-4 left-4 bg-[#0a140f]/85 backdrop-blur-sm text-emerald-300 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                                            {canchaVoley.categoria}
                                        </span>
                                    </div>

                                    <div className="p-6 sm:p-8 lg:col-span-7 flex flex-col justify-between">
                                        <div>
                                            <h4 className="text-2xl font-bold text-slate-900">
                                                {canchaVoley.nombre}
                                            </h4>
                                            <p className="mt-3 text-slate-600 leading-relaxed">
                                                {canchaVoley.descripcion}
                                            </p>
                                        </div>

                                        <div className="mt-6">
                                            <ul className="grid grid-cols-2 gap-4 mb-6 max-w-md">
                                                <li className="bg-emerald-50 border border-emerald-100 rounded-xl p-3.5 flex flex-col">
                                                    <span className="text-xs font-semibold text-emerald-800">
                                                        ☀ Día
                                                    </span>
                                                    <span className="text-xl font-extrabold text-emerald-700 mt-0.5">
                                                        S/ {canchaVoley.dia}
                                                    </span>
                                                </li>
                                                <li className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-col">
                                                    <span className="text-xs font-semibold text-slate-300">
                                                        ☾ Noche
                                                    </span>
                                                    <span className="text-xl font-extrabold text-white mt-0.5">
                                                        S/ {canchaVoley.noche}
                                                    </span>
                                                </li>
                                            </ul>

                                            <button
                                                type="button"
                                                onClick={() => onSeleccionarCancha(canchaVoley.id)}
                                                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold py-3 px-8 rounded-xl shadow-sm transition cursor-pointer"
                                            >
                                                Reservar Vóley / Básquet
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}