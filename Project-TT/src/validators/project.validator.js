
const { isValidDate, parseId } = require('./task.validator');

const PROJECT_STATUSES = ['Activo', 'En pausa', 'Completado', 'Cancelado'];
const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 5000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateName(name, errors) {
  const clean = typeof name === 'string' ? name.trim() : '';

  if (!clean) {
    errors.push('El nombre del proyecto es obligatorio.');
  } else if (clean.length > MAX_NAME_LENGTH) {
    errors.push(
      `El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`
    );
  }

  return clean;
}

function validateDescription(description, errors) {
  if (description === undefined || description === null) {
    return null;
  }

  if (typeof description !== 'string') {
    errors.push('La descripción debe ser texto.');
    return null;
  }

  const clean = description.trim();

  if (clean.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(
      `La descripción no puede superar los ${MAX_DESCRIPTION_LENGTH} caracteres.`
    );
  }

  return clean || null;
}

function validateDates(startDate, endDate, errors) {
  const startOk = isValidDate(startDate);
  const endOk = isValidDate(endDate);

  if (!startOk) {
    errors.push('La fecha de inicio debe tener el formato AAAA-MM-DD.');
  }

  if (!endOk) {
    errors.push('La fecha de fin debe tener el formato AAAA-MM-DD.');
  }

  if (startOk && endOk && endDate < startDate) {
    errors.push('La fecha de fin no puede ser anterior a la fecha de inicio.');
  }
}

// Valida el cuerpo para crear un proyecto. Devuelve { errors } o { value }.
function validateCreateProject(body) {
  const { name, description, start_date, end_date } = body || {};
  const errors = [];

  const cleanName = validateName(name, errors);
  const cleanDescription = validateDescription(description, errors);
  validateDates(start_date, end_date, errors);

  if (errors.length > 0) {
    return { errors };
  }

  return {
    value: {
      name: cleanName,
      description: cleanDescription,
      startDate: start_date,
      endDate: end_date
    }
  };
}

// Actualización parcial: sólo se validan los campos enviados.
function validateUpdateProject(body, current) {
  const input = body || {};
  const errors = [];
  const value = {};

  if (input.name !== undefined) {
    value.name = validateName(input.name, errors);
  }

  if (input.description !== undefined) {
    value.description = validateDescription(input.description, errors);
  }

  if (input.status !== undefined) {
    if (PROJECT_STATUSES.includes(input.status)) {
      value.status = input.status;
    } else {
      errors.push(
        `El estado debe ser uno de: ${PROJECT_STATUSES.join(', ')}.`
      );
    }
  }

  if (input.start_date !== undefined || input.end_date !== undefined) {
    const startDate = input.start_date ?? current.start_date;
    const endDate = input.end_date ?? current.end_date;

    validateDates(startDate, endDate, errors);
    value.startDate = startDate;
    value.endDate = endDate;
  }

  if (errors.length === 0 && Object.keys(value).length === 0) {
    errors.push('No se recibió ningún campo para actualizar.');
  }

  return errors.length > 0 ? { errors } : { value };
}

// Valida el cuerpo para agregar un integrante: el usuario se identifica
// por user_id o por email.
function validateAddMember(body) {
  const { user_id, email, availability } = body || {};
  const errors = [];
  let userId = null;
  let cleanEmail = null;

  if (user_id !== undefined && user_id !== null && user_id !== '') {
    userId = parseId(user_id);

    if (!userId) {
      errors.push('El identificador del usuario no es válido.');
    }
  } else if (typeof email === 'string' && email.trim()) {
    cleanEmail = email.trim().toLowerCase();

    if (cleanEmail.length > 150 || !EMAIL_PATTERN.test(cleanEmail)) {
      errors.push('El correo electrónico no es válido.');
    }
  } else {
    errors.push('Indica el usuario a agregar (user_id o email).');
  }

  let cleanAvailability = 100;

  if (availability !== undefined && availability !== null && availability !== '') {
    const number = Number(availability);

    if (
      typeof availability === 'boolean' ||
      !Number.isFinite(number) ||
      number < 0 ||
      number > 100
    ) {
      errors.push('La disponibilidad debe ser un número entre 0 y 100.');
    } else {
      cleanAvailability = number;
    }
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    value: {
      userId,
      email: cleanEmail,
      availability: cleanAvailability
    }
  };
}

module.exports = {
  PROJECT_STATUSES,
  validateCreateProject,
  validateUpdateProject,
  validateAddMember
};
