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

Las contraseñas deben ser diferentes y seguras.

El archivo .env no debe incluirse en GitHub.

## Instalación y ejecución

Desde la carpeta Project-TT ejecutar:

    docker compose config --quiet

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

Frontend:

    http://localhost:3000/login.html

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

Escenarios implementados:

- Disponibilidad del servidor.
- Disponibilidad de la pantalla de login.
- Rechazo de credenciales incorrectas.
- Restricción de registro sin autenticación.
- Visualización del formulario de login.
- Comunicación entre frontend y backend.

Las pruebas del flujo de proyectos y tareas
deberán completarse cuando se integren
los módulos correspondientes.

## Integración continua (CI)

El archivo .github/workflows/ci.yml define
el pipeline de integración continua.

El pipeline realiza las siguientes actividades:

1. Descarga el repositorio.
2. Configura Node.js.
3. Prepara una base de datos MySQL temporal.
4. Instala las dependencias.
5. Ejecuta las pruebas de integración.
6. Ejecuta las pruebas E2E.
7. Genera el reporte de cobertura.
8. Almacena las evidencias de las pruebas.

La integración continua se activa mediante
push y pull request en las ramas configuradas.

## Despliegue continuo (CD)

El archivo .github/workflows/deploy.yml
configura el despliegue manual desde main.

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

Se proporciona un Caddyfile para configurar
un proxy inverso y HTTPS.

Su utilización requiere instalar Caddy,
configurar un dominio público y establecer
la variable TEAMTASK_DOMAIN.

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

- Ejecución de Docker Compose.
- Funcionamiento de MySQL.
- Resultados de GitHub Actions.
- Pruebas E2E del flujo completo.
- Cobertura mínima del 90 por ciento.
- Despliegue público.
- URL de producción.

## Conclusión

La configuración de infraestructura permite
preparar un entorno reproducible para TeamTask.

La integración continua facilita la detección
de errores mediante pruebas automatizadas.

El despliegue y la validación definitiva
deberán realizarse en el entorno correspondiente,
una vez integrados los módulos del equipo.