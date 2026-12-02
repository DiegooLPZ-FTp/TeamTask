TEAM TASK
--
Integrantes:
* Jose Alexander de la Rosa
* Alvaro Gael Garcia Ramirez
* Diego Alberto Lopez Montes
* Cristopher Mauricio Cuevas Medina

## Descripción

TeamTask es una aplicación web para gestionar proyectos en equipo: un líder crea proyectos, agrega integrantes, crea tareas con prioridad, complejidad y fecha límite, y las asigna; cada integrante actualiza el estado de sus tareas y todos los cambios quedan en un historial.

- Backend: Node.js 22 + Express 5, autenticación con JWT y contraseñas con bcrypt.
- Base de datos: MySQL 8.4.
- Frontend: HTML, CSS y JavaScript servidos por el mismo backend (`Project-TT/frontend`).
- Infraestructura: Docker Compose, Caddy (HTTPS) y GitHub Actions (CI/CD).

Documentación:

- [Infraestructura, CI/CD y despliegue](Project-TT/DEVOPS.md)
- [Evidencias del Sprint 3](docs/Sprint3.md)
- Requerimientos, casos de uso y diagramas: carpeta [docs](docs)

## Ejecución local

Requisitos: Node.js 22 y MySQL 8.4 (o Docker, ver [DEVOPS.md](Project-TT/DEVOPS.md)).

1. Crear la base de datos y las tablas **en este orden** (desde `Project-TT`):

   ```bash
   mysql -u root -p < db/createDB.sql
   mysql -u root -p < db/createUsersTable.sql
   mysql -u root -p < db/createProjectsAndMembersTables.sql
   mysql -u root -p < db/createTasksTable.sql
   mysql -u root -p < db/createHistoryTable.sql
   ```

2. Copiar `.env.example` a `.env` y llenar los datos de MySQL y un `JWT_SECRET` largo y aleatorio. El archivo `.env` nunca se sube a GitHub.

3. Instalar dependencias e iniciar:

   ```bash
   cd Project-TT
   npm ci
   node src/createAdmin.js   # crea el primer administrador (sólo si no hay usuarios)
   npm start
   ```

4. Abrir <http://localhost:3000> (página principal) y entrar con "Iniciar sesión". El administrador puede registrar líderes e integrantes desde el panel.

## Pruebas

Las pruebas usan una base de datos aislada llamada `teamtask_test` (con las mismas tablas) y `NODE_ENV=test`.

```bash
cd Project-TT

# Pruebas de integración (Jest + Supertest contra MySQL)
npm test
npm run test:coverage

# Pruebas E2E: crear usuarios de prueba, levantar el servidor y probar
npm run seed:e2e
npm start                  # en otra terminal, con las mismas variables de entorno
npm run test:e2e           # E2E por HTTP
npx playwright install chromium
npm run test:browser       # E2E en navegador (Playwright)
```

El pipeline de GitHub Actions ejecuta todas estas pruebas en cada push y pull request.
