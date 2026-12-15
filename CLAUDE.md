# AirbnPets

Dueños de mascotas ↔ cuidadores. Solo local y **solo Bogotá** (ubicación por localidad). UI y commits en español.

## Repo único (la raíz): `github.com/danfavila1111/main-airbnb-pets`
- `airbnb-pets/` → backend: Express 5, Prisma 6, PostgreSQL, Socket.io, Zod 4. Puerto 3000.
- `airbnb-pets-frontend/` → React 18, Vite 5, Tailwind 3. Puerto 5173; proxy de `/api` y `/socket.io`.
- Los repos antiguos `airbnb-pets` y `airbnb-pets-frontend` fueron eliminados de GitHub.
- `airbnb-pets/INICIAR APP/terminal.txt` son notas del usuario: no commitear.

## Comandos
- Backend: `npm run dev`, `npx prisma migrate deploy`, `npx prisma generate` (detener el servidor antes: Windows bloquea el .dll), `npm run seed [-- --reset]`.
- Frontend: `npm run dev`. Para verificar: `./node_modules/.bin/vite build` (no `npx vite`, que baja Vite 8).
- Migraciones: SQL a mano en `prisma/migrations/<ts>_<nombre>/`.
- Cuentas del seed: `cliente{1,2,3}@prueba.com`, `cuidador{1,2,3}@prueba.com` (aprobados), `cuidador4@prueba.com` (en revisión) y `admin@prueba.com`, todas con contraseña `Prueba123@`. Las cuentas ADMIN solo se crean con el seed o con `npm run admin:create -- correo [--nombre "..."]` (crea la cuenta e imprime un enlace de 30 min para fijar la contraseña, o promueve una cuenta sin mascotas, reservas ni perfil de cuidador). El administrador real del usuario se creó así y el seed no lo toca. Para dos sesiones a la vez: `localhost:5173` y `127.0.0.1:5173`.

## Reglas que no se ven a simple vista
- Errores: usar `handleError` (`utils/errors.js`). Zod 4 usa `error.issues`. La respuesta `{ error, fields }` alimenta los errores por campo del frontend.
- Duplicadas en ambos repos (cambiar las dos): reglas de contraseña (`validations/auth.validation.js` ↔ `utils/validators.js`) y Bogotá/localidades (`config/location.js` ↔ `constants/index.js`).
- `authenticate` y el socket verifican en la BD que el usuario siga existiendo y activo.
- Sesión: access token de 15 min en `localStorage` + refresh token en cookie httpOnly (`/api/auth`, en BD solo el hash) con rotación y detección de reutilización (`services/session.service.js`). El frontend renueva solo (`services/api.js`: `getValidAccessToken`/`refreshAccessToken`; también el socket). Las peticiones fuera de `api` (axios/fetch directo) no se renuevan.
- Fechas: se envían como `YYYY-MM-DD` (medianoche UTC); usar `earliestStartDate()` y formatear con `timeZone: 'UTC'`.
- Pagos de prueba (pasarela simulada, sin cobros reales): el dueño paga tras la confirmación (`POST /api/bookings/:id/pay`); sin pago no se puede iniciar el cuidado y la reserva vence al pasar la fecha de inicio; cancelar una pagada la anula (VOIDED). Tarjetas de prueba en `validations/payment.validation.js` ↔ `components/PaymentModal.jsx` (4242… aprueba, 4000 0000 0000 0002 rechaza). Solo se guardan marca y últimos 4 dígitos.
- Administración (`/api/admin`, páginas `pages/admin/`): el admin aprueba o rechaza con motivo (`rejectedAt`/`rejectionReason`) los perfiles en revisión.
- Requisitos del cuidador (`services/caregiverRequirements.service.js`, la fuente de verdad): el perfil nace como borrador (`submittedAt` null); el cuidador da su documento (`documentType` CC/CE/PPT/PA + `documentNumber`), teléfono (va a `users.phone`), experiencia (`experienceYears`, `experience`) y sube documentos (tabla `caregiver_documents`, uno por tipo: ID_FRONT, ID_BACK, SELFIE solo imagen, BACKGROUND_CHECK; CERTIFICATE opcional; imagen o PDF hasta 2 MB, `controllers/caregiverDocument.controller.js`). `POST /api/caregivers/profile/submit { consent: true }` lo envía si cumple todo (guarda `dataConsentAt`). Estados: draft → pending → approved/rejected; un rechazado se corrige y se reenvía con submit (editar ya no lo reenvía solo). Documentos e identidad solo se cambian en borrador o rechazado. Los documentos son privados: `GET /api/caregivers/profile/documents/:type` (el dueño) y `GET /api/admin/caregivers/:id/documents/:type`, sin caché; el frontend los baja como blob (`DocumentViewer`). `documentType`, `documentNumber` y `dataConsentAt` se omiten en todas las consultas (omit global en `config/db.js`); para leerlos usar `omit: SHOW_PRIVATE_PROFILE` (`config/privateFields.js`), solo en getMe, respuestas al propio cuidador y el panel del admin. Constantes duplicadas en `constants/index.js` (`CAREGIVER_DOCUMENTS`, `ID_DOCUMENT_TYPES`, `reviewStatus`). El seed genera documentos de ejemplo (`prisma/sampleDocuments.js`). Desactivar una cuenta cierra sus sesiones y su socket. Inicio por rol: `homeFor()` en `constants/index.js`.
- Fotos (perfil y mascotas): validación y lectura compartidas en `utils/image.js` (backend) y recorte/reducción en `utils/image.js` (frontend). Mascotas: `PUT/DELETE/GET /api/pets/:id/photo` (solo el dueño cambia la foto), tabla `pet_photos`, `pets.photoUrl` con `?v=`; se muestra con `<PetAvatar pet>` (emoji de la especie si no hay foto).
- Galería del cuidador: hasta 8 fotos con descripción (tabla `caregiver_photos`, `controllers/caregiverPhoto.controller.js`): `POST/PATCH/DELETE /api/caregivers/profile/photos` y `GET /api/caregivers/photos/:id`. Se suben sin recortar (`fitImage`, 1280 px). Orden: columna `position` (0 = principal), `PUT /api/caregivers/profile/photos/order` con todos los ids; ordenar siempre con `photoOrder`. Las consultas devuelven `photos: [{ id, caption, url }]` con `photosInclude` + `withPhotos`. Componentes `GalleryEditor` y `PhotoGallery` (con vista ampliada).
- Foto de perfil: `PUT/DELETE /api/users/me/avatar` (cuerpo = la imagen, sin multipart; el tipo se valida por contenido) y `GET /api/users/:id/avatar` público. La imagen va en la tabla `user_avatars`; `users.avatarUrl` lleva `?v=` para el caché. Al mostrar un usuario, seleccionar `avatarUrl` junto a `fullName` y pasarlo a `<Avatar src>`.
- Correos: `services/email.service.js` (`sendEmail`/`sendEmailInBackground` con plantilla común). Sin `SMTP_HOST` en `.env` no se envían: se guardan en `airbnb-pets/.outbox/` (ignorada por git) y se leen en `/dev/correos`. Envío real cuando `SMTP_HOST` y `SMTP_PASS` tienen valor (el `.env` ya trae Gmail con la clave vacía); probar con `npm run email:test -- correo@destino`. Los enlaces de los correos usan `FRONTEND_URL` (localhost: solo abren en este PC).
- Avisos por correo: `services/notification.service.js` (`notifyBooking(evento, bookingId)` y `notifyCaregiverReview`), llamados desde los controladores después de responder; nunca hacen fallar la acción. Los correos a `@prueba.com` van siempre al buzón de prueba, aunque haya SMTP. Las reservas que vencen solas no envían aviso.
- Verificar el correo: al registrarse o cambiar el correo, `isVerified` queda en false y llega un enlace (24 h, guarda el correo que verifica) a `/verify-email?token=`. Sin verificar no se puede reservar ni crear el perfil de cuidador (`requireVerifiedEmail`) ni se reciben avisos; se muestra `EmailVerificationBanner` con "Reenviar correo". Recuperar la contraseña también verifica. Las cuentas previas y las del seed quedan verificadas.
- Frontend: las rutas `/auth/*` sin sesión están en `SESSIONLESS` (`services/api.js`); una ruta nueva bajo `/auth/` que exija sesión no debe agregarse ahí.
- Recuperar contraseña: `/forgot-password` → correo con enlace de un solo uso (30 min, en BD solo el hash) → `/reset-password?token=`. La respuesta no revela si la cuenta existe (el trabajo sigue después de responder). Cambiarla cierra todas las sesiones. Límite: 5 solicitudes por IP cada 15 min.
- Ciclo de reserva, reseñas y chat: ver comentarios en `services/booking.service.js` y `services/message.service.js`, y en `src/socket.js` (eventos por sala `user:<id>`).
- Tema claro/oscuro: clase `light` en `<html>` (aplicada antes de pintar por el script de `index.html`, guardada en `localStorage.theme`; por defecto la del sistema) y botón sol/luna `components/ThemeToggle.jsx` en todos los layouts. Los colores salen de variables de `index.css`: usar `bg-base`/`text-fg`/`border-line`… y `bg-tint/5` para resaltar (no `bg-white/5`); los tonos claros (brand-200…400, red/emerald/amber/sky-300/400) se oscurecen solos en tema claro. Nada de hex fijos salvo sobre fondos que siempre son oscuros (panel de `AuthLayout`, visor de fotos).
- Frontend: reutilizar `components/ui` y los layouts; nada de `alert`/`confirm` (usar toasts y `ConfirmDialog`); cada página maneja los estados de carga, vacío y error.

## Flujo de trabajo
- Corregir bugs antes de pasar a funciones nuevas.
- Por cada etapa: verificar (build y prueba real), luego commit + push, estilo `feat:`/`fix:` sin tildes. Si es necesario, usar un ámbito: `feat(frontend): ...`, `fix(backend): ...`.
- Condicionar el commit al código de salida del build (no a un `grep` de su salida). En Git Bash un `cd` puede no aplicarse: usar rutas absolutas o `git -C`.
- Sin force push: corregir con commits nuevos.
- Limpiar los datos de prueba (`npm run seed -- --reset`).
- Actualizar este archivo si una etapa cambia algo de lo que dice.

## Chatbot
- `POST /api/chatbot` con `{ message, history }`; el servidor no guarda la conversación (vive en `sessionStorage` del frontend y se borra en `logout`). Widget flotante `components/ChatbotWidget.jsx`, montado una vez en `App.jsx` (oculto en `/messages`).
- Groq retira modelos: si deja de responder, revisar el modelo (`GROQ_MODEL` en `.env`, por defecto `openai/gpt-oss-20b`). El prompt describe la app: actualizarlo en `services/chatbot.service.js` si cambia el flujo de reservas.

## Marca y documentos
- Manual de identidad corporativa (Claude Docs): https://claude.ai/artifact/NtoaT3XFWwmUuDeVaUgGfJ. Misión, valores, tono, logotipo (huella blanca en cuadrado violeta + "Airbn" en color de texto y "Pets" en violeta), paletas de los temas oscuro y claro, Inter, iconos Lucide, eslogan "Cuidado de confianza, a la vuelta de la esquina.". Si cambian los colores de `index.css`/`tailwind.config.js` o el selector de tema, actualizar también el manual.
- PDF de mockups (capturas reales de la app en los dos temas, escritorio y móvil): `docs/mockups/`. Con backend, frontend y seed corriendo: `python docs/mockups/capture.py <carpeta>` (inicia sesión con las cuentas del seed; necesita `pip install playwright` y Chrome instalado) y luego `python docs/mockups/build.py <carpeta> <salida.pdf>`. El último se entregó en el Escritorio del usuario (`AirbnPets - Mockups de la plataforma.pdf`); el PDF no se commitea.
- La terminal de Claude (Bash) no puede escribir fuera del repo ni de su carpeta temporal: generar ahí y copiar con PowerShell, y comprobar que el archivo existe.

## Pendiente
Las etapas pedidas están completas. Descartado por el usuario: aviso por correo de mensajes sin leer.
