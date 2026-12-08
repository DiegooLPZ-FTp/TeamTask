
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const path = require('node:path');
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

app.use(express.static(
  path.join(__dirname, '../frontend')
));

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

  return res.status(500).json({ message: 'Ocurrió un error interno.' });
});

const PORT = process.env.PORT || 3000;

// Comprueba la conexión con MySQL y arranca el servidor HTTP.
async function startServer(port = PORT) {
  try {
    await pool.query('SELECT 1');
    console.log('Conexión con MySQL establecida.');

    return app.listen(port, () => {
      console.log(`TeamTask API escuchando en el puerto ${port}`);
    });
  } catch (error) {
    console.error(
      'No fue posible conectar con MySQL:',
      error.message
    );
    process.exitCode = 1;
    return null;
  }
}

/* istanbul ignore next -- sólo se ejecuta al iniciar con `node src/server.js` */
if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.startServer = startServer;
