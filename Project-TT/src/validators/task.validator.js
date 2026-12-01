
const TASK_STATUSES = ['Pendiente', 'En progreso', 'Bloqueada', 'Completada'];
const TASK_PRIORITIES = ['Baja', 'Media', 'Alta', 'Crítica'];
const MIN_COMPLEXITY = 1;
const MAX_COMPLEXITY = 10;
const MAX_NAME_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_REASON_LENGTH = 500;

// Transiciones permitidas desde cada estado. Reabrir una tarea
// completada sólo lo puede hacer quien administra el proyecto.
const TRANSITIONS = {
  Pendiente: ['En progreso', 'Bloqueada'],
  'En progreso': ['Pendiente', 'Bloqueada', 'Completada'],
  Bloqueada: ['Pendiente', 'En progreso'],
  Completada: ['En progreso']
};

const MANAGER_ONLY_TRANSITIONS = [['Completada', 'En progreso']];

function canTransition(from, to, isManager) {
  if (!TRANSITIONS[from] || !TRANSITIONS[from].includes(to)) {
    return false;
  }

  const managerOnly = MANAGER_ONLY_TRANSITIONS.some(
    ([source, target]) => source === from && target === to
  );

  return !managerOnly || isManager;
}

function parseId(value) {
  const text = String(value);

  if (!/^[1-9]\d{0,9}$/.test(text)) {
    return null;
  }

  const id = Number(text);
  return id <= 4294967295 ? id : null;
}

// Acepta sólo AAAA-MM-DD y comprueba que la fecha exista (no 2026-02-30).
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function todayLocal() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${now.getFullYear()}-${month}-${day}`;
}

// Valida el cuerpo para crear una tarea. Devuelve { errors } o { value }.
function validateCreateTask(body, project) {
  const { name, description, priority, complexity, deadline } = body || {};
  const errors = [];

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanDescription =
    typeof description === 'string' ? description.trim() : '';
  const cleanPriority = priority === undefined ? 'Media' : priority;

  if (!cleanName) {
    errors.push('El nombre de la tarea es obligatorio.');
  } else if (cleanName.length > MAX_NAME_LENGTH) {
    errors.push(
      `El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`
    );
  }

  if (!cleanDescription) {
    errors.push('La descripción de la tarea es obligatoria.');
  } else if (cleanDescription.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(
      `La descripción no puede superar los ${MAX_DESCRIPTION_LENGTH} caracteres.`
    );
  }

  if (!TASK_PRIORITIES.includes(cleanPriority)) {
    errors.push(
      `La prioridad debe ser una de: ${TASK_PRIORITIES.join(', ')}.`
    );
  }

  if (
    !Number.isInteger(complexity) ||
    complexity < MIN_COMPLEXITY ||
    complexity > MAX_COMPLEXITY
  ) {
    errors.push(
      `La complejidad debe ser un número entero entre ${MIN_COMPLEXITY} y ${MAX_COMPLEXITY}.`
    );
  }

  if (!isValidDate(deadline)) {
    errors.push('La fecha límite debe tener el formato AAAA-MM-DD.');
  } else if (deadline < todayLocal()) {
    errors.push('La fecha límite no puede estar en el pasado.');
  } else if (
    (project.start_date && deadline < project.start_date) ||
    (project.end_date && deadline > project.end_date)
  ) {
    errors.push(
      `La fecha límite debe estar dentro del periodo del proyecto (${project.start_date} a ${project.end_date}).`
    );
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    value: {
      name: cleanName,
      description: cleanDescription,
      priority: cleanPriority,
      complexity,
      deadline
    }
  };
}

function validateStatusChange(body) {
  const { status, reason } = body || {};

  if (!TASK_STATUSES.includes(status)) {
    return {
      errors: [`El estado debe ser uno de: ${TASK_STATUSES.join(', ')}.`]
    };
  }

  const cleanReason = typeof reason === 'string' ? reason.trim() : '';

  if (status === 'Bloqueada' && !cleanReason) {
    return {
      errors: ['Debes explicar la causa al marcar la tarea como bloqueada.']
    };
  }

  if (cleanReason.length > MAX_REASON_LENGTH) {
    return {
      errors: [
        `La causa no puede superar los ${MAX_REASON_LENGTH} caracteres.`
      ]
    };
  }

  return {
    value: {
      status,
      reason: status === 'Bloqueada' ? cleanReason : null
    }
  };
}

module.exports = {
  TASK_STATUSES,
  TASK_PRIORITIES,
  canTransition,
  parseId,
  isValidDate,
  validateCreateTask,
  validateStatusChange
};
