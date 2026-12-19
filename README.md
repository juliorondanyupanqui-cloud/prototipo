# Complejo Deportivo La Videna — Sistema Web de Gestión y Reservas

Aplicación web Full-Stack para la reserva de canchas deportivas, validación de pagos digitales (Yape), control de bloqueos operativos y reportes financieros en tiempo real.

## Enlaces en Producción

* **Frontend (Vercel):** https://prototipo-taupe-beta.vercel.app
* **Backend API REST (Render):** https://la-videna-backend.onrender.com/api/v1

> **Nota:** El backend se encuentra alojado en el plan gratuito de Render; la primera petición tras un periodo de inactividad puede tardar entre 30 y 50 segundos mientras se reactiva el servidor.

---

## Arquitectura y Estructura del Proyecto

```text
app/
├── la-videna-backend/       # API REST con Node.js, Express y PostgreSQL
├── la-videna-react/         # SPA Frontend con React y Vite
├── la-videna-postman.json   # Colección de pruebas Postman (Collection v2.1)
└── README.md