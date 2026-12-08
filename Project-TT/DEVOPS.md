# TeamTask - DevOps e infraestructura

## Responsable

Cristopher Mauricio Cuevas Medina.

Ingeniería en Sistemas Computacionales.
Universidad Autónoma de Aguascalientes.

## Objetivo

Configurar la infraestructura de TeamTask,
automatizar las pruebas del sistema y preparar
el proceso de integración y despliegue continuo.

## Tecnologías utilizadas

- Node.js
- Express
- MySQL
- Docker
- Docker Compose
- GitHub Actions
- Jest
- Supertest
- Playwright
- Caddy

## Arquitectura

TeamTask utiliza un backend desarrollado con
Node.js y Express, conectado a una base de
datos MySQL.

Docker Compose permite administrar ambos
servicios dentro de un entorno reproducible.

La información de MySQL se conserva mediante
un volumen persistente.

## Requisitos de instalación

- Git.
- Docker Desktop o Docker Engine.
- Docker Compose.
- Node.js 22 para desarrollo local.

## Configuración de variables de entorno

Copiar el archivo .env.example y crear
un archivo llamado .env.

Configurar las siguientes variables:

- PORT
- APP_PORT
- DB_HOST
- DB_PORT
- DB_USER
- DB_PASSWORD
- DB_NAME
- DB_ROOT_PASSWORD
- JWT_SECRET

Variables opcionales:

- LOGIN_RATE_LIMIT: intentos de inicio de sesión
  fallidos permitidos por IP cada 15 minutos (10 por omisión).
- TRUST_PROXY: definir como true cuando la aplicación
  está detrás de Caddy, para que el límite de intentos
  use la IP real del cliente.

Las contraseñas deben ser diferentes y seguras.

El archivo .env no debe incluirse en GitHub.

## Instalación y ejecución

Desde la carpeta Project-TT ejecutar:

    docker compose config --quiet

Al crearse por primera vez, el contenedor de MySQL
ejecuta los cuatro scripts del esquema en orden:

1. db/createUsersTable.sql
2. db/createProjectsAndMembersTables.sql
3. db/createTasksTable.sql
4. db/createHistoryTable.sql

Construir e iniciar los contenedores:

    docker compose up -d --build --wait

Consultar el estado de los servicios:

    docker compose ps

Consultar los registros del backend:

    docker compose logs app

Consultar los registros de MySQL:

    docker compose logs db

Detener los servicios:

    docker compose down

## Acceso a la aplicación

El frontend (carpeta `frontend/` en la raíz del
repositorio) lo sirve el servicio `web` (Caddy),
que reenvía `/api` al backend:

    http://localhost/

El backend sólo expone la API; su puerto queda
en 127.0.0.1 para verificaciones internas.

Verificación del servidor:

    http://localhost:3000/api/health

La ruta de verificación comprueba la
disponibilidad del backend y la conexión
con la base de datos.

## Pruebas automatizadas

Se utilizan Jest y Supertest para comprobar
el comportamiento del backend.

Playwright permite realizar pruebas E2E
mediante un navegador.

Scripts disponibles (desde Project-TT):

    npm test                 # pruebas de integración (Jest)
    npm run test:coverage    # integración con reporte de cobertura
    npm run seed:e2e         # crea los usuarios de prueba E2E
    npm run test:e2e         # E2E por HTTP contra el servidor en ejecución
    npm run test:browser     # E2E en navegador con Playwright

Las pruebas de integración y la siembra sólo se
ejecutan con NODE_ENV=test y DB_NAME=teamtask_test,
para no tocar datos reales.

La configuración de Jest está en package.json
(tests/**/*.test.js, excluye tests/e2e); la E2E por
HTTP usa jest.e2e.config.js y Playwright usa
playwright.config.cjs (carpeta browser-tests,
Chromium, URL base en E2E_BASE_URL).

Escenarios implementados:

- Disponibilidad del servidor y conexión con MySQL.
- Disponibilidad de la pantalla de login.
- Login correcto e incorrecto, token expirado o falsificado.
- Registro de usuarios sólo por administradores.
- Límite de intentos de inicio de sesión.
- Proyectos: creación, permisos del líder, integrantes.
- Tareas: creación, asignación, cambios de estado e historial.
- Flujo completo en navegador: el líder crea un proyecto,
  agrega un integrante, crea y asigna una tarea, y el
  integrante cambia su estado.

El detalle de pruebas por archivo está en
docs/Sprint3.md.

## Integración continua (CI)

El archivo .github/workflows/ci.yml define
el pipeline de integración continua.

El pipeline realiza las siguientes actividades:

1. Descarga el repositorio.
2. Configura Node.js.
3. Instala las dependencias.
4. Prepara una base de datos MySQL temporal con
   los cuatro scripts del esquema.
5. Ejecuta las pruebas de integración y genera
   el reporte de cobertura.
6. Crea los usuarios de prueba E2E (seed).
7. Inicia el servidor y ejecuta las pruebas E2E
   por HTTP y en navegador (Playwright).
8. Almacena las evidencias de las pruebas.

La integración continua se activa mediante
push y pull request en las ramas configuradas.

## Despliegue continuo (CD)

El archivo .github/workflows/deploy.yml
despliega automáticamente cuando el CI termina
con éxito en la rama main. También puede
ejecutarse manualmente desde main.

Para utilizarlo se requiere:

- Un servidor Linux.
- Docker y Docker Compose.
- Un runner autorizado de GitHub Actions.
- Un entorno de producción protegido.
- Variables de entorno de producción.
- Verificación exitosa del CI del commit.

Las variables de producción se almacenarán en:

    /etc/teamtask/production.env

El archivo deberá tener permisos restringidos.

## HTTPS

El servicio `web` de compose.yaml usa Caddy con
`frontend/Caddyfile`: sirve el frontend, reenvía
`/api` al backend y agrega cabeceras de seguridad
(CSP, nosniff, X-Frame-Options).

Para HTTPS automático basta con apuntar el dominio
al servidor y definir TEAMTASK_DOMAIN en el archivo
de entorno (por omisión escucha en :80 sin HTTPS).

## Seguridad

Las medidas de infraestructura incluyen:

- Protección de variables de entorno.
- Exclusión de credenciales del repositorio.
- Separación de pruebas y producción.
- Contenedor del backend sin privilegios root.
- Base de datos sin puerto público.
- Verificación de disponibilidad.
- Configuración de HTTPS.

## Control de versiones

Rama de trabajo:

    Parte-Cristopher-Medina

La integración de los cambios se realizará
mediante un Pull Request hacia develop.

Se recomienda requerir pruebas exitosas
antes de autorizar la integración.

## Evidencias pendientes de validación

Ya validado: esquema completo en MySQL, pruebas
de integración y pruebas E2E del flujo completo
(localmente; en GitHub Actions al subir la rama).

Pendiente:

- Ejecución de Docker Compose en el servidor.
- Cobertura mínima del 90 por ciento.
- Runner self-hosted y /etc/teamtask/production.env.
- Despliegue público y URL de producción.

## Conclusión

La configuración de infraestructura permite
preparar un entorno reproducible para TeamTask.

La integración continua facilita la detección
de errores mediante pruebas automatizadas.

El despliegue y la validación definitiva
deberán realizarse en el entorno correspondiente,
una vez integrados los módulos del equipo.