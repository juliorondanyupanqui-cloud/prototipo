import { useState, useMemo } from 'react';
import { Routes, Route, Link, useNavigate, Navigate } from 'react-router-dom';
import Header from './components/Header';
import CatalogoCanchas from './components/CatalogoCanchas';
import PortalReservas from './components/PortalReservas';
import PanelOperativo from './components/PanelOperativo';
import ModalAuth from './components/ModalAuth.jsx';
import { useReservas } from './context/ReservasContext.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { CANCHAS } from './utils/motorReservas';

export default function App() {
    const {
        canchas,
        reservas,
        canchaActiva,
        setCanchaActiva,
        pestanaActiva,
        setPestanaActiva,
        manejarSeleccionCancha,
        agregarReserva,
        cancelarReserva
    } = useReservas();

    const { usuario, esStaff, cargandoAuth, cerrarSesion } = useAuth();
    const [modalAuthAbierto, setModalAuthAbierto] = useState(false);
    const navigate = useNavigate();

    const seleccionarYNavegar = (idCancha) => {
        manejarSeleccionCancha(idCancha);
        navigate('/reservas');
    };

    const filasTarifas = useMemo(() => {
        if (canchas && canchas.length > 0) {
            return canchas.map((c) => ({
                id: c.codigo_interno,
                nombre: c.nombre,
                dia: Number(c.precio_hora_dia),
                noche: Number(c.precio_hora_noche)
            }));
        }
        return Object.values(CANCHAS);
    }, [canchas]);

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 font-sans">
            {/* Barra superior de Autenticación */}
            <div className="bg-[#0a140f] text-white px-4 sm:px-6 py-2 flex flex-wrap justify-end items-center gap-3 border-b border-white/10 text-sm">
                {usuario ? (
                    <>
                        <span className="text-slate-200">
                            👤 <strong className="text-white">{usuario.nombreCompleto}</strong>{' '}
                            <span className="text-emerald-400 text-xs font-semibold">({usuario.rol})</span>
                        </span>
                        <button
                            type="button"
                            onClick={cerrarSesion}
                            className="border border-white/25 hover:border-white/50 hover:bg-white/10 text-slate-200 hover:text-white px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer"
                        >
                            Cerrar sesión
                        </button>
                    </>
                ) : (
                    <button
                        type="button"
                        onClick={() => setModalAuthAbierto(true)}
                        className="border border-white/25 hover:border-white/50 hover:bg-white/10 text-white px-3.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer"
                    >
                        Iniciar sesión / Registrarse
                    </button>
                )}
            </div>

            <Header />

            <main id="contenido" className="flex-1">
                <Routes>
                    {/* RUTA INICIO (/) */}
                    <Route
                        path="/"
                        element={
                            <>
                                <section
                                    id="inicio"
                                    className="relative overflow-hidden bg-[#0a140f] text-white"
                                >
                                    <img
                                        src="/img/portada.jpg"
                                        alt="Cancha techada Complejo Deportivo La Videna"
                                        className="absolute inset-0 w-full h-full object-cover object-center"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-r from-[#0a140f]/80 via-[#0a140f]/45 to-[#0a140f]/15" />

                                    <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
                                        <p className="inline-block bg-[#0a140f]/55 border border-emerald-400/40 text-emerald-200 text-xs sm:text-sm font-semibold px-3.5 py-1 rounded-full tracking-wide mb-5">
                                            Futsal · Vóley · Básquet · Atención 24 Horas
                                        </p>
                                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight max-w-3xl drop-shadow-sm">
                                            Complejo Deportivo <span className="text-emerald-400">La Videna</span>
                                        </h1>
                                        <p className="mt-5 text-base sm:text-lg text-slate-100 max-w-2xl leading-relaxed drop-shadow-sm">
                                            Reúne a tu equipo, sal a la cancha y disfruta del deporte con sana competencia.
                                        </p>
                                        <div className="mt-8 flex flex-wrap gap-3">
                                            <Link
                                                to="/canchas"
                                                className="bg-emerald-700 hover:bg-emerald-600 text-white text-sm sm:text-base font-medium px-5 py-2.5 rounded-md transition-colors"
                                            >
                                                Elegir cancha
                                            </Link>
                                            <Link
                                                to="/reservas"
                                                className="bg-[#0a140f]/35 hover:bg-[#0a140f]/55 border border-white/50 text-white text-sm sm:text-base font-medium px-5 py-2.5 rounded-md transition-colors"
                                            >
                                                Cotizar reserva
                                            </Link>
                                        </div>
                                    </div>
                                </section>

                                <CatalogoCanchas onSeleccionarCancha={seleccionarYNavegar} />
                            </>
                        }
                    />

                    {/* RUTA CATÁLOGO DE CANCHAS (/canchas) */}
                    <Route
                        path="/canchas"
                        element={<CatalogoCanchas onSeleccionarCancha={seleccionarYNavegar} />}
                    />

                    {/* RUTA TARIFAS (/tarifas) — Dinámica desde PostgreSQL */}
                    <Route
                        path="/tarifas"
                        element={
                            <section id="tarifas" className="py-16 px-4 sm:px-6">
                                <div className="max-w-5xl mx-auto">
                                    <div className="text-center mb-10">
                                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                                            Tarifas y Horarios
                                        </h2>
                                        <p className="mt-2 text-slate-600">
                                            Precios por hora de alquiler según el turno (Atención continua las 24 horas).
                                        </p>
                                    </div>

                                    <div className="overflow-x-auto bg-white rounded-2xl shadow-md border border-slate-200">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-[#0a140f] text-white text-sm uppercase tracking-wider">
                                                    <th className="py-4 px-6 font-semibold">Instalación</th>
                                                    <th className="py-4 px-6 font-semibold">☀ Día (06:00 a 17:59)</th>
                                                    <th className="py-4 px-6 font-semibold">☾ Noche (18:00 a 05:59)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200 text-slate-700">
                                                {filasTarifas.map((c) => (
                                                    <tr key={c.id} className="hover:bg-emerald-50/50 transition">
                                                        <th className="py-4 px-6 font-semibold text-slate-900">
                                                            {c.nombre}
                                                        </th>
                                                        <td className="py-4 px-6 font-bold text-emerald-700">
                                                            S/ {c.dia}
                                                        </td>
                                                        <td className="py-4 px-6 font-bold text-slate-900">
                                                            S/ {c.noche}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <p className="mt-6 bg-emerald-50 border-l-4 border-emerald-600 text-emerald-950 p-4 rounded-r-xl text-sm leading-relaxed">
                                        <strong>Regla de turnos (24 horas):</strong> El{' '}
                                        <strong>Turno Día</strong> rige desde las 06:00 a.m. hasta las 05:59 p.m. El{' '}
                                        <strong>Turno Noche</strong> inicia a las 06:00 p.m. y culmina a las 05:59 a.m.
                                        del día siguiente.
                                    </p>
                                </div>
                            </section>
                        }
                    />

                    {/* RUTA PORTAL DE RESERVAS (/reservas) */}
                    <Route
                        path="/reservas"
                        element={
                            <PortalReservas
                                reservas={reservas}
                                canchaActiva={canchaActiva}
                                setCanchaActiva={setCanchaActiva}
                                pestanaActiva={pestanaActiva}
                                setPestanaActiva={setPestanaActiva}
                                onAgregarReserva={agregarReserva}
                                onEliminarReserva={cancelarReserva}
                            />
                        }
                    />

                    {/* RUTA PROTEGIDA PANEL OPERATIVO (/panel) */}
                    <Route
                        path="/panel"
                        element={
                            cargandoAuth ? (
                                <div className="py-20 text-center text-slate-500 text-sm">
                                    Verificando permisos...
                                </div>
                            ) : esStaff ? (
                                <PanelOperativo />
                            ) : (
                                <Navigate to="/" replace />
                            )
                        }
                    />

                    {/* RUTA CONTACTO (/contacto) */}
                    <Route
                        path="/contacto"
                        element={
                            <section id="contacto" className="bg-slate-100 py-16 px-4 sm:px-6">
                                <div className="max-w-6xl mx-auto">
                                    <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 text-center mb-10">
                                        Contacto
                                    </h2>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                        <article className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition">
                                            <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                                Dirección
                                            </h3>
                                            <address className="not-italic text-slate-700 leading-relaxed">
                                                Remiato, Puerto Maldonado 17001
                                            </address>
                                        </article>

                                        <article className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition">
                                            <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                                Teléfono
                                            </h3>
                                            <p>
                                                <a
                                                    href="tel:+51982494280"
                                                    className="text-slate-900 hover:text-emerald-700 font-semibold hover:underline transition"
                                                >
                                                    982 494 280
                                                </a>
                                            </p>
                                        </article>

                                        <article className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition">
                                            <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                                WhatsApp
                                            </h3>
                                            <p>
                                                <a
                                                    href="https://wa.me/51982494280"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-emerald-700 hover:text-emerald-800 font-semibold hover:underline transition"
                                                >
                                                    982 494 280
                                                </a>
                                            </p>
                                        </article>

                                        <article className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition">
                                            <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                                Redes sociales
                                            </h3>
                                            <a
                                                href="https://www.facebook.com/profile.php?id=100064537675764&locale=es_LA"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-emerald-700 hover:text-emerald-800 font-semibold hover:underline transition"
                                            >
                                                Nuestro Facebook
                                            </a>
                                        </article>
                                    </div>
                                </div>
                            </section>
                        }
                    />

                    {/* Cualquier ruta desconocida redirige al inicio */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </main>

            <footer className="bg-[#0a140f] text-slate-300 border-t border-white/10 py-8 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-3 text-center sm:text-left">
                    <p className="text-white font-bold text-lg tracking-wide">
                        Complejo Deportivo La Videna
                    </p>
                    <p className="text-xs sm:text-sm text-slate-400">
                        © 2026 Complejo Deportivo La Videna. Todos los derechos reservados.
                    </p>
                </div>
            </footer>

            <ModalAuth abierto={modalAuthAbierto} alCerrar={() => setModalAuthAbierto(false)} />
        </div>
    );
}