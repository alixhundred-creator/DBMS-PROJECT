"""MediTrace web app (Flask).  Run:  python app.py   then open http://localhost:5000
Uses the same db.py and queries.py as the desktop app."""
import datetime
import csv
import io
import hashlib
import hmac
import os
import re
import secrets
import smtplib
import time
from email.message import EmailMessage
from functools import wraps

import mysql.connector
from flask import Flask, abort, flash, redirect, render_template, request, session, url_for

import db
import queries as Q

app = Flask(__name__)
app.secret_key = os.environ.get("MEDITRACE_SECRET") or secrets.token_hex(16)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")

PAGES = {  # role -> allowed pages (same rules as the desktop app)
    "Administrator": ["patients", "appointments", "orders", "samples", "results", "reports", "staff"],
    "Receptionist": ["patients", "appointments"],
    "Physician": ["patients", "appointments", "orders"],
    "LabTechnician": ["samples", "results"],
}
LABEL = {"patients": "Patients", "appointments": "Appointments", "orders": "Tests", "samples": "Lab Samples", "results": "Results", "reports": "Reports", "staff": "Staff Management"}
BADGES = {"Normal": "ok", "Completed": "ok", "Checked-In": "ok", "Collected": "info", "In Progress": "info",
          "Scheduled": "warn", "Pending Collection": "warn", "Low": "warn", "High": "bad", "Abnormal": "bad",
          "Rejected": "bad", "Cancelled": "bad", "No-Show": "bad"}

# ---- extra SQL used only by the web app -------------------------------------
PCOLS = "patient_id, first_name, last_name, date_of_birth, gender, phone, email, address"
ALL_PATIENTS = f"SELECT {PCOLS} FROM patient ORDER BY patient_id"
BY_ID = f"SELECT {PCOLS} FROM patient WHERE patient_id = %s"          # search by primary key
PATIENT_CHOICES = "SELECT patient_id, CONCAT('#',patient_id,' - ',first_name,' ',last_name) FROM patient ORDER BY patient_id"
APPT_OWNER = "SELECT physician_id FROM appointment WHERE appointment_id = %s"
PATIENT_ACCT = "SELECT user_id, first_name, last_name FROM patient WHERE patient_id = %s"
NEW_PATIENT_USER = "INSERT INTO user_account (username,password_hash,full_name,role) VALUES (%s,%s,%s,'Patient')"
LINK_PATIENT_USER = "UPDATE patient SET user_id = %s WHERE patient_id = %s"
SET_PASSWORD = "UPDATE user_account SET password_hash = %s WHERE user_id = %s"
STATS = {"Patients": "SELECT COUNT(*) FROM patient",
         "Appointments today": "SELECT COUNT(*) FROM appointment WHERE appointment_date = CURDATE()",
         "Samples in lab": "SELECT COUNT(*) FROM sample WHERE status IN ('Pending Collection','Collected','In Progress')",
         "Results reported": "SELECT COUNT(*) FROM result"}
P_APPTS = ("SELECT a.appointment_date, a.start_time, ph.full_name AS doctor, a.status, a.reason, a.diagnosis "
           "FROM appointment a JOIN physician ph ON ph.physician_id = a.physician_id "
           "WHERE a.patient_id = %s ORDER BY a.appointment_date DESC, a.start_time")
P_RESULTS = ("SELECT a.appointment_date AS visit_date, o.order_ref, tt.test_name, r.result_value, tt.unit, "
             "tt.reference_range, r.flag, r.remarks "
             "FROM result r JOIN test_order o ON o.order_id = r.order_id "
             "JOIN appointment a ON a.appointment_id = o.appointment_id "
             "JOIN test_type tt ON tt.test_type_id = o.test_type_id "
             "WHERE a.patient_id = %s ORDER BY r.result_id DESC")
P_PENDING = ("SELECT o.order_ref, tt.test_name, o.status FROM test_order o "
             "JOIN appointment a ON a.appointment_id = o.appointment_id "
             "JOIN test_type tt ON tt.test_type_id = o.test_type_id "
             "WHERE a.patient_id = %s AND o.status <> 'Completed' ORDER BY o.order_id DESC")


DOCTOR_CHOICES = ("SELECT physician_id, CONCAT('#',physician_id,' - ',full_name,' (',specialization,')') "
                  "FROM physician WHERE is_active = TRUE ORDER BY full_name")
TIMINGS = ("SELECT ph.full_name AS doctor, ph.specialization, "
           "ELT(a.day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') AS day, "
           "a.start_time AS from_time, a.end_time AS to_time "
           "FROM physician_availability a JOIN physician ph ON ph.physician_id = a.physician_id "
           "WHERE ph.is_active = TRUE ORDER BY ph.full_name, a.day_of_week")
AVAIL_DAY = "SELECT start_time, end_time FROM physician_availability WHERE physician_id = %s AND day_of_week = %s"
TAKEN = "SELECT start_time FROM appointment WHERE physician_id = %s AND appointment_date = %s"
UPDATE_APPT = ("UPDATE appointment SET appointment_date = %s, start_time = %s, "
               "physician_id = COALESCE(%s, physician_id), reason = %s WHERE appointment_id = %s")
SAMPLE_STATUS = "SELECT status FROM sample WHERE sample_id = %s"
TECH_DETAIL = ("SELECT u.full_name AS technician, s.barcode, o.order_ref, CONCAT(p.first_name,' ',p.last_name) AS patient, "
               "tt.test_name, s.status, s.collected_at FROM sample s "
               "JOIN user_account u ON u.user_id = s.collected_by JOIN test_order o ON o.order_id = s.order_id "
               "JOIN appointment a ON a.appointment_id = o.appointment_id JOIN patient p ON p.patient_id = a.patient_id "
               "JOIN test_type tt ON tt.test_type_id = o.test_type_id ORDER BY u.full_name, s.collected_at, s.sample_id")

OTPS = {}          # patient_id -> {"h": code hash, "exp": expiry time, "tries": n}   (kept in memory)
SLOT_MINUTES = 30


# ---- helpers ------------------------------------------------------------------
def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def need(value, name):
    value = (value or "").strip()
    if not value:
        raise ValueError(f"{name} is required.")
    return value


def attempt(fn, ok=None):
    """Run fn(); show database/validation problems as friendly messages."""
    try:
        result = fn()
        if ok:
            flash(ok, "ok")
        return result
    except mysql.connector.Error as e:
        if e.errno == 1062:
            flash("That record already exists (e.g. the doctor is already booked for that slot, "
                  "or the test is already ordered for this visit).", "err")
        elif e.errno in (1451, 1452):
            flash("This change is blocked because tests are already ordered for this visit.", "err")
        elif e.errno == 1644 or "sample has not been collected" in str(e):
            flash("Cannot record a result: the sample has not been collected.", "err")
        else:
            flash(f"Database error: {e}", "err")
    except ValueError as e:
        flash(str(e), "err")


def access(*roles):
    def deco(fn):
        @wraps(fn)
        def wrapper(*a, **kw):
            if "role" not in session:
                return redirect(url_for("patient_login" if "Patient" in roles else "login"))
            if session["role"] not in roles:
                abort(403)
            return fn(*a, **kw)
        return wrapper
    return deco


def positive_int(text, name):
    if not str(text).strip().isdigit():
        raise ValueError(f"{name} must be a number.")
    return int(text)


def check_appt_access(appt_id):
    """A physician may only touch his own appointments."""
    owner = db.query(APPT_OWNER, (appt_id,))[1]
    if not owner:
        abort(404)
    if session["role"] == "Physician" and owner[0][0] != session.get("physician_id"):
        abort(403)
    return owner[0][0]


def issue_portal_password(pid):
    """Create (or reset) the patient's portal account. Returns the temporary password."""
    rows = db.query(PATIENT_ACCT, (pid,))[1]
    if not rows:
        abort(404)
    uid, first, last = rows[0]
    temp = secrets.token_hex(3)
    if uid:
        db.execute(SET_PASSWORD, (sha(temp), uid))
    else:
        uid = db.execute(NEW_PATIENT_USER, (str(pid), sha(temp), f"{first} {last}"))
        db.execute(LINK_PATIENT_USER, (uid, pid))
    return temp


def parse_date(text, name="Date"):
    try:
        return datetime.datetime.strptime(need(text, name), "%Y-%m-%d").date()
    except ValueError:
        raise ValueError(f"{name} is not a valid date.")


def parse_time(text):
    try:
        return datetime.datetime.strptime(need(text, "Time"), "%H:%M").strftime("%H:%M")
    except ValueError:
        raise ValueError("Time is not valid.")


def resolve(text, choices, name):
    """Turn what was typed/picked in a search box into an ID (exact label, or just the ID)."""
    text = (text or "").strip()
    for r in choices:
        if r[1] == text:
            return r[0]
    m = re.match(r"#?(\d+)\b", text)
    if m and any(r[0] == int(m.group(1)) for r in choices):
        return int(m.group(1))
    raise ValueError(f"Please pick a valid {name} from the list.")


def free_slots(doctor_id, day):
    """Free 30-minute slots for a doctor on a date, inside the doctor's timings and not in the past."""
    windows = db.query(AVAIL_DAY, (doctor_id, day.isoweekday()))[1]
    taken = {fmt(r[0]) for r in db.query(TAKEN, (doctor_id, day))[1]}
    now, out = datetime.datetime.now(), []
    for start, end in windows:
        t = start
        while t + datetime.timedelta(minutes=SLOT_MINUTES) <= end:
            label = fmt(t)
            when = datetime.datetime.combine(day, datetime.time()) + t
            if label not in taken and when > now:
                out.append(label)
            t += datetime.timedelta(minutes=SLOT_MINUTES)
    return out


def add_patient(f):
    dob = parse_date(f.get("dob"), "Date of birth")
    return db.execute(Q.ADD_PATIENT, (need(f.get("first"), "First name"), need(f.get("last"), "Last name"),
                                      dob.isoformat(), f.get("gender"), need(f.get("phone"), "Phone"),
                                      f.get("email", "").strip() or None, f.get("address", "").strip() or None))


def check_new_password(p, confirm):
    if len(p) < 6:
        raise ValueError("The new password must be at least 6 characters.")
    if p != confirm:
        raise ValueError("The two new passwords do not match.")


def send_otp(pid, channel, dest):
    """Email (if SMTP is configured) or demo mode: the code is printed in the server window."""
    code = f"{secrets.randbelow(10 ** 6):06d}"
    OTPS[pid] = {"h": sha(code), "exp": time.time() + 600, "tries": 0}
    host = os.environ.get("MEDITRACE_SMTP_HOST")
    if channel == "email" and host:
        msg = EmailMessage()
        msg["Subject"], msg["To"] = "MediTrace password reset code", dest
        msg["From"] = os.environ.get("MEDITRACE_SMTP_FROM") or os.environ["MEDITRACE_SMTP_USER"]
        msg.set_content(f"Your MediTrace one-time code is {code}. It expires in 10 minutes.")
        with smtplib.SMTP(host, int(os.environ.get("MEDITRACE_SMTP_PORT", "587")), timeout=15) as smtp:
            smtp.starttls()
            smtp.login(os.environ["MEDITRACE_SMTP_USER"], os.environ["MEDITRACE_SMTP_PASS"])
            smtp.send_message(msg)
        return "sent"
    print(f"\n*** DEMO OTP for Patient ID {pid} ({channel}: {dest}) = {code}  (valid 10 minutes) ***\n", flush=True)
    return "demo"


@app.template_filter("fmt")
def fmt(v):
    if v is None:
        return ""
    if isinstance(v, datetime.timedelta):
        s = int(v.total_seconds())
        return f"{s // 3600:02d}:{(s % 3600) // 60:02d}"
    return str(v)


@app.context_processor
def inject():
    def csrf_token():
        session.setdefault("csrf", secrets.token_hex(16))
        return session["csrf"]
    role = session.get("role")
    nav = [(p, LABEL[p]) for p in PAGES.get(role, [])]
    return dict(csrf_token=csrf_token, nav=nav, badges=BADGES, role=role, user=session.get("name"))


@app.before_request
def csrf_protect():
    if request.method == "POST":
        sent, real = request.form.get("csrf", ""), session.get("csrf")
        if not real or not hmac.compare_digest(sent, real):
            abort(400)


@app.errorhandler(403)
def forbidden(_):
    return render_template("error.html", code=403, msg="You do not have permission to open this page."), 403


@app.errorhandler(404)
def missing(_):
    return render_template("error.html", code=404, msg="Page or record not found."), 404


@app.errorhandler(400)
def bad(_):
    return render_template("error.html", code=400, msg="Session expired. Go back and try again."), 400


@app.errorhandler(mysql.connector.Error)
def dberror(e):
    return render_template("error.html", code=500, msg=f"Database error: {e}"), 500


# ---- login / logout ---------------------------------------------------------------
def do_login(staff):
    if request.method == "POST":
        user = request.form.get("username", "").strip()
        rows = attempt(lambda: db.query(Q.LOGIN, (user,))[1]) or []
        good = rows and hmac.compare_digest(rows[0][3], sha(request.form.get("password", "")))
        if good and (rows[0][2] != "Patient") == staff:
            session.clear()
            session.update(user_id=rows[0][0], name="Administrator" if rows[0][2] == "Administrator" else rows[0][1], role=rows[0][2])
            if rows[0][2] == "Physician":
                r = db.query(Q.PHYSICIAN_OF_USER, (rows[0][0],))[1]
                session["physician_id"] = r[0][0] if r else None
            if rows[0][2] == "Patient":
                session["patient_id"] = int(user)
            return redirect(url_for("home"))
        flash("Wrong username or password." if staff else "Wrong Patient ID or password.", "err")
    return render_template("login.html", staff=staff)


@app.route("/login", methods=["GET", "POST"])
def login():
    return do_login(True)


@app.route("/patient/login", methods=["GET", "POST"])
def patient_login():
    return do_login(False)


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return redirect(url_for("home"))


@app.route("/")
def home():
    role = session.get("role")
    if role == "Patient":
        return redirect(url_for("portal"))
    if role:
        return redirect(url_for("dashboard"))
    return render_template("index.html")


@app.route("/dashboard")
@access(*PAGES)
def dashboard():
    stats = [(k, db.query(sql)[1][0][0]) for k, sql in STATS.items()]
    timings = db.query(TIMINGS) if session["role"] == "Administrator" else None
    daily = db.query("SELECT DATE_FORMAT(appointment_date,'%a %d') AS label, COUNT(*) AS total FROM appointment WHERE appointment_date >= CURDATE()-INTERVAL 6 DAY GROUP BY appointment_date ORDER BY appointment_date")[1]
    monthly_appts = db.query("SELECT DATE_FORMAT(appointment_date,'%b %Y') AS label, COUNT(*) AS total FROM appointment WHERE appointment_date >= CURDATE()-INTERVAL 5 MONTH GROUP BY YEAR(appointment_date), MONTH(appointment_date) ORDER BY YEAR(appointment_date), MONTH(appointment_date)")[1]
    monthly = db.query("SELECT DATE_FORMAT(registered_at,'%b %Y') AS label, COUNT(*) AS total FROM patient WHERE registered_at >= CURDATE()-INTERVAL 5 MONTH GROUP BY YEAR(registered_at), MONTH(registered_at) ORDER BY YEAR(registered_at), MONTH(registered_at)")[1]
    popular = db.query("SELECT tt.test_name, COUNT(*) AS total FROM test_order o JOIN test_type tt ON tt.test_type_id=o.test_type_id GROUP BY tt.test_type_id, tt.test_name ORDER BY total DESC LIMIT 5")[1]
    revenue = db.query("SELECT DATE_FORMAT(o.ordered_at,'%b %Y') AS label, COALESCE(SUM(tt.price),0) AS total FROM test_order o JOIN test_type tt ON tt.test_type_id=o.test_type_id WHERE o.ordered_at >= CURDATE()-INTERVAL 5 MONTH GROUP BY YEAR(o.ordered_at), MONTH(o.ordered_at) ORDER BY YEAR(o.ordered_at), MONTH(o.ordered_at)")[1]
    doctors = db.query("SELECT ph.full_name, COUNT(a.appointment_id) AS total FROM physician ph LEFT JOIN appointment a ON a.physician_id=ph.physician_id GROUP BY ph.physician_id, ph.full_name ORDER BY total DESC LIMIT 5")[1]
    return render_template("dashboard.html", stats=stats, timings=timings, daily=daily, monthly_appts=monthly_appts, monthly=monthly, popular=popular, revenue=revenue, doctors=doctors)


# ---- patients (search by Patient ID) ------------------------------------------------
@app.route("/patients", methods=["GET", "POST"])
@access("Administrator", "Receptionist", "Physician")
def patients():
    if request.method == "POST":
        def register():
            f = request.form
            if f.get("action") == "status":
                if f.get("status") not in ("Checked-In", "Completed", "Cancelled", "No-Show"): abort(400)
                aid = positive_int(f.get("id", ""), "Appointment")
                check_appt_access(aid)
                db.execute(Q.SET_APPT_STATUS, (f["status"], aid))
                flash("Appointment status updated.", "ok")
                return
            if f.get("action") == "appointment":
                patient_id = resolve(f.get("patient"), db.query(PATIENT_CHOICES)[1], "patient")
                doctor_id = resolve(f.get("doctor"), db.query(DOCTOR_CHOICES)[1], "physician")
                source = "Walk-in" if f.get("appointment_type") == "Walk-in" else "Call"
                db.execute("INSERT INTO appointment (patient_id,physician_id,booked_by,appointment_date,start_time,reason,booking_source) VALUES (%s,%s,%s,%s,%s,%s,%s)",
                           (patient_id, doctor_id, session["user_id"], parse_date(f.get("date")).isoformat(), parse_time(f.get("time")), f.get("reason", "").strip() or None, source))
                flash("Appointment booked successfully.", "ok")
                return
            pid = add_patient(f)
            temp = issue_portal_password(pid)
            flash(f"Patient registered. Patient ID: {pid}. Portal login: ID {pid} with temporary password {temp}", "ok")
        attempt(register)
        return redirect(url_for("patients"))
    raw, cols, rows = request.args.get("pid", "").strip(), None, None
    if raw.isdigit():
        cols, rows = db.query(BY_ID, (int(raw),))
    elif raw:
        flash("Patient ID must be a number.", "err")
    elif request.args.get("all"):
        cols, rows = db.query(ALL_PATIENTS)
    return render_template("patients.html", cols=cols, rows=rows, raw=raw, patients=db.query(PATIENT_CHOICES)[1], doctors=db.query(DOCTOR_CHOICES)[1], today=datetime.date.today().isoformat(), appt_cols=db.query(Q.APPOINTMENTS, (session.get("physician_id"), session.get("physician_id")))[0], appt_rows=db.query(Q.APPOINTMENTS, (session.get("physician_id"), session.get("physician_id")))[1])


@app.route("/patients/<int:pid>/reset", methods=["POST"])
@access("Administrator", "Receptionist")
def reset_portal(pid):
    temp = attempt(lambda: issue_portal_password(pid))
    if temp:
        flash(f"Portal password for Patient ID {pid} reset. Temporary password: {temp}", "ok")
    return redirect(url_for("patients", pid=pid))


# ---- appointments -----------------------------------------------------------------
@app.route("/appointments", methods=["GET", "POST"])
@access("Administrator", "Receptionist", "Physician")
def appointments():
    pid, role = session.get("physician_id"), session["role"]
    if request.method == "POST":
        f, act = request.form, request.form.get("action")

        def work():
            if act == "book" and role in ("Receptionist", "Administrator"):
                p = resolve(f.get("patient"), db.query(PATIENT_CHOICES)[1], "patient")
                doc = resolve(f.get("doctor"), db.query(DOCTOR_CHOICES)[1], "physician")
                db.execute(Q.BOOK_APPOINTMENT, (p, doc, session["user_id"], parse_date(f.get("date")).isoformat(),
                                                parse_time(f.get("time")), f.get("reason", "").strip() or None))
            elif act == "status" and f.get("status") in ("Checked-In", "Completed", "Cancelled", "No-Show"):
                aid = positive_int(f.get("id", ""), "Appointment"); check_appt_access(aid)
                db.execute(Q.SET_APPT_STATUS, (f["status"], aid))
            elif act == "edit":
                aid = positive_int(f.get("id", ""), "Appointment"); check_appt_access(aid)
                if role in ("Receptionist", "Administrator"):
                    typed = f.get("doctor", "").strip()
                    doc = resolve(typed, db.query(DOCTOR_CHOICES)[1], "physician") if typed else None
                    db.execute(UPDATE_APPT, (parse_date(f.get("date")).isoformat(), parse_time(f.get("time")), doc,
                                             f.get("reason", "").strip() or None, aid))
                if role in ("Physician", "Administrator") and "diagnosis" in f:
                    db.execute(Q.SET_DIAGNOSIS, (f["diagnosis"].strip() or None, aid))
            else:
                abort(403)
        attempt(work, "Saved.")
        return redirect(url_for("appointments"))
    cols, rows = db.query(Q.APPOINTMENTS, (pid, pid))
    return render_template("appointments.html", cols=cols, rows=rows, patients=db.query(PATIENT_CHOICES)[1],
                           doctors=db.query(DOCTOR_CHOICES)[1], today=datetime.date.today().isoformat())


# ---- test orders ------------------------------------------------------------------
@app.route("/orders", methods=["GET", "POST"])
@access("Administrator", "Physician")
def orders():
    pid = session.get("physician_id")
    visits = db.query(Q.APPT_CHOICES, (pid, pid))[1]
    if request.method == "POST":
        f = request.form

        def work():
            aid = resolve(f.get("appt"), visits, "visit")
            doctor = check_appt_access(aid)
            db.execute(Q.ADD_ORDER, (aid, doctor, positive_int(f.get("test", ""), "Test"), f.get("note", "").strip() or None))
        attempt(work, "Test ordered. A sample record was created automatically.")
        return redirect(url_for("orders"))
    cols, rows = db.query(Q.ORDERS, (pid, pid))
    return render_template("orders.html", cols=cols, rows=rows, visits=visits, tests=db.query(Q.TEST_CHOICES)[1])


# ---- lab samples & results --------------------------------------------------------
@app.route("/samples", methods=["GET", "POST"])
@access("Administrator", "LabTechnician")
def samples():
    if request.method == "POST":
        f = request.form

        def work():
            if f.get("status") not in ("Collected", "In Progress", "Rejected"):
                abort(400)
            sid = positive_int(f.get("id", ""), "Sample")
            cur = db.query(SAMPLE_STATUS, (sid,))[1]
            if cur and cur[0][0] == "Completed":
                raise ValueError("A completed sample cannot be changed.")
            db.execute(Q.SET_SAMPLE_STATUS, (f["status"], session["user_id"], sid))
        attempt(work)
        return redirect(url_for("samples"))
    cols, rows = db.query(Q.SAMPLES)
    return render_template("samples.html", cols=cols, rows=rows)


@app.route("/results", methods=["GET", "POST"])
@access("Administrator", "LabTechnician")
def results():
    choices = db.query(Q.RESULT_ORDER_CHOICES)[1]
    if request.method == "POST":
        f = request.form

        def work():
            flag = f.get("flag")
            if flag not in ("Normal", "Low", "High", "Abnormal"):
                abort(400)
            db.execute(Q.ADD_RESULT, (resolve(f.get("order"), choices, "test order"), need(f.get("value"), "Result value"),
                                      flag, f.get("remarks", "").strip() or None, session["user_id"]))
        attempt(work, "Result saved; sample and order marked Completed.")
        return redirect(url_for("results"))
    cols, rows = db.query(Q.RESULTS)
    return render_template("results.html", cols=cols, rows=rows, choices=choices)


# ---- history & reports ------------------------------------------------------------
@app.route("/history")
@access("Administrator", "Receptionist", "Physician", "LabTechnician")
def history():
    raw = request.args.get("pid", "").strip()
    patient = cols = rows = None
    if raw:
        if raw.isdigit():
            found = db.query(BY_ID, (int(raw),))[1]
            if found:
                patient = found[0]
                cols, rows = db.query(Q.HISTORY, (int(raw),))
            else:
                flash(f"No patient with ID {raw}.", "err")
        else:
            flash("Patient ID must be a number.", "err")
    return render_template("history.html", raw=raw, patient=patient, cols=cols, rows=rows)


@app.route("/reports")
@access("Administrator")
def reports():
    report_map = {
        "Patient Reports": "SELECT patient_id, first_name, last_name, date_of_birth, gender, phone, email, registered_at FROM patient ORDER BY registered_at DESC",
        "Lab Test Reports": "SELECT o.order_ref, CONCAT(p.first_name,' ',p.last_name) AS patient, tt.test_name, o.status, o.ordered_at FROM test_order o JOIN appointment a ON a.appointment_id=o.appointment_id JOIN patient p ON p.patient_id=a.patient_id JOIN test_type tt ON tt.test_type_id=o.test_type_id ORDER BY o.ordered_at DESC",
        "Revenue Reports": "SELECT DATE_FORMAT(o.ordered_at,'%Y-%m') AS month, COUNT(*) AS tests_sold, SUM(tt.price) AS revenue FROM test_order o JOIN test_type tt ON tt.test_type_id=o.test_type_id GROUP BY YEAR(o.ordered_at), MONTH(o.ordered_at) ORDER BY month DESC",
    }
    name = request.args.get("r", "Patient Reports")
    if name not in report_map: name = "Patient Reports"
    cols, rows = db.query(report_map[name])
    if request.args.get("export") == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(cols); writer.writerows(rows)
        response = app.response_class(output.getvalue(), mimetype="text/csv")
        response.headers["Content-Disposition"] = f'attachment; filename="{name.lower().replace(" ", "_")}.csv"'
        return response
    return render_template("reports.html", names=list(report_map), name=name, cols=cols, rows=rows)


@app.route("/staff", methods=["GET", "POST"])
@access("Administrator")
def staff():
    if request.method == "POST":
        f = request.form
        def create_account():
            role = f.get("role")
            if role not in ("Receptionist", "Physician", "LabTechnician", "Administrator"):
                raise ValueError("Select a valid staff role.")
            password = need(f.get("password"), "Password")
            if len(password) < 6: raise ValueError("Password must be at least 6 characters.")
            uid = db.execute("INSERT INTO user_account (username,password_hash,full_name,role) VALUES (%s,%s,%s,%s)",
                             (need(f.get("username"), "Username"), sha(password), need(f.get("full_name"), "Full name"), role))
            if role == "Physician":
                db.execute("INSERT INTO physician (user_id,full_name,specialization,phone) VALUES (%s,%s,%s,%s)",
                           (uid, need(f.get("full_name"), "Full name"), need(f.get("specialization"), "Specialization"), f.get("phone", "").strip() or None))
        attempt(create_account, "Staff account created.")
        return redirect(url_for("staff"))
    accounts = db.query("SELECT user_id, username, full_name, role, is_active FROM user_account ORDER BY role, full_name")[1]
    physicians = db.query("SELECT physician_id, full_name, specialization, phone, is_active FROM physician ORDER BY full_name")[1]
    return render_template("staff.html", accounts=accounts, physicians=physicians)


# ---- patient portal ---------------------------------------------------------------
@app.route("/portal")
@access("Patient")
def portal():
    pid = session["patient_id"]            # always taken from the login session, never from the URL
    me = db.query(BY_ID, (pid,))[1]
    doc, ds, slots = request.args.get("doctor", ""), request.args.get("date", ""), None
    if doc.isdigit() and ds:
        try:
            slots = free_slots(int(doc), datetime.date.fromisoformat(ds))
        except ValueError:
            flash("That date is not valid.", "err")
    return render_template("portal.html", me=me[0] if me else None,
                           results=db.query(P_RESULTS, (pid,)), pending=db.query(P_PENDING, (pid,)),
                           appts=db.query(P_APPTS, (pid,)), timings=db.query(TIMINGS),
                           doctors=db.query(Q.PHYSICIAN_CHOICES)[1], doc=doc, ds=ds, slots=slots,
                           today=datetime.date.today().isoformat())


@app.route("/portal/book", methods=["POST"])
@access("Patient")
def portal_book():
    f = request.form

    def work():
        doc, day, label = positive_int(f.get("doctor", ""), "Doctor"), parse_date(f.get("date")), parse_time(f.get("time"))
        if label not in free_slots(doc, day):
            raise ValueError("That slot is no longer available. Please pick another.")
        db.execute(Q.BOOK_APPOINTMENT, (session["patient_id"], doc, session["user_id"], day.isoformat(), label,
                                        f.get("reason", "").strip() or None))
    attempt(work, "Appointment booked. You can see it under My appointments.")
    return redirect(url_for("portal"))


@app.route("/portal/password", methods=["POST"])
@access("Patient")
def portal_password():
    f = request.form

    def work():
        rows = db.query(Q.LOGIN, (str(session["patient_id"]),))[1]
        if not rows or not hmac.compare_digest(rows[0][3], sha(f.get("current", ""))):
            raise ValueError("Your current password is wrong.")
        check_new_password(f.get("new", ""), f.get("confirm", ""))
        db.execute(SET_PASSWORD, (sha(f["new"]), session["user_id"]))
    attempt(work, "Password changed.")
    return redirect(url_for("portal"))


@app.route("/patient/forgot", methods=["GET", "POST"])
def forgot():
    if request.method == "POST":
        pid, channel = request.form.get("pid", "").strip(), request.form.get("channel")

        def work():
            if not pid.isdigit() or channel not in ("email", "phone"):
                raise ValueError("Enter your Patient ID and choose email or phone.")
            rows = db.query(BY_ID, (int(pid),))[1]
            dest = rows and (rows[0][6] if channel == "email" else rows[0][5])
            mode = send_otp(int(pid), channel, dest) if dest else None
            demo = " (Demo mode: the code is printed in the server window.)" if mode == "demo" else ""
            flash("If these details match our records, a one-time code has been sent." + demo, "ok")
            return True
        if attempt(work):
            return redirect(url_for("verify"))
    return render_template("forgot.html")


@app.route("/patient/verify", methods=["GET", "POST"])
def verify():
    if request.method == "POST":
        f = request.form

        def work():
            pid = positive_int(f.get("pid", ""), "Patient ID")
            otp = OTPS.get(pid)
            if not otp or time.time() > otp["exp"] or otp["tries"] >= 5:
                raise ValueError("The code is invalid or has expired. Please request a new one.")
            otp["tries"] += 1
            if not hmac.compare_digest(otp["h"], sha(f.get("code", "").strip())):
                raise ValueError("That code is not correct.")
            check_new_password(f.get("new", ""), f.get("confirm", ""))
            uid = db.query(PATIENT_ACCT, (pid,))[1][0][0]
            db.execute(SET_PASSWORD, (sha(f["new"]), uid))
            OTPS.pop(pid, None)
            flash("Password changed. You can log in now.", "ok")
            return True
        if attempt(work):
            return redirect(url_for("patient_login"))
    return render_template("verify.html")


# ---- register + book in one step (public page and staff tab) ------------------------
@app.route("/register", methods=["GET", "POST"])
def register():
    role = session.get("role")
    if role and role not in ("Receptionist", "Administrator"):
        abort(403)
    if request.method == "POST":
        f = request.form

        def work():
            doc, day, label = positive_int(f.get("doctor", ""), "Doctor"), parse_date(f.get("date"), "Appointment date"), parse_time(f.get("time"))
            if label not in free_slots(doc, day):      # checked first, so no patient is created for nothing
                raise ValueError("That time is not available. Choose a time inside the doctor's timings (see the table).")
            pid = add_patient(f)
            temp = issue_portal_password(pid)
            uid = db.query(PATIENT_ACCT, (pid,))[1][0][0]
            db.execute(Q.BOOK_APPOINTMENT, (pid, doc, session.get("user_id") or uid, day.isoformat(), label,
                                            f.get("reason", "").strip() or None))
            return pid, temp, day, label
        res = attempt(work)
        if res:
            pid, temp, day, label = res
            flash(f"Registered and booked for {day} at {label}. Patient ID: {pid}. Temporary password: {temp}. "
                  "Please note these down.", "ok")
            return redirect(url_for("register") if role else url_for("patient_login"))
    return render_template("register.html", doctors=db.query(Q.PHYSICIAN_CHOICES)[1], timings=db.query(TIMINGS),
                           today=datetime.date.today().isoformat(), form=request.form)


if __name__ == "__main__":
    app.run(debug=False, host="127.0.0.1", port=5000)
