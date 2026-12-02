const Project = require('../models/project.model');
const { parseId } = require('../validators/task.validator');

/**
 * Valida que el usuario autenticado tenga rol de 'leader' o 'admin' para crear proyectos (CU-02)
 */
const canCreateProject = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'No autenticado.' });
  }

  if (req.user.role !== 'leader' && req.user.role !== 'admin') {
    return res.status(403).json({
      message: 'Permisos insuficientes: solo un líder de equipo o administrador puede crear proyectos.'
    });
  }

  next();
};

/**
 * Valida que el proyecto exista y que el usuario autenticado sea exactamente su leader_id
 * (RF-26 / RF-27: solamente el líder autorizado puede administrar su proyecto)
 */
const isAuthorizedProjectLeader = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'No autenticado.' });
    }

    const projectId = parseId(req.params.projectId || req.params.id);
    if (!projectId) {
      return res.status(400).json({ message: 'ID de proyecto inválido.' });
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'El proyecto no existe.' });
    }

    // Validación estricta: compara el leader_id guardado en MySQL con el id del usuario autenticado
    // El administrador también puede gestionar (igual que en el módulo de tareas).
    if (
      req.user.role !== 'admin' &&
      Number(project.leader_id) !== Number(req.user.id)
    ) {
      return res.status(403).json({
        message: 'Acceso denegado: solamente el líder autorizado puede administrar este proyecto.'
      });
    }

    // Guarda el proyecto en req para reutilizarlo en el controlador sin hacer doble consulta
    req.project = project;
    next();
  } catch (error) {
    // No se envía error.message al cliente para no exponer detalles internos.
    console.error('Error al validar permisos del proyecto:', error.message);
    return res.status(500).json({
      message: 'Error al validar permisos del proyecto.'
    });
  }
};

module.exports = {
  canCreateProject,
  isAuthorizedProjectLeader
};
