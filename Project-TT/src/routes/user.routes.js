
const express = require('express');
const userController = require('../controllers/user.controller');

const {
  authenticateToken,
  requireRole
} = require('../middleware/auth.middleware');

const router = express.Router();

// Login: acceso público.
router.post('/login', userController.loginUser);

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
