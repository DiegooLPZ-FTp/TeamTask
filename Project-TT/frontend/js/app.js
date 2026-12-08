(function () {
  'use strict';

  const SESSION_KEY = 'teamtask.session';
  const LOGIN_PAGE = '/login.html';
  const TASK_STATUSES = ['Pendiente', 'En progreso', 'Bloqueada', 'Completada'];

  // ---- Sesión -------------------------------------------------------------

  function readSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return saved && saved.token && saved.expiresAt > Date.now() ? saved : null;
    } catch (err) {
      return null;
    }
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    window.location.replace(LOGIN_PAGE);
  }

  const session = readSession();

  if (!session) {
    logout();
    return;
  }

  // ---- Utilidades ---------------------------------------------------------

  const $ = (id) => document.getElementById(id);

  // Crea elementos con textContent (nunca innerHTML con datos del usuario).
  function el(tag, props, children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else node.setAttribute(key, value);
    });
    (children || []).forEach((child) => node.appendChild(child));
    return node;
  }

  let toastTimer;
  function notify(message, isError) {
    const box = $('globalMessage');
    box.textContent = message;
    box.classList.toggle('toast--error', Boolean(isError));
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
  }

  function errorText(data, fallback) {
    if (data && Array.isArray(data.errors) && data.errors.length) {
      return data.errors.join(' ');
    }
    return (data && data.message) || fallback;
  }

  // Cliente de la API: agrega el token y cierra la sesión si expira.
  async function api(path, options) {
    const opts = options || {};
    const response = await fetch(path, {
      method: opts.method || 'GET',
      headers: Object.assign(
        { Accept: 'application/json', Authorization: 'Bearer ' + session.token },
        opts.body ? { 'Content-Type': 'application/json' } : {}
      ),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });

    let data = {};
    try { data = await response.json(); } catch (err) { data = {}; }

    if (response.status === 401) {
      logout();
      throw new Error('Sesión expirada');
    }

    if (!response.ok) {
      const error = new Error(errorText(data, 'Ocurrió un error.'));
      error.status = response.status;
      throw error;
    }

    return data;
  }

  function formToObject(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function todayISO(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  }

  // ---- Estado -------------------------------------------------------------

  const user = session.user;
  const canCreateProjects = user.role === 'leader' || user.role === 'admin';
  let current = null; // { project, members, permissions }

  $('currentUser').textContent = user.name;
  $('currentRole').textContent = { admin: 'Administrador', leader: 'Líder', member: 'Integrante' }[user.role] || user.role;
  $('logoutBtn').addEventListener('click', logout);
  $('newProjectPanel').hidden = !canCreateProjects;
  $('registerPanel').hidden = user.role !== 'admin';
  $('projectStart').value = todayISO(0);
  $('projectEnd').value = todayISO(30);
  $('welcomeTitle').textContent = 'Hola, ' + user.name.split(' ')[0];
  $('homeBtn').addEventListener('click', () => {
    showHome().catch((err) => notify(err.message, true));
  });

  // ---- Inicio -------------------------------------------------------------

  // Pantalla de inicio: resumen y tareas asignadas al usuario.
  async function showHome() {
    current = null;
    $('projectDetail').hidden = true;
    $('homeView').hidden = false;
    document.querySelectorAll('.project-item').forEach((item) => {
      item.classList.remove('is-active');
    });

    const { tasks } = await api('/api/tasks/mine');
    const done = tasks.filter((t) => t.status === 'Completada').length;

    $('statAssigned').textContent = String(tasks.length);
    $('statOpen').textContent = String(tasks.length - done);
    $('statDone').textContent = String(done);

    const list = $('myTasks');
    list.replaceChildren();
    $('emptyMyTasks').hidden = tasks.length > 0;

    tasks.forEach((task) => {
      const item = el('button', {
        type: 'button',
        class: 'my-task' + (task.status === 'Completada' ? ' is-done' : ''),
        dataset: { taskId: String(task.id) }
      }, [
        el('span', { class: 'my-task-main' }, [
          el('strong', { text: task.name }),
          el('span', { class: 'muted small', text: task.project_name + ' · vence ' + task.deadline })
        ]),
        el('span', { class: 'my-task-tags' }, [
          el('span', { class: 'badge priority-' + task.priority.toLowerCase(), text: task.priority }),
          el('span', { class: 'badge', text: task.status })
        ])
      ]);
      item.addEventListener('click', () => {
        openProject(task.project_id).catch((err) => notify(err.message, true));
      });
      list.appendChild(el('li', {}, [item]));
    });
  }

  // ---- Proyectos ----------------------------------------------------------

  async function loadProjects(selectId) {
    const { projects } = await api('/api/projects');
    const list = $('projectList');
    list.replaceChildren();
    $('emptyProjects').hidden = projects.length > 0;
    $('statProjects').textContent = String(projects.length);

    projects.forEach((project) => {
      const button = el('button', {
        type: 'button',
        class: 'project-item',
        dataset: { projectId: String(project.id) }
      }, [
        el('strong', { text: project.name }),
        el('span', { class: 'muted', text: project.status })
      ]);
      button.addEventListener('click', () => {
        openProject(project.id).catch((err) => notify(err.message, true));
      });
      list.appendChild(el('li', {}, [button]));
    });

    if (selectId) await openProject(selectId);
  }

  async function openProject(projectId) {
    const [detail, tasksResponse, historyResponse] = await Promise.all([
      api('/api/projects/' + projectId),
      api('/api/projects/' + projectId + '/tasks'),
      api('/api/projects/' + projectId + '/history')
    ]);
    current = detail;

    document.querySelectorAll('.project-item').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.projectId === String(projectId));
    });

    const { project, members, permissions } = detail;
    $('homeView').hidden = true;
    $('projectDetail').hidden = false;
    $('detailName').textContent = project.name;
    $('detailDescription').textContent = project.description || '';
    $('detailStatus').textContent = project.status;
    $('detailDates').textContent = 'Del ' + project.start_date + ' al ' + project.end_date;
    $('memberForm').hidden = !permissions.canManage;
    $('newTaskPanel').hidden = !permissions.canManage;
    $('taskDeadline').min = project.start_date;
    $('taskDeadline').max = project.end_date;

    const memberList = $('memberList');
    memberList.replaceChildren();
    members.forEach((member) => {
      memberList.appendChild(el('li', {}, [
        el('span', { text: member.name }),
        el('span', { class: 'muted', text: member.email + ' · ' + member.availability + '%' })
      ]));
    });

    renderTasks(tasksResponse.tasks);
    renderHistory(historyResponse.history);
  }

  // Texto legible para cada acción registrada en la bitácora.
  function describeChange(entry) {
    const details = entry.details || {};
    const task = entry.task_name ? '"' + entry.task_name + '"' : 'una tarea';

    switch (entry.action) {
      case 'CREATE':
        return entry.entity_type === 'Task'
          ? 'creó la tarea ' + task
          : 'creó el proyecto';
      case 'UPDATE':
        return 'actualizó los datos del proyecto';
      case 'ADD_MEMBER':
        return 'agregó un integrante al proyecto';
      case 'ASSIGN':
        return 'asignó la tarea ' + task + ' a ' + memberName(details.to);
      case 'UPDATE_STATUS':
        return 'cambió ' + task + ' de "' + details.from + '" a "' + details.to + '"' +
          (details.reason ? ' (' + details.reason + ')' : '');
      default:
        return entry.action;
    }
  }

  function renderHistory(history) {
    const list = $('historyList');
    list.replaceChildren();
    $('emptyHistory').hidden = history.length > 0;

    history.forEach((entry) => {
      const when = new Date(entry.change_date).toLocaleString('es-MX');
      list.appendChild(el('li', { dataset: { action: entry.action } }, [
        el('span', {}, [
          el('strong', { text: entry.user_name }),
          document.createTextNode(' ' + describeChange(entry))
        ]),
        el('span', { class: 'muted small', text: when })
      ]));
    });
  }

  function memberName(memberId) {
    const member = current.members.find((m) => m.id === memberId);
    return member ? member.name : 'Sin asignar';
  }

  function renderTasks(tasks) {
    const rows = $('taskRows');
    rows.replaceChildren();
    $('emptyTasks').hidden = tasks.length > 0;

    const { canManage, memberId } = current.permissions;

    tasks.forEach((task) => {
      // Responsable: el líder puede asignar; los demás sólo lo ven.
      let assigneeCell;
      if (canManage && task.status !== 'Completada') {
        const select = el('select', { 'aria-label': 'Responsable de ' + task.name, class: 'assign-select' });
        select.appendChild(el('option', { value: '', text: 'Sin asignar' }));
        current.members.forEach((m) => {
          const option = el('option', { value: String(m.id), text: m.name });
          if (m.id === task.assigned_to) option.selected = true;
          select.appendChild(option);
        });
        select.addEventListener('change', () => assignTask(task, select));
        assigneeCell = el('td', {}, [select]);
      } else {
        assigneeCell = el('td', { text: memberName(task.assigned_to) });
      }

      // Estado: lo cambian el líder o el integrante asignado.
      let statusCell;
      if (canManage || (memberId !== null && task.assigned_to === memberId)) {
        const select = el('select', { 'aria-label': 'Estado de ' + task.name, class: 'status-select' });
        TASK_STATUSES.forEach((status) => {
          const option = el('option', { value: status, text: status });
          if (status === task.status) option.selected = true;
          select.appendChild(option);
        });
        select.addEventListener('change', () => changeStatus(task, select));
        statusCell = el('td', {}, [select]);
      } else {
        statusCell = el('td', {}, [el('span', { class: 'badge', text: task.status })]);
      }

      const nameCell = el('td', {}, [
        el('strong', { text: task.name }),
        el('div', { class: 'muted small', text: task.description })
      ]);
      if (task.status === 'Bloqueada' && task.blocked_reason) {
        nameCell.appendChild(el('div', { class: 'blocked small', text: 'Bloqueada: ' + task.blocked_reason }));
      }

      rows.appendChild(el('tr', { dataset: { taskId: String(task.id) } }, [
        nameCell,
        el('td', {}, [el('span', { class: 'badge priority-' + task.priority.toLowerCase(), text: task.priority })]),
        el('td', { text: String(task.complexity) }),
        el('td', { text: task.deadline }),
        assigneeCell,
        statusCell
      ]));
    });
  }

  async function refresh() {
    if (!current) return;
    try {
      await openProject(current.project.id);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function assignTask(task, select) {
    if (!select.value) {
      select.value = task.assigned_to ? String(task.assigned_to) : '';
      return;
    }
    try {
      await api('/api/projects/' + current.project.id + '/tasks/' + task.id + '/assign', {
        method: 'PATCH',
        body: { memberId: Number(select.value) }
      });
      notify('Tarea asignada correctamente.');
    } catch (err) {
      notify(err.message, true);
    }
    await refresh();
  }

  async function changeStatus(task, select) {
    const body = { status: select.value };
    if (select.value === 'Bloqueada') {
      const reason = window.prompt('¿Por qué está bloqueada la tarea?');
      if (!reason) { select.value = task.status; return; }
      body.reason = reason;
    }
    try {
      await api('/api/projects/' + current.project.id + '/tasks/' + task.id + '/status', {
        method: 'PATCH',
        body: body
      });
      notify('Estado actualizado.');
    } catch (err) {
      notify(err.message, true);
    }
    await refresh();
  }

  // ---- Formularios --------------------------------------------------------

  function handleSubmit(form, action) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        await action(formToObject(form));
      } catch (err) {
        notify(err.message, true);
      } finally {
        button.disabled = false;
      }
    });
  }

  handleSubmit($('projectForm'), async (data) => {
    const { project } = await api('/api/projects', { method: 'POST', body: data });
    $('projectForm').reset();
    $('projectStart').value = todayISO(0);
    $('projectEnd').value = todayISO(30);
    notify('Proyecto creado correctamente.');
    await loadProjects(project.id);
  });

  handleSubmit($('memberForm'), async (data) => {
    await api('/api/projects/' + current.project.id + '/members', {
      method: 'POST',
      body: { email: data.email, availability: Number(data.availability) }
    });
    $('memberForm').reset();
    notify('Integrante agregado correctamente.');
    await refresh();
  });

  handleSubmit($('taskForm'), async (data) => {
    await api('/api/projects/' + current.project.id + '/tasks', {
      method: 'POST',
      body: {
        name: data.name,
        description: data.description,
        priority: data.priority,
        complexity: Number(data.complexity),
        deadline: data.deadline
      }
    });
    $('taskForm').reset();
    notify('Tarea creada correctamente.');
    await refresh();
  });

  handleSubmit($('registerForm'), async (data) => {
    await api('/api/users/register', { method: 'POST', body: data });
    $('registerForm').reset();
    notify('Usuario registrado correctamente.');
  });

  // ---- Inicio -------------------------------------------------------------

  loadProjects()
    .then(showHome)
    .catch((err) => notify(err.message, true));
})();
