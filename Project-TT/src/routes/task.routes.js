
const express = require('express');
const taskController = require('../controllers/task.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

// Montado en /api/projects/:projectId/tasks: toda tarea se consulta
// dentro de su proyecto.
const router = express.Router({ mergeParams: true });

router.use(authenticateToken, taskController.loadProjectAccess);

router.get('/', taskController.listTasks);

router.post(
  '/',
  taskController.requireProjectManager,
  taskController.createTask
);

router.get(
  '/:taskId',
  taskController.loadTask,
  taskController.getTask
);

router.patch(
  '/:taskId/assign',
  taskController.requireProjectManager,
  taskController.loadTask,
  taskController.assignTask
);

router.patch(
  '/:taskId/status',
  taskController.loadTask,
  taskController.updateTaskStatus
);

module.exports = router;
