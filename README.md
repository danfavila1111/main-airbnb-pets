# AirbnPets 🐾

Plataforma que conecta dueños de mascotas con cuidadores de confianza en **Bogotá**.

| Carpeta | Descripción | Stack |
|---|---|---|
| [`airbnb-pets/`](airbnb-pets) | API REST y chat en tiempo real | Node, Express 5, Prisma, PostgreSQL, Socket.io, Zod |
| [`airbnb-pets-frontend/`](airbnb-pets-frontend) | Aplicación web | React 18, Vite, Tailwind CSS |

## Funcionalidades

- Registro e inicio de sesión con validaciones de contraseña y datos
- Búsqueda de cuidadores por localidad de Bogotá y tipo de mascota
- Gestión de mascotas y perfil de cuidador con tarifa por noche
- Reservas con ciclo completo: solicitud → confirmación → en curso → completada
- Reseñas y calificación de cuidadores
- Chat en tiempo real por reserva con confirmaciones de lectura

## Cómo correrlo en local

Requisitos: Node 20+ y PostgreSQL.

```bash
# Backend (puerto 3000) — requiere airbnb-pets/.env con DATABASE_URL y secretos JWT
cd airbnb-pets
npm install
npx prisma migrate deploy
npm run seed        # cuentas de prueba (contraseña: Prueba123@)
npm run dev

# Frontend (puerto 5173)
cd airbnb-pets-frontend
npm install
npm run dev
```

Cuentas de prueba: `cliente1@prueba.com` … `cliente3@prueba.com` y `cuidador1@prueba.com` … `cuidador3@prueba.com`.
