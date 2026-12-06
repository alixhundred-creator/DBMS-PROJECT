"""All SQL used by the MediTrace GUI, kept in one place."""

LOGIN = ("SELECT user_id, full_name, role, password_hash FROM user_account "
         "WHERE username = %s AND is_active = TRUE")

PHYSICIAN_OF_USER = "SELECT physician_id FROM physician WHERE user_id = %s"

PATIENTS = ("SELECT patient_id, first_name, last_name, date_of_birth, gender, phone, email, address "
            "FROM patient WHERE CONCAT(first_name,' ',last_name) LIKE %s OR phone LIKE %s "
            "ORDER BY patient_id")
ADD_PATIENT = ("INSERT INTO patient (first_name,last_name,date_of_birth,gender,phone,email,address) "
               "VALUES (%s,%s,%s,%s,%s,%s,%s)")
PATIENT_CHOICES = "SELECT patient_id, CONCAT(first_name,' ',last_name) FROM patient ORDER BY first_name"

PHYSICIAN_CHOICES = "SELECT physician_id, full_name FROM physician WHERE is_active = TRUE ORDER BY full_name"

APPOINTMENTS = ("SELECT a.appointment_id, a.appointment_date, a.start_time, "
                "CONCAT(p.first_name,' ',p.last_name) AS patient, ph.full_name AS physician, "
                "a.status, a.reason, a.diagnosis, a.booking_source "
                "FROM appointment a JOIN patient p ON p.patient_id=a.patient_id "
                "JOIN physician ph ON ph.physician_id=a.physician_id "
                "WHERE (%s IS NULL OR a.physician_id=%s) "
                "ORDER BY a.appointment_date DESC, a.start_time")
BOOK_APPOINTMENT = ("INSERT INTO appointment (patient_id,physician_id,booked_by,appointment_date,start_time,reason) "
                    "VALUES (%s,%s,%s,%s,%s,%s)")
SET_APPT_STATUS = "UPDATE appointment SET status=%s WHERE appointment_id=%s"
SET_DIAGNOSIS = "UPDATE appointment SET diagnosis=%s WHERE appointment_id=%s"
APPT_CHOICES = ("SELECT a.appointment_id, CONCAT(a.appointment_id,' | ',a.appointment_date,' | ',"
                "p.first_name,' ',p.last_name,' | ',ph.full_name), a.physician_id "
                "FROM appointment a JOIN patient p ON p.patient_id=a.patient_id "
                "JOIN physician ph ON ph.physician_id=a.physician_id "
                "WHERE a.status IN ('Scheduled','Checked-In','Completed') "
                "AND (%s IS NULL OR a.physician_id=%s) ORDER BY a.appointment_date DESC")

TEST_CHOICES = "SELECT test_type_id, CONCAT(test_name,' (',sample_type,')') FROM test_type ORDER BY test_name"
ORDERS = ("SELECT o.order_ref, CONCAT(p.first_name,' ',p.last_name) AS patient, tt.test_name, "
          "ph.full_name AS physician, a.appointment_date, o.status, o.clinical_note "
          "FROM test_order o JOIN appointment a ON a.appointment_id=o.appointment_id "
          "JOIN patient p ON p.patient_id=a.patient_id "
          "JOIN physician ph ON ph.physician_id=o.physician_id "
          "JOIN test_type tt ON tt.test_type_id=o.test_type_id "
          "WHERE (%s IS NULL OR o.physician_id=%s) ORDER BY o.order_id DESC")
ADD_ORDER = ("INSERT INTO test_order (appointment_id,physician_id,test_type_id,clinical_note) "
             "VALUES (%s,%s,%s,%s)")

SAMPLES = ("SELECT s.sample_id, s.barcode, o.order_ref, CONCAT(p.first_name,' ',p.last_name) AS patient, "
           "tt.test_name, tt.sample_type, s.status, s.collected_at "
           "FROM sample s JOIN test_order o ON o.order_id=s.order_id "
           "JOIN appointment a ON a.appointment_id=o.appointment_id "
           "JOIN patient p ON p.patient_id=a.patient_id "
           "JOIN test_type tt ON tt.test_type_id=o.test_type_id "
           "ORDER BY FIELD(s.status,'Pending Collection','Collected','In Progress','Rejected','Completed'), s.sample_id")
SET_SAMPLE_STATUS = ("UPDATE sample SET status=%s, collected_by=COALESCE(collected_by,%s) "
                     "WHERE sample_id=%s")

RESULT_ORDER_CHOICES = ("SELECT o.order_id, CONCAT(o.order_ref,' | ',p.first_name,' ',p.last_name,' | ',tt.test_name) "
                        "FROM test_order o JOIN sample s ON s.order_id=o.order_id "
                        "JOIN appointment a ON a.appointment_id=o.appointment_id "
                        "JOIN patient p ON p.patient_id=a.patient_id "
                        "JOIN test_type tt ON tt.test_type_id=o.test_type_id "
                        "LEFT JOIN result r ON r.order_id=o.order_id "
                        "WHERE s.status IN ('Collected','In Progress') AND r.result_id IS NULL "
                        "ORDER BY o.order_id")
RESULTS = ("SELECT r.result_id, o.order_ref, CONCAT(p.first_name,' ',p.last_name) AS patient, "
           "tt.test_name, r.result_value, tt.unit, r.flag, r.remarks, r.entered_at "
           "FROM result r JOIN test_order o ON o.order_id=r.order_id "
           "JOIN appointment a ON a.appointment_id=o.appointment_id "
           "JOIN patient p ON p.patient_id=a.patient_id "
           "JOIN test_type tt ON tt.test_type_id=o.test_type_id ORDER BY r.result_id DESC")
ADD_RESULT = ("INSERT INTO result (order_id,result_value,flag,remarks,entered_by) "
              "VALUES (%s,%s,%s,%s,%s)")

HISTORY = ("SELECT appointment_date, start_time, physician, visit_status, diagnosis, "
           "order_ref, test_name, test_status, result_value, unit, flag "
           "FROM v_patient_history WHERE patient_id=%s ORDER BY appointment_date DESC")

REPORTS = {
    "Pending samples": "SELECT * FROM v_pending_samples ORDER BY ordered_at",
    "Clinic activity": "SELECT * FROM v_clinic_activity ORDER BY appointment_date",
    "Tests per physician": ("SELECT ph.full_name, COUNT(o.order_id) AS tests, SUM(tt.price) AS total_value "
                            "FROM test_order o JOIN physician ph ON ph.physician_id=o.physician_id "
                            "JOIN test_type tt ON tt.test_type_id=o.test_type_id "
                            "GROUP BY ph.physician_id, ph.full_name"),
    "Technician workload": ("SELECT u.full_name, COUNT(*) AS samples_collected FROM sample s "
                            "JOIN user_account u ON u.user_id=s.collected_by GROUP BY u.user_id, u.full_name"),
    "Physician schedule": "SELECT * FROM v_physician_schedule ORDER BY appointment_date, physician, start_time",
}
