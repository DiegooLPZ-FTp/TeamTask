// Pruebas de la API para los caminos de error y de seguridad que no se
// pueden provocar fácilmente con MySQL real: fallas de la base de datos,
// tokens manipulados, configuración incompleta y respuestas sin detalles
// internos. La capa de datos se sustituye por dobles de prueba.

process.env.JWT_SECRET = 'secreto-solo-para-pruebas-de-errores';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

jest.mock('../src/config/database', () => ({
  query: jest.fn(),
  execute: jest.fn()
}));
jest.mock('../src/models/user.model', () => ({
  findById: jest.fn(),
  findByEmail: jest.fn(),
  createUser: jest.fn()
}));
jest.mock('../src/models/project.model', () => ({
  withTransaction: jest.fn(async (work) => work({})),
  findById: jest.fn(),
  findVisibleForUser: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  countTasksOutsideRange: jest.fn()
}));
jest.mock('../src/models/member.model', () => ({
  findById: jest.fn(),
  findByUserAndProject: jest.fn(),
  findByProject: jest.fn(),
  add: jest.fn()
}));
jest.mock('../src/models/task.model', () => ({
  withTransaction: jest.fn(async (work) => work({})),
  findProjectById: jest.fn(),
  findMemberInProject: jest.fn(),
  findMemberByUser: jest.fn(),
  findByIdInProject: jest.fn(),
  findByProject: jest.fn(),
  findAssignedToUser: jest.fn(),
  createTask: jest.fn(),
  assignTask: jest.fn(),
  updateStatus: jest.fn()
}));
jest.mock('../src/models/history.model', () => ({ register: jest.fn() }));

const pool = require('../src/config/database');
const userModel = require('../src/models/user.model');
const projectModel = require('../src/models/project.model');
const memberModel = require('../src/models/member.model');
const taskModel = require('../src/models/task.model');
const app = require('../src/server');
const { dateFromToday } = require('./helpers/testDb');

const USERS = {
  admin: { id: 1, name: 'Admin', email: 'admin@x.mx', role: 'admin' },
  leader: { id: 2, name: 'Líder', email: 'lider@x.mx', role: 'leader' },
  member: { id: 3, name: 'Integrante', email: 'int@x.mx', role: 'member' }
};

const PROJECT = {
  id: 10,
  name: 'Proyecto',
  status: 'Activo',
  leader_id: 2,
  start_date: dateFromToday(-5),
  end_date: dateFromToday(30)
};

const dbError = Object.assign(new Error('detalle interno de MySQL'), {
  code: 'ER_SOMETHING'
});

function tokenFor(user, options = {}) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h', ...options }
  );
}

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});

  userModel.findById.mockImplementation(
    async (id) => Object.values(USERS).find((u) => u.id === id) || null
  );
  projectModel.withTransaction.mockImplementation(async (work) => work({}));
  taskModel.withTransaction.mockImplementation(async (work) => work({}));
  projectModel.findById.mockResolvedValue({ ...PROJECT });
  taskModel.findProjectById.mockResolvedValue({ ...PROJECT });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Ninguna respuesta de error debe filtrar detalles internos.
function expectNoLeak(res) {
  expect(JSON.stringify(res.body)).not.toContain('detalle interno');
}

describe('Autenticación con JWT', () => {
  test('sin encabezado Authorization responde 401', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
  });

  test('Bearer sin token responde 401', async () => {
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', 'Bearer    ');
    expect(res.status).toBe(401);
  });

  test('token firmado con otro secreto responde 401', async () => {
    const forged = jwt.sign({ id: 1, role: 'admin' }, 'otro-secreto');
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('token con algoritmo "none" responde 401', async () => {
    const unsigned = jwt.sign({ id: 1, role: 'admin' }, null, { algorithm: 'none' });
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${unsigned}`);
    expect(res.status).toBe(401);
  });

  test('token expirado responde 401', async () => {
    const expired = tokenFor(USERS.admin, { expiresIn: -10 });
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  test('token sin id numérico responde 401', async () => {
    const bad = jwt.sign({ id: '1', role: 'admin' }, process.env.JWT_SECRET);
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${bad}`);
    expect(res.status).toBe(401);
  });

  test('token de un usuario eliminado responde 401', async () => {
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${tokenFor({ id: 999, role: 'admin' })}`);
    expect(res.status).toBe(401);
  });

  test('el rol se toma de la base de datos, no del token', async () => {
    const elevated = jwt.sign({ id: USERS.member.id, role: 'admin' }, process.env.JWT_SECRET);
    const res = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${elevated}`)
      .send({ name: 'X', email: 'x@x.mx', password: '12345678', role: 'admin' });
    expect(res.status).toBe(403);
  });

  test('si la base de datos falla al validar el token responde 500 sin detalles', async () => {
    userModel.findById.mockRejectedValueOnce(dbError);
    const res = await request(app).get('/api/users/me').set(auth(USERS.admin));
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('sin JWT_SECRET configurado responde 500', async () => {
    const original = process.env.JWT_SECRET;
    const token = tokenFor(USERS.admin);
    delete process.env.JWT_SECRET;

    try {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(500);
    } finally {
      process.env.JWT_SECRET = original;
    }
  });
});

describe('Usuarios', () => {
  const newUser = { name: 'Nuevo', email: 'nuevo@x.mx', password: 'Contrasena-1', role: 'member' };

  test.each([
    [{ ...newUser, name: 5 }, 'tipos'],
    [{ ...newUser, name: '   ' }, 'vacío'],
    [{ ...newUser, name: 'n'.repeat(101) }, 'nombre largo'],
    [{ ...newUser, email: 'sin-arroba' }, 'correo'],
    [{ ...newUser, email: `${'a'.repeat(150)}@x.mx` }, 'correo largo']
  ])('registro inválido (%#: %s) responde 400', async (body) => {
    const res = await request(app)
      .post('/api/users/register')
      .set(auth(USERS.admin))
      .send(body);
    expect(res.status).toBe(400);
  });

  test('registro con correo existente responde 409', async () => {
    userModel.findByEmail.mockResolvedValueOnce({ id: 50 });
    const res = await request(app)
      .post('/api/users/register')
      .set(auth(USERS.admin))
      .send(newUser);
    expect(res.status).toBe(409);
  });

  test('registro simultáneo (ER_DUP_ENTRY) responde 409', async () => {
    userModel.findByEmail.mockResolvedValueOnce(null);
    userModel.createUser.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' })
    );
    const res = await request(app)
      .post('/api/users/register')
      .set(auth(USERS.admin))
      .send(newUser);
    expect(res.status).toBe(409);
  });

  test('falla de la base de datos al registrar responde 500 sin detalles', async () => {
    userModel.findByEmail.mockRejectedValueOnce(dbError);
    const res = await request(app)
      .post('/api/users/register')
      .set(auth(USERS.admin))
      .send(newUser);
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('login sin cuerpo responde 400', async () => {
    const res = await request(app).post('/api/users/login');
    expect(res.status).toBe(400);
  });

  test('login sin JWT_SECRET configurado responde 500', async () => {
    const original = process.env.JWT_SECRET;
    userModel.findByEmail.mockResolvedValueOnce({
      ...USERS.member,
      password_hash: await bcrypt.hash('Contrasena-1', 4)
    });
    delete process.env.JWT_SECRET;

    try {
      const res = await request(app)
        .post('/api/users/login')
        .send({ email: USERS.member.email, password: 'Contrasena-1' });
      expect(res.status).toBe(500);
    } finally {
      process.env.JWT_SECRET = original;
    }
  });

  test('falla de la base de datos al iniciar sesión responde 500 sin detalles', async () => {
    userModel.findByEmail.mockRejectedValueOnce(dbError);
    const res = await request(app)
      .post('/api/users/login')
      .send({ email: 'a@x.mx', password: 'Contrasena-1' });
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('perfil de un usuario que ya no existe responde 404', async () => {
    userModel.findById
      .mockResolvedValueOnce(USERS.member)
      .mockResolvedValueOnce(null);
    const res = await request(app).get('/api/users/me').set(auth(USERS.member));
    expect(res.status).toBe(404);
  });

  test('falla al consultar el perfil responde 500', async () => {
    userModel.findById
      .mockResolvedValueOnce(USERS.member)
      .mockRejectedValueOnce(dbError);
    const res = await request(app).get('/api/users/me').set(auth(USERS.member));
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });
});

describe('Proyectos', () => {
  test('falla al crear o listar proyectos responde 500 sin detalles', async () => {
    projectModel.create.mockRejectedValueOnce(dbError);
    const created = await request(app)
      .post('/api/projects')
      .set(auth(USERS.leader))
      .send({ name: 'P', start_date: '2030-01-01', end_date: '2030-02-01' });

    projectModel.findVisibleForUser.mockRejectedValueOnce(dbError);
    const listed = await request(app).get('/api/projects').set(auth(USERS.leader));

    expect(created.status).toBe(500);
    expect(listed.status).toBe(500);
    expectNoLeak(created);
    expectNoLeak(listed);
  });

  test('un integrante no puede crear proyectos', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set(auth(USERS.member))
      .send({ name: 'P', start_date: '2030-01-01', end_date: '2030-02-01' });
    expect(res.status).toBe(403);
  });

  test('consultar un proyecto: id inválido, inexistente, ajeno y error', async () => {
    const invalid = await request(app).get('/api/projects/abc').set(auth(USERS.leader));

    projectModel.findById.mockResolvedValueOnce(null);
    const missing = await request(app).get('/api/projects/10').set(auth(USERS.leader));

    memberModel.findByUserAndProject.mockResolvedValueOnce(null);
    const foreign = await request(app).get('/api/projects/10').set(auth(USERS.member));

    projectModel.findById.mockRejectedValueOnce(dbError);
    const failed = await request(app).get('/api/projects/10').set(auth(USERS.leader));

    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(403);
    expect(failed.status).toBe(500);
    expectNoLeak(failed);
  });

  test('un administrador puede consultar cualquier proyecto', async () => {
    memberModel.findByUserAndProject.mockResolvedValueOnce(null);
    memberModel.findByProject.mockResolvedValueOnce([]);
    const res = await request(app).get('/api/projects/10').set(auth(USERS.admin));
    expect(res.status).toBe(200);
    expect(res.body.permissions).toEqual({ canManage: true, memberId: null });
  });

  test('actualizar: id inválido, inexistente, otro líder y error al validar', async () => {
    const otherLeader = { id: 4, name: 'Otro', email: 'otro@x.mx', role: 'leader' };
    userModel.findById.mockImplementation(async (id) =>
      id === 4 ? otherLeader : Object.values(USERS).find((u) => u.id === id) || null
    );

    const invalid = await request(app)
      .put('/api/projects/0').set(auth(USERS.leader)).send({ name: 'X' });

    projectModel.findById.mockResolvedValueOnce(null);
    const missing = await request(app)
      .put('/api/projects/10').set(auth(USERS.leader)).send({ name: 'X' });

    const notOwner = await request(app)
      .put('/api/projects/10').set(auth(otherLeader)).send({ name: 'X' });

    projectModel.findById.mockRejectedValueOnce(dbError);
    const failed = await request(app)
      .put('/api/projects/10').set(auth(USERS.leader)).send({ name: 'X' });

    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
    expect(notOwner.status).toBe(403);
    expect(failed.status).toBe(500);
    expectNoLeak(failed);
  });

  test('actualizar con datos inválidos responde 400', async () => {
    const res = await request(app)
      .put('/api/projects/10').set(auth(USERS.leader)).send({ status: 'Inventado' });
    expect(res.status).toBe(400);
  });

  test('no se puede acortar el periodo si deja tareas fuera', async () => {
    projectModel.countTasksOutsideRange.mockResolvedValueOnce(2);
    const res = await request(app)
      .put('/api/projects/10')
      .set(auth(USERS.leader))
      .send({ end_date: dateFromToday(1) });
    expect(res.status).toBe(409);
  });

  test('falla al actualizar responde 500 sin detalles', async () => {
    projectModel.update.mockRejectedValueOnce(dbError);
    const res = await request(app)
      .put('/api/projects/10').set(auth(USERS.leader)).send({ name: 'Nuevo' });
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('agregar integrante: proyecto cerrado, datos inválidos y usuario inexistente', async () => {
    projectModel.findById.mockResolvedValueOnce({ ...PROJECT, status: 'Cancelado' });
    const closed = await request(app)
      .post('/api/projects/10/members').set(auth(USERS.leader)).send({ user_id: 3 });

    const invalid = await request(app)
      .post('/api/projects/10/members').set(auth(USERS.leader)).send({});

    userModel.findByEmail.mockResolvedValueOnce(null);
    const missing = await request(app)
      .post('/api/projects/10/members').set(auth(USERS.leader)).send({ email: 'no@x.mx' });

    expect(closed.status).toBe(409);
    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
  });

  test('agregar integrante: duplicado simultáneo responde 409 y error 500', async () => {
    memberModel.findByUserAndProject.mockResolvedValue(null);

    memberModel.add.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' })
    );
    const dup = await request(app)
      .post('/api/projects/10/members').set(auth(USERS.leader)).send({ user_id: 3 });

    memberModel.add.mockRejectedValueOnce(dbError);
    const failed = await request(app)
      .post('/api/projects/10/members').set(auth(USERS.leader)).send({ user_id: 3 });

    expect(dup.status).toBe(409);
    expect(failed.status).toBe(500);
    expectNoLeak(failed);
  });
});

describe('Tareas', () => {
  const base = '/api/projects/10/tasks';
  const task = {
    id: 20, project_id: 10, name: 'T', status: 'Pendiente', assigned_to: 30
  };

  test('falla al cargar el proyecto o la tarea responde 500', async () => {
    taskModel.findProjectById.mockRejectedValueOnce(dbError);
    const project = await request(app).get(base).set(auth(USERS.leader));

    taskModel.findByIdInProject.mockRejectedValueOnce(dbError);
    const loaded = await request(app).get(`${base}/20`).set(auth(USERS.leader));

    expect(project.status).toBe(500);
    expect(loaded.status).toBe(500);
    expectNoLeak(project);
    expectNoLeak(loaded);
  });

  test('falla al listar tareas (del proyecto y propias) responde 500', async () => {
    taskModel.findByProject.mockRejectedValueOnce(dbError);
    const list = await request(app).get(base).set(auth(USERS.leader));

    taskModel.findAssignedToUser.mockRejectedValueOnce(dbError);
    const mine = await request(app).get('/api/tasks/mine').set(auth(USERS.member));

    expect(list.status).toBe(500);
    expect(mine.status).toBe(500);
    expectNoLeak(list);
    expectNoLeak(mine);
  });

  test('falla al crear una tarea responde 500', async () => {
    taskModel.createTask.mockRejectedValueOnce(dbError);
    const res = await request(app)
      .post(base)
      .set(auth(USERS.leader))
      .send({ name: 'T', description: 'D', complexity: 2, deadline: dateFromToday(3) });
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('asignar al mismo integrante no modifica la tarea', async () => {
    taskModel.findByIdInProject.mockResolvedValueOnce({ ...task });
    taskModel.findMemberInProject.mockResolvedValueOnce({ id: 30 });
    const res = await request(app)
      .patch(`${base}/20/assign`).set(auth(USERS.leader)).send({ memberId: 30 });
    expect(res.status).toBe(200);
    expect(taskModel.assignTask).not.toHaveBeenCalled();
  });

  test('falla al asignar responde 500', async () => {
    taskModel.findByIdInProject.mockResolvedValueOnce({ ...task });
    taskModel.findMemberInProject.mockRejectedValueOnce(dbError);
    const res = await request(app)
      .patch(`${base}/20/assign`).set(auth(USERS.leader)).send({ memberId: 31 });
    expect(res.status).toBe(500);
    expectNoLeak(res);
  });

  test('cambio de estado con datos inválidos responde 400 y error 500', async () => {
    taskModel.findByIdInProject.mockResolvedValueOnce({ ...task });
    const invalid = await request(app)
      .patch(`${base}/20/status`).set(auth(USERS.leader)).send({ status: 'X' });

    taskModel.findByIdInProject.mockResolvedValueOnce({ ...task });
    taskModel.updateStatus.mockRejectedValueOnce(dbError);
    const failed = await request(app)
      .patch(`${base}/20/status`).set(auth(USERS.leader)).send({ status: 'En progreso' });

    expect(invalid.status).toBe(400);
    expect(failed.status).toBe(500);
    expectNoLeak(failed);
  });
});

describe('Servidor', () => {
  test('health responde 503 si MySQL no está disponible', async () => {
    pool.query.mockRejectedValueOnce(dbError);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expectNoLeak(res);
  });

  test('JSON mal formado responde 400 y cuerpo demasiado grande 413', async () => {
    const bad = await request(app)
      .post('/api/users/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    const big = await request(app)
      .post('/api/users/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a'.repeat(200 * 1024) }));

    expect(bad.status).toBe(400);
    expect(big.status).toBe(413);
  });

  test('una ruta de la API inexistente responde 404 en JSON', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.message).toBeDefined();
  });

  test('no expone la cabecera X-Powered-By y envía cabeceras de seguridad', async () => {
    pool.query.mockResolvedValueOnce([[{ 1: 1 }]]);
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
