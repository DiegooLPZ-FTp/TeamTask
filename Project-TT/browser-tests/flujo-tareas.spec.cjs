// Flujo E2E completo en el navegador:
// el líder crea un proyecto, agrega un integrante, crea y asigna una tarea;
// el integrante inicia sesión y cambia el estado de su tarea.
// Requiere los usuarios creados con `npm run seed:e2e`.

const { test, expect } = require('@playwright/test');

const PASSWORD = process.env.E2E_PASSWORD || 'E2e-Contrasena-1';
const LEADER = 'lider@e2e.teamtask.mx';
const MEMBER = 'integrante@e2e.teamtask.mx';

const suffix = Date.now();
const projectName = `Proyecto E2E ${suffix}`;
const taskName = `Tarea E2E ${suffix}`;

function isoDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}

async function login(page, email) {
  await page.goto('/login.html');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\.html$/);
}

test.describe.configure({ mode: 'serial' });

test('El líder crea proyecto, agrega integrante y asigna una tarea', async ({ page }) => {
  await login(page, LEADER);
  await expect(page.locator('#currentRole')).toHaveText('Líder');

  // Crear proyecto
  await page.locator('#projectName').fill(projectName);
  await page.locator('#projectDescription').fill('Creado por la prueba E2E');
  await page.locator('#projectStart').fill(isoDate(0));
  await page.locator('#projectEnd').fill(isoDate(30));
  await page.locator('#createProjectBtn').click();
  await expect(page.locator('#detailName')).toHaveText(projectName);

  // Agregar integrante por correo
  await page.locator('#memberEmail').fill(MEMBER);
  await page.locator('#addMemberBtn').click();
  await expect(page.locator('#memberList')).toContainText(MEMBER);

  // Crear tarea
  await page.locator('#taskName').fill(taskName);
  await page.locator('#taskDescription').fill('Tarea creada desde el navegador');
  await page.locator('#taskPriority').selectOption('Alta');
  await page.locator('#taskComplexity').fill('4');
  await page.locator('#taskDeadline').fill(isoDate(7));
  await page.locator('#createTaskBtn').click();

  const row = page.locator('#taskRows tr', { hasText: taskName });
  await expect(row).toBeVisible();

  // Asignar al integrante
  await row.locator('.assign-select').selectOption({ label: 'Integrante E2E' });
  await expect(page.locator('#globalMessage')).toHaveText('Tarea asignada correctamente.');

  await page.locator('#logoutBtn').click();
  await expect(page).toHaveURL(/\/login\.html$/);
});

test('El integrante ve su tarea y actualiza el estado', async ({ page }) => {
  await login(page, MEMBER);
  await expect(page.locator('#currentRole')).toHaveText('Integrante');

  // Un integrante no puede crear proyectos
  await expect(page.locator('#newProjectPanel')).toBeHidden();

  // La pantalla de inicio muestra la tarea que le asignaron
  await expect(page.locator('#welcomeTitle')).toHaveText('Hola, Integrante');
  await expect(page.locator('#myTasks')).toContainText(taskName);
  await expect(page.locator('#myTasks')).toContainText(projectName);

  await page.locator('.project-item', { hasText: projectName }).click();
  await expect(page.locator('#newTaskPanel')).toBeHidden();
  await expect(page.locator('#memberForm')).toBeHidden();
  await expect(page.locator('#homeView')).toBeHidden();

  const row = page.locator('#taskRows tr', { hasText: taskName });
  await row.locator('.status-select').selectOption('En progreso');
  await expect(page.locator('#globalMessage')).toHaveText('Estado actualizado.');
  await expect(row.locator('.status-select')).toHaveValue('En progreso');

  // El historial del proyecto muestra quién hizo cada cambio
  const history = page.locator('#historyList');
  await expect(history).toContainText('Integrante E2E');
  await expect(history).toContainText('de "Pendiente" a "En progreso"');
  await expect(history).toContainText('creó la tarea "' + taskName + '"');
});
