const request = require('supertest');
const app = require('../src/server');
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

    test('Verificar disponibilidad del frontend', async () => {
        const response = await request(app)
            .get('/login.html');

        expect(response.status).toBe(200);
    });

    test('Impedir registro sin autenticacion', async () => {
        const response = await request(app)
            .post('/api/users/register')
            .send({});

        expect(response.status).toBe(401);
    });

});