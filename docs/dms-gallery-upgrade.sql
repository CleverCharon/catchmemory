CREATE TABLE IF NOT EXISTS project_gallery_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  project_id CHAR(36) NOT NULL,
  asset_id CHAR(36) NOT NULL,
  uploaded_by_type VARCHAR(16) NOT NULL DEFAULT 'OWNER',
  uploaded_by_name_snapshot VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_project_gallery_items_asset (asset_id),
  KEY idx_project_gallery_items_project_created (project_id, created_at),
  KEY idx_project_gallery_items_project_uploader (project_id, uploaded_by_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
