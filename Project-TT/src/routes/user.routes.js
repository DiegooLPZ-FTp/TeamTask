
const express = require('express');
const userController = require('../controllers/user.controller');

const {
  authenticateToken,
  requireRole
} = require('../middleware/auth.middleware');

const { rateLimit } = require('express-rate-limit');

const router = express.Router();

// Protección contra fuerza bruta: máximo de intentos de login por IP
// en una ventana de 15 minutos (configurable con LOGIN_RATE_LIMIT).
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT) || 10,
  // Sólo cuentan los intentos fallidos.
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Demasiados intentos de inicio de sesión. Inténtalo más tarde.'
  }
});

// Login: acceso público.
router.post('/login', loginLimiter, userController.loginUser);

// Perfil: requiere un token válido.
router.get(
  '/me',
  authenticateToken,
  userController.getCurrentUser
);

// Registro: solamente administradores.
router.post(
  '/register',
  authenticateToken,
  requireRole('admin'),
  userController.registerUser
);

module.exports = router;
