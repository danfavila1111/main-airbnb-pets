# PetStay 🐾

Plataforma que conecta dueños de mascotas con cuidadores de confianza en **Bogotá**.

| Carpeta | Descripción | Stack |
|---|---|---|
| [`petstay-backend/`](petstay-backend) | API REST y chat en tiempo real | Node, Express 5, Prisma, PostgreSQL, Socket.io, Zod |
| [`petstay-frontend/`](petstay-frontend) | Aplicación web | React 18, Vite, Tailwind CSS |

## Funcionalidades

- Registro e inicio de sesión con validaciones de contraseña y datos
- Búsqueda de cuidadores por localidad de Bogotá y tipo de mascota
- Gestión de mascotas y perfil de cuidador con tarifa por noche
- Reservas con ciclo completo: solicitud → confirmación → en curso → completada
- Reseñas y calificación de cuidadores
- Chat en tiempo real por reserva con confirmaciones de lectura

## Cómo correrlo en local

Requisitos: Node 20+ y PostgreSQL.

Requiere `petstay-backend/.env` con `DATABASE_URL` y los secretos JWT. Desde la raíz del repo:

```bash
npm run install:all   # dependencias del backend y del frontend (solo la primera vez)
npm run seed          # cuentas de prueba (contraseña: Prueba123@)
npm run dev           # backend (3000) y frontend (5173) juntos; Ctrl+C detiene los dos
```

`npm run dev` comprueba que PostgreSQL responda y que los puertos estén libres, aplica las migraciones pendientes y regenera Prisma si cambió el esquema. `npm run dev:sin-correos` arranca sin enviar correos reales. Otros: `npm test` (pruebas del backend) y `npm run build` (compila el frontend).

Cuentas de prueba: `cliente1@prueba.com` … `cliente3@prueba.com` y `cuidador1@prueba.com` … `cuidador3@prueba.com`.
