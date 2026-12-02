// Pruebas E2E por HTTP contra un servidor que ya está corriendo
// (E2E_BASE_URL, por defecto http://127.0.0.1:3000).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/e2e/**/*.test.js']
};
