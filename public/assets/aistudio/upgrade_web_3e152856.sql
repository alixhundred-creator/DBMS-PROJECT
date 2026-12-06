-- =====================================================================
-- MediTrace web upgrade: patient portal accounts
-- Run ONCE in MySQL Workbench AFTER meditrace.sql (File > Open SQL Script > lightning bolt)
-- =====================================================================
USE meditrace;
SET SQL_SAFE_UPDATES = 0;

-- 1. New role for patients
ALTER TABLE user_account
  MODIFY role ENUM('Receptionist','Physician','LabTechnician','Administrator','Patient') NOT NULL;

-- 2. Link every patient to a login account
ALTER TABLE patient
  ADD COLUMN user_id INT UNSIGNED NULL UNIQUE AFTER patient_id,
  ADD CONSTRAINT fk_patient_user FOREIGN KEY (user_id) REFERENCES user_account(user_id) ON DELETE SET NULL;

-- 3. Demo accounts: username = Patient ID, password = pat123
INSERT INTO user_account (username, password_hash, full_name, role)
SELECT CAST(patient_id AS CHAR), SHA2('pat123', 256), CONCAT(first_name, ' ', last_name), 'Patient'
FROM patient WHERE user_id IS NULL;

UPDATE patient p
JOIN user_account u ON u.role = 'Patient' AND u.username = CAST(p.patient_id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci
SET p.user_id = u.user_id
WHERE p.user_id IS NULL;

SELECT p.patient_id, p.first_name, p.last_name, u.username AS portal_login FROM patient p JOIN user_account u ON u.user_id = p.user_id;
