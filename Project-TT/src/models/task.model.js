
const pool = require('../config/database');

// DATE_FORMAT evita que mysql2 convierta las fechas a objetos Date
// con desfase de zona horaria.
const TASK_COLUMNS = `
  t.id, t.project_id, t.name, t.description, t.status, t.blocked_reason,
  t.priority, DATE_FORMAT(t.deadline, '%Y-%m-%d') AS deadline,
  t.complexity, t.assigned_to, t.created_by, t.created_at, t.updated_at`;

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

async function findProjectById(projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT id, name, status, leader_id,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
     FROM projects
     WHERE id = ?
     LIMIT 1`,
    [projectId]
  );

  return rows[0] || null;
}

// Integrante por su id, sólo si pertenece al proyecto indicado.
async function findMemberInProject(memberId, projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT id, user_id, project_id
     FROM project_members
     WHERE id = ? AND project_id = ?
     LIMIT 1`,
    [memberId, projectId]
  );

  return rows[0] || null;
}

// Participación de un usuario dentro de un proyecto.
async function findMemberByUser(userId, projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT id, user_id, project_id
     FROM project_members
     WHERE user_id = ? AND project_id = ?
     LIMIT 1`,
    [userId, projectId]
  );

  return rows[0] || null;
}

// Busca la tarea sólo dentro de su proyecto: una tarea de otro
// proyecto se trata como inexistente.
async function findByIdInProject(taskId, projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${TASK_COLUMNS}
     FROM tasks t
     WHERE t.id = ? AND t.project_id = ?
     LIMIT 1`,
    [taskId, projectId]
  );

  return rows[0] || null;
}

async function findByProject(projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${TASK_COLUMNS}
     FROM tasks t
     WHERE t.project_id = ?
     ORDER BY t.deadline ASC, t.id ASC`,
    [projectId]
  );

  return rows;
}

// Tareas asignadas a un usuario en todos sus proyectos, con el nombre
// del proyecto. Las completadas van al final.
async function findAssignedToUser(userId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${TASK_COLUMNS}, p.name AS project_name
     FROM tasks t
     JOIN project_members pm ON pm.id = t.assigned_to
     JOIN projects p ON p.id = t.project_id
     WHERE pm.user_id = ?
     ORDER BY (t.status = 'Completada') ASC, t.deadline ASC, t.id ASC`,
    [userId]
  );

  return rows;
}

async function createTask(
  { projectId, name, description, priority, complexity, deadline, createdBy },
  db = pool
) {
  const [result] = await db.execute(
    `INSERT INTO tasks
       (project_id, name, description, priority, complexity, deadline, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [projectId, name, description, priority, complexity, deadline, createdBy]
  );

  return findByIdInProject(result.insertId, projectId, db);
}

// Sólo actualiza si el responsable no cambió desde que se leyó la tarea;
// devuelve false si otra operación la modificó antes.
async function assignTask(
  { taskId, projectId, memberId, previousMemberId },
  db = pool
) {
  const [result] = await db.execute(
    `UPDATE tasks
     SET assigned_to = ?
     WHERE id = ? AND project_id = ? AND assigned_to <=> ?`,
    [memberId, taskId, projectId, previousMemberId]
  );

  return result.affectedRows === 1;
}

// Igual que assignTask: protege contra cambios de estado simultáneos.
async function updateStatus(
  { taskId, projectId, status, blockedReason, previousStatus },
  db = pool
) {
  const [result] = await db.execute(
    `UPDATE tasks
     SET status = ?, blocked_reason = ?
     WHERE id = ? AND project_id = ? AND status = ?`,
    [status, blockedReason, taskId, projectId, previousStatus]
  );

  return result.affectedRows === 1;
}

module.exports = {
  withTransaction,
  findProjectById,
  findMemberInProject,
  findMemberByUser,
  findByIdInProject,
  findByProject,
  findAssignedToUser,
  createTask,
  assignTask,
  updateStatus
};
