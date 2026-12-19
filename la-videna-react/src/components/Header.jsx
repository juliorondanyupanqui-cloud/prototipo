import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Header() {
    const [menuAbierto, setMenuAbierto] = useState(false);
    const { esStaff } = useAuth();

    const cerrarMenu = () => setMenuAbierto(false);

    const estiloEnlace = ({ isActive }) =>
        `block px-3 py-2 text-sm transition-colors border-b-2 ${
            isActive
                ? 'border-emerald-800 text-emerald-900 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
        }`;

    const estiloEnlaceMovil = ({ isActive }) =>
        `block px-3 py-2 rounded-md text-sm transition-colors ${
            isActive
                ? 'bg-slate-100 text-emerald-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-50 font-medium'
        }`;

    const estiloEnlaceStaff = ({ isActive }) =>
        `block px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
            isActive
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-800 border-slate-300 hover:border-slate-400 hover:bg-slate-50'
        }`;

    const enlaces = [
        { to: '/', label: 'Inicio', end: true },
        { to: '/canchas', label: 'Canchas' },
        { to: '/tarifas', label: 'Tarifas' },
        { to: '/reservas', label: 'Reservas' },
        { to: '/contacto', label: 'Contacto' }
    ];

    return (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                {/* Marca / Logo */}
                <Link
                    to="/"
                    onClick={cerrarMenu}
                    className="flex flex-col leading-tight group"
                >
                    <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">
                        Complejo Deportivo
                    </span>
                    <span className="text-xl font-extrabold tracking-tight text-[#0a140f] group-hover:text-emerald-800 transition">
                        La Videna
                    </span>
                </Link>

                {/* Botón hamburguesa (solo móvil) */}
                <button
                    type="button"
                    onClick={() => setMenuAbierto((prev) => !prev)}
                    aria-label="Abrir o cerrar el menú"
                    aria-expanded={menuAbierto}
                    className="md:hidden p-2 rounded-md text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-700 transition-colors cursor-pointer"
                >
                    {menuAbierto ? (
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    ) : (
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    )}
                </button>

                {/* Navegación escritorio */}
                <nav className="hidden md:block" aria-label="Navegación principal">
                    <ul className="flex items-center gap-1">
                        {enlaces.map((item) => (
                            <li key={item.to}>
                                <NavLink
                                    to={item.to}
                                    end={item.end}
                                    onClick={cerrarMenu}
                                    className={estiloEnlace}
                                >
                                    {item.label}
                                </NavLink>
                            </li>
                        ))}
                        {esStaff && (
                            <li className="ml-2">
                                <NavLink
                                    to="/panel"
                                    onClick={cerrarMenu}
                                    className={estiloEnlaceStaff}
                                >
                                    Panel operativo
                                </NavLink>
                            </li>
                        )}
                    </ul>
                </nav>
            </div>

            {/* Menú desplegable móvil */}
            {menuAbierto && (
                <nav
                    className="md:hidden bg-white border-t border-slate-200 px-4 py-3 shadow-lg"
                    aria-label="Navegación móvil"
                >
                    <ul className="flex flex-col gap-1">
                        {enlaces.map((item) => (
                            <li key={item.to}>
                                <NavLink
                                    to={item.to}
                                    end={item.end}
                                    onClick={cerrarMenu}
                                    className={estiloEnlaceMovil}
                                >
                                    {item.label}
                                </NavLink>
                            </li>
                        ))}
                        {esStaff && (
                            <li className="pt-1">
                                <NavLink
                                    to="/panel"
                                    onClick={cerrarMenu}
                                    className={estiloEnlaceStaff}
                                >
                                    Panel operativo
                                </NavLink>
                            </li>
                        )}
                    </ul>
                </nav>
            )}
        </header>
    );
}