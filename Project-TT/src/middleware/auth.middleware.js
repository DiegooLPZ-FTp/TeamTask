
const jwt = require('jsonwebtoken');
const userModel = require('../models/user.model');

async function authenticateToken(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Debes iniciar sesión para acceder a este recurso.'
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      message: 'El token de autenticación es obligatorio.'
    });
  }

  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET no está configurada.');

    return res.status(500).json({
      message: 'La autenticación no está configurada correctamente.'
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256']
    });

    if (!Number.isInteger(payload.id)) {
      return res.status(401).json({
        message: 'El token no contiene datos válidos.'
      });
    }

    // Consultar al usuario para comprobar que sigue existiendo
    // y obtener su rol actual desde la base de datos.
    const user = await userModel.findById(payload.id);

    if (!user) {
      return res.status(401).json({
        message: 'El usuario asociado al token ya no existe.'
      });
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' ||
        error.name === 'TokenExpiredError' ||
        error.name === 'NotBeforeError') {
      return res.status(401).json({
        message: 'El token es inválido o ha expirado.'
      });
    }

    console.error('Error al autenticar:', error.message);

    return res.status(500).json({
      message: 'Error interno al validar la autenticación.'
    });
  }
}

// Middleware para permitir el acceso según los roles.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Debes iniciar sesión.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'No tienes permisos para realizar esta acción.'
      });
    }

    return next();
  };
}

// Compatibilidad con las rutas que ya utilizan requireAdmin.
function requireAdmin(req, res, next) {
  return requireRole('admin')(req, res, next);
}

module.exports = {
  authenticateToken,
  requireRole,
  requireAdmin
};
