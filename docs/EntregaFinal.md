# Entrega final

Entrega: 11 de diciembre

Este documento relaciona cada criterio de la rúbrica de la entrega final con la evidencia en el repositorio. También lista lo que el equipo todavía tiene que confirmar antes de la presentación. Retoma lo documentado en [Sprint3.md](Sprint3.md) y agrega lo realizado en el Sprint 4 y en el cierre.

## Lista de verificación

| Criterio (peso final) | Estado | Evidencia |
|---|---|---|
| Planeación, historias y responsables (5%) | ⚠️ | Requerimientos, casos de uso y diagramas en [docs](.) y `Documentacion_TeamTask.pdf`. Falta mostrar el tablero y los issues con responsable y fecha (ver pendientes) |
| Coherencia y cumplimiento de metas (10%) | ✅ | Flujo completo: página principal → login → inicio con "Mis tareas" → proyectos → integrantes → tareas → asignación → estados → **historial consultable** (`GET /api/projects/:id/history` y sección "Historial de cambios") |
| Separación de responsabilidades (10%) | ✅ | `src/routes` → `src/middleware` → `src/controllers` → `src/validators` → `src/models` |
| Calidad del código (10%) | ✅ | Validaciones centralizadas, SQL sólo en modelos, mensajes de error uniformes y pruebas de cada capa |
| Gitflow y commits (5%) | ⚠️ | `main`, `develop`, `feature/*` e integración por pull request. Faltan limpiar las ramas viejas y usar `release/*` para la versión final |
| Seguridad (30%) | ⚠️ | Controles en la sección [Seguridad](#seguridad). Falta confirmar la rotación de secretos en producción |
| Pruebas de integración (10%) | ✅ | Jest + Supertest con MySQL real y pruebas con dobles de la capa de datos. **Cobertura ≥ 90 % exigida por el CI** |
| Pruebas E2E (10%) | ✅ | 5 pruebas HTTP y 8 en navegador (Playwright), incluido el historial |
| Infraestructura y despliegue reproducible (5%) | ⚠️ | `Dockerfile`, `compose.yaml` y `Caddyfile`. Falta la URL pública de producción |
| CI/CD (5%) | ✅ | `ci.yml` (pruebas, cobertura, E2E y build de Docker) y `deploy.yml` (despliegue tras un CI exitoso en `main`) |

## Cambios del cierre

| Cambio | Rama | Detalle |
|---|---|---|
| Cobertura ≥ 90 % | `feature/cobertura-90` | Pruebas unitarias de modelos y transacciones (`tests/models.unit.test.js`), validadores (`tests/validators.unit.test.js`), caminos de error y seguridad de la API (`tests/api.errors.test.js`) y arranque del servidor (`tests/server.unit.test.js`). `coverageThreshold` de 90 % en `package.json`: el CI falla si la cobertura baja |
| Historial consultable | `feature/historial` | Endpoint `GET /api/projects/:id/history` (sólo participantes), sección "Historial de cambios" en el detalle del proyecto, pruebas de integración, de permisos y E2E en navegador |

### Nuevo endpoint

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/projects/:id/history` | Líder, integrantes del proyecto o `admin`. Devuelve los últimos 100 cambios del proyecto y de sus tareas, del más reciente al más antiguo, con el nombre de quién hizo cada cambio |

El resto de los endpoints está en [Sprint3.md](Sprint3.md#endpoints-de-la-api).

## Pruebas y cobertura

Resultado del CI con las dos ramas del cierre:

| Suite | Pruebas | Resultado |
|---|---|---|
| Integración y unitarias (Jest) | 192 | ✅ todas pasan |
| E2E por HTTP | 5 | ✅ |
| E2E en navegador (Playwright) | 8 | ✅ |

| Métrica | Antes del cierre | Después |
|---|---:|---:|
| Líneas | 83.77 % | **98.66 %** |
| Sentencias | 83.52 % | **98.66 %** |
| Ramas | 75.58 % | **96.61 %** |
| Funciones | 92.10 % | **97.36 %** |

El reporte completo se descarga del artefacto `coverage-report` de cada ejecución del CI (Actions → TeamTask CI → Artifacts). Para generarlo en local:

```bash
cd Project-TT
npm run test:coverage   # abre coverage/lcov-report/index.html
```

## Seguridad

Controles ya implementados (detalle en [Sprint3.md](Sprint3.md#autenticación-autorización-y-seguridad)):

- JWT HS256 con expiración de 1 hora. Sólo se acepta HS256 (un token con `alg: none` o firmado con otra llave responde 401) y el rol se lee de la base de datos, no del token.
- Contraseñas con bcrypt. Login con límite de intentos fallidos.
- Autorización por proyecto: un externo no ve proyectos, tareas ni historial ajenos (403/404).
- SQL siempre parametrizado. Las columnas actualizables están en una lista blanca (probado en `tests/models.unit.test.js`).
- Errores en JSON sin detalles internos (probado en cada camino de error en `tests/api.errors.test.js`).
- `helmet`, sin `X-Powered-By` y un límite de 100 KB para el cuerpo de las peticiones.

**Hallazgo pendiente:** `Project-TT/.env` se subió a `main` el 30 de noviembre y se quitó el 1 de diciembre, pero su contenido (incluido un `JWT_SECRET`) sigue en el historial de Git. Si producción usa ese secreto, alguien podría fabricar un token de administrador. La rúbrica cuenta las credenciales expuestas como falla crítica. Acción: generar un `JWT_SECRET` nuevo y largo en `/etc/teamtask/production.env`, cambiar la contraseña de MySQL de producción y reiniciar con `docker compose up -d`.

## Pendientes del equipo antes de la presentación

- [ ] **Rotar el `JWT_SECRET` y la contraseña de MySQL en producción** (ver hallazgo).
- [ ] **Publicar la URL de producción** en el README y confirmar que el despliegue de `main` termina en verde.
- [ ] **Fusionar** `feature/cobertura-90` y `feature/historial` en `develop` por pull request, y después crear `release/1.0` → `main`.
- [ ] **Issues y tablero**: convertir las observaciones del Sprint 4 en issues con responsable, criterio de aceptación y fecha, y cerrar los que ya están resueltos.
- [ ] **Limpiar ramas viejas** que ya están en `main` (`CU-1`, `front`, `vcc`, `parteAlx`, `Parte-Cristopher-Medina`, `feature/modulo-tareas`). `feature/diagramas-cu12-cu15` todavía no se ha integrado: revisar si sus diagramas hacen falta antes de borrarla.
- [ ] **Actualizar el reporte** (`Reporte_TeamTask.docx`) con estos resultados y las capturas del CI y de la cobertura.
