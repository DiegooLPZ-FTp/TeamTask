
// Autenticación (login con JWT) y autorización por rol contra MySQL real.

// Límite fijo para esta suite, sin depender del valor del entorno (el CI
// usa uno más alto para las E2E). Debe definirse antes de cargar la app.
process.env.LOGIN_RATE_LIMIT = '5';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const db = require('../src/config/database');
const app = require('../src/server');
const { assertTestDatabase, cleanupUsersByDomain } = require('./helpers/testDb');

const DOMAIN = 'auth-it.teamtask.mx';
const PASSWORD = 'Contrasena-Segura-1';
const tokens = {};

beforeAll(async () => {
  assertTestDatabase();
  await cleanupUsersByDomain(db, DOMAIN);

  const passwordHash = await bcrypt.hash(PASSWORD, 4);

  for (const role of ['admin', 'leader']) {
    const email = `${role}@${DOMAIN}`;

    await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [`Usuario ${role}`, email, passwordHash, role]
    );

    const res = await request(app)
      .post('/api/users/login')
      .send({ email, password: PASSWORD });

    tokens[role] = res.body.token;
  }
});

afterAll(async () => {
  await cleanupUsersByDomain(db, DOMAIN);
  await db.end();
});

describe('Registro de usuarios (sólo administradores)', () => {
  const newUser = {
    name: 'Nuevo Integrante',
    email: `nuevo@${DOMAIN}`,
    password: 'Otra-Contrasena-2',
    role: 'member'
  };

  test('un líder no puede registrar usuarios', async () => {
    const res = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${tokens.leader}`)
      .send(newUser);

    expect(res.status).toBe(403);
  });

  test('valida contraseña mínima y rol permitido', async () => {
    const weak = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ ...newUser, password: 'corta' });

    const badRole = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ ...newUser, role: 'superusuario' });

    expect(weak.status).toBe(400);
    expect(badRole.status).toBe(400);
  });

  test('el administrador registra un usuario y la contraseña se guarda cifrada', async () => {
    const res = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send(newUser);

    expect(res.status).toBe(201);
    expect(res.body.user).not.toHaveProperty('password_hash');

    const [rows] = await db.query(
      'SELECT password_hash FROM users WHERE email = ?',
      [newUser.email]
    );

    expect(rows[0].password_hash).not.toBe(newUser.password);
    expect(await bcrypt.compare(newUser.password, rows[0].password_hash)).toBe(true);
  });

  test('no permite correos duplicados', async () => {
    const res = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send(newUser);

    expect(res.status).toBe(409);
  });

  test('el usuario registrado puede iniciar sesión', async () => {
    const res = await request(app)
      .post('/api/users/login')
      .send({ email: newUser.email, password: newUser.password });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('member');
  });
});

describe('Seguridad de la API', () => {
  test('responde 400 en JSON ante un cuerpo mal formado', async () => {
    const res = await request(app)
      .post('/api/users/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JSON/);
  });

  test('las rutas de la API inexistentes responden 404', async () => {
    const res = await request(app).get('/api/no-existe');

    expect(res.status).toBe(404);
  });

  test('envía cabeceras de seguridad (helmet)', async () => {
    const res = await request(app).get('/login.html');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('limita los intentos de login para frenar la fuerza bruta', async () => {
    let last;

    for (let i = 0; i < 12; i += 1) {
      last = await request(app)
        .post('/api/users/login')
        .send({ email: `admin@${DOMAIN}`, password: 'incorrecta' });
    }

    expect(last.status).toBe(429);
  });
});
