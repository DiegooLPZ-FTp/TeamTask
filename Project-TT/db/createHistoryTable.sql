USE teamtask;

-- Bitácora de auditoría con referencia polimórfica (entity_type + entity_id).
CREATE TABLE IF NOT EXISTS history (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    action VARCHAR(50) NOT NULL,
    details TEXT NOT NULL,
    change_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_history_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE RESTRICT,

    INDEX idx_history_entity (entity_type, entity_id),
    INDEX idx_history_change_date (change_date)
);
