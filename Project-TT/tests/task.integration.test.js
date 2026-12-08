
// Integración real (Express + JWT + MySQL) del flujo principal:
// login -> proyecto -> integrante -> tarea -> asignación -> estado -> historial.

const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../src/config/database');
const app = require('../src/server');
const {
  assertTestDatabase,
  cleanupUsersByDomain,
  dateFromToday
} = require('./helpers/testDb');

const DOMAIN = 'tareas-it.teamtask.mx';
const PASSWORD = 'Contrasena-Segura-1';

const users = {
  leader: { name: 'Lider Tareas', email: `lider@${DOMAIN}`, role: 'leader' },
  member: { name: 'Integrante Tareas', email: `integrante@${DOMAIN}`, role: 'member' },
  outsider: { name: 'Externo Tareas', email: `externo@${DOMAIN}`, role: 'member' }
};

const tokens = {};
let projectId;
let otherProjectId;
let memberId;
let taskId;

function auth(role) {
  return { Authorization: `Bearer ${tokens[role]}` };
}

async function login(email, password) {
  return request(app).post('/api/users/login').send({ email, password });
}

beforeAll(async () => {
  assertTestDatabase();
  await cleanupUsersByDomain(db, DOMAIN);

  const passwordHash = await bcrypt.hash(PASSWORD, 4);

  for (const [key, user] of Object.entries(users)) {
    const [result] = await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [user.name, user.email, passwordHash, user.role]
    );
    user.id = result.insertId;

    const res = await login(user.email, PASSWORD);
    expect(res.status).toBe(200);
    tokens[key] = res.body.token;
  }
});

afterAll(async () => {
  await cleanupUsersByDomain(db, DOMAIN);
  await db.end();
});

describe('Autenticación', () => {
  test('rechaza una contraseña incorrecta sin revelar si el correo existe', async () => {
    const wrongPassword = await login(users.leader.email, 'otra-contrasena');
    const unknownEmail = await login(`nadie@${DOMAIN}`, 'otra-contrasena');

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  test('el token de login permite consultar el perfil', async () => {
    const res = await request(app).get('/api/users/me').set(auth('leader'));

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(users.leader.email);
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('rechaza un token expirado o firmado con otra llave', async () => {
    const expired = jwt.sign(
      { id: users.leader.id, role: 'leader' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: -10 }
    );
    const forged = jwt.sign({ id: users.leader.id, role: 'admin' }, 'otra-llave');

    for (const token of [expired, forged]) {
      const res = await request(app)
        .get('/api/projects')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(401);
    }
  });
});

describe('Proyectos e integrantes', () => {
  test('un integrante (rol member) no puede crear proyectos', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set(auth('member'))
      .send({ name: 'No permitido', start_date: dateFromToday(0), end_date: dateFromToday(30) });

    expect(res.status).toBe(403);
  });

  test('el líder crea un proyecto y queda como integrante', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set(auth('leader'))
      .send({
        name: 'Proyecto de integración de tareas',
        description: 'Flujo completo contra MySQL',
        start_date: dateFromToday(-1),
        end_date: dateFromToday(60)
      });

    expect(res.status).toBe(201);
    projectId = res.body.project.id;

    const other = await request(app)
      .post('/api/projects')
      .set(auth('leader'))
      .send({ name: 'Otro proyecto', start_date: dateFromToday(0), end_date: dateFromToday(30) });

    expect(other.status).toBe(201);
    otherProjectId = other.body.project.id;
  });

  test('el líder agrega un integrante por correo', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth('leader'))
      .send({ email: users.member.email, availability: 80 });

    expect(res.status).toBe(201);
    expect(res.body.member.user_id).toBe(users.member.id);
    memberId = res.body.member.id;
  });

  test('un correo inexistente responde 404', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth('leader'))
      .send({ email: `fantasma@${DOMAIN}` });

    expect(res.status).toBe(404);
  });

  test('cada usuario sólo ve los proyectos en los que participa', async () => {
    const asMember = await request(app).get('/api/projects').set(auth('member'));
    const asOutsider = await request(app).get('/api/projects').set(auth('outsider'));

    expect(asMember.status).toBe(200);
    expect(asMember.body.projects.map((p) => p.id)).toEqual([projectId]);
    expect(asOutsider.body.projects).toEqual([]);
  });
});

describe('Tareas', () => {
  test('el líder crea una tarea válida', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth('leader'))
      .send({
        name: 'Configurar pipeline',
        description: 'Agregar pruebas al CI',
        priority: 'Alta',
        complexity: 5,
        deadline: dateFromToday(10)
      });

    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({
      project_id: projectId,
      status: 'Pendiente',
      priority: 'Alta',
      assigned_to: null
    });
    taskId = res.body.task.id;
  });

  test('rechaza prioridad y complejidad fuera de rango', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth('leader'))
      .send({
        name: 'Fuera de rango',
        description: 'Complejidad inválida',
        priority: 'Urgentísima',
        complexity: 99,
        deadline: dateFromToday(10)
      });

    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });

  test('un integrante no puede crear ni asignar tareas', async () => {
    const create = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth('member'))
      .send({ name: 'x', description: 'y', complexity: 1, deadline: dateFromToday(5) });

    const assign = await request(app)
      .patch(`/api/projects/${projectId}/tasks/${taskId}/assign`)
      .set(auth('member'))
      .send({ memberId });

    expect(create.status).toBe(403);
    expect(assign.status).toBe(403);
  });

  test('un usuario externo no puede ver las tareas del proyecto', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/tasks`)
      .set(auth('outsider'));

    expect(res.status).toBe(404);
  });

  test('la tarea no es accesible desde otro proyecto', async () => {
    const res = await request(app)
      .get(`/api/projects/${otherProjectId}/tasks/${taskId}`)
      .set(auth('leader'));

    expect(res.status).toBe(404);
  });

  test('el líder asigna la tarea a un integrante del proyecto', async () => {
    const res = await request(app)
      .patch(`/api/projects/${projectId}/tasks/${taskId}/assign`)
      .set(auth('leader'))
      .send({ memberId });

    expect(res.status).toBe(200);
    expect(res.body.task.assigned_to).toBe(memberId);
  });

  test('el integrante asignado avanza el estado de su tarea', async () => {
    const start = await request(app)
      .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
      .set(auth('member'))
      .send({ status: 'En progreso' });

    expect(start.status).toBe(200);

    const blockedWithoutReason = await request(app)
      .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
      .set(auth('member'))
      .send({ status: 'Bloqueada' });

    expect(blockedWithoutReason.status).toBe(400);

    const done = await request(app)
      .patch(`/api/projects/${projectId}/tasks/${taskId}/status`)
      .set(auth('member'))
      .send({ status: 'Completada' });

    expect(done.status).toBe(200);
    expect(done.body.task.status).toBe('Completada');
  });

  test('cada usuario ve sólo sus tareas asignadas en /api/tasks/mine', async () => {
    const asMember = await request(app).get('/api/tasks/mine').set(auth('member'));
    const asOutsider = await request(app).get('/api/tasks/mine').set(auth('outsider'));
    const anonymous = await request(app).get('/api/tasks/mine');

    expect(asMember.status).toBe(200);
    expect(asMember.body.tasks.map((t) => t.id)).toEqual([taskId]);
    expect(asMember.body.tasks[0].project_name).toBe('Proyecto de integración de tareas');
    expect(asOutsider.body.tasks).toEqual([]);
    expect(anonymous.status).toBe(401);
  });

  test('no permite acortar el proyecto dejando tareas fuera del periodo', async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}`)
      .set(auth('leader'))
      .send({ end_date: dateFromToday(5) });

    expect(res.status).toBe(409);
  });

  test('cada cambio queda registrado en el historial', async () => {
    const [rows] = await db.query(
      `SELECT action FROM history
       WHERE entity_type = 'Task' AND entity_id = ?
       ORDER BY id`,
      [taskId]
    );

    expect(rows.map((r) => r.action)).toEqual([
      'CREATE',
      'ASSIGN',
      'UPDATE_STATUS',
      'UPDATE_STATUS'
    ]);
  });

  test('los participantes consultan el historial del proyecto por la API', async () => {
    const leader = await request(app)
      .get(`/api/projects/${projectId}/history`)
      .set(auth('leader'));
    const member = await request(app)
      .get(`/api/projects/${projectId}/history`)
      .set(auth('member'));

    expect(leader.status).toBe(200);
    expect(member.status).toBe(200);

    const actions = leader.body.history.map((h) => h.action);
    expect(actions).toEqual(
      expect.arrayContaining(['CREATE', 'ADD_MEMBER', 'ASSIGN', 'UPDATE_STATUS'])
    );

    // Del más reciente al más antiguo, con quién hizo el cambio y los
    // detalles ya convertidos a objeto.
    const [latest] = leader.body.history;
    expect(latest.user_name).toBeDefined();
    expect(typeof latest.details).toBe('object');

    const statusChange = leader.body.history.find(
      (h) => h.action === 'UPDATE_STATUS' && h.entity_id === taskId
    );
    expect(statusChange.task_name).toBeDefined();
    expect(statusChange.details.to).toBeDefined();
  });

  test('un usuario externo no puede ver el historial del proyecto', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/history`)
      .set(auth('outsider'));

    expect(res.status).toBe(403);
  });

  test('el historial no incluye cambios de otros proyectos', async () => {
    const res = await request(app)
      .get(`/api/projects/${otherProjectId}/history`)
      .set(auth('leader'));

    expect(res.status).toBe(200);
    expect(
      res.body.history.some((h) => h.entity_type === 'Task' && h.entity_id === taskId)
    ).toBe(false);
  });

  test('sin token no se puede consultar el historial', async () => {
    const res = await request(app).get(`/api/projects/${projectId}/history`);

    expect(res.status).toBe(401);
  });
});
