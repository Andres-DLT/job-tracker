# Job Tracker · Seguimiento de candidaturas

**[Ver Job Tracker](https://job-tracker-gilt-chi.vercel.app)** · [Ficha en el portafolio](https://andres-dlt.github.io/?lang=es&q=job-tracker) · [English guide](README.en.md)

Puedes visitar la portada sin cuenta. Para guardar datos, inicia sesión o crea una cuenta. Registra una vacante y pásala de pendiente a enviada. El historial conserva las transiciones para distinguir las ofertas que te interesan de aquellas para las que ya esperas respuesta.

[Código](#guía-del-código) · [Inicio local](#desarrollo-local) · [Cómo verificar la tasa de respuesta](#cómo-verificar-la-tasa-de-respuesta) · [Seguridad](#seguridad)

Al buscar empleo, una vacante guardada, una solicitud enviada y una entrevista requieren acciones distintas. Job Tracker registra cada transición y reúne el tablero, el historial y la próxima fecha de seguimiento. Así puedes contestar dos preguntas desde el resumen. **¿Qué empresas respondieron y a quién conviene escribir hoy?**

**Stack:** Next.js 16 (App Router, Server Actions) · PostgreSQL + Drizzle ORM · Resend · Tailwind CSS 4 · Vercel

[Consultas del panel](src/lib/queries.ts) · [Pruebas de integración](tests/queries.test.ts)

![Resumen](docs/dashboard.png)

## Guía del código

Para seguir una candidatura, empieza por [`src/actions/applications.ts`](src/actions/applications.ts) y revisa los recordatorios en [`src/actions/reminders.ts`](src/actions/reminders.ts). Si cambia el modelo de datos, contrasta las migraciones de [`drizzle/`](drizzle/) con los casos de [`tests/`](tests/).

### Comprobación práctica

Si la aplicación abre pero la primera consulta falla, revisa que `DATABASE_URL` apunte a la misma base local donde ejecutaste `npm run db:migrate`. Para comprobar la tasa de respuesta utiliza candidaturas de prueba y verifica el caso sin envíos antes de cambiar de estado.

## Funcionalidades

- **Autenticación** con email y contraseña: hash con bcrypt y sesiones guardadas en base de datos con cookie `httpOnly`.
- **CRUD de postulaciones**: empresa, puesto, estado, ubicación, salario, enlace, contacto, fecha y notas.
- **Seguimiento de estado** con 6 estados (Por postular, Postulado, Entrevistas, Oferta, Rechazado, Retirado):
  - Tablero kanban con *drag & drop* y actualización optimista. En teclado y móvil hay un selector como alternativa.
  - Historial de cada cambio de estado con su fecha.
- **Recordatorios por email** (Resend): eliges un día y un mensaje. Un cron diario envía **un solo correo por usuario** con todos sus recordatorios pendientes.
- **Resumen**: métricas (en curso, entrevistas, tasa de respuesta), embudo por estado, próximos recordatorios y actividad reciente.
- Vista de lista con búsqueda y filtro por estado. Diseño responsive y modo oscuro automático.

| Tablero | Ficha | Email |
| --- | --- | --- |
| ![Tablero](docs/tablero.png) | ![Ficha](docs/detalle.png) | ![Email](docs/email.png) |

## Cómo verificar la tasa de respuesta

Con una cuenta vacía, registra dos candidaturas ficticias, A y B. Sigue esta secuencia y vuelve al resumen después de cada cambio.

| Estado de A | Estado de B | Enviadas | Con respuesta | Tasa esperada |
| --- | --- | ---: | ---: | ---: |
| Postulado | Postulado | 2 | 0 | 0 % |
| Postulado | Entrevistas | 2 | 1 | 50 % |
| Postulado | Por postular | 1 | 0 | 0 % |

Una candidatura cuenta una sola vez si su historial incluye **Entrevistas**, **Oferta** o **Rechazado**. Al volver a **Por postular** queda fuera de ambos conteos, aunque conserve su historial. Sin candidaturas enviadas, la consulta devuelve `null`.

Programa dos recordatorios futuros para A. La tarjeta y la lista deben mostrar la fecha pendiente más temprana, mientras que B sigue sin fecha. El [test de regresión](tests/queries.test.ts) también comprueba que un aviso ya enviado quede fuera del cálculo.

## Arquitectura

```mermaid
flowchart LR
  UI["Tablero y lista"] --> ACT["Server Actions y validación"]
  ACT --> DB[("PostgreSQL")]
  DB --> Q["Consultas por usuario"]
  Q --> UI
  CR["Vercel Cron"] --> API["Ruta autenticada"]
  API --> R["Agrupar avisos por usuario"]
  R <--> DB
  R --> MAIL["Resend"]
```

El [cron diario](vercel.json) llama a la [ruta de recordatorios](src/app/api/cron/reminders/route.ts). El [proceso de envío](src/lib/reminders.ts) se ejecuta aunque el navegador esté cerrado. Ver una fecha en el tablero comprueba la programación. Para verificar la entrega también hacen falta el cron configurado, un remitente autorizado y una bandeja de prueba.

```
src/
├── actions/            Server Actions (auth, postulaciones, recordatorios)
├── app/
│   ├── (auth)/         /login y /register
│   ├── (app)/          Área privada: /dashboard, /applications, /applications/[id], …/edit
│   └── api/cron/reminders/route.ts   Endpoint que invoca Vercel Cron
├── components/         UI (tablero, formularios, insignias…)
├── lib/
│   ├── auth/           Sesiones y contraseñas
│   ├── db/             Esquema de Drizzle y cliente de PostgreSQL
│   ├── dal.ts          Capa de acceso: getCurrentUser / requireUser
│   ├── queries.ts      Lecturas, siempre filtradas por el usuario de la sesión
│   ├── reminders.ts    Envío de recordatorios pendientes
│   └── validation.ts   Esquemas de Zod
└── proxy.ts            Redirección optimista a /login (antes "middleware")
drizzle/                Migraciones SQL
vercel.json             Programación del cron
```

El [esquema de Drizzle](src/lib/db/schema.ts) relaciona `users` → `applications` → `status_changes` y `reminders`. `sessions` conserva las sesiones y `auth_attempts` contabiliza los intentos de acceso. Las claves foráneas usan `ON DELETE CASCADE`.

**Decisiones de diseño:**

- **Seguridad:** cada Server Action vuelve a validar la sesión y filtra por `user_id`. El cliente nunca decide de quién son los datos. Una postulación de otro usuario devuelve 404.
- **Sesiones:** en la cookie va un token aleatorio de 256 bits. En la base de datos solo se guarda su SHA-256, lo que evita almacenar el token en claro. La sesión dura 30 días y se renueva con el uso.
- **Login:** el mensaje de error es el mismo exista o no el email, y siempre se compara un hash para que el tiempo de respuesta no revele qué cuentas existen.
- **Control de envíos concurrentes.** antes de enviar, cada lote se reclama de forma atómica (`UPDATE … WHERE sent_at IS NULL RETURNING`). Dos ejecuciones simultáneas del cron no envían el mismo correo. Si Resend falla, el lote se libera y se reintenta en la siguiente ejecución. También se envía un `idempotencyKey` a Resend.
- **Fechas:** las fechas de calendario se guardan como `date`, sin zona horaria. "Hoy" se calcula con `APP_TIMEZONE`, igual en la web y en el cron.

## Desarrollo local

Requisitos: Node.js 22+ y PostgreSQL 14+ (o Docker).

```bash
npm ci
cp .env.example .env        # ajusta DATABASE_URL
```

Si no tienes PostgreSQL instalado, puedes levantarlo con Docker:

```bash
docker run -d --name jobtracker-db -p 5432:5432 -e POSTGRES_USER=jobtracker -e POSTGRES_PASSWORD=jobtracker -e POSTGRES_DB=jobtracker postgres:16
```

```bash
npm run db:migrate
npm run dev
```

Abre http://localhost:3000. Sin `RESEND_API_KEY`, en desarrollo los correos se imprimen en la consola. Para lanzar el envío de recordatorios a mano:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders
```

### Scripts

| Script | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |
| `npm test` | Validación y fechas. Con `DATABASE_URL` también se prueban el límite de intentos y las consultas del panel |
| `npm run db:generate` | Genera una migración a partir de `src/lib/db/schema.ts` |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:studio` | Explorador visual de la base de datos |

Para ejecutar las pruebas de integración usa una base de datos de prueba, aplica `npm run db:migrate` y exporta `DATABASE_URL` en la terminal donde lanzas `npm test`. Sin esa variable se omiten los casos que necesitan Postgres.

## Despliegue (Vercel + Neon + Resend)

1. **Base de datos.** Crea un proyecto en [Neon](https://neon.tech) (o añade la integración de Neon desde el Marketplace de Vercel) y copia la cadena de conexión *pooled*.
2. **Resend.** Crea una API key en [resend.com](https://resend.com/api-keys). Para enviar a cualquier destinatario, verifica un dominio y usa un remitente de ese dominio en `EMAIL_FROM`. Sin dominio verificado, `onboarding@resend.dev` solo entrega al email de tu propia cuenta de Resend.
3. **Vercel.** Sube el repositorio a GitHub e impórtalo en [vercel.com/new](https://vercel.com/new). Añade estas variables de entorno:

   | Variable | Valor |
   | --- | --- |
   | `DATABASE_URL` | Cadena de conexión de Neon |
   | `RESEND_API_KEY` | API key de Resend |
   | `EMAIL_FROM` | `Job Tracker <recordatorios@tudominio.com>` |
   | `CRON_SECRET` | Un secreto aleatorio (`openssl rand -hex 32`) |
   | `APP_URL` | URL pública, p. ej. `https://tu-app.vercel.app` |
   | `APP_TIMEZONE` | Zona horaria IANA, p. ej. `Europe/Madrid` o `America/Mexico_City` |

   Para una demo bastan `DATABASE_URL`, `APP_URL` y `APP_TIMEZONE`. Sin `RESEND_API_KEY` y `CRON_SECRET` la app funciona igual, pero el cron responde con error y no se envían recordatorios.

4. **Deploy.** Vercel ejecuta `vercel-build`, que aplica las migraciones (`drizzle-kit migrate`) antes de `next build`. El cron de `vercel.json` llama a `/api/cron/reminders` cada día a las 14:00 UTC, y Vercel envía `CRON_SECRET` automáticamente en la cabecera `Authorization`.

> En el plan Hobby, Vercel permite crons diarios, así que los recordatorios funcionan por día, no por hora. Con el plan Pro puedes aumentar la frecuencia en `vercel.json` sin cambiar código.

## Seguridad

- Contraseñas con bcrypt (12 rondas) y comparación contra un hash ficticio cuando el email no existe, para no revelar qué cuentas hay.
- Sesiones en base de datos: la cookie lleva un token aleatorio y la tabla guarda solo su SHA-256.
- Límite de intentos guardado en PostgreSQL, así funciona con varias instancias: 10 accesos por email y 30 por IP cada 15 minutos, y 5 registros por IP.
- Cabeceras de seguridad (HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) desde `next.config.ts`.

## Posibles mejoras

- Recuperación de contraseña y verificación de email (también con Resend).
- Tests end-to-end con Playwright en CI.
- Importar ofertas desde una URL o exportar a CSV.

## Licencia

MIT © 2026 Andres De La Torre F. Consulta [LICENSE](LICENSE).
