// Aplicación Express (sólo API): middlewares, rutas y manejo de errores.
// No abre puertos ni arranca nada; eso lo hace server.js. Así las pruebas
// usan la app sin levantar el servidor.

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const pool = require('./config/database');
const userRoutes = require('./routes/user.routes');
const projectRoutes = require('./routes/project.routes');
const taskRoutes = require('./routes/task.routes');
const taskController = require('./controllers/task.controller');
const { authenticateToken } = require('./middleware/auth.middleware');

const app = express();

// Detrás de Caddy (proxy inverso) para que el límite de intentos use la
// IP real del cliente.
const trustProxy = (process.env.TRUST_PROXY || '').trim();

if (trustProxy && trustProxy !== 'false' && trustProxy !== '0') {
  // 'true' = un salto (Caddy); un número = saltos; otro texto = IPs/subredes.
  let value = trustProxy;
  if (trustProxy === 'true') value = 1;
  else if (/^\d+$/.test(trustProxy)) value = Number(trustProxy);
  app.set('trust proxy', value);
}

app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '100kb' }));

app.use('/api/users', userRoutes);
app.get('/api/tasks/mine', authenticateToken, taskController.listMyTasks);
app.use('/api/projects/:projectId/tasks', taskRoutes);
app.use('/api/projects', projectRoutes);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      service: 'TeamTask API'
    });
  } catch (error) {
    res.status(503).json({
      status: 'unavailable',
      service: 'TeamTask API'
    });
  }
});

// Cualquier otra ruta de la API responde 404 en JSON.
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Recurso no encontrado.' });
});

// El backend sólo expone la API: el frontend se sirve aparte (carpeta
// frontend/ en la raíz del repositorio, con Caddy). Cualquier otra ruta
// responde 404 en JSON.
app.use((req, res) => {
  res.status(404).json({ message: 'Recurso no encontrado.' });
});

// Errores no controlados (por ejemplo, JSON mal formado): respuesta JSON
// sin detalles internos.
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'El cuerpo de la petición no es JSON válido.' });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'El cuerpo de la petición es demasiado grande.' });
  }

  console.error('Error no controlado:', error.message);

  return res.status(500).json({
    message: 'Algo salió mal en el servidor. Inténtalo de nuevo en unos minutos.'
  });
});

module.exports = app;
