const { test, expect } = require('@playwright/test');

const PASSWORD = process.env.E2E_PASSWORD || 'E2e-Contrasena-1';

test('La página principal se muestra en la raíz del sitio', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/TeamTask/);
  await expect(page.locator('h1')).toContainText('quién hace qué');
  await expect(page.locator('#funciones')).toBeVisible();
});

test('Desde la página principal se llega al login y, al entrar, a la pantalla de inicio', async ({ page }) => {
  await page.goto('/');
  await page.locator('#heroCta').click();
  await expect(page).toHaveURL(/\/login\.html$/);

  await page.locator('#email').fill('lider@e2e.teamtask.mx');
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();

  await expect(page).toHaveURL(/\/app\.html$/);
  await expect(page.locator('#homeView')).toBeVisible();
  await expect(page.locator('#welcomeTitle')).toHaveText('Hola, Líder');

  // Con sesión iniciada, la página principal ofrece volver al inicio.
  await page.goto('/');
  await expect(page.locator('#navCta')).toHaveText('Ir a mi inicio');
  await page.locator('#navCta').click();
  await expect(page).toHaveURL(/\/app\.html$/);
});

test('El login tiene un enlace para volver a la página principal', async ({ page }) => {
  await page.goto('/login.html');
  await page.locator('.back-link').click();
  await expect(page).toHaveURL(/\/$/);
});
