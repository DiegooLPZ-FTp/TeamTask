USE teamtask;

-- Las llaves son INT UNSIGNED para coincidir con users.id y con
-- tasks.project_id / tasks.assigned_to (MySQL exige el mismo tipo en una FK).
CREATE TABLE IF NOT EXISTS projects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Activo',
  leader_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_project_leader FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT chk_project_dates CHECK (end_date >= start_date),
  CONSTRAINT chk_project_status
    CHECK (status IN ('Activo', 'En pausa', 'Completado', 'Cancelado'))
);

CREATE TABLE IF NOT EXISTS project_members (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  project_id INT UNSIGNED NOT NULL,
  availability FLOAT NOT NULL DEFAULT 100.0,
  current_workload FLOAT NOT NULL DEFAULT 0.0,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_member_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_member_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT uq_member_project UNIQUE (user_id, project_id),
  CONSTRAINT chk_member_availability CHECK (availability BETWEEN 0 AND 100)
);
