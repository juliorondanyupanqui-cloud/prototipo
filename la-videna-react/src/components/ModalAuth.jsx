import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import Swal from 'sweetalert2';
import { useAuth } from '../context/AuthContext';
import { REGEX_CELULAR_PERU } from '../utils/motorReservas';

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const obtenerClaseInput = (tieneError) =>
    `w-full rounded-lg px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
        tieneError
            ? 'border-2 border-red-600 bg-red-50/40 focus:ring-red-500/30'
            : 'border border-slate-300 bg-white focus:border-emerald-600 focus:ring-emerald-500/25'
    }`;

export default function ModalAuth({ abierto, alCerrar }) {
    const { login, registrar } = useAuth();
    const [esRegistro, setEsRegistro] = useState(false);

    // ---------- React Hook Form (S17) ----------
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting }
    } = useForm({
        mode: 'onTouched',
        defaultValues: { nombreCompleto: '', telefono: '', email: '', password: '' }
    });

    // Al cambiar entre "Iniciar sesión" y "Registrarse" se limpian valores y errores
    useEffect(() => {
        reset();
    }, [esRegistro, reset]);

    if (!abierto) return null;

    const onSubmit = async (datos) => {
        try {
            if (esRegistro) {
                await registrar(datos);
            } else {
                await login(datos.email, datos.password);
            }
            reset();
            alCerrar();
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'Error de autenticación',
                text: error.response?.data?.message || 'Verifica tus credenciales.'
            });
        }
    };

    return (
        <div
            onClick={alCerrar}
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-modal-auth"
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200"
            >
                <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">
                            La Videna
                        </span>
                        <h3 id="titulo-modal-auth" className="text-xl font-extrabold text-[#0a140f]">
                            {esRegistro ? 'Crear Cuenta' : 'Iniciar Sesión'}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={alCerrar}
                        aria-label="Cerrar"
                        className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3.5">
                    {esRegistro && (
                        <>
                            <div className="flex flex-col gap-1">
                                <input
                                    type="text"
                                    placeholder="Nombre completo"
                                    aria-label="Nombre completo"
                                    aria-invalid={errors.nombreCompleto ? 'true' : 'false'}
                                    className={obtenerClaseInput(Boolean(errors.nombreCompleto))}
                                    {...register('nombreCompleto', {
                                        required: 'El nombre es obligatorio.',
                                        validate: (v) => v.trim().length >= 3 || 'Escribe al menos 3 letras.'
                                    })}
                                />
                                {errors.nombreCompleto && (
                                    <small role="alert" className="text-red-600 text-xs font-medium">
                                        ✖ {errors.nombreCompleto.message}
                                    </small>
                                )}
                            </div>

                            <div className="flex flex-col gap-1">
                                <input
                                    type="tel"
                                    inputMode="numeric"
                                    maxLength={9}
                                    placeholder="Celular / WhatsApp (9 dígitos)"
                                    aria-label="Celular"
                                    aria-invalid={errors.telefono ? 'true' : 'false'}
                                    className={obtenerClaseInput(Boolean(errors.telefono))}
                                    {...register('telefono', {
                                        required: 'El celular es obligatorio.',
                                        pattern: {
                                            value: REGEX_CELULAR_PERU,
                                            message: 'Debe iniciar con 9 y tener 9 dígitos.'
                                        }
                                    })}
                                />
                                {errors.telefono && (
                                    <small role="alert" className="text-red-600 text-xs font-medium">
                                        ✖ {errors.telefono.message}
                                    </small>
                                )}
                            </div>
                        </>
                    )}

                    <div className="flex flex-col gap-1">
                        <input
                            type="email"
                            placeholder="Correo electrónico"
                            aria-label="Correo electrónico"
                            aria-invalid={errors.email ? 'true' : 'false'}
                            className={obtenerClaseInput(Boolean(errors.email))}
                            {...register('email', {
                                required: 'El correo es obligatorio.',
                                pattern: {
                                    value: REGEX_EMAIL,
                                    message: 'Escribe un correo válido (ej.: nombre@correo.com).'
                                }
                            })}
                        />
                        {errors.email && (
                            <small role="alert" className="text-red-600 text-xs font-medium">
                                ✖ {errors.email.message}
                            </small>
                        )}
                    </div>

                    <div className="flex flex-col gap-1">
                        <input
                            type="password"
                            placeholder="Contraseña"
                            aria-label="Contraseña"
                            aria-invalid={errors.password ? 'true' : 'false'}
                            className={obtenerClaseInput(Boolean(errors.password))}
                            {...register('password', {
                                required: 'La contraseña es obligatoria.',
                                // Solo al registrarse se exige un mínimo de longitud
                                minLength: esRegistro
                                    ? { value: 6, message: 'Mínimo 6 caracteres.' }
                                    : undefined
                            })}
                        />
                        {errors.password && (
                            <small role="alert" className="text-red-600 text-xs font-medium">
                                ✖ {errors.password.message}
                            </small>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="mt-2 w-full bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold py-2.5 px-4 rounded-md transition-colors cursor-pointer"
                    >
                        {isSubmitting ? 'Procesando...' : esRegistro ? 'Registrarme' : 'Ingresar'}
                    </button>
                </form>

                <p className="text-center mt-5 text-sm text-slate-600">
                    {esRegistro ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
                    <button
                        type="button"
                        onClick={() => setEsRegistro(!esRegistro)}
                        className="text-emerald-800 hover:text-emerald-900 font-medium underline underline-offset-2 cursor-pointer"
                    >
                        {esRegistro ? 'Inicia sesión' : 'Regístrate aquí'}
                    </button>
                </p>
            </div>
        </div>
    );
}