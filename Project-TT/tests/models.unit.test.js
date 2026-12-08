// Pruebas unitarias de la capa de datos: se sustituye el pool de MySQL
// por un doble de prueba para comprobar las consultas parametrizadas,
// los valores por defecto (pool) y el manejo de transacciones (commit y
// rollback) sin depender de un servidor de base de datos.

const mockConnection = {
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn()
};

jest.mock('../src/config/database', () => ({
  execute: jest.fn(),
  query: jest.fn(),
  getConnection: jest.fn()
}));

const pool = require('../src/config/database');
const taskModel = require('../src/models/task.model');
const projectModel = require('../src/models/project.model');
const memberModel = require('../src/models/member.model');
const userModel = require('../src/models/user.model');
const historyModel = require('../src/models/history.model');

beforeEach(() => {
  jest.clearAllMocks();
  pool.getConnection.mockResolvedValue(mockConnection);
  pool.execute.mockResolvedValue([[{ id: 7 }]]);
});

// Todas las consultas deben usar marcadores `?` y pasar los valores aparte.
function expectParameterized(call) {
  const [sql, params] = call;
  expect(typeof sql).toBe('string');
  if (params !== undefined) {
    expect(Array.isArray(params)).toBe(true);
  }
}

describe.each([
  ['task.model', taskModel],
  ['project.model', projectModel]
])('withTransaction en %s', (name, model) => {
  test('confirma la transacción cuando el trabajo termina bien', async () => {
    const result = await model.withTransaction(async (db) => {
      expect(db).toBe(mockConnection);
      return 'ok';
    });

    expect(result).toBe('ok');
    expect(mockConnection.beginTransaction).toHaveBeenCalled();
    expect(mockConnection.commit).toHaveBeenCalled();
    expect(mockConnection.rollback).not.toHaveBeenCalled();
    expect(mockConnection.release).toHaveBeenCalled();
  });

  test('revierte la transacción y propaga el error', async () => {
    const failure = new Error('fallo simulado');

    await expect(
      model.withTransaction(async () => {
        throw failure;
      })
    ).rejects.toBe(failure);

    expect(mockConnection.commit).not.toHaveBeenCalled();
    expect(mockConnection.rollback).toHaveBeenCalled();
    expect(mockConnection.release).toHaveBeenCalled();
  });
});

describe('task.model con el pool por defecto', () => {
  test('consultas de lectura devuelven la fila o null', async () => {
    expect(await taskModel.findProjectById(1)).toEqual({ id: 7 });
    expect(await taskModel.findMemberInProject(1, 2)).toEqual({ id: 7 });
    expect(await taskModel.findMemberByUser(1, 2)).toEqual({ id: 7 });
    expect(await taskModel.findByIdInProject(1, 2)).toEqual({ id: 7 });

    pool.execute.mockResolvedValue([[]]);
    expect(await taskModel.findProjectById(1)).toBeNull();
    expect(await taskModel.findMemberInProject(1, 2)).toBeNull();
    expect(await taskModel.findMemberByUser(1, 2)).toBeNull();
    expect(await taskModel.findByIdInProject(1, 2)).toBeNull();

    pool.execute.mock.calls.forEach(expectParameterized);
  });

  test('listados devuelven todas las filas', async () => {
    pool.execute.mockResolvedValue([[{ id: 1 }, { id: 2 }]]);

    expect(await taskModel.findByProject(3)).toHaveLength(2);
    expect(await taskModel.findAssignedToUser(4)).toHaveLength(2);
    expect(pool.execute).toHaveBeenCalledWith(expect.any(String), [3]);
    expect(pool.execute).toHaveBeenCalledWith(expect.any(String), [4]);
  });

  test('createTask inserta y vuelve a leer la tarea', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 9 }])
      .mockResolvedValueOnce([[{ id: 9, name: 'Tarea' }]]);

    const task = await taskModel.createTask({
      projectId: 1,
      name: 'Tarea',
      description: 'Desc',
      priority: 'Alta',
      complexity: 3,
      deadline: '2030-01-01',
      createdBy: 2
    });

    expect(task).toEqual({ id: 9, name: 'Tarea' });
    expect(pool.execute.mock.calls[0][1]).toEqual(
      [1, 'Tarea', 'Desc', 'Alta', 3, '2030-01-01', 2]
    );
  });

  test('assignTask y updateStatus informan si se modificó la fila', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);
    expect(
      await taskModel.assignTask({
        taskId: 1, projectId: 2, memberId: 3, previousMemberId: null
      })
    ).toBe(true);

    pool.execute.mockResolvedValueOnce([{ affectedRows: 0 }]);
    expect(
      await taskModel.updateStatus({
        taskId: 1,
        projectId: 2,
        status: 'Completada',
        blockedReason: null,
        previousStatus: 'En progreso'
      })
    ).toBe(false);
  });
});

describe('project.model con el pool por defecto', () => {
  test('findById devuelve la fila o null', async () => {
    expect(await projectModel.findById(1)).toEqual({ id: 7 });

    pool.execute.mockResolvedValueOnce([[]]);
    expect(await projectModel.findById(1)).toBeNull();
  });

  test('un administrador ve todos los proyectos sin filtro', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1 }, { id: 2 }]]);

    const rows = await projectModel.findVisibleForUser({ id: 1, role: 'admin' });

    expect(rows).toHaveLength(2);
    expect(pool.execute.mock.calls[0][1]).toBeUndefined();
  });

  test('un usuario normal sólo ve proyectos donde participa', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1 }]]);

    await projectModel.findVisibleForUser({ id: 5, role: 'member' });

    expect(pool.execute.mock.calls[0][1]).toEqual([5, 5]);
  });

  test('create inserta y devuelve el proyecto', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 4 }])
      .mockResolvedValueOnce([[{ id: 4 }]]);

    const project = await projectModel.create({
      name: 'P', description: null, startDate: '2030-01-01', endDate: '2030-02-01', leaderId: 1
    });

    expect(project).toEqual({ id: 4 });
  });

  test('update sólo usa columnas de la lista blanca', async () => {
    pool.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{ id: 4 }]]);

    await projectModel.update(4, { name: 'Nuevo', leader_id: 99, 'id = 1; --': 'x' });

    const [sql, params] = pool.execute.mock.calls[0];
    expect(sql).toContain('name = ?');
    expect(sql).not.toContain('leader_id');
    expect(sql).not.toContain('--');
    expect(params).toEqual(['Nuevo', 4]);
  });

  test('update sin cambios válidos sólo vuelve a leer el proyecto', async () => {
    await projectModel.update(4, { otro: 'x' });

    expect(pool.execute).toHaveBeenCalledTimes(1);
    expect(pool.execute.mock.calls[0][0]).toContain('SELECT');
  });

  test('countTasksOutsideRange convierte el total a número', async () => {
    pool.execute.mockResolvedValueOnce([[{ total: '3' }]]);

    expect(
      await projectModel.countTasksOutsideRange(1, '2030-01-01', '2030-02-01')
    ).toBe(3);
  });
});

describe('member.model con el pool por defecto', () => {
  test('consultas de integrantes', async () => {
    expect(await memberModel.findById(1)).toEqual({ id: 7 });
    expect(await memberModel.findByUserAndProject(1, 2)).toEqual({ id: 7 });
    expect(await memberModel.findByProject(2)).toEqual([{ id: 7 }]);

    pool.execute.mockResolvedValue([[]]);
    expect(await memberModel.findById(1)).toBeNull();
    expect(await memberModel.findByUserAndProject(1, 2)).toBeNull();
  });

  test('add inserta y devuelve el integrante', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 3 }])
      .mockResolvedValueOnce([[{ id: 3 }]]);

    expect(
      await memberModel.add({ userId: 1, projectId: 2, availability: 50 })
    ).toEqual({ id: 3 });
  });
});

describe('user.model', () => {
  test('findByEmail y findById devuelven null si no hay filas', async () => {
    pool.execute.mockResolvedValue([[]]);

    expect(await userModel.findByEmail('nadie@x.mx')).toBeNull();
    expect(await userModel.findById(1)).toBeNull();
  });

  test('createUser inserta y devuelve el usuario sin hash', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 8 }])
      .mockResolvedValueOnce([[{ id: 8, email: 'a@b.mx' }]]);

    const user = await userModel.createUser({
      name: 'A', email: 'a@b.mx', passwordHash: 'hash', role: 'member'
    });

    expect(user).toEqual({ id: 8, email: 'a@b.mx' });
    expect(pool.execute.mock.calls[1][0]).not.toContain('password_hash');
  });
});

describe('history.model', () => {
  test('register usa el pool por defecto y guarda los detalles en JSON', async () => {
    await historyModel.register({
      entityType: 'Task',
      entityId: 1,
      userId: 2,
      action: 'CREATE',
      details: { a: 1 }
    });

    expect(pool.execute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO history'),
      ['Task', 1, 2, 'CREATE', '{"a":1}']
    );
  });
});
