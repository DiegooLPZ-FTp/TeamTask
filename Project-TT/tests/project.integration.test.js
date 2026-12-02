const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const db = require('../src/config/database');
const app = require('../src/server');
const { cleanupUsersByDomain } = require('./helpers/testDb');

const JWT_SECRET = process.env.JWT_SECRET;

describe('Pruebas de Integracion: Modulo de Proyectos e Integrantes (MySQL)', () => {

    let leaderId;
    let memberId;
    let outsiderId;

    let leaderToken;
    let memberToken;
    let outsiderToken;
    let createdProjectId;

    beforeAll(async () => {

        if (
            process.env.NODE_ENV !== 'test' ||
            process.env.DB_NAME !== 'teamtask_test'
        ) {
            throw new Error(
                'Las pruebas requieren una base de datos de pruebas aislada'
            );
        }

        if (!JWT_SECRET) {
            throw new Error('JWT_SECRET no configurado');
        }

        // Limpia sólo los datos de esta prueba (también su historial),
        // para que pueda ejecutarse varias veces sobre la misma base.
        await cleanupUsersByDomain(db, 'test-teamtask.mx');

        const [resLeader] = await db.query(
            "INSERT INTO users (name, email, password_hash, role) VALUES ('Diego Lider', 'diego.lider@test-teamtask.mx', 'hash123', 'leader')"
        );

        leaderId = resLeader.insertId;

        const [resMember] = await db.query(
            "INSERT INTO users (name, email, password_hash, role) VALUES ('Alvaro Integrante', 'alvaro.miembro@test-teamtask.mx', 'hash123', 'member')"
        );

        memberId = resMember.insertId;

        const [resOutsider] = await db.query(
            "INSERT INTO users (name, email, password_hash, role) VALUES ('Usuario Externo', 'externo@test-teamtask.mx', 'hash123', 'member')"
        );

        outsiderId = resOutsider.insertId;

        leaderToken = jwt.sign(
            {
                id: leaderId,
                email: 'diego.lider@test-teamtask.mx',
                role: 'leader'
            },
            JWT_SECRET
        );

        memberToken = jwt.sign(
            {
                id: memberId,
                email: 'alvaro.miembro@test-teamtask.mx',
                role: 'member'
            },
            JWT_SECRET
        );

        outsiderToken = jwt.sign(
            {
                id: outsiderId,
                email: 'externo@test-teamtask.mx',
                role: 'member'
            },
            JWT_SECRET
        );

    });

    afterAll(async () => {
        await db.end();
    });

    test('1. Permite a un lider crear un proyecto valido', async () => {

        const res = await request(app)
            .post('/api/projects')
            .set('Authorization', `Bearer ${leaderToken}`)
            .send({
                name: 'TeamTask Modulo Backend',
                description: 'Gestion de proyectos e integrantes conectada a MySQL',
                start_date: '2026-11-01',
                end_date: '2026-12-15'
            });

        assert.equal(res.status, 201);

        assert.equal(
            res.body.project.name,
            'TeamTask Modulo Backend'
        );

        assert.equal(
            Number(res.body.project.leader_id),
            Number(leaderId)
        );

        createdProjectId = res.body.project.id;

    });

    test('2. Rechaza proyectos con fechas incoherentes', async () => {

        const res = await request(app)
            .post('/api/projects')
            .set('Authorization', `Bearer ${leaderToken}`)
            .send({
                name: 'Proyecto Fechas Invalidas',
                start_date: '2026-12-20',
                end_date: '2026-11-01'
            });

        assert.equal(res.status, 400);

    });

    test('3. Permite al lider agregar un integrante', async () => {

        const res = await request(app)
            .post(`/api/projects/${createdProjectId}/members`)
            .set('Authorization', `Bearer ${leaderToken}`)
            .send({
                user_id: memberId,
                availability: 85.0
            });

        assert.equal(res.status, 201);

        assert.equal(
            Number(res.body.member.user_id),
            Number(memberId)
        );

        assert.equal(
            Number(res.body.member.project_id),
            Number(createdProjectId)
        );

        assert.equal(
            Number(res.body.member.availability),
            85
        );

    });

    test('4. Evita agregar integrantes duplicados', async () => {

        const res = await request(app)
            .post(`/api/projects/${createdProjectId}/members`)
            .set('Authorization', `Bearer ${leaderToken}`)
            .send({
                user_id: memberId
            });

        assert.equal(res.status, 409);

    });

    test('5. Restringe la administracion al lider autorizado', async () => {

        const resUpdate = await request(app)
            .put(`/api/projects/${createdProjectId}`)
            .set('Authorization', `Bearer ${memberToken}`)
            .send({
                name: 'Nombre Modificado Sin Permiso'
            });

        assert.equal(resUpdate.status, 403);

        const resAddMember = await request(app)
            .post(`/api/projects/${createdProjectId}/members`)
            .set('Authorization', `Bearer ${outsiderToken}`)
            .send({
                user_id: outsiderId
            });

        assert.equal(resAddMember.status, 403);

    });

    test('6. Permite al lider actualizar su proyecto', async () => {

        const res = await request(app)
            .put(`/api/projects/${createdProjectId}`)
            .set('Authorization', `Bearer ${leaderToken}`)
            .send({
                name: 'TeamTask Modulo Backend v2',
                description: 'Actualizacion verificada en MySQL',
                status: 'Activo'
            });

        assert.equal(res.status, 200);

        assert.equal(
            res.body.project.name,
            'TeamTask Modulo Backend v2'
        );

    });

    test('7. Permite consultar proyectos solo a participantes', async () => {

        const resMember = await request(app)
            .get(`/api/projects/${createdProjectId}`)
            .set('Authorization', `Bearer ${memberToken}`);

        assert.equal(resMember.status, 200);
        assert.equal(resMember.body.members.length, 2);

        const resOutsider = await request(app)
            .get(`/api/projects/${createdProjectId}`)
            .set('Authorization', `Bearer ${outsiderToken}`);

        assert.equal(resOutsider.status, 403);

    });

});