"""MediTrace - Clinic Appointment & Lab Sample Tracking System (Tkinter GUI)."""
import datetime
import hashlib
import tkinter as tk
from tkinter import ttk, messagebox

import mysql.connector

import db
import queries as Q

ROLE_TABS = {
    "Administrator": ["Patients", "Appointments", "Test Orders", "Lab Samples",
                      "Results", "Patient History", "Reports"],
    "Receptionist":  ["Patients", "Appointments", "Patient History"],
    "Physician":     ["Patients", "Appointments", "Test Orders", "Patient History"],
    "LabTechnician": ["Lab Samples", "Results", "Patient History"],
}


# ------------------------------------------------------------------ helpers
def fmt(v):
    if v is None:
        return ""
    if isinstance(v, datetime.timedelta):
        s = int(v.total_seconds())
        return f"{s // 3600:02d}:{(s % 3600) // 60:02d}"
    return str(v)


def run(fn):
    """Decorator: show database errors in a message box instead of crashing."""
    def wrapper(*a, **kw):
        try:
            return fn(*a, **kw)
        except mysql.connector.Error as e:
            if e.errno == 1062:
                messagebox.showerror("Duplicate", "That record already exists "
                                     "(e.g. the physician is already booked for that slot, "
                                     "or the test is already ordered for this visit).")
            elif e.errno == 1644 or "sample has not been collected" in str(e):
                messagebox.showerror("Not allowed", "Cannot record a result: the sample has not been collected.")
            else:
                messagebox.showerror("Database error", str(e))
        except ValueError as e:
            messagebox.showwarning("Check input", str(e))
    return wrapper


class Grid(ttk.Frame):
    """A Treeview table with scrollbars."""
    def __init__(self, parent, height=12):
        super().__init__(parent)
        self.tree = ttk.Treeview(self, show="headings", height=height)
        vs = ttk.Scrollbar(self, orient="vertical", command=self.tree.yview)
        hs = ttk.Scrollbar(self, orient="horizontal", command=self.tree.xview)
        self.tree.configure(yscrollcommand=vs.set, xscrollcommand=hs.set)
        self.tree.grid(row=0, column=0, sticky="nsew")
        vs.grid(row=0, column=1, sticky="ns")
        hs.grid(row=1, column=0, sticky="ew")
        self.rowconfigure(0, weight=1)
        self.columnconfigure(0, weight=1)

    def load(self, cols, rows):
        self.tree.delete(*self.tree.get_children())
        self.tree["columns"] = cols
        for c in cols:
            self.tree.heading(c, text=c.replace("_", " ").title())
            self.tree.column(c, width=max(90, min(220, len(c) * 11)), anchor="w")
        for r in rows:
            self.tree.insert("", "end", values=[fmt(x) for x in r])

    def selected(self):
        sel = self.tree.selection()
        return self.tree.item(sel[0], "values") if sel else None


class Choice(ttk.Combobox):
    """Read-only dropdown holding (id, label) pairs."""
    def __init__(self, parent, width=34):
        super().__init__(parent, state="readonly", width=width)
        self.items = []

    def fill(self, rows):
        self.items = list(rows)
        self["values"] = [r[1] for r in self.items]
        self.set("")

    def value(self, what="id"):
        i = self.current()
        if i < 0:
            raise ValueError("Please choose a value from every dropdown.")
        return self.items[i][0] if what == "id" else self.items[i]


def labeled(parent, row, col, text, widget):
    ttk.Label(parent, text=text).grid(row=row, column=col * 2, sticky="e", padx=(8, 3), pady=3)
    widget.grid(row=row, column=col * 2 + 1, sticky="w", padx=(0, 8), pady=3)
    return widget


def need(value, name):
    if not value.strip():
        raise ValueError(f"{name} is required.")
    return value.strip()


# --------------------------------------------------------------------- tabs
class Tab(ttk.Frame):
    def __init__(self, parent, app):
        super().__init__(parent, padding=6)
        self.app = app

    def refresh(self):
        pass


class PatientsTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        top = ttk.Frame(self); top.pack(fill="x")
        ttk.Label(top, text="Search name / phone:").pack(side="left")
        self.search = ttk.Entry(top, width=25); self.search.pack(side="left", padx=4)
        ttk.Button(top, text="Search", command=self.refresh).pack(side="left")
        ttk.Button(top, text="Show all", command=self.clear).pack(side="left", padx=4)
        self.grid_ = Grid(self); self.grid_.pack(fill="both", expand=True, pady=6)

        ttk.Label(self, text="Register new patient", font=("", 10, "bold")).pack(anchor="w")
        f = ttk.Frame(self); f.pack(fill="x")
        self.first = labeled(f, 0, 0, "First name", ttk.Entry(f, width=18))
        self.last = labeled(f, 0, 1, "Last name", ttk.Entry(f, width=18))
        self.dob = labeled(f, 0, 2, "DOB (YYYY-MM-DD)", ttk.Entry(f, width=14))
        self.phone = labeled(f, 1, 0, "Phone", ttk.Entry(f, width=18))
        self.email = labeled(f, 1, 1, "Email", ttk.Entry(f, width=18))
        self.gender = labeled(f, 1, 2, "Gender", ttk.Combobox(f, values=["Male", "Female", "Other"],
                                                              state="readonly", width=11))
        self.gender.set("Male")
        self.addr = labeled(f, 2, 0, "Address", ttk.Entry(f, width=45))
        self.addr.grid(columnspan=3)
        ttk.Button(self, text="Add patient", command=self.add).pack(anchor="w", padx=8, pady=4)

    def clear(self):
        self.search.delete(0, "end"); self.refresh()

    @run
    def refresh(self):
        s = f"%{self.search.get().strip()}%"
        self.grid_.load(*db.query(Q.PATIENTS, (s, s)))

    @run
    def add(self):
        dob = need(self.dob.get(), "Date of birth")
        datetime.datetime.strptime(dob, "%Y-%m-%d")
        db.execute(Q.ADD_PATIENT, (need(self.first.get(), "First name"), need(self.last.get(), "Last name"),
                                   dob, self.gender.get(), need(self.phone.get(), "Phone"),
                                   self.email.get().strip() or None, self.addr.get().strip() or None))
        for e in (self.first, self.last, self.dob, self.phone, self.email, self.addr):
            e.delete(0, "end")
        messagebox.showinfo("Saved", "Patient registered.")
        self.refresh()


class AppointmentsTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        self.grid_ = Grid(self); self.grid_.pack(fill="both", expand=True)
        act = ttk.Frame(self); act.pack(fill="x", pady=4)
        ttk.Label(act, text="Selected appointment:").pack(side="left")
        for txt, st in (("Check-in", "Checked-In"), ("Completed", "Completed"),
                        ("Cancel", "Cancelled"), ("No-show", "No-Show")):
            ttk.Button(act, text=txt, command=lambda s=st: self.set_status(s)).pack(side="left", padx=2)
        if app.role in ("Physician", "Administrator"):
            ttk.Label(act, text="   Diagnosis:").pack(side="left")
            self.diag = ttk.Entry(act, width=40); self.diag.pack(side="left")
            ttk.Button(act, text="Save diagnosis", command=self.save_diag).pack(side="left", padx=4)

        if app.role in ("Receptionist", "Administrator"):
            ttk.Label(self, text="Book appointment", font=("", 10, "bold")).pack(anchor="w")
            f = ttk.Frame(self); f.pack(fill="x")
            self.patient = labeled(f, 0, 0, "Patient", Choice(f))
            self.doctor = labeled(f, 0, 1, "Physician", Choice(f, 26))
            self.date = labeled(f, 1, 0, "Date (YYYY-MM-DD)", ttk.Entry(f, width=14))
            self.time = labeled(f, 1, 1, "Time (HH:MM)", ttk.Entry(f, width=8))
            self.reason = labeled(f, 2, 0, "Reason", ttk.Entry(f, width=36))
            self.date.insert(0, datetime.date.today().isoformat())
            ttk.Button(self, text="Book appointment", command=self.book).pack(anchor="w", padx=8, pady=4)

    @run
    def refresh(self):
        pid = self.app.physician_id
        self.grid_.load(*db.query(Q.APPOINTMENTS, (pid, pid)))
        if hasattr(self, "patient"):
            self.patient.fill(db.query(Q.PATIENT_CHOICES)[1])
            self.doctor.fill(db.query(Q.PHYSICIAN_CHOICES)[1])

    def _sel(self):
        row = self.grid_.selected()
        if not row:
            raise ValueError("Select an appointment in the table first.")
        return row[0]

    @run
    def set_status(self, status):
        db.execute(Q.SET_APPT_STATUS, (status, self._sel())); self.refresh()

    @run
    def save_diag(self):
        db.execute(Q.SET_DIAGNOSIS, (need(self.diag.get(), "Diagnosis"), self._sel()))
        self.diag.delete(0, "end"); self.refresh()

    @run
    def book(self):
        pat, doc = self.patient.value(), self.doctor.value()
        d = need(self.date.get(), "Date"); datetime.datetime.strptime(d, "%Y-%m-%d")
        t = need(self.time.get(), "Time"); datetime.datetime.strptime(t, "%H:%M")
        db.execute(Q.BOOK_APPOINTMENT, (pat, doc, self.app.user_id, d, t, self.reason.get().strip() or None))
        messagebox.showinfo("Booked", "Appointment booked."); self.refresh()


class OrdersTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        self.grid_ = Grid(self); self.grid_.pack(fill="both", expand=True)
        ttk.Label(self, text="Order a lab test", font=("", 10, "bold")).pack(anchor="w", pady=(6, 0))
        f = ttk.Frame(self); f.pack(fill="x")
        self.appt = labeled(f, 0, 0, "Visit", Choice(f, 60))
        self.test = labeled(f, 1, 0, "Test", Choice(f, 34))
        self.note = labeled(f, 1, 1, "Note", ttk.Entry(f, width=30))
        ttk.Button(self, text="Order test", command=self.order).pack(anchor="w", padx=8, pady=4)

    @run
    def refresh(self):
        pid = self.app.physician_id
        self.grid_.load(*db.query(Q.ORDERS, (pid, pid)))
        _, rows = db.query(Q.APPT_CHOICES, (pid, pid))
        self.appt.fill([(r[0], r[1], r[2]) for r in rows])
        self.test.fill(db.query(Q.TEST_CHOICES)[1])

    @run
    def order(self):
        appt_id, _, doctor_id = self.appt.value("item")
        db.execute(Q.ADD_ORDER, (appt_id, doctor_id, self.test.value(), self.note.get().strip() or None))
        self.note.delete(0, "end")
        messagebox.showinfo("Ordered", "Test ordered. A sample record was created automatically.")
        self.refresh()


class SamplesTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        self.grid_ = Grid(self, height=16); self.grid_.pack(fill="both", expand=True)
        act = ttk.Frame(self); act.pack(fill="x", pady=6)
        ttk.Label(act, text="Mark selected sample as:").pack(side="left")
        for txt, st in (("Collected", "Collected"), ("In Progress", "In Progress"),
                        ("Rejected", "Rejected")):
            ttk.Button(act, text=txt, command=lambda s=st: self.mark(s)).pack(side="left", padx=3)
        ttk.Button(act, text="Refresh", command=self.refresh).pack(side="left", padx=12)

    @run
    def refresh(self):
        self.grid_.load(*db.query(Q.SAMPLES))

    @run
    def mark(self, status):
        row = self.grid_.selected()
        if not row:
            raise ValueError("Select a sample in the table first.")
        db.execute(Q.SET_SAMPLE_STATUS, (status, self.app.user_id, row[0]))
        self.refresh()


class ResultsTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        self.grid_ = Grid(self); self.grid_.pack(fill="both", expand=True)
        ttk.Label(self, text="Enter result", font=("", 10, "bold")).pack(anchor="w", pady=(6, 0))
        f = ttk.Frame(self); f.pack(fill="x")
        self.order = labeled(f, 0, 0, "Test order", Choice(f, 60))
        self.value = labeled(f, 1, 0, "Result value", ttk.Entry(f, width=30))
        self.flag = labeled(f, 1, 1, "Flag", ttk.Combobox(f, values=["Normal", "Low", "High", "Abnormal"],
                                                          state="readonly", width=12))
        self.flag.set("Normal")
        self.remarks = labeled(f, 2, 0, "Remarks", ttk.Entry(f, width=40))
        ttk.Button(self, text="Save result", command=self.save).pack(anchor="w", padx=8, pady=4)

    @run
    def refresh(self):
        self.grid_.load(*db.query(Q.RESULTS))
        self.order.fill(db.query(Q.RESULT_ORDER_CHOICES)[1])

    @run
    def save(self):
        oid = self.order.value()
        db.execute(Q.ADD_RESULT, (oid, need(self.value.get(), "Result value"), self.flag.get(),
                                  self.remarks.get().strip() or None, self.app.user_id))
        self.value.delete(0, "end"); self.remarks.delete(0, "end")
        messagebox.showinfo("Saved", "Result saved; sample and order marked Completed.")
        self.refresh()


class HistoryTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        top = ttk.Frame(self); top.pack(fill="x")
        ttk.Label(top, text="Patient:").pack(side="left")
        self.patient = Choice(top); self.patient.pack(side="left", padx=4)
        ttk.Button(top, text="Show full history", command=self.show).pack(side="left")
        self.grid_ = Grid(self, height=18); self.grid_.pack(fill="both", expand=True, pady=6)

    @run
    def refresh(self):
        self.patient.fill(db.query(Q.PATIENT_CHOICES)[1])

    @run
    def show(self):
        self.grid_.load(*db.query(Q.HISTORY, (self.patient.value(),)))


class ReportsTab(Tab):
    def __init__(self, parent, app):
        super().__init__(parent, app)
        top = ttk.Frame(self); top.pack(fill="x")
        for name, sql in Q.REPORTS.items():
            ttk.Button(top, text=name, command=lambda s=sql: self.show(s)).pack(side="left", padx=3)
        self.grid_ = Grid(self, height=18); self.grid_.pack(fill="both", expand=True, pady=6)

    @run
    def show(self, sql):
        self.grid_.load(*db.query(sql))


TAB_CLASSES = {"Patients": PatientsTab, "Appointments": AppointmentsTab, "Test Orders": OrdersTab,
               "Lab Samples": SamplesTab, "Results": ResultsTab,
               "Patient History": HistoryTab, "Reports": ReportsTab}


# ---------------------------------------------------------------------- app
class App:
    def __init__(self, root):
        self.root = root
        root.title("MediTrace - Clinic Management System")
        root.geometry("1050x640")
        self.user_id = self.full_name = self.role = None
        self.physician_id = None
        self.show_login()

    def clear(self):
        for w in self.root.winfo_children():
            w.destroy()

    def show_login(self):
        self.clear()
        box = ttk.Frame(self.root, padding=30); box.place(relx=0.5, rely=0.45, anchor="center")
        ttk.Label(box, text="MediTrace", font=("", 22, "bold")).grid(row=0, column=0, columnspan=2)
        ttk.Label(box, text="Clinic Appointment & Lab Sample Tracking").grid(row=1, column=0, columnspan=2, pady=(0, 14))
        ttk.Label(box, text="Username").grid(row=2, column=0, sticky="e", pady=4)
        self.u = ttk.Entry(box, width=24); self.u.grid(row=2, column=1, pady=4)
        ttk.Label(box, text="Password").grid(row=3, column=0, sticky="e", pady=4)
        self.p = ttk.Entry(box, width=24, show="*"); self.p.grid(row=3, column=1, pady=4)
        ttk.Button(box, text="Login", command=self.login).grid(row=4, column=0, columnspan=2, pady=12)
        self.u.focus()
        self.root.bind("<Return>", lambda e: self.login())

    @run
    def login(self):
        _, rows = db.query(Q.LOGIN, (self.u.get().strip(),))
        digest = hashlib.sha256(self.p.get().encode()).hexdigest()
        if not rows or rows[0][3] != digest:
            messagebox.showerror("Login failed", "Wrong username or password.")
            return
        self.user_id, self.full_name, self.role = rows[0][:3]
        self.physician_id = None
        if self.role == "Physician":
            r = db.query(Q.PHYSICIAN_OF_USER, (self.user_id,))[1]
            self.physician_id = r[0][0] if r else None
        self.root.unbind("<Return>")
        self.show_main()

    def show_main(self):
        self.clear()
        bar = ttk.Frame(self.root, padding=6); bar.pack(fill="x")
        ttk.Label(bar, text=f"Logged in as: {self.full_name} ({self.role})").pack(side="left")
        ttk.Button(bar, text="Logout", command=self.show_login).pack(side="right")
        self.nb = ttk.Notebook(self.root); self.nb.pack(fill="both", expand=True, padx=6, pady=4)
        self.tabs = []
        for name in ROLE_TABS[self.role]:
            tab = TAB_CLASSES[name](self.nb, self)
            self.nb.add(tab, text=name); self.tabs.append(tab)
        self.nb.bind("<<NotebookTabChanged>>", lambda e: self.nb.nametowidget(self.nb.select()).refresh())
        self.tabs[0].refresh()


if __name__ == "__main__":
    root = tk.Tk()
    App(root)
    root.mainloop()
