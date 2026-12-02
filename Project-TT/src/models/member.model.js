
const pool = require('../config/database');

const MEMBER_COLUMNS = `
  pm.id, pm.user_id, pm.project_id, pm.availability,
  pm.current_workload, pm.joined_at,
  u.name, u.email, u.role`;

async function findById(memberId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${MEMBER_COLUMNS}
     FROM project_members pm
     JOIN users u ON u.id = pm.user_id
     WHERE pm.id = ?
     LIMIT 1`,
    [memberId]
  );

  return rows[0] || null;
}

async function findByUserAndProject(userId, projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${MEMBER_COLUMNS}
     FROM project_members pm
     JOIN users u ON u.id = pm.user_id
     WHERE pm.user_id = ? AND pm.project_id = ?
     LIMIT 1`,
    [userId, projectId]
  );

  return rows[0] || null;
}

async function findByProject(projectId, db = pool) {
  const [rows] = await db.execute(
    `SELECT ${MEMBER_COLUMNS}
     FROM project_members pm
     JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = ?
     ORDER BY pm.joined_at ASC, pm.id ASC`,
    [projectId]
  );

  return rows;
}

async function add({ userId, projectId, availability }, db = pool) {
  const [result] = await db.execute(
    `INSERT INTO project_members (user_id, project_id, availability)
     VALUES (?, ?, ?)`,
    [userId, projectId, availability]
  );

  return findById(result.insertId, db);
}

module.exports = {
  findById,
  findByUserAndProject,
  findByProject,
  add
};
