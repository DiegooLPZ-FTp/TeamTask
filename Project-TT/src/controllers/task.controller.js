
const taskModel = require('../models/task.model');
const historyModel = require('../models/history.model');
const {
  canTransition,
  parseId,
  validateCreateTask,
  validateStatusChange
} = require('../validators/task.validator');

const CLOSED_PROJECT_STATUSES = ['Completado', 'Cancelado'];

function serverError(res, context, error) {
  console.error(`Error al ${context}:`, error.message);

  return res.status(500).json({
    message: `No pudimos ${context} por un problema en el servidor. Inténtalo de nuevo en unos minutos.`
  });
}

// Middleware: carga el proyecto de la URL y calcula los permisos del
// usuario sobre él (req.project, req.access).
async function loadProjectAccess(req, res, next) {
  try {
    const projectId = parseId(req.params.projectId);

    if (!projectId) {
      return res.status(400).json({
        message: 'El identificador del proyecto no es válido.'
      });
    }

    const project = await taskModel.findProjectById(projectId);

    if (!project) {
      return res.status(404).json({
        message: 'El proyecto no existe.'
      });
    }

    const isManager =
      req.user.role === 'admin' || project.leader_id === req.user.id;
    const membership = isManager
      ? null
      : await taskModel.findMemberByUser(req.user.id, project.id);

    // Para quien no participa, el proyecto no existe (no revela su id).
    if (!isManager && !membership) {
      return res.status(404).json({
        message: 'El proyecto no existe.'
      });
    }

    req.project = project;
    req.access = { isManager, membership };

    return next();
  } catch (error) {
    return serverError(res, 'consultar el proyecto', error);
  }
}

function requireProjectManager(req, res, next) {
  if (!req.access.isManager) {
    return res.status(403).json({
      message: 'Sólo el líder del proyecto puede realizar esta acción.'
    });
  }

  return next();
}

// Middleware: carga la tarea de la URL validando que pertenezca al proyecto.
async function loadTask(req, res, next) {
  try {
    const taskId = parseId(req.params.taskId);

    if (!taskId) {
      return res.status(400).json({
        message: 'El identificador de la tarea no es válido.'
      });
    }

    const task = await taskModel.findByIdInProject(taskId, req.project.id);

    if (!task) {
      return res.status(404).json({
        message: 'La tarea no existe en este proyecto.'
      });
    }

    req.task = task;

    return next();
  } catch (error) {
    return serverError(res, 'consultar la tarea', error);
  }
}

async function createTask(req, res) {
  try {
    if (CLOSED_PROJECT_STATUSES.includes(req.project.status)) {
      return res.status(409).json({
        message: 'No se pueden crear tareas en un proyecto cerrado.'
      });
    }

    const { errors, value } = validateCreateTask(req.body, req.project);

    if (errors) {
      return res.status(400).json({
        message: 'Los datos de la tarea no son válidos.',
        errors
      });
    }

    const task = await taskModel.withTransaction(async (db) => {
      const created = await taskModel.createTask(
        {
          ...value,
          projectId: req.project.id,
          createdBy: req.user.id
        },
        db
      );

      await historyModel.register(
        {
          entityType: 'Task',
          entityId: created.id,
          userId: req.user.id,
          action: 'CREATE',
          details: {
            projectId: req.project.id,
            name: created.name,
            priority: created.priority,
            complexity: created.complexity,
            deadline: created.deadline
          }
        },
        db
      );

      return created;
    });

    return res.status(201).json({
      message: 'Tarea creada correctamente.',
      task
    });
  } catch (error) {
    return serverError(res, 'crear la tarea', error);
  }
}

async function listTasks(req, res) {
  try {
    const tasks = await taskModel.findByProject(req.project.id);

    return res.status(200).json({ tasks });
  } catch (error) {
    return serverError(res, 'consultar las tareas', error);
  }
}

// GET /api/tasks/mine: tareas asignadas al usuario autenticado
// (pantalla de inicio).
async function listMyTasks(req, res) {
  try {
    const tasks = await taskModel.findAssignedToUser(req.user.id);

    return res.status(200).json({ tasks });
  } catch (error) {
    return serverError(res, 'consultar tus tareas', error);
  }
}

function getTask(req, res) {
  return res.status(200).json({ task: req.task });
}

async function assignTask(req, res) {
  try {
    const memberId = parseId((req.body || {}).memberId);

    if (!memberId) {
      return res.status(400).json({
        message: 'El identificador del integrante no es válido.'
      });
    }

    const task = req.task;

    if (task.status === 'Completada') {
      return res.status(409).json({
        message: 'No se puede reasignar una tarea completada.'
      });
    }

    const member = await taskModel.findMemberInProject(
      memberId,
      req.project.id
    );

    if (!member) {
      return res.status(400).json({
        message: 'El integrante no pertenece a este proyecto.'
      });
    }

    if (task.assigned_to === member.id) {
      return res.status(200).json({
        message: 'La tarea ya estaba asignada a ese integrante.',
        task
      });
    }

    const updated = await taskModel.withTransaction(async (db) => {
      const changed = await taskModel.assignTask(
        {
          taskId: task.id,
          projectId: req.project.id,
          memberId: member.id,
          previousMemberId: task.assigned_to
        },
        db
      );

      if (!changed) {
        return null;
      }

      await historyModel.register(
        {
          entityType: 'Task',
          entityId: task.id,
          userId: req.user.id,
          action: 'ASSIGN',
          details: {
            from: task.assigned_to,
            to: member.id
          }
        },
        db
      );

      return taskModel.findByIdInProject(task.id, req.project.id, db);
    });

    if (!updated) {
      return res.status(409).json({
        message:
          'La tarea fue modificada por otra persona. Vuelve a cargarla e inténtalo de nuevo.'
      });
    }

    return res.status(200).json({
      message: 'Tarea asignada correctamente.',
      task: updated
    });
  } catch (error) {
    return serverError(res, 'asignar la tarea', error);
  }
}

async function updateTaskStatus(req, res) {
  try {
    const task = req.task;
    const { isManager, membership } = req.access;
    const isAssignee =
      membership !== null && task.assigned_to === membership.id;

    if (!isManager && !isAssignee) {
      return res.status(403).json({
        message:
          'Sólo el integrante asignado o el líder del proyecto pueden cambiar el estado.'
      });
    }

    const { errors, value } = validateStatusChange(req.body);

    if (errors) {
      return res.status(400).json({
        message: 'El cambio de estado no es válido.',
        errors
      });
    }

    if (!canTransition(task.status, value.status, isManager)) {
      return res.status(409).json({
        message: `No se permite cambiar el estado de "${task.status}" a "${value.status}".`
      });
    }

    const updated = await taskModel.withTransaction(async (db) => {
      const changed = await taskModel.updateStatus(
        {
          taskId: task.id,
          projectId: req.project.id,
          status: value.status,
          blockedReason: value.reason,
          previousStatus: task.status
        },
        db
      );

      if (!changed) {
        return null;
      }

      await historyModel.register(
        {
          entityType: 'Task',
          entityId: task.id,
          userId: req.user.id,
          action: 'UPDATE_STATUS',
          details: {
            from: task.status,
            to: value.status,
            ...(value.reason ? { reason: value.reason } : {})
          }
        },
        db
      );

      return taskModel.findByIdInProject(task.id, req.project.id, db);
    });

    if (!updated) {
      return res.status(409).json({
        message:
          'La tarea fue modificada por otra persona. Vuelve a cargarla e inténtalo de nuevo.'
      });
    }

    return res.status(200).json({
      message: 'Estado de la tarea actualizado correctamente.',
      task: updated
    });
  } catch (error) {
    return serverError(res, 'actualizar el estado de la tarea', error);
  }
}

module.exports = {
  loadProjectAccess,
  requireProjectManager,
  loadTask,
  createTask,
  listTasks,
  listMyTasks,
  getTask,
  assignTask,
  updateTaskStatus
};
