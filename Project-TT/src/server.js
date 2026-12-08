// Punto de entrada: carga la configuración, comprueba la conexión con
// MySQL y arranca el servidor HTTP con la app definida en app.js.
require('dotenv').config();

const app = require('./app');
const pool = require('./config/database');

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
      'No fue posible conectar con MySQL. Revisa DB_HOST, DB_USER, DB_PASSWORD y DB_NAME.',
      `(${error.code || error.message})`
    );
    process.exitCode = 1;
    return null;
  }
}

// Cierre ordenado: deja de aceptar peticiones y libera las conexiones
// de MySQL antes de salir (docker compose stop / Ctrl+C).
function shutdown(server, signal) {
  console.log(`Señal ${signal} recibida. Cerrando TeamTask API...`);

  return new Promise((resolve) => {
    const closePool = () => pool.end().catch(() => {}).finally(resolve);

    if (server) {
      server.close(closePool);
    } else {
      closePool();
    }
  });
}

/* istanbul ignore next -- sólo se ejecuta al iniciar con `node src/server.js` */
if (require.main === module) {
  startServer().then((server) => {
    ['SIGTERM', 'SIGINT'].forEach((signal) => {
      process.once(signal, () => shutdown(server, signal));
    });
  });
}

module.exports = { startServer, shutdown };
