MediTrace WEB version (Flask) - UPDATED
========================================
Keep app.py, db.py, queries.py, templates\ and static\ in the same project folder.

FIRST TIME SETUP
1. Install dependencies:
   python -m pip install flask mysql-connector-python
2. If you have already installed the database and run meditrace.sql + upgrade_web.sql,
   do NOT run those scripts again.
3. Run the NEW migration file upgrade_dashboard.sql ONCE in MySQL Workbench.
   This adds appointment booking source (Call / Walk-in / Online).
4. Check db.py and make sure the MySQL password matches your local root password.

START
   python app.py
Open:
   http://127.0.0.1:5000

Staff demo logins (if using the supplied sample database):
   admin/admin123
   recep1/recep123
   dr.ahmed/doc123
   tech1/tech123

Patient portal:
   Patient ID (1-6) / pat123
   http://127.0.0.1:5000/patient/login

Notes
- Reports can be exported as CSV (opens in Excel) or printed to PDF using Print > Save as PDF.
- Revenue charts/reports estimate revenue using the configured test prices and test orders;
  they are not a payment ledger because the original database has no payment table.
- Existing SQL database structure is preserved except for the single booking_source column
  added by upgrade_dashboard.sql.
