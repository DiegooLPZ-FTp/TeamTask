
const pool = require('../config/database');

// Registra una acción en la bitácora. Recibe la conexión de la
// transacción en curso para que el cambio y su historial se guarden juntos.
async function register(
  { entityType, entityId, userId, action, details },
  db = pool
) {
  await db.execute(
    `INSERT INTO history (entity_type, entity_id, user_id, action, details)
     VALUES (?, ?, ?, ?, ?)`,
    [entityType, entityId, userId, action, JSON.stringify(details)]
  );
}

module.exports = {
  register
};
