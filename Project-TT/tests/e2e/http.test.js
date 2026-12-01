const request = require('supertest');

const baseURL =
    process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

const api = request(baseURL);

describe('TeamTask - Pruebas E2E', () => {

    test('El servidor está disponible', async () => {
        const response = await api.get('/api/health');

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ok');
    });

    test('La página de inicio de sesión está disponible', async () => {
        const response = await api.get('/login.html');

        expect(response.status).toBe(200);
    });

    test('Rechazar credenciales incorrectas', async () => {
        const response = await api
            .post('/api/users/login')
            .send({
                email: 'invalid@example.test',
                password: 'invalid-password'
            });

        expect(response.status).toBe(401);
    });

    test('Impedir registro sin autenticación', async () => {
        const response = await api
            .post('/api/users/register')
            .send({});

        expect(response.status).toBe(401);
    });

});