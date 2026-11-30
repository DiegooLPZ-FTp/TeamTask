const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const db = require('../src/config/database');
const app = require('../src/server');

const JWT_SECRET = process.env.JWT_SECRET || 'clave_secreta_teamtask';

describe('Pruebas de Integración: Módulo de Proyectos e Integrantes (MySQL)', () => {
  let leaderId;
  let memberId;
  let outsiderId;

  let leaderToken;
  let memberToken;
  let outsiderToken;
  let createdProjectId;

  before(async () => {
    // Limpiar datos previos de pruebas anteriores en orden de llaves foráneas
    await db.query('DELETE FROM project_members');
    await db.query('DELETE FROM projects');
    await db.query("DELETE FROM users WHERE email LIKE '%@test-teamtask.mx'");

    // 1. Crear usuario Líder ('leader')
    const [resLeader] = await db.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Diego Líder', 'diego.lider@test-teamtask.mx', 'hash123', 'leader')"
    );
    leaderId = resLeader.insertId;

    // 2. Crear usuario Integrante ('member')
    const [resMember] = await db.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Álvaro Integrante', 'alvaro.miembro@test-teamtask.mx', 'hash123', 'member')"
    );
    memberId = resMember.insertId;

    // 3. Crear usuario Externo ('member' ajeno al proyecto)
    const [resOutsider] = await db.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Usuario Externo', 'externo@test-teamtask.mx', 'hash123', 'member')"
    );
    outsiderId = resOutsider.insertId;

    // Generar tokens JWT válidos para cada rol
    leaderToken = jwt.sign(
      { id: leaderId, email: 'diego.lider@test-teamtask.mx', role: 'leader' },
      JWT_SECRET
    );
    memberToken = jwt.sign(
      { id: memberId, email: 'alvaro.miembro@test-teamtask.mx', role: 'member' },
      JWT_SECRET
    );
    outsiderToken = jwt.sign(
      { id: outsiderId, email: 'externo@test-teamtask.mx', role: 'member' },
      JWT_SECRET
    );
  });

  after(async () => {
    // Cerrar el pool de conexiones MySQL al finalizar todas las pruebas
    await db.end();
  });

  it('1. Permite a un Líder crear un proyecto válido y registrarlo en MySQL (CU-02 / RF-03)', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        name: 'TeamTask Módulo Backend',
        description: 'Gestión de proyectos e integrantes conectada a MySQL',
        start_date: '2026-11-01',
        end_date: '2026-12-15'
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.project.name, 'TeamTask Módulo Backend');
    assert.equal(Number(res.body.project.leader_id), Number(leaderId));

    createdProjectId = res.body.project.id;
  });

  it('2. Rechaza la creación de un proyecto si las fechas son incoherentes (RF-32)', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        name: 'Proyecto Fechas Inválidas',
        start_date: '2026-12-20',
        end_date: '2026-11-01'
      });

    assert.equal(res.status, 400);
  });

  it('3. Permite al líder autorizado agregar un integrante al proyecto (CU-03 / RF-04)', async () => {
    const res = await request(app)
      .post(`/api/projects/${createdProjectId}/members`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        user_id: memberId,
        availability: 85.0
      });

    assert.equal(res.status, 201);
    assert.equal(Number(res.body.member.user_id), Number(memberId));
    assert.equal(Number(res.body.member.project_id), Number(createdProjectId));
    assert.equal(Number(res.body.member.availability), 85);
  });

  it('4. Evita agregar un integrante duplicado al mismo proyecto (409 Conflict)', async () => {
    const res = await request(app)
      .post(`/api/projects/${createdProjectId}/members`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        user_id: memberId
      });

    assert.equal(res.status, 409);
  });

  it('5. Valida que solamente el líder autorizado pueda administrar su proyecto (403 Forbidden)', async () => {
    // Intento de actualizar proyecto por un miembro que NO es el líder
    const resUpdate = await request(app)
      .put(`/api/projects/${createdProjectId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        name: 'Nombre Modificado Sin Permiso'
      });

    assert.equal(resUpdate.status, 403);

    // Intento de agregar integrantes por un usuario que NO es el líder
    const resAddMember = await request(app)
      .post(`/api/projects/${createdProjectId}/members`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({
        user_id: outsiderId
      });

    assert.equal(resAddMember.status, 403);
  });

  it('6. Permite al líder autorizado actualizar los datos de su proyecto', async () => {
    const res = await request(app)
      .put(`/api/projects/${createdProjectId}`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        name: 'TeamTask Módulo Backend v2',
        description: 'Actualización verificada en MySQL',
        status: 'Activo'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.project.name, 'TeamTask Módulo Backend v2');
  });

  it('7. Permite consultar proyectos solo a participantes y bloquea usuarios externos (RF-27)', async () => {
    // Integrante miembro sí puede consultar el proyecto y sus miembros
    const resMember = await request(app)
      .get(`/api/projects/${createdProjectId}`)
      .set('Authorization', `Bearer ${memberToken}`);

    assert.equal(resMember.status, 200);
    assert.equal(resMember.body.members.length, 2); // Líder + Integrante agregado

    // Usuario externo no pertenece al proyecto -> 403 Forbidden
    const resOutsider = await request(app)
      .get(`/api/projects/${createdProjectId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);

    assert.equal(resOutsider.status, 403);
  });
});
