// Pruebas del historial (bitácora) sin MySQL: la consulta del modelo y
// los caminos de error del endpoint GET /api/projects/:id/history.

process.env.JWT_SECRET = 'secreto-solo-para-pruebas-de-historial';

const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/database', () => ({ execute: jest.fn(), query: jest.fn() }));
jest.mock('../src/models/user.model', () => ({ findById: jest.fn() }));
jest.mock('../src/models/project.model', () => ({ findById: jest.fn() }));
jest.mock('../src/models/member.model', () => ({ findByUserAndProject: jest.fn() }));

const pool = require('../src/config/database');
const userModel = require('../src/models/user.model');
const projectModel = require('../src/models/project.model');
const memberModel = require('../src/models/member.model');
const historyModel = require('../src/models/history.model');
const app = require('../src/server');

const leader = { id: 2, name: 'Líder', email: 'l@x.mx', role: 'leader' };
const token = jwt.sign({ id: leader.id, role: leader.role }, process.env.JWT_SECRET);
const auth = { Authorization: `Bearer ${token}` };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  userModel.findById.mockResolvedValue(leader);
  projectModel.findById.mockResolvedValue({ id: 10, leader_id: 2 });
  memberModel.findByUserAndProject.mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('historyModel.findByProject', () => {
  test('consulta parametrizada y detalles convertidos a objeto', async () => {
    pool.execute.mockResolvedValueOnce([[
      { id: 2, action: 'ASSIGN', details: '{"from":null,"to":5}' },
      { id: 1, action: 'CREATE', details: 'texto que no es JSON' }
    ]]);

    const history = await historyModel.findByProject(10);

    expect(pool.execute).toHaveBeenCalledWith(expect.stringContaining('LIMIT 100'), [10, 10]);
    expect(history[0].details).toEqual({ from: null, to: 5 });
    expect(history[1].details).toBe('texto que no es JSON');
  });
});

describe('GET /api/projects/:id/history', () => {
  test('devuelve el historial al líder', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1, action: 'CREATE', details: '{}' }]]);

    const res = await request(app).get('/api/projects/10/history').set(auth);

    expect(res.status).toBe(200);
    expect(res.body.history).toHaveLength(1);
  });

  test('id inválido responde 400 y proyecto inexistente 404', async () => {
    const invalid = await request(app).get('/api/projects/abc/history').set(auth);

    projectModel.findById.mockResolvedValueOnce(null);
    const missing = await request(app).get('/api/projects/99/history').set(auth);

    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
  });

  test('quien no participa recibe 403', async () => {
    projectModel.findById.mockResolvedValueOnce({ id: 10, leader_id: 7 });
    memberModel.findByUserAndProject.mockResolvedValueOnce(null);

    const res = await request(app).get('/api/projects/10/history').set(auth);

    expect(res.status).toBe(403);
  });

  test('una falla de la base de datos responde 500 sin detalles', async () => {
    pool.execute.mockRejectedValueOnce(new Error('detalle interno de MySQL'));

    const res = await request(app).get('/api/projects/10/history').set(auth);

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });
});
