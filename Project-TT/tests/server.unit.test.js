// Pruebas unitarias del arranque del servidor, la configuración de proxy
// y los middlewares de autorización llamados directamente.

jest.mock('../src/config/database', () => ({ query: jest.fn(), execute: jest.fn(), end: jest.fn() }));

const pool = require('../src/config/database');
const { requireRole, requireAdmin } = require('../src/middleware/auth.middleware');
const {
  canCreateProject,
  isAuthorizedProjectLeader
} = require('../src/middleware/projectAuth.middleware');

function mockResponse() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.TRUST_PROXY;
  process.exitCode = undefined;
});

describe('startServer y shutdown', () => {
  const { startServer, shutdown } = require('../src/server');

  test('inicia el servidor cuando MySQL responde y lo cierra en orden', async () => {
    pool.query.mockResolvedValueOnce([[{ 1: 1 }]]);
    pool.end.mockResolvedValueOnce();

    const server = await startServer(0);
    expect(server).not.toBeNull();
    if (!server.listening) {
      await new Promise((resolve) => server.once('listening', resolve));
    }

    await shutdown(server, 'SIGTERM');

    expect(server.listening).toBe(false);
    expect(pool.end).toHaveBeenCalled();
  });

  test('no inicia, explica qué revisar y marca error si MySQL no responde', async () => {
    pool.query.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));

    const server = await startServer(0);

    expect(server).toBeNull();
    expect(process.exitCode).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('DB_HOST'),
      '(ECONNREFUSED)'
    );
  });

  test('si el error no trae código, muestra su mensaje', async () => {
    pool.query.mockRejectedValueOnce(new Error('sin conexión'));

    await startServer(0);

    expect(console.error).toHaveBeenCalledWith(expect.any(String), '(sin conexión)');
  });

  test('shutdown sin servidor sólo libera las conexiones, aunque fallen', async () => {
    pool.end.mockRejectedValueOnce(new Error('ya cerrado'));

    await shutdown(null, 'SIGINT');

    expect(pool.end).toHaveBeenCalled();
  });
});

describe('TRUST_PROXY', () => {
  function loadAppWith(value) {
    process.env.TRUST_PROXY = value;
    let app;
    jest.isolateModules(() => {
      app = require('../src/app');
    });
    return app.get('trust proxy');
  }

  test.each([
    ['true', 1],
    ['2', 2],
    ['10.0.0.0/8', '10.0.0.0/8'],
    ['false', false],
    ['0', false]
  ])('TRUST_PROXY=%p', (value, expected) => {
    expect(loadAppWith(value)).toBe(expected);
  });
});

describe('requireRole y requireAdmin', () => {
  test('sin usuario autenticado responde 401', () => {
    const res = mockResponse();
    const next = jest.fn();

    requireRole('admin')({}, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('requireAdmin deja pasar sólo al administrador', () => {
    const next = jest.fn();
    const res = mockResponse();

    requireAdmin({ user: { role: 'admin' } }, mockResponse(), next);
    requireAdmin({ user: { role: 'leader' } }, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(403);
  });
});

describe('middlewares de proyecto sin usuario autenticado', () => {
  test('canCreateProject responde 401', () => {
    const res = mockResponse();
    canCreateProject({}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('isAuthorizedProjectLeader responde 401', async () => {
    const res = mockResponse();
    await isAuthorizedProjectLeader({ params: {} }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
