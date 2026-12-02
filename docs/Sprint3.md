# Sprint 3: integración y despliegue

Entrega: 9 de noviembre · Revisión: 10 de noviembre

Este documento relaciona cada criterio del Sprint 3 con la evidencia concreta en el repositorio.

## Lista de verificación

| Criterio | Estado | Evidencia |
|---|---|---|
| Funcionalidades integradas | ✅ | Página principal (`frontend/index.html`) → login → pantalla de inicio con resumen y "Mis tareas" (`frontend/app.html`) → proyectos → integrantes → tareas → asignación → cambio de estado → historial, todo sobre la misma API y la misma base MySQL |
| Autenticación y autorización | ✅ | JWT en `/api/users/login`, middleware `auth.middleware.js` (roles) y `projectAuth.middleware.js` + `task.controller.js` (permisos por proyecto) |
| Pruebas de integración | ✅ | 5 suites / 79 pruebas en `Project-TT/tests/*.test.js` |
| Pruebas E2E | ✅ | 5 pruebas HTTP (`tests/e2e/http.test.js`) + 8 pruebas en navegador con Playwright (`browser-tests/`) |
| Infraestructura configurada | ✅ | `Dockerfile` multi-etapa, `compose.yaml` (app + MySQL 8.4 con volumen y healthcheck), `Caddyfile` (HTTPS) |
| CI/CD funcional | ✅ | `.github/workflows/ci.yml` (pruebas en cada push/PR) y `.github/workflows/deploy.yml` (despliegue en `main` tras CI exitoso) |

## Funcionalidades integradas

| Módulo | Archivos principales |
|---|---|
| Usuarios y sesión | `src/controllers/user.controller.js`, `src/routes/user.routes.js`, `frontend/login.html`, `frontend/js/login.js` |
| Proyectos e integrantes | `src/controllers/project.controller.js`, `src/models/project.model.js`, `src/models/member.model.js`, `src/validators/project.validator.js`, `src/routes/project.routes.js` |
| Tareas | `src/controllers/task.controller.js`, `src/models/task.model.js`, `src/validators/task.validator.js`, `src/routes/task.routes.js` |
| Historial (bitácora) | `src/models/history.model.js`; se registran `CREATE`, `UPDATE`, `ADD_MEMBER`, `ASSIGN`, `UPDATE_STATUS` dentro de la misma transacción que el cambio |
| Panel web | `frontend/app.html`, `frontend/js/app.js`, `frontend/css/app.css` |
| Base de datos | `db/createUsersTable.sql` → `db/createProjectsAndMembersTables.sql` → `db/createTasksTable.sql` → `db/createHistoryTable.sql` |

### Endpoints de la API

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/health` | Público (verifica la conexión con MySQL) |
| POST | `/api/users/login` | Público, con límite de intentos |
| GET | `/api/users/me` | Usuario autenticado |
| POST | `/api/users/register` | Sólo `admin` |
| GET | `/api/projects` | Autenticado: proyectos donde participa (admin ve todos) |
| POST | `/api/projects` | `leader` o `admin` |
| GET | `/api/projects/:id` | Líder, integrantes del proyecto o `admin` |
| PUT | `/api/projects/:id` | Líder del proyecto o `admin` |
| POST | `/api/projects/:id/members` | Líder del proyecto o `admin` (por `user_id` o `email`) |
| GET | `/api/projects/:projectId/tasks` | Participantes del proyecto |
| POST | `/api/projects/:projectId/tasks` | Líder del proyecto o `admin` |
| GET | `/api/projects/:projectId/tasks/:taskId` | Participantes del proyecto |
| PATCH | `/api/projects/:projectId/tasks/:taskId/assign` | Líder del proyecto o `admin` |
| PATCH | `/api/projects/:projectId/tasks/:taskId/status` | Líder o integrante asignado |
| GET | `/api/tasks/mine` | Usuario autenticado (sólo sus tareas asignadas, para la pantalla de inicio) |

## Autenticación, autorización y seguridad

- **JWT** firmado con HS256, expira en 1 hora; el servidor sólo acepta HS256 y vuelve a consultar al usuario en cada petición (rol actual, usuario existente).
- **Contraseñas** cifradas con bcrypt (costo 12); nunca se devuelve `password_hash`.
- **Roles** `admin`, `leader`, `member` (`requireRole`).
- **Permisos por proyecto**: sólo el líder (o un `admin`) administra el proyecto; sólo participantes ven sus tareas (a un externo el proyecto le aparece como inexistente); sólo el asignado o el líder cambian el estado; una tarea no se puede consultar desde otro proyecto.
- **Límite de intentos de login** (`express-rate-limit`, 10 intentos fallidos por IP cada 15 min, configurable con `LOGIN_RATE_LIMIT`) contra fuerza bruta.
- **Cabeceras de seguridad** con `helmet` (CSP, `nosniff`, etc.) y sin `X-Powered-By`.
- **Manejo de errores** en JSON sin detalles internos (JSON mal formado → 400, cuerpo grande → 413, resto → 500 genérico).
- **SQL parametrizado** en todos los modelos; las columnas actualizables de proyectos están en lista blanca.
- **Validaciones** en API (fechas, prioridad, complejidad 1–10, disponibilidad 0–100) y restricciones `CHECK`/`FOREIGN KEY` en MySQL.
- **Transacciones** con control de concurrencia optimista en asignación y cambio de estado.
- **Frontend**: los datos se pintan con `textContent` (no `innerHTML`), la sesión vive en `sessionStorage` y un 401 cierra la sesión.
- **Secretos**: `.env` no se versiona (`.gitignore`, `.dockerignore`); CI usa variables propias de prueba y producción lee `/etc/teamtask/production.env`.

## Pruebas

| Tipo | Archivo | Pruebas | Qué cubre |
|---|---|---|---|
| Integración (MySQL real) | `tests/auth.integration.test.js` | 9 | Registro sólo por admin, validaciones, bcrypt, duplicados, JSON inválido, 404, helmet, límite de login (429) |
| Integración (MySQL real) | `tests/project.integration.test.js` | 7 | Crear proyecto, fechas incoherentes, agregar integrante, duplicados, permisos del líder, consulta sólo para participantes |
| Integración (MySQL real) | `tests/task.integration.test.js` | 18 | Flujo login → proyecto → integrante → tarea → asignación → estados → historial; tokens expirados/falsificados; aislamiento entre proyectos; no acortar el proyecto con tareas fuera de rango (409); `/api/tasks/mine` sólo devuelve las tareas propias |
| Integración (MySQL real) | `tests/health.integration.test.js` | 3 | Salud del servicio, frontend disponible, registro protegido |
| Integración (capa de datos simulada) | `tests/task.routes.test.js` | 42 | Reglas del módulo de tareas: validaciones, transiciones de estado, permisos, rollback |
| **Total integración** | 5 suites | **79** | |
| E2E por HTTP | `tests/e2e/http.test.js` | 5 | Servidor levantado: salud, login fallido y correcto, recurso protegido con/sin token |
| E2E en navegador | `browser-tests/login.spec.cjs` | 3 | Formulario de login, credenciales incorrectas, redirección sin sesión |
| E2E en navegador | `browser-tests/flujo-tareas.spec.cjs` | 2 | El líder crea proyecto, agrega integrante, crea y asigna tarea; el integrante ve la tarea en su inicio y cambia el estado |
| E2E en navegador | `browser-tests/landing.spec.cjs` | 3 | Página principal en `/`, botón → login → pantalla de inicio, enlace de regreso desde el login |

Cómo ejecutarlas: ver [README](../README.md#pruebas) y [DEVOPS.md](../Project-TT/DEVOPS.md).

## Infraestructura y CI/CD

- `Project-TT/Dockerfile`: imagen Node 22 multi-etapa; producción sin dependencias de desarrollo y con usuario `node` (no root).
- `Project-TT/compose.yaml`: servicios `app` y `db` (MySQL 8.4), volumen persistente, los 4 scripts SQL en `docker-entrypoint-initdb.d`, healthcheck y puerto de la app sólo en `127.0.0.1`.
- `Project-TT/Caddyfile`: proxy inverso con HTTPS automático.
- `.github/workflows/ci.yml`: MySQL de servicio, carga de esquema, pruebas de integración con cobertura, siembra de usuarios E2E, servidor real, E2E HTTP y Playwright; sube cobertura y resultados como artefactos.
- `.github/workflows/deploy.yml`: despliegue con Docker Compose en un runner propio cuando el CI termina con éxito en `main` (o manual), con verificación de `/api/health`.

## Pendientes del equipo

- [ ] **Fusionar `develop` → `main`**: el despliegue sólo corre desde `main`, y hoy `main` no tiene la infraestructura ni los módulos integrados.
- [ ] **Rotar secretos**: `Project-TT/.env` estuvo versionado en `main` y `develop`. Aunque ya se quitó del repositorio, sigue en el historial de Git; hay que cambiar la contraseña de MySQL y el `JWT_SECRET` que contenía.
- [ ] **Configurar el servidor de producción**: runner self-hosted de GitHub Actions con etiquetas `self-hosted, linux, teamtask-production`, entorno `production` en GitHub y archivo `/etc/teamtask/production.env` con permisos restringidos; dominio para Caddy (`TEAMTASK_DOMAIN`).
- [ ] **Revisión de Diego**: el módulo de Proyectos e Integrantes (controlador, modelos, rutas y validador) se implementó a partir de la prueba `tests/project.integration.test.js` porque los archivos estaban vacíos; Diego debe revisarlo y confirmar que cumple sus casos de uso.
