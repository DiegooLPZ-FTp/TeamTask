
const projectModel = require('../models/project.model');
const memberModel = require('../models/member.model');
const userModel = require('../models/user.model');
const historyModel = require('../models/history.model');
const { parseId } = require('../validators/task.validator');
const {
  validateCreateProject,
  validateUpdateProject,
  validateAddMember
} = require('../validators/project.validator');

const CLOSED_PROJECT_STATUSES = ['Completado', 'Cancelado'];

function serverError(res, context, error) {
  console.error(`Error al ${context}:`, error.message);

  return res.status(500).json({
    message: `No pudimos ${context} por un problema en el servidor. Inténtalo de nuevo en unos minutos.`
  });
}

// POST /api/projects (CU-02): el creador queda como líder y como
// primer integrante del proyecto.
async function createProject(req, res) {
  try {
    const { errors, value } = validateCreateProject(req.body);

    if (errors) {
      return res.status(400).json({
        message: 'Los datos del proyecto no son válidos.',
        errors
      });
    }

    const project = await projectModel.withTransaction(async (db) => {
      const created = await projectModel.create(
        { ...value, leaderId: req.user.id },
        db
      );

      await memberModel.add(
        { userId: req.user.id, projectId: created.id, availability: 100 },
        db
      );

      await historyModel.register(
        {
          entityType: 'Project',
          entityId: created.id,
          userId: req.user.id,
          action: 'CREATE',
          details: {
            name: created.name,
            start_date: created.start_date,
            end_date: created.end_date
          }
        },
        db
      );

      return created;
    });

    return res.status(201).json({
      message: 'Proyecto creado correctamente.',
      project
    });
  } catch (error) {
    return serverError(res, 'crear el proyecto', error);
  }
}

// GET /api/projects: proyectos en los que participa el usuario.
async function listProjects(req, res) {
  try {
    const projects = await projectModel.findVisibleForUser(req.user);

    return res.status(200).json({ projects });
  } catch (error) {
    return serverError(res, 'consultar los proyectos', error);
  }
}

// GET /api/projects/:id: sólo líder, integrantes o administrador.
async function getProject(req, res) {
  try {
    const projectId = parseId(req.params.id);

    if (!projectId) {
      return res.status(400).json({ message: 'ID de proyecto inválido.' });
    }

    const project = await projectModel.findById(projectId);

    if (!project) {
      return res.status(404).json({ message: 'El proyecto no existe.' });
    }

    const isLeader = Number(project.leader_id) === Number(req.user.id);
    const membership = await memberModel.findByUserAndProject(
      req.user.id,
      project.id
    );

    if (req.user.role !== 'admin' && !isLeader && !membership) {
      return res.status(403).json({
        message: 'No participas en este proyecto.'
      });
    }

    const members = await memberModel.findByProject(project.id);

    return res.status(200).json({
      project,
      members,
      permissions: {
        canManage: isLeader || req.user.role === 'admin',
        memberId: membership ? membership.id : null
      }
    });
  } catch (error) {
    return serverError(res, 'consultar el proyecto', error);
  }
}

// PUT /api/projects/:id (RF-26): req.project lo carga el middleware
// isAuthorizedProjectLeader.
async function updateProject(req, res) {
  try {
    const { errors, value } = validateUpdateProject(req.body, req.project);

    if (errors) {
      return res.status(400).json({
        message: 'Los datos del proyecto no son válidos.',
        errors
      });
    }

    if (value.startDate !== undefined) {
      const outside = await projectModel.countTasksOutsideRange(
        req.project.id,
        value.startDate,
        value.endDate
      );

      if (outside > 0) {
        return res.status(409).json({
          message: `Hay ${outside} tarea(s) con fecha límite fuera del nuevo periodo del proyecto.`
        });
      }
    }

    const project = await projectModel.withTransaction(async (db) => {
      const updated = await projectModel.update(req.project.id, value, db);

      await historyModel.register(
        {
          entityType: 'Project',
          entityId: req.project.id,
          userId: req.user.id,
          action: 'UPDATE',
          details: { changes: value }
        },
        db
      );

      return updated;
    });

    return res.status(200).json({
      message: 'Proyecto actualizado correctamente.',
      project
    });
  } catch (error) {
    return serverError(res, 'actualizar el proyecto', error);
  }
}

// POST /api/projects/:id/members (RF-27).
async function addMember(req, res) {
  try {
    if (CLOSED_PROJECT_STATUSES.includes(req.project.status)) {
      return res.status(409).json({
        message: 'No se pueden agregar integrantes a un proyecto cerrado.'
      });
    }

    const { errors, value } = validateAddMember(req.body);

    if (errors) {
      return res.status(400).json({
        message: 'Los datos del integrante no son válidos.',
        errors
      });
    }

    const user = value.userId
      ? await userModel.findById(value.userId)
      : await userModel.findByEmail(value.email);

    if (!user) {
      return res.status(404).json({ message: 'El usuario no existe.' });
    }

    const existing = await memberModel.findByUserAndProject(
      user.id,
      req.project.id
    );

    if (existing) {
      return res.status(409).json({
        message: 'El usuario ya es integrante del proyecto.'
      });
    }

    const member = await projectModel.withTransaction(async (db) => {
      const added = await memberModel.add(
        {
          userId: user.id,
          projectId: req.project.id,
          availability: value.availability
        },
        db
      );

      await historyModel.register(
        {
          entityType: 'Project',
          entityId: req.project.id,
          userId: req.user.id,
          action: 'ADD_MEMBER',
          details: { memberId: added.id, userId: user.id }
        },
        db
      );

      return added;
    });

    return res.status(201).json({
      message: 'Integrante agregado correctamente.',
      member
    });
  } catch (error) {
    // La restricción UNIQUE protege ante altas simultáneas.
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'El usuario ya es integrante del proyecto.'
      });
    }

    return serverError(res, 'agregar el integrante', error);
  }
}

module.exports = {
  createProject,
  listProjects,
  getProject,
  updateProject,
  addMember
};
