-- =====================================================================
--  MediTrace: An Integrated Clinic Appointment & Laboratory Sample
--  Tracking System
--  Database Systems Project (Dawood University of Engineering & Tech.)
--  Authors : Ayan Chaudry (25F-AI-018), Abdullah Hussain (25F-AI-032)
--  Target  : MySQL 8.x / MariaDB 10.5+
--
--  Sections
--    1. Schema (tables, keys, constraints)
--    2. Triggers (keep order / sample / result status consistent)
--    3. Views (reports needed by Receptionist, Physician, Lab, Admin)
--    4. Sample (fabricated) data
--    5. Demo queries
--
--  All data below is fabricated, as stated in the Phase 1 proposal.
-- =====================================================================

DROP DATABASE IF EXISTS meditrace;
CREATE DATABASE meditrace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE meditrace;

-- =====================================================================
-- 1. SCHEMA
-- =====================================================================

-- ---------- User accounts (Receptionist, Physician, Lab Tech, Admin) --
CREATE TABLE user_account (
    user_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username       VARCHAR(40)  NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,
    full_name      VARCHAR(100) NOT NULL,
    role           ENUM('Receptionist','Physician','LabTechnician','Administrator') NOT NULL,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------- Patients --------------------------------------------------
CREATE TABLE patient (
    patient_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    first_name     VARCHAR(50)  NOT NULL,
    last_name      VARCHAR(50)  NOT NULL,
    date_of_birth  DATE         NOT NULL,
    gender         ENUM('Male','Female','Other') NOT NULL,
    phone          VARCHAR(20)  NOT NULL,
    email          VARCHAR(100) NULL,
    address        VARCHAR(200) NULL,
    registered_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_patient_dob CHECK (date_of_birth <= '2100-01-01'),
    INDEX idx_patient_name (last_name, first_name),
    INDEX idx_patient_phone (phone)
) ENGINE=InnoDB;

-- ---------- Physicians ------------------------------------------------
CREATE TABLE physician (
    physician_id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id        INT UNSIGNED NULL UNIQUE,          -- login account (optional)
    full_name      VARCHAR(100) NOT NULL,
    specialization VARCHAR(80)  NOT NULL,
    phone          VARCHAR(20)  NULL,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_physician_user FOREIGN KEY (user_id)
        REFERENCES user_account(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Physician weekly availability (front desk can view) -------
CREATE TABLE physician_availability (
    availability_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    physician_id    INT UNSIGNED NOT NULL,
    day_of_week     TINYINT UNSIGNED NOT NULL,        -- 1=Monday ... 7=Sunday
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    CONSTRAINT chk_avail_day  CHECK (day_of_week BETWEEN 1 AND 7),
    CONSTRAINT chk_avail_time CHECK (end_time > start_time),
    CONSTRAINT uq_avail UNIQUE (physician_id, day_of_week, start_time),
    CONSTRAINT fk_avail_physician FOREIGN KEY (physician_id)
        REFERENCES physician(physician_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- Appointments / visits -------------------------------------
CREATE TABLE appointment (
    appointment_id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    patient_id       INT UNSIGNED NOT NULL,
    physician_id     INT UNSIGNED NOT NULL,
    booked_by        INT UNSIGNED NULL,               -- receptionist who booked
    appointment_date DATE NOT NULL,
    start_time       TIME NOT NULL,
    status           ENUM('Scheduled','Checked-In','Completed','Cancelled','No-Show')
                     NOT NULL DEFAULT 'Scheduled',
    reason           VARCHAR(200) NULL,
    diagnosis        TEXT NULL,                       -- recorded by physician
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- a physician cannot be double-booked for the same slot
    CONSTRAINT uq_physician_slot UNIQUE (physician_id, appointment_date, start_time),
    -- needed so test_order can prove "this physician owns this visit"
    CONSTRAINT uq_appt_physician UNIQUE (appointment_id, physician_id),
    CONSTRAINT fk_appt_patient   FOREIGN KEY (patient_id)   REFERENCES patient(patient_id),
    CONSTRAINT fk_appt_physician FOREIGN KEY (physician_id) REFERENCES physician(physician_id),
    CONSTRAINT fk_appt_bookedby  FOREIGN KEY (booked_by)    REFERENCES user_account(user_id)
        ON DELETE SET NULL,
    INDEX idx_appt_date (appointment_date),
    INDEX idx_appt_patient (patient_id)
) ENGINE=InnoDB;

-- ---------- Counters used to generate unique order / sample references -
CREATE TABLE ref_counter (
    counter_name VARCHAR(20) PRIMARY KEY,
    last_value   INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;
INSERT INTO ref_counter VALUES ('ORDER', 0), ('SAMPLE', 0);

-- ---------- Test catalogue (blood test, urine analysis, ...) ----------
CREATE TABLE test_type (
    test_type_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    test_name       VARCHAR(80)  NOT NULL UNIQUE,
    sample_type     ENUM('Blood','Urine','Stool','Swab','Other') NOT NULL,
    unit            VARCHAR(20)  NULL,
    reference_range VARCHAR(60)  NULL,
    price           DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    turnaround_hrs  SMALLINT UNSIGNED NOT NULL DEFAULT 24
) ENGINE=InnoDB;

-- ---------- Test orders (visit + physician + requested test) ----------
-- order_ref is the unique reference that stays attached to the sample
-- and the result, replacing the old "first name + date" label.
CREATE TABLE test_order (
    order_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_ref     VARCHAR(20) NULL UNIQUE,            -- filled by trigger, e.g. ORD-000001
    appointment_id INT UNSIGNED NOT NULL,
    physician_id  INT UNSIGNED NOT NULL,
    test_type_id  INT UNSIGNED NOT NULL,
    ordered_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status        ENUM('Ordered','Sample Collected','In Progress','Completed','Cancelled')
                  NOT NULL DEFAULT 'Ordered',
    clinical_note VARCHAR(200) NULL,
    -- the ordering physician must be the physician of that visit
    CONSTRAINT fk_order_appt FOREIGN KEY (appointment_id, physician_id)
        REFERENCES appointment(appointment_id, physician_id),
    CONSTRAINT fk_order_test FOREIGN KEY (test_type_id)
        REFERENCES test_type(test_type_id),
    -- same test cannot be ordered twice in one visit
    CONSTRAINT uq_order_once UNIQUE (appointment_id, test_type_id),
    INDEX idx_order_status (status)
) ENGINE=InnoDB;

-- ---------- Samples (one sample per test order) -----------------------
CREATE TABLE sample (
    sample_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    barcode      VARCHAR(20) NULL UNIQUE,              -- filled by trigger, e.g. SMP-000001
    order_id     INT UNSIGNED NOT NULL UNIQUE,         -- 1 order : 1 sample
    collected_by INT UNSIGNED NULL,                    -- lab technician
    collected_at DATETIME NULL,
    status       ENUM('Pending Collection','Collected','In Progress','Completed','Rejected')
                 NOT NULL DEFAULT 'Pending Collection',
    remarks      VARCHAR(200) NULL,
    CONSTRAINT fk_sample_order FOREIGN KEY (order_id)
        REFERENCES test_order(order_id) ON DELETE CASCADE,
    CONSTRAINT fk_sample_tech FOREIGN KEY (collected_by)
        REFERENCES user_account(user_id) ON DELETE SET NULL,
    INDEX idx_sample_status (status)
) ENGINE=InnoDB;

-- ---------- Results (one result per test order) -----------------------
CREATE TABLE result (
    result_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id     INT UNSIGNED NOT NULL UNIQUE,         -- 1 order : 1 result
    result_value VARCHAR(100) NOT NULL,
    flag         ENUM('Normal','Low','High','Abnormal') NOT NULL DEFAULT 'Normal',
    remarks      VARCHAR(200) NULL,
    entered_by   INT UNSIGNED NULL,
    entered_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_result_order FOREIGN KEY (order_id)
        REFERENCES test_order(order_id) ON DELETE CASCADE,
    CONSTRAINT fk_result_user FOREIGN KEY (entered_by)
        REFERENCES user_account(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;


-- =====================================================================
-- 2. TRIGGERS
-- =====================================================================
DELIMITER $$

-- Generate the unique order reference (ORD-000001, ORD-000002, ...).
CREATE TRIGGER trg_order_ref
BEFORE INSERT ON test_order
FOR EACH ROW
BEGIN
    UPDATE ref_counter SET last_value = LAST_INSERT_ID(last_value + 1)
     WHERE counter_name = 'ORDER';
    SET NEW.order_ref = CONCAT('ORD-', LPAD(LAST_INSERT_ID(), 6, '0'));
END$$

-- Generate the unique sample barcode (SMP-000001, ...).
CREATE TRIGGER trg_sample_barcode
BEFORE INSERT ON sample
FOR EACH ROW
BEGIN
    UPDATE ref_counter SET last_value = LAST_INSERT_ID(last_value + 1)
     WHERE counter_name = 'SAMPLE';
    SET NEW.barcode = CONCAT('SMP-', LPAD(LAST_INSERT_ID(), 6, '0'));
END$$

-- Every new test order automatically gets a sample row awaiting collection.
CREATE TRIGGER trg_order_create_sample
AFTER INSERT ON test_order
FOR EACH ROW
BEGIN
    INSERT INTO sample (order_id, status) VALUES (NEW.order_id, 'Pending Collection');
END$$

-- Keep test_order.status in step with sample.status.
CREATE TRIGGER trg_sample_sync_order
AFTER UPDATE ON sample
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status THEN
        UPDATE test_order
           SET status = CASE NEW.status
                            WHEN 'Pending Collection' THEN 'Ordered'
                            WHEN 'Collected'          THEN 'Sample Collected'
                            WHEN 'In Progress'        THEN 'In Progress'
                            WHEN 'Completed'          THEN 'Completed'
                            WHEN 'Rejected'           THEN 'Ordered'
                        END
         WHERE order_id = NEW.order_id;
    END IF;
END$$

-- A result may only be entered once the sample has been collected,
-- and entering it completes the sample (and, via the trigger above, the order).
CREATE TRIGGER trg_result_check
BEFORE INSERT ON result
FOR EACH ROW
BEGIN
    DECLARE s VARCHAR(30);
    SELECT status INTO s FROM sample WHERE order_id = NEW.order_id;
    IF s IS NULL OR s IN ('Pending Collection','Rejected') THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Cannot record a result: sample has not been collected.';
    END IF;
END$$

CREATE TRIGGER trg_result_complete
AFTER INSERT ON result
FOR EACH ROW
BEGIN
    UPDATE sample SET status = 'Completed' WHERE order_id = NEW.order_id;
END$$

-- Set collected_at automatically when a sample moves to 'Collected'.
CREATE TRIGGER trg_sample_collect_time
BEFORE UPDATE ON sample
FOR EACH ROW
BEGIN
    IF NEW.status = 'Collected' AND OLD.status = 'Pending Collection'
       AND NEW.collected_at IS NULL THEN
        SET NEW.collected_at = NOW();
    END IF;
END$$

DELIMITER ;


-- =====================================================================
-- 3. VIEWS
-- =====================================================================

-- Full visit + test history of every patient (one place, as proposed).
CREATE VIEW v_patient_history AS
SELECT  p.patient_id,
        CONCAT(p.first_name, ' ', p.last_name)   AS patient_name,
        a.appointment_id,
        a.appointment_date,
        a.start_time,
        ph.full_name                              AS physician,
        a.status                                  AS visit_status,
        a.diagnosis,
        o.order_ref,
        tt.test_name,
        o.status                                  AS test_status,
        r.result_value,
        tt.unit,
        r.flag
FROM patient p
JOIN appointment a        ON a.patient_id    = p.patient_id
JOIN physician  ph        ON ph.physician_id = a.physician_id
LEFT JOIN test_order o    ON o.appointment_id = a.appointment_id
LEFT JOIN test_type  tt   ON tt.test_type_id  = o.test_type_id
LEFT JOIN result     r    ON r.order_id       = o.order_id;

-- Shared status board for the lab: every sample not yet completed.
CREATE VIEW v_pending_samples AS
SELECT  s.barcode,
        o.order_ref,
        CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
        p.patient_id,
        tt.test_name,
        tt.sample_type,
        ph.full_name                           AS ordering_physician,
        s.status                               AS sample_status,
        o.ordered_at
FROM sample s
JOIN test_order o   ON o.order_id       = s.order_id
JOIN appointment a  ON a.appointment_id = o.appointment_id
JOIN patient p      ON p.patient_id     = a.patient_id
JOIN physician ph   ON ph.physician_id  = o.physician_id
JOIN test_type tt   ON tt.test_type_id  = o.test_type_id
WHERE s.status IN ('Pending Collection','Collected','In Progress');

-- Daily schedule per physician (receptionist view).
CREATE VIEW v_physician_schedule AS
SELECT  ph.physician_id,
        ph.full_name AS physician,
        a.appointment_date,
        a.start_time,
        CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
        a.status
FROM appointment a
JOIN physician ph ON ph.physician_id = a.physician_id
JOIN patient   p  ON p.patient_id    = a.patient_id
WHERE a.status NOT IN ('Cancelled');

-- Administrator activity summary.
CREATE VIEW v_clinic_activity AS
SELECT  a.appointment_date,
        COUNT(DISTINCT a.appointment_id) AS appointments,
        COUNT(o.order_id)                AS tests_ordered,
        SUM(o.status = 'Completed')      AS tests_completed
FROM appointment a
LEFT JOIN test_order o ON o.appointment_id = a.appointment_id
GROUP BY a.appointment_date;


-- =====================================================================
-- 4. SAMPLE (FABRICATED) DATA
-- =====================================================================

-- Passwords are stored as SHA-256 hashes (never plain text).
-- Demo logins:  admin/admin123  recep1/recep123  dr.ahmed, dr.fatima, dr.kamran/doc123
--               tech1, tech2/tech123
INSERT INTO user_account (username, password_hash, full_name, role) VALUES
('admin',     SHA2('admin123',256), 'Clinic Administrator', 'Administrator'),
('recep1',    SHA2('recep123',256), 'Sana Malik',           'Receptionist'),
('dr.ahmed',  SHA2('doc123',256),   'Dr. Ahmed Raza',       'Physician'),
('dr.fatima', SHA2('doc123',256),   'Dr. Fatima Siddiqui',  'Physician'),
('dr.kamran', SHA2('doc123',256),   'Dr. Kamran Ali',       'Physician'),
('tech1',     SHA2('tech123',256),  'Imran Qureshi',        'LabTechnician'),
('tech2',     SHA2('tech123',256),  'Hina Baig',            'LabTechnician');

INSERT INTO physician (user_id, full_name, specialization, phone) VALUES
(3, 'Dr. Ahmed Raza',      'General Physician', '0300-1111111'),
(4, 'Dr. Fatima Siddiqui', 'Internal Medicine', '0300-2222222'),
(5, 'Dr. Kamran Ali',      'Pediatrics',        '0300-3333333');

INSERT INTO physician_availability (physician_id, day_of_week, start_time, end_time) VALUES
(1,1,'09:00','13:00'),(1,3,'09:00','13:00'),(1,5,'09:00','13:00'),
(2,2,'14:00','18:00'),(2,4,'14:00','18:00'),
(3,1,'10:00','14:00'),(3,6,'10:00','14:00');

INSERT INTO patient (first_name,last_name,date_of_birth,gender,phone,email,address) VALUES
('Ali',    'Khan',    '1990-05-14','Male',  '0311-0000001','ali.khan@example.com',   'Gulshan-e-Iqbal, Karachi'),
('Ayesha', 'Noor',    '1985-11-02','Female','0311-0000002','ayesha.noor@example.com','North Nazimabad, Karachi'),
('Ali',    'Hassan',  '2001-03-21','Male',  '0311-0000003',NULL,                     'Korangi, Karachi'),
('Zainab', 'Fatima',  '2018-07-09','Female','0311-0000004',NULL,                     'Saddar, Karachi'),
('Bilal',  'Ahmed',   '1978-01-30','Male',  '0311-0000005','bilal.a@example.com',    'DHA Phase 5, Karachi'),
('Maryam', 'Sheikh',  '1995-09-17','Female','0311-0000006',NULL,                     'Malir, Karachi');

INSERT INTO test_type (test_name,sample_type,unit,reference_range,price,turnaround_hrs) VALUES
('Complete Blood Count (CBC)','Blood','g/dL',   'Hb 12-17',      800.00, 6),
('Blood Glucose (Fasting)',   'Blood','mg/dL',  '70-100',        300.00, 4),
('Lipid Profile',             'Blood','mg/dL',  'Chol < 200',   1500.00,24),
('Urine Routine Exam',        'Urine',NULL,     'Normal',        400.00, 4),
('Liver Function Test (LFT)', 'Blood','U/L',    'ALT 7-56',     1200.00,24);

-- Appointments (note: two different patients named "Ali" on the same day)
INSERT INTO appointment (patient_id,physician_id,booked_by,appointment_date,start_time,status,reason,diagnosis) VALUES
(1,1,2,'2026-11-20','09:00','Completed','Fatigue and dizziness','Suspected anemia; blood work requested.'),
(3,1,2,'2026-11-20','09:30','Completed','Fever for 3 days',     'Viral fever; infection screen requested.'),
(2,2,2,'2026-11-20','14:00','Completed','Routine checkup',      'Monitoring cholesterol and sugar.'),
(4,3,2,'2026-11-21','10:00','Completed','Burning urination',    'Suspected UTI.'),
(5,2,2,'2026-11-23','14:30','Scheduled','Follow-up',            NULL),
(6,1,2,'2026-11-23','09:00','Scheduled','Headache',             NULL),
(1,1,2,'2026-11-24','09:00','Scheduled','Review of reports',    NULL);

-- Test orders (a sample row is auto-created for each by the trigger)
INSERT INTO test_order (appointment_id,physician_id,test_type_id,clinical_note) VALUES
(1,1,1,'Check hemoglobin'),
(1,1,2,'Fasting glucose'),
(2,1,1,'Infection screen'),
(3,2,3,'Annual lipid check'),
(3,2,2,'Fasting glucose'),
(4,3,4,'Rule out UTI');

-- Lab technicians collect samples (status trigger updates the orders)
UPDATE sample SET status='Collected', collected_by=6 WHERE order_id IN (1,2,3,4,5,6);
UPDATE sample SET status='In Progress'                WHERE order_id IN (1,2,3,4,5,6);

-- Results entered (trigger completes sample + order)
INSERT INTO result (order_id,result_value,flag,remarks,entered_by) VALUES
(1,'9.8',  'Low',    'Mild anemia',         6),
(2,'92',   'Normal', NULL,                  6),
(4,'245',  'High',   'Total cholesterol',   7),
(6,'Pus cells 12-15/HPF','Abnormal','Suggests infection', 7);

-- Orders 3 and 5 remain "In Progress" -> show up on the pending board.


-- =====================================================================
-- 5. DEMO QUERIES
-- =====================================================================

-- Q1. Which samples are still pending today? (shared lab status board)
SELECT * FROM v_pending_samples ORDER BY ordered_at;

-- Q2. Full visit + test history of a patient (Ali Khan, id 1)
SELECT * FROM v_patient_history WHERE patient_id = 1 ORDER BY appointment_date;

-- Q3. Unambiguous sample lookup: two patients named "Ali" tested the same day
SELECT s.barcode, o.order_ref, p.first_name, p.last_name, tt.test_name, s.status
FROM sample s
JOIN test_order o  ON o.order_id = s.order_id
JOIN appointment a ON a.appointment_id = o.appointment_id
JOIN patient p     ON p.patient_id = a.patient_id
JOIN test_type tt  ON tt.test_type_id = o.test_type_id
WHERE p.first_name = 'Ali' AND a.appointment_date = '2026-11-20';

-- Q4. Physician schedule for a given day
SELECT * FROM v_physician_schedule
WHERE appointment_date = '2026-11-23' ORDER BY physician, start_time;

-- Q5. Free 30-minute slots for Dr. Ahmed Raza on Monday 2026-11-23
--     (availability window minus booked appointments)
WITH RECURSIVE slots AS (
    SELECT a.start_time AS slot, a.end_time AS end_time, a.physician_id
    FROM physician_availability a
    WHERE a.physician_id = 1 AND a.day_of_week = WEEKDAY('2026-11-23') + 1
    UNION ALL
    SELECT ADDTIME(slot, '00:30:00'), end_time, physician_id
    FROM slots WHERE ADDTIME(slot, '00:30:00') < end_time
)
SELECT s.slot AS free_slot
FROM slots s
LEFT JOIN appointment ap
       ON ap.physician_id = s.physician_id
      AND ap.appointment_date = '2026-11-23'
      AND ap.start_time = s.slot
      AND ap.status <> 'Cancelled'
WHERE ap.appointment_id IS NULL;

-- Q6. Workload per lab technician
SELECT u.full_name, COUNT(*) AS samples_collected
FROM sample s JOIN user_account u ON u.user_id = s.collected_by
GROUP BY u.user_id, u.full_name;

-- Q7. Tests ordered per physician with revenue
SELECT ph.full_name, COUNT(o.order_id) AS tests, SUM(tt.price) AS total_value
FROM test_order o
JOIN physician ph ON ph.physician_id = o.physician_id
JOIN test_type tt ON tt.test_type_id = o.test_type_id
GROUP BY ph.physician_id, ph.full_name;

-- Q8. Administrator daily activity report
SELECT * FROM v_clinic_activity ORDER BY appointment_date;
