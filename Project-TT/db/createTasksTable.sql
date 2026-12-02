USE teamtask;

-- Requiere que ya existan las tablas users, projects y project_members
-- (ver el diccionario de datos en docs/Reporte_TeamTask.docx).

CREATE TABLE IF NOT EXISTS tasks (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id INT UNSIGNED NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Pendiente',
    blocked_reason VARCHAR(500) NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'Media',
    deadline DATE NOT NULL,
    complexity TINYINT UNSIGNED NOT NULL DEFAULT 1,
    assigned_to INT UNSIGNED NULL,
    created_by INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_tasks_status
        CHECK (status IN ('Pendiente', 'En progreso', 'Bloqueada', 'Completada')),
    CONSTRAINT chk_tasks_priority
        -- 'Crítica' se escribe en hexadecimal (UTF-8) para que el cliente mysql
        -- de Windows no corrompa el acento al cargar el script.
        CHECK (priority IN ('Baja', 'Media', 'Alta', _utf8mb4 X'4372C3AD74696361')),
    CONSTRAINT chk_tasks_complexity
        CHECK (complexity BETWEEN 1 AND 10),
    CONSTRAINT chk_tasks_blocked_reason
        CHECK (status <> 'Bloqueada' OR blocked_reason IS NOT NULL),

    CONSTRAINT fk_tasks_project
        FOREIGN KEY (project_id) REFERENCES projects(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_tasks_member
        FOREIGN KEY (assigned_to) REFERENCES project_members(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_tasks_creator
        FOREIGN KEY (created_by) REFERENCES users(id)
        ON DELETE RESTRICT,

    INDEX idx_tasks_project_status (project_id, status),
    INDEX idx_tasks_assigned_to (assigned_to)
);
