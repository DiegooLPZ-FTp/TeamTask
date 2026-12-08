// Pruebas unitarias de las validaciones de entrada del servidor
// (proyectos, integrantes y tareas): casos válidos, límites e inválidos.

const {
  canTransition,
  parseId,
  isValidDate,
  validateCreateTask,
  validateStatusChange
} = require('../src/validators/task.validator');
const {
  validateCreateProject,
  validateUpdateProject,
  validateAddMember
} = require('../src/validators/project.validator');
const { dateFromToday } = require('./helpers/testDb');

describe('parseId e isValidDate', () => {
  test.each([
    ['1', 1],
    [42, 42],
    ['4294967295', 4294967295],
    ['4294967296', null],
    ['0', null],
    ['-1', null],
    ['1 OR 1=1', null],
    ['01', null],
    [undefined, null]
  ])('parseId(%p) = %p', (input, expected) => {
    expect(parseId(input)).toBe(expected);
  });

  test.each([
    ['2030-01-31', true],
    ['2028-02-29', true],
    ['2026-02-30', false],
    ['2030-13-01', false],
    ['30-01-2030', false],
    [20300101, false]
  ])('isValidDate(%p) = %p', (input, expected) => {
    expect(isValidDate(input)).toBe(expected);
  });
});

describe('canTransition', () => {
  test('rechaza estados desconocidos y transiciones no permitidas', () => {
    expect(canTransition('Inventado', 'Pendiente', true)).toBe(false);
    expect(canTransition('Pendiente', 'Completada', true)).toBe(false);
  });

  test('reabrir una tarea completada es sólo para quien administra', () => {
    expect(canTransition('Completada', 'En progreso', false)).toBe(false);
    expect(canTransition('Completada', 'En progreso', true)).toBe(true);
    expect(canTransition('Pendiente', 'En progreso', false)).toBe(true);
  });
});

describe('validateCreateTask', () => {
  const project = { start_date: dateFromToday(-10), end_date: dateFromToday(30) };
  const valid = {
    name: '  Tarea  ',
    description: ' Desc ',
    complexity: 3,
    deadline: dateFromToday(5)
  };

  test('acepta una tarea válida y usa prioridad Media por defecto', () => {
    expect(validateCreateTask(valid, project).value).toEqual({
      name: 'Tarea',
      description: 'Desc',
      priority: 'Media',
      complexity: 3,
      deadline: valid.deadline
    });
  });

  test('sin cuerpo devuelve todos los errores obligatorios', () => {
    const { errors } = validateCreateTask(undefined, project);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });

  test('rechaza textos demasiado largos', () => {
    const { errors } = validateCreateTask(
      { ...valid, name: 'a'.repeat(151), description: 'b'.repeat(5001) },
      project
    );

    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('nombre'),
        expect.stringContaining('descripción')
      ])
    );
  });

  test('rechaza prioridad, complejidad y fechas inválidas', () => {
    expect(validateCreateTask({ ...valid, priority: 'Urgente' }, project).errors).toHaveLength(1);
    expect(validateCreateTask({ ...valid, complexity: '3' }, project).errors).toHaveLength(1);
    expect(validateCreateTask({ ...valid, complexity: 11 }, project).errors).toHaveLength(1);
    expect(validateCreateTask({ ...valid, deadline: 'mañana' }, project).errors).toHaveLength(1);
    expect(validateCreateTask({ ...valid, deadline: dateFromToday(-1) }, project).errors[0])
      .toContain('pasado');
    expect(validateCreateTask({ ...valid, deadline: dateFromToday(60) }, project).errors[0])
      .toContain('periodo');
  });

  test('sin fechas de proyecto no se limita el periodo', () => {
    expect(
      validateCreateTask({ ...valid, deadline: dateFromToday(400) }, {}).value
    ).toBeDefined();
  });
});

describe('validateStatusChange', () => {
  test('estado inválido o sin cuerpo', () => {
    expect(validateStatusChange(undefined).errors).toHaveLength(1);
    expect(validateStatusChange({ status: 'Hecha' }).errors).toHaveLength(1);
  });

  test('bloquear exige una causa de longitud razonable', () => {
    expect(validateStatusChange({ status: 'Bloqueada' }).errors).toHaveLength(1);
    expect(
      validateStatusChange({ status: 'Bloqueada', reason: 'x'.repeat(501) }).errors[0]
    ).toContain('500');
    expect(
      validateStatusChange({ status: 'Bloqueada', reason: ' Falta acceso ' }).value
    ).toEqual({ status: 'Bloqueada', reason: 'Falta acceso' });
  });

  test('la causa se descarta si el estado no es Bloqueada', () => {
    expect(
      validateStatusChange({ status: 'Completada', reason: 'algo' }).value
    ).toEqual({ status: 'Completada', reason: null });
  });
});

describe('validateCreateProject', () => {
  const valid = { name: ' Proyecto ', start_date: '2030-01-01', end_date: '2030-02-01' };

  test('acepta un proyecto válido sin descripción', () => {
    expect(validateCreateProject(valid).value).toEqual({
      name: 'Proyecto',
      description: null,
      startDate: '2030-01-01',
      endDate: '2030-02-01'
    });
  });

  test('sin cuerpo devuelve errores de nombre y fechas', () => {
    expect(validateCreateProject(undefined).errors).toHaveLength(3);
  });

  test('rechaza nombre o descripción demasiado largos o de otro tipo', () => {
    expect(validateCreateProject({ ...valid, name: 'a'.repeat(121) }).errors).toHaveLength(1);
    expect(validateCreateProject({ ...valid, description: 5 }).errors[0]).toContain('texto');
    expect(
      validateCreateProject({ ...valid, description: 'd'.repeat(5001) }).errors
    ).toHaveLength(1);
  });

  test('una descripción vacía se guarda como null', () => {
    expect(validateCreateProject({ ...valid, description: '   ' }).value.description).toBeNull();
  });

  test('la fecha de fin no puede ser anterior al inicio', () => {
    expect(
      validateCreateProject({ ...valid, end_date: '2029-12-31' }).errors[0]
    ).toContain('anterior');
  });
});

describe('validateUpdateProject', () => {
  const current = { start_date: '2030-01-01', end_date: '2030-02-01' };

  test('sin campos devuelve un error', () => {
    expect(validateUpdateProject(undefined, current).errors[0]).toContain('ningún campo');
  });

  test('valida nombre, descripción y estado', () => {
    expect(validateUpdateProject({ name: '' }, current).errors).toHaveLength(1);
    expect(validateUpdateProject({ status: 'Archivado' }, current).errors).toHaveLength(1);
    expect(
      validateUpdateProject({ name: 'N', description: 'D', status: 'En pausa' }, current).value
    ).toEqual({ name: 'N', description: 'D', status: 'En pausa' });
  });

  test('completa la fecha que falta con la actual', () => {
    expect(validateUpdateProject({ end_date: '2030-03-01' }, current).value).toEqual({
      startDate: '2030-01-01',
      endDate: '2030-03-01'
    });
    expect(validateUpdateProject({ start_date: '2030-03-01' }, current).errors).toHaveLength(1);
  });
});

describe('validateAddMember', () => {
  test('por user_id o por correo', () => {
    expect(validateAddMember({ user_id: '5' }).value).toEqual({
      userId: 5, email: null, availability: 100
    });
    expect(validateAddMember({ email: ' A@B.MX ', availability: '50' }).value).toEqual({
      userId: null, email: 'a@b.mx', availability: 50
    });
  });

  test('rechaza identificadores y correos inválidos o ausentes', () => {
    expect(validateAddMember({ user_id: 'abc' }).errors).toHaveLength(1);
    expect(validateAddMember({ email: 'no-es-correo' }).errors).toHaveLength(1);
    expect(validateAddMember({ email: `${'a'.repeat(150)}@b.mx` }).errors).toHaveLength(1);
    expect(validateAddMember(undefined).errors).toHaveLength(1);
  });

  test.each([true, 'abc', -1, 101])('rechaza disponibilidad %p', (availability) => {
    expect(validateAddMember({ user_id: 1, availability }).errors).toHaveLength(1);
  });
});
