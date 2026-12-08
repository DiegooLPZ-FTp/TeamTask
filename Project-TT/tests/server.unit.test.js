// Pruebas unitarias del arranque del servidor, la configuración de proxy
// y los middlewares de autorización llamados directamente.

jest.mock('../src/config/database', () => ({ query: jest.fn(), execute: jest.fn() }));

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

describe('startServer', () => {
  test('inicia el servidor cuando MySQL responde', async () => {
    const app = require('../src/server');
    pool.query.mockResolvedValueOnce([[{ 1: 1 }]]);

    const server = await app.startServer(0);

    expect(server).not.toBeNull();
    await new Promise((resolve) => server.close(resolve));
  });

  test('no inicia y marca error si MySQL no responde', async () => {
    const app = require('../src/server');
    pool.query.mockRejectedValueOnce(new Error('sin conexión'));

    const server = await app.startServer(0);

    expect(server).toBeNull();
    expect(process.exitCode).toBe(1);
  });
});

describe('TRUST_PROXY', () => {
  function loadAppWith(value) {
    process.env.TRUST_PROXY = value;
    let app;
    jest.isolateModules(() => {
      app = require('../src/server');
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
