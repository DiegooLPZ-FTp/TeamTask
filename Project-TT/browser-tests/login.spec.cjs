const { test, expect } = require('@playwright/test');

test('Verificar formulario de inicio de sesión', async ({ page }) => {

    await page.goto('http://127.0.0.1:3000/login.html');

    await expect(page.locator('#email')).toBeVisible();

    await expect(page.locator('#password')).toBeVisible();

    await expect(page.locator('#submitBtn')).toBeVisible();

});

test('Rechazar inicio de sesión incorrecto', async ({ page }) => {

    await page.goto('http://127.0.0.1:3000/login.html');

    await page.locator('#email')
        .fill('invalid@example.test');

    await page.locator('#password')
        .fill('invalid-password');

    const response = page.waitForResponse(
        r => r.request().method() === 'POST'
        && r.url().includes('/api/')
    );

    await page.locator('#submitBtn').click();

    const result = await response;

    expect(new URL(result.url()).pathname)
        .toBe('/api/users/login');

    expect(result.status()).toBe(401);

});