
// Datos de demostración para entornos locales y de evaluación.
// Crea un administrador, un líder y un integrante con una contraseña
// conocida, además de un proyecto de ejemplo con tareas.
//
// Uso (dentro de Project-TT, con el .env configurado):
//   npm run seed:demo
//
// SEGURIDAD: las credenciales son públicas (están en el README), por eso
// el script se niega a ejecutarse con NODE_ENV=production. Nunca lo
// corras contra la base de producción.

require('dotenv').config({ quiet: true });

const bcrypt = require('bcryptjs');
const pool = require('../src/config/database');

const DEMO_PASSWORD = 'TeamTask-697e4149';

const USERS = [
  { key: 'admin', name: 'Administrador Demo', email: 'admin@teamtask.local', role: 'admin' },
  { key: 'leader', name: 'Líder Demo', email: 'lider@teamtask.local', role: 'leader' },
  { key: 'member', name: 'Integrante Demo', email: 'integrante@teamtask.local', role: 'member' }
];

const PROJECT_NAME = 'Proyecto de demostración';

function dateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);

  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

async function ensureUser(user, passwordHash) {
  const [rows] = await pool.execute('SELECT id FROM users WHERE email = ?', [user.email]);

  if (rows[0]) {
    console.log(`  = ${user.email} ya existía (no se modificó)`);
    return rows[0].id;
  }

  const [result] = await pool.execute(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [user.name, user.email, passwordHash, user.role]
  );

  console.log(`  + ${user.email} (${user.role})`);
  return result.insertId;
}

async function ensureDemoProject(ids) {
  const [existing] = await pool.execute(
    'SELECT id FROM projects WHERE name = ? AND leader_id = ?',
    [PROJECT_NAME, ids.leader]
  );

  if (existing[0]) {
    console.log('  = el proyecto de demostración ya existía');
    return;
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [project] = await connection.execute(
      `INSERT INTO projects (name, description, start_date, end_date, leader_id)
       VALUES (?, ?, ?, ?, ?)`,
      [
        PROJECT_NAME,
        'Proyecto de ejemplo para probar TeamTask.',
        dateFromToday(-7),
        dateFromToday(60),
        ids.leader
      ]
    );
    const projectId = project.insertId;

    await connection.execute(
      'INSERT INTO project_members (user_id, project_id, availability) VALUES (?, ?, 100)',
      [ids.leader, projectId]
    );
    const [member] = await connection.execute(
      'INSERT INTO project_members (user_id, project_id, availability) VALUES (?, ?, 80)',
      [ids.member, projectId]
    );

    const tasks = [
      ['Definir requerimientos', 'Reunir y documentar los requerimientos del cliente.', 'Completada', 'Alta', 3, dateFromToday(-2)],
      ['Diseñar la base de datos', 'Modelo entidad-relación y scripts SQL.', 'En progreso', 'Crítica', 6, dateFromToday(5)],
      ['Preparar la presentación', 'Diapositivas para la demo del sprint.', 'Pendiente', 'Media', 2, dateFromToday(14)]
    ];

    for (const [name, description, status, priority, complexity, deadline] of tasks) {
      await connection.execute(
        `INSERT INTO tasks
           (project_id, name, description, status, priority, complexity, deadline, assigned_to, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [projectId, name, description, status, priority, complexity, deadline, member.insertId, ids.leader]
      );
    }

    await connection.commit();
    console.log(`  + ${PROJECT_NAME} con 2 integrantes y ${tasks.length} tareas`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Los datos demo usan contraseñas públicas: no se pueden cargar en producción.'
    );
  }

  console.log(`Cargando datos demo en la base "${process.env.DB_NAME}"...`);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const ids = {};

  for (const user of USERS) {
    ids[user.key] = await ensureUser(user, passwordHash);
  }

  await ensureDemoProject(ids);

  console.log('\nListo. Entra en http://localhost:3000 con cualquiera de estos usuarios:');
  for (const user of USERS) {
    console.log(`  ${user.email.padEnd(28)} ${DEMO_PASSWORD}`);
  }
}

main()
  .catch((error) => {
    console.error('No se pudieron cargar los datos demo:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
