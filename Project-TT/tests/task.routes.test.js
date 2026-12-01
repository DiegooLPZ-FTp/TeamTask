
// Pruebas de integración del módulo de tareas: recorren la API completa
// (rutas, autenticación JWT, permisos, validaciones y controladores)
// con supertest. La capa de datos se sustituye por un almacén en memoria
// para no depender de un servidor MySQL.

process.env.JWT_SECRET = 'secreto-solo-para-pruebas';

const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockDb = {
  projects: [],
  members: [],
  tasks: [],
  history: [],
  nextTaskId: 1
};

jest.mock('../src/config/database', () => ({}));

jest.mock('../src/models/user.model', () => ({
    findById: jest.fn(async (id) => {
        return Object.values(USERS)
            .find(user => user.id === id) || null;
    })
}));

jest.mock('../src/models/task.model', () => {
  const clone = (row) => (row ? { ...row } : null);

  return {
    withTransaction: async (work) => {
      // Simula el rollback: si la operación falla, se restaura el estado.
      const snapshot = JSON.stringify(mockDb);

      try {
        return await work({});
      } catch (error) {
        Object.assign(mockDb, JSON.parse(snapshot));
        throw error;
      }
    },
    findProjectById: async (id) =>
      clone(mockDb.projects.find((p) => p.id === id)),
    findMemberInProject: async (memberId, projectId) =>
      clone(
        mockDb.members.find(
          (m) => m.id === memberId && m.project_id === projectId
        )
      ),
    findMemberByUser: async (userId, projectId) =>
      clone(
        mockDb.members.find(
          (m) => m.user_id === userId && m.project_id === projectId
        )
      ),
    findByIdInProject: async (taskId, projectId) =>
      clone(
        mockDb.tasks.find(
          (t) => t.id === taskId && t.project_id === projectId
        )
      ),
    findByProject: async (projectId) =>
      mockDb.tasks.filter((t) => t.project_id === projectId).map(clone),
    createTask: async (data) => {
      const task = {
        id: mockDb.nextTaskId++,
        project_id: data.projectId,
        name: data.name,
        description: data.description,
        status: 'Pendiente',
        blocked_reason: null,
        priority: data.priority,
        deadline: data.deadline,
        complexity: data.complexity,
        assigned_to: null,
        created_by: data.createdBy
      };
      mockDb.tasks.push(task);
      return clone(task);
    },
    assignTask: async ({ taskId, projectId, memberId, previousMemberId }) => {
      const task = mockDb.tasks.find(
        (t) =>
          t.id === taskId &&
          t.project_id === projectId &&
          t.assigned_to === previousMemberId
      );
      if (!task) return false;
      task.assigned_to = memberId;
      return true;
    },
    updateStatus: async ({
      taskId,
      projectId,
      status,
      blockedReason,
      previousStatus
    }) => {
      const task = mockDb.tasks.find(
        (t) =>
          t.id === taskId &&
          t.project_id === projectId &&
          t.status === previousStatus
      );
      if (!task) return false;
      task.status = status;
      task.blocked_reason = blockedReason;
      return true;
    }
  };
});

jest.mock('../src/models/history.model', () => ({
  register: async (entry) => {
    mockDb.history.push(entry);
  }
}));

const app = require('../src/server');
const taskModel = require('../src/models/task.model');

const USERS = {
  admin: { id: 1, role: 'admin' },
  leader: { id: 2, role: 'leader' },
  memberA: { id: 3, role: 'member' },
  memberB: { id: 4, role: 'member' },
  outsider: { id: 5, role: 'member' }
};

const MEMBER_A_ID = 10;
const MEMBER_B_ID = 11;
const OTHER_PROJECT_MEMBER_ID = 20;

function tokenFor(user) {
  return jwt.sign(user, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1h'
  });
}

function auth(user) {
  return { Authorization: `Bearer ${tokenFor(user)}` };
}

function daysFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const validTask = () => ({
  name: 'Diseñar pantalla de tareas',
  description: 'Maqueta de la vista de tareas del proyecto.',
  priority: 'Alta',
  complexity: 5,
  deadline: daysFromToday(10)
});

function resetDb() {
  mockDb.projects = [
    {
      id: 1,
      name: 'TeamTask',
      status: 'Activo',
      leader_id: USERS.leader.id,
      start_date: '2026-01-01',
      end_date: '2099-12-31'
    },
    {
      id: 2,
      name: 'Otro proyecto',
      status: 'Activo',
      leader_id: 99,
      start_date: '2026-01-01',
      end_date: '2099-12-31'
    },
    {
      id: 3,
      name: 'Proyecto cerrado',
      status: 'Completado',
      leader_id: USERS.leader.id,
      start_date: '2026-01-01',
      end_date: '2099-12-31'
    }
  ];
  mockDb.members = [
    { id: MEMBER_A_ID, user_id: USERS.memberA.id, project_id: 1 },
    { id: MEMBER_B_ID, user_id: USERS.memberB.id, project_id: 1 },
    { id: OTHER_PROJECT_MEMBER_ID, user_id: USERS.memberA.id, project_id: 2 }
  ];
  mockDb.tasks = [];
  mockDb.history = [];
  mockDb.nextTaskId = 1;
}

async function createTask(overrides = {}, projectId = 1) {
  const res = await request(app)
    .post(`/api/projects/${projectId}/tasks`)
    .set(auth(USERS.leader))
    .send({ ...validTask(), ...overrides });

  expect(res.status).toBe(201);
  return res.body.task;
}

async function assign(taskId, memberId, user = USERS.leader) {
  return request(app)
    .patch(`/api/projects/1/tasks/${taskId}/assign`)
    .set(auth(user))
    .send({ memberId });
}

async function changeStatus(taskId, body, user) {
  return request(app)
    .patch(`/api/projects/1/tasks/${taskId}/status`)
    .set(auth(user))
    .send(body);
}

beforeEach(() => {
  resetDb();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Autenticación y acceso al proyecto', () => {
  test('rechaza peticiones sin token (401)', async () => {
    const res = await request(app).get('/api/projects/1/tasks');
    expect(res.status).toBe(401);
  });

  test('rechaza un token firmado con otro secreto (401)', async () => {
    const forged = jwt.sign(USERS.leader, 'otro-secreto');
    const res = await request(app)
      .get('/api/projects/1/tasks')
      .set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('un usuario ajeno al proyecto no puede ver sus tareas (404)', async () => {
    const res = await request(app)
      .get('/api/projects/1/tasks')
      .set(auth(USERS.outsider));
    expect(res.status).toBe(404);
  });

  test('responde 404 si el proyecto no existe', async () => {
    const res = await request(app)
      .get('/api/projects/999/tasks')
      .set(auth(USERS.admin));
    expect(res.status).toBe(404);
  });

  test('responde 400 si el id del proyecto no es válido', async () => {
    const res = await request(app)
      .get('/api/projects/abc/tasks')
      .set(auth(USERS.admin));
    expect(res.status).toBe(400);
  });
});

describe('Crear tarea (CU-05)', () => {
  test('el líder crea una tarea pendiente y sin responsable', async () => {
    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.leader))
      .send(validTask());

    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({
      project_id: 1,
      name: 'Diseñar pantalla de tareas',
      status: 'Pendiente',
      priority: 'Alta',
      complexity: 5,
      assigned_to: null
    });
  });

  test('registra la creación en el historial', async () => {
    const task = await createTask();

    expect(mockDb.history).toEqual([
      expect.objectContaining({
        entityType: 'Task',
        entityId: task.id,
        userId: USERS.leader.id,
        action: 'CREATE'
      })
    ]);
  });

  test('el administrador también puede crear tareas', async () => {
    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.admin))
      .send(validTask());
    expect(res.status).toBe(201);
  });

  test('usa prioridad "Media" si no se indica', async () => {
    const { priority, ...rest } = validTask();
    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.leader))
      .send(rest);
    expect(res.status).toBe(201);
    expect(res.body.task.priority).toBe('Media');
  });

  test('un integrante no puede crear tareas (403)', async () => {
    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.memberA))
      .send(validTask());
    expect(res.status).toBe(403);
    expect(mockDb.tasks).toHaveLength(0);
  });

  test('no se crean tareas en un proyecto cerrado (409)', async () => {
    const res = await request(app)
      .post('/api/projects/3/tasks')
      .set(auth(USERS.leader))
      .send(validTask());
    expect(res.status).toBe(409);
  });

  test.each([
    ['sin nombre', { name: '   ' }],
    ['nombre demasiado largo', { name: 'a'.repeat(151) }],
    ['sin descripción', { description: '' }],
    ['prioridad inválida', { priority: 'Urgente' }],
    ['complejidad menor a 1', { complexity: 0 }],
    ['complejidad mayor a 10', { complexity: 11 }],
    ['complejidad decimal', { complexity: 2.5 }],
    ['complejidad como texto', { complexity: '5' }],
    ['fecha con formato incorrecto', { deadline: '30/11/2026' }],
    ['fecha inexistente', { deadline: '2027-02-30' }],
    ['fecha en el pasado', { deadline: '2026-01-02' }],
    ['fecha fuera del periodo del proyecto', { deadline: '2100-01-15' }]
  ])('rechaza la tarea con %s (400)', async (_case, overrides) => {
    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.leader))
      .send({ ...validTask(), ...overrides });

    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect(mockDb.tasks).toHaveLength(0);
    expect(mockDb.history).toHaveLength(0);
  });

  test('no guarda la tarea si falla el registro en el historial', async () => {
    const historyModel = require('../src/models/history.model');
    jest
      .spyOn(historyModel, 'register')
      .mockRejectedValueOnce(new Error('fallo de BD'));

    const res = await request(app)
      .post('/api/projects/1/tasks')
      .set(auth(USERS.leader))
      .send(validTask());

    expect(res.status).toBe(500);
    expect(mockDb.tasks).toHaveLength(0);
  });
});

describe('Consultar tareas', () => {
  test('un integrante ve las tareas de su proyecto', async () => {
    await createTask();
    await createTask({ name: 'Segunda tarea' });

    const res = await request(app)
      .get('/api/projects/1/tasks')
      .set(auth(USERS.memberA));

    expect(res.status).toBe(200);
    expect(res.body.tasks).toHaveLength(2);
  });

  test('no devuelve una tarea a través de otro proyecto (404)', async () => {
    const task = await createTask();

    const res = await request(app)
      .get(`/api/projects/2/tasks/${task.id}`)
      .set(auth(USERS.admin));

    expect(res.status).toBe(404);
  });
});

describe('Asignar tarea (CU-06)', () => {
  test('el líder asigna la tarea a un integrante del proyecto', async () => {
    const task = await createTask();
    const res = await assign(task.id, MEMBER_A_ID);

    expect(res.status).toBe(200);
    expect(res.body.task.assigned_to).toBe(MEMBER_A_ID);
    expect(mockDb.history.at(-1)).toMatchObject({
      action: 'ASSIGN',
      entityId: task.id,
      details: { from: null, to: MEMBER_A_ID }
    });
  });

  test('permite reasignar a otro integrante y lo registra', async () => {
    const task = await createTask();
    await assign(task.id, MEMBER_A_ID);
    const res = await assign(task.id, MEMBER_B_ID);

    expect(res.status).toBe(200);
    expect(res.body.task.assigned_to).toBe(MEMBER_B_ID);
    expect(mockDb.history.at(-1).details).toEqual({
      from: MEMBER_A_ID,
      to: MEMBER_B_ID
    });
  });

  test('rechaza a un integrante de otro proyecto (400)', async () => {
    const task = await createTask();
    const res = await assign(task.id, OTHER_PROJECT_MEMBER_ID);

    expect(res.status).toBe(400);
    expect(mockDb.tasks[0].assigned_to).toBeNull();
  });

  test('rechaza un id de integrante inválido (400)', async () => {
    const task = await createTask();
    const res = await assign(task.id, 'abc');
    expect(res.status).toBe(400);
  });

  test('un integrante no puede asignar tareas (403)', async () => {
    const task = await createTask();
    const res = await assign(task.id, MEMBER_A_ID, USERS.memberA);
    expect(res.status).toBe(403);
  });

  test('no reasigna una tarea completada (409)', async () => {
    const task = await createTask();
    await assign(task.id, MEMBER_A_ID);
    mockDb.tasks[0].status = 'Completada';

    const res = await assign(task.id, MEMBER_B_ID);
    expect(res.status).toBe(409);
  });

  test('detecta si otra persona asignó la tarea al mismo tiempo (409)', async () => {
    const task = await createTask();
    jest.spyOn(taskModel, 'assignTask').mockResolvedValueOnce(false);

    const res = await assign(task.id, MEMBER_A_ID);

    expect(res.status).toBe(409);
    expect(mockDb.history.map((h) => h.action)).toEqual(['CREATE']);
  });
});

describe('Actualizar estado (CU-12)', () => {
  async function assignedTask() {
    const task = await createTask();
    await assign(task.id, MEMBER_A_ID);
    return task;
  }

  test('el integrante asignado avanza la tarea hasta completarla', async () => {
    const task = await assignedTask();

    let res = await changeStatus(
      task.id,
      { status: 'En progreso' },
      USERS.memberA
    );
    expect(res.status).toBe(200);
    expect(res.body.task.status).toBe('En progreso');

    res = await changeStatus(task.id, { status: 'Completada' }, USERS.memberA);
    expect(res.status).toBe(200);
    expect(res.body.task.status).toBe('Completada');

    const statusChanges = mockDb.history.filter(
      (h) => h.action === 'UPDATE_STATUS'
    );
    expect(statusChanges.map((h) => h.details)).toEqual([
      { from: 'Pendiente', to: 'En progreso' },
      { from: 'En progreso', to: 'Completada' }
    ]);
  });

  test('bloquear exige la causa y la guarda', async () => {
    const task = await assignedTask();

    let res = await changeStatus(task.id, { status: 'Bloqueada' }, USERS.memberA);
    expect(res.status).toBe(400);

    res = await changeStatus(
      task.id,
      { status: 'Bloqueada', reason: 'Falta acceso al servidor' },
      USERS.memberA
    );
    expect(res.status).toBe(200);
    expect(res.body.task.blocked_reason).toBe('Falta acceso al servidor');
    expect(mockDb.history.at(-1).details.reason).toBe(
      'Falta acceso al servidor'
    );
  });

  test('al desbloquear se limpia la causa', async () => {
    const task = await assignedTask();
    await changeStatus(
      task.id,
      { status: 'Bloqueada', reason: 'Esperando revisión' },
      USERS.memberA
    );

    const res = await changeStatus(
      task.id,
      { status: 'En progreso' },
      USERS.memberA
    );
    expect(res.status).toBe(200);
    expect(res.body.task.blocked_reason).toBeNull();
  });

  test('rechaza una transición no permitida (409)', async () => {
    const task = await assignedTask();
    const res = await changeStatus(
      task.id,
      { status: 'Completada' },
      USERS.memberA
    );
    expect(res.status).toBe(409);
    expect(mockDb.tasks[0].status).toBe('Pendiente');
  });

  test('rechaza un estado inexistente (400)', async () => {
    const task = await assignedTask();
    const res = await changeStatus(task.id, { status: 'Hecha' }, USERS.memberA);
    expect(res.status).toBe(400);
  });

  test('otro integrante del proyecto no puede cambiar el estado (403)', async () => {
    const task = await assignedTask();
    const res = await changeStatus(
      task.id,
      { status: 'En progreso' },
      USERS.memberB
    );
    expect(res.status).toBe(403);
  });

  test('el líder puede cambiar el estado aunque no esté asignado', async () => {
    const task = await createTask();
    const res = await changeStatus(
      task.id,
      { status: 'En progreso' },
      USERS.leader
    );
    expect(res.status).toBe(200);
  });

  test('sólo el líder puede reabrir una tarea completada', async () => {
    const task = await assignedTask();
    await changeStatus(task.id, { status: 'En progreso' }, USERS.memberA);
    await changeStatus(task.id, { status: 'Completada' }, USERS.memberA);

    let res = await changeStatus(
      task.id,
      { status: 'En progreso' },
      USERS.memberA
    );
    expect(res.status).toBe(409);

    res = await changeStatus(task.id, { status: 'En progreso' }, USERS.leader);
    expect(res.status).toBe(200);
  });

  test('no permite cambiar el estado de una tarea de otro proyecto', async () => {
    const task = await createTask();
    const res = await request(app)
      .patch(`/api/projects/2/tasks/${task.id}/status`)
      .set(auth(USERS.memberA))
      .send({ status: 'En progreso' });

    expect(res.status).toBe(404);
    expect(mockDb.tasks[0].status).toBe('Pendiente');
  });
});
