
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

// Convierte el texto JSON guardado en `details` a objeto; si no es JSON
// válido se devuelve tal cual para no romper la consulta.
function parseDetails(details) {
  try {
    return JSON.parse(details);
  } catch {
    return details;
  }
}

const MAX_ENTRIES = 100;

// Historial de un proyecto: sus propios cambios y los de sus tareas,
// del más reciente al más antiguo, con el nombre de quien hizo el cambio.
async function findByProject(projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT h.id, h.entity_type, h.entity_id, h.action, h.details,
            h.change_date, h.user_id, u.name AS user_name,
            t.name AS task_name
     FROM history h
     JOIN users u ON u.id = h.user_id
     LEFT JOIN tasks t
       ON h.entity_type = 'Task' AND t.id = h.entity_id
     WHERE (h.entity_type = 'Project' AND h.entity_id = ?)
        OR (h.entity_type = 'Task' AND t.project_id = ?)
     ORDER BY h.change_date DESC, h.id DESC
     LIMIT ${MAX_ENTRIES}`,
    [projectId, projectId]
  );

  return rows.map((row) => ({ ...row, details: parseDetails(row.details) }));
}

module.exports = {
  register,
  findByProject
};
