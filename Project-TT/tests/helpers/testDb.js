
// Utilidades para pruebas de integración que usan MySQL real.

function assertTestDatabase() {
  if (
    process.env.NODE_ENV !== 'test' ||
    process.env.DB_NAME !== 'teamtask_test'
  ) {
    throw new Error(
      'Las pruebas requieren una base de datos de pruebas aislada (NODE_ENV=test, DB_NAME=teamtask_test).'
    );
  }

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET no configurado');
  }
}

// Borra los usuarios cuyo correo termina en `domain` y todo lo que
// depende de ellos, respetando las llaves foráneas (history y tasks
// usan ON DELETE RESTRICT hacia users).
async function cleanupUsersByDomain(db, domain) {
  const pattern = `%@${domain}`;

  await db.query(
    `DELETE h FROM history h
     JOIN users u ON u.id = h.user_id
     WHERE u.email LIKE ?`,
    [pattern]
  );

  // Al borrar el proyecto se eliminan en cascada sus integrantes y tareas.
  await db.query(
    `DELETE p FROM projects p
     JOIN users u ON u.id = p.leader_id
     WHERE u.email LIKE ?`,
    [pattern]
  );

  await db.query(
    `DELETE t FROM tasks t
     JOIN users u ON u.id = t.created_by
     WHERE u.email LIKE ?`,
    [pattern]
  );

  await db.query(
    `DELETE pm FROM project_members pm
     JOIN users u ON u.id = pm.user_id
     WHERE u.email LIKE ?`,
    [pattern]
  );

  await db.query('DELETE FROM users WHERE email LIKE ?', [pattern]);
}

// Fecha local AAAA-MM-DD desplazada `days` días desde hoy.
function dateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

module.exports = {
  assertTestDatabase,
  cleanupUsersByDomain,
  dateFromToday
};
