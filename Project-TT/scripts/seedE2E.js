
// Crea los usuarios que usan las pruebas E2E (líder e integrante).
// Sólo se ejecuta contra la base de pruebas y se puede repetir.

require('dotenv').config();

const bcrypt = require('bcryptjs');
const pool = require('../src/config/database');
const { assertTestDatabase, cleanupUsersByDomain } = require('../tests/helpers/testDb');

const DOMAIN = 'e2e.teamtask.mx';
const PASSWORD = process.env.E2E_PASSWORD || 'E2e-Contrasena-1';

const USERS = [
  { name: 'Líder E2E', email: `lider@${DOMAIN}`, role: 'leader' },
  { name: 'Integrante E2E', email: `integrante@${DOMAIN}`, role: 'member' }
];

async function main() {
  assertTestDatabase();
  await cleanupUsersByDomain(pool, DOMAIN);

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  for (const user of USERS) {
    await pool.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [user.name, user.email, passwordHash, user.role]
    );
  }

  console.log(`Usuarios E2E listos: ${USERS.map((u) => u.email).join(', ')}`);
}

main()
  .catch((error) => {
    console.error('No se pudieron crear los usuarios E2E:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
