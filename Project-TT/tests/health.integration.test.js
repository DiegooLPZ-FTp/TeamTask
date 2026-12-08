const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/config/database');

afterAll(async () => {
    await pool.end();
});

describe('TeamTask - Pruebas de integracion', () => {

    test('Verificar conexion con MySQL', async () => {
        const response = await request(app)
            .get('/api/health');

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ok');
    });

    test('El backend sólo expone la API (el frontend se sirve aparte)', async () => {
        const response = await request(app)
            .get('/login.html');

        expect(response.status).toBe(404);
        expect(response.body.message).toBe('Recurso no encontrado.');
    });

    test('Impedir registro sin autenticacion', async () => {
        const response = await request(app)
            .post('/api/users/register')
            .send({});

        expect(response.status).toBe(401);
    });

});