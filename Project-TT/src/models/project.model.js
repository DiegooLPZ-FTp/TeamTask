
const pool = require('../config/database');

// DATE_FORMAT evita que mysql2 convierta las fechas a objetos Date
// con desfase de zona horaria.
const PROJECT_COLUMNS = `
  p.id, p.name, p.description,
  DATE_FORMAT(p.start_date, '%Y-%m-%d') AS start_date,
  DATE_FORMAT(p.end_date, '%Y-%m-%d') AS end_date,
  p.status, p.leader_id, p.created_at, p.updated_at`;

// Ejecuta work(conexión) dentro de una transacción.
async function withTransaction(work) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function findById(projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${PROJECT_COLUMNS}
     FROM projects p
     WHERE p.id = ?
     LIMIT 1`,
    [projectId]
  );

  return rows[0] || null;
}

// Proyectos donde el usuario es líder o integrante. Un administrador
// ve todos los proyectos.
async function findVisibleForUser(user, db = pool) {
  if (user.role === 'admin') {
    const [rows] = await db.execute(
      `SELECT ${PROJECT_COLUMNS}
       FROM projects p
       ORDER BY p.created_at DESC, p.id DESC`
    );

    return rows;
  }

  const [rows] = await db.execute(
    `SELECT ${PROJECT_COLUMNS}
     FROM projects p
     LEFT JOIN project_members pm
       ON pm.project_id = p.id AND pm.user_id = ?
     WHERE p.leader_id = ? OR pm.id IS NOT NULL
     ORDER BY p.created_at DESC, p.id DESC`,
    [user.id, user.id]
  );

  return rows;
}

async function create(
  { name, description, startDate, endDate, leaderId },
  db = pool
) {
  const [result] = await db.execute(
    `INSERT INTO projects (name, description, start_date, end_date, leader_id)
     VALUES (?, ?, ?, ?, ?)`,
    [name, description, startDate, endDate, leaderId]
  );

  return findById(result.insertId, db);
}

// Lista blanca: nunca se usan nombres de columna enviados por el cliente.
const UPDATABLE_COLUMNS = {
  name: 'name',
  description: 'description',
  startDate: 'start_date',
  endDate: 'end_date',
  status: 'status'
};

async function update(projectId, changes, db = pool) {
  const keys = Object.keys(changes).filter((key) => UPDATABLE_COLUMNS[key]);

  if (keys.length > 0) {
    const assignments = keys
      .map((key) => `${UPDATABLE_COLUMNS[key]} = ?`)
      .join(', ');

    await db.execute(
      `UPDATE projects SET ${assignments} WHERE id = ?`,
      [...keys.map((key) => changes[key]), projectId]
    );
  }

  return findById(projectId, db);
}

// Tareas cuya fecha límite quedaría fuera del nuevo periodo del proyecto.
async function countTasksOutsideRange(projectId, startDate, endDate, db = pool) {
  const [rows] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM tasks
     WHERE project_id = ? AND (deadline < ? OR deadline > ?)`,
    [projectId, startDate, endDate]
  );

  return Number(rows[0].total);
}

module.exports = {
  withTransaction,
  countTasksOutsideRange,
  findById,
  findVisibleForUser,
  create,
  update
};
