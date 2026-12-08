import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Response } from 'express';
import { createSessionToken, requireAuth } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';
import {
  HttpError,
  bookAppointmentDb,
  createPatientRecordDb,
  createStaffAccountDb,
  createTestOrderDb,
  enterLabResultDb,
  getDatabaseSnapshotForUser,
  getUserById,
  loginWithCredentialsDb,
  registerPatientPublicDb,
  togglePhysicianActiveDb,
  toggleUserActiveDb,
  updateAppointmentDb,
  updateSampleStatusDb,
} from './src/db/queries.ts';
import type { UserAccount, UserRole } from './src/types/meditrace.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const hasValidPgEnv =
  typeof process.env.DATABASE_URL === 'string' &&
  /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL);
dotenv.config({ path: path.resolve(__dirname, '.env.local'), override: !hasValidPgEnv });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT) || 3000;

interface AuthedDbRequest extends AuthRequest {
  dbUser?: UserAccount;
}

const loadDbUser = async (req: AuthedDbRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.sessionUser?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: Missing session identity' });
    }
    const dbUser = await getUserById(userId);
    if (!dbUser) {
      return res.status(401).json({ error: 'Session account no longer exists.' });
    }
    if (!dbUser.is_active) {
      return res.status(403).json({ error: 'This account is inactive.' });
    }
    req.dbUser = dbUser;
    next();
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('Failed to resolve authenticated user:', err);
    return res.status(500).json({ error: 'Unable to verify user profile.' });
  }
};

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedDbRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser || !roles.includes(req.dbUser.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions for this action.' });
    }
    next();
  };
}

function handleRouteError(res: Response, err: unknown, fallback: string) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(fallback, err);
  return res.status(500).json({
    error: err instanceof Error ? err.message : fallback,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Credential login (Staff username or Patient ID / username + password)
  app.post('/api/auth/login', async (req, res: Response) => {
    try {
      const identifier = String(req.body?.identifier || '');
      const password = String(req.body?.password || '');
      const portalType = req.body?.portalType === 'staff' ? 'staff' : 'patient';

      const user = await loginWithCredentialsDb({ identifier, password, portalType });
      const token = createSessionToken(user.user_id, user.role);
      const snapshot = await getDatabaseSnapshotForUser(user);
      res.json({ token, user, db: snapshot });
    } catch (err) {
      handleRouteError(res, err, 'Login failed');
    }
  });

  // Public Patient self-registration
  app.post('/api/auth/register', async (req, res: Response) => {
    try {
      const { user, patient } = await registerPatientPublicDb({
        first_name: String(req.body?.first_name || ''),
        last_name: String(req.body?.last_name || ''),
        date_of_birth: String(req.body?.date_of_birth || ''),
        gender: req.body?.gender || 'Other',
        phone: String(req.body?.phone || ''),
        email: req.body?.email ? String(req.body.email) : undefined,
        address: req.body?.address ? String(req.body.address) : undefined,
        password: String(req.body?.password || ''),
      });
      const token = createSessionToken(user.user_id, user.role);
      const snapshot = await getDatabaseSnapshotForUser(user);
      res.status(201).json({ token, user, patient, db: snapshot });
    } catch (err) {
      handleRouteError(res, err, 'Registration failed');
    }
  });

  app.get('/api/bootstrap', requireAuth, loadDbUser, async (req: AuthedDbRequest, res: Response) => {
    try {
      const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
      res.json({ user: req.dbUser, db: snapshot });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch clinic data');
    }
  });

  // Patients
  app.post(
    '/api/patients',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator', 'Receptionist', 'Patient'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const result = await createPatientRecordDb(req.body, req.dbUser!);
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.status(201).json({ ...result, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to register patient');
      }
    }
  );

  // Appointments
  app.post(
    '/api/appointments',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator', 'Receptionist', 'Patient'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const appointment = await bookAppointmentDb(
          {
            patient_id: Number(req.body.patient_id),
            physician_id: Number(req.body.physician_id),
            appointment_date: String(req.body.appointment_date || ''),
            start_time: String(req.body.start_time || ''),
            reason: req.body.reason,
            booking_source: req.body.booking_source || 'Call',
            initialStatus: req.body.initialStatus,
          },
          req.dbUser!
        );
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.status(201).json({ appointment, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to book appointment');
      }
    }
  );

  app.patch(
    '/api/appointments/:id',
    requireAuth,
    loadDbUser,
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid appointment ID.' });
        }
        const appointment = await updateAppointmentDb(id, req.body, req.dbUser!);
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.json({ appointment, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to update appointment');
      }
    }
  );

  // Laboratory: Orders, Samples, Results
  app.post(
    '/api/orders',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator', 'Physician'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const created = await createTestOrderDb({
          appointment_id: Number(req.body.appointment_id),
          test_type_id: Number(req.body.test_type_id),
          clinical_note: req.body.clinical_note,
        });
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.status(201).json({ ...created, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to order lab test');
      }
    }
  );

  app.patch(
    '/api/samples/:id',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator', 'LabTechnician'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const sampleId = Number(req.params.id);
        if (!Number.isInteger(sampleId) || sampleId <= 0) {
          return res.status(400).json({ error: 'Invalid sample ID.' });
        }
        const sample = await updateSampleStatusDb(sampleId, req.body.status, req.dbUser!.user_id);
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.json({ sample, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to update sample');
      }
    }
  );

  app.post(
    '/api/results',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator', 'LabTechnician'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const result = await enterLabResultDb({
          order_id: Number(req.body.order_id),
          result_value: String(req.body.result_value || ''),
          flag: req.body.flag || 'Normal',
          remarks: req.body.remarks,
          entered_by: req.dbUser!.user_id,
        });
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.status(201).json({ result, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to record lab result');
      }
    }
  );

  // Staff Management (Administrator only)
  app.post(
    '/api/staff',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const staffUser = await createStaffAccountDb({
          full_name: String(req.body.full_name || ''),
          username: String(req.body.username || ''),
          email: req.body.email,
          password: String(req.body.password || ''),
          role: req.body.role,
          specialization: req.body.specialization,
          phone: req.body.phone,
        });
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.status(201).json({ staffUser, db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to create staff account');
      }
    }
  );

  app.patch(
    '/api/staff/:id/toggle',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const userId = Number(req.params.id);
        if (!Number.isInteger(userId) || userId <= 0) {
          return res.status(400).json({ error: 'Invalid staff user ID.' });
        }
        await toggleUserActiveDb(userId);
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.json({ db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to toggle staff account');
      }
    }
  );

  app.patch(
    '/api/physicians/:id/toggle',
    requireAuth,
    loadDbUser,
    requireRoles('Administrator'),
    async (req: AuthedDbRequest, res: Response) => {
      try {
        const physicianId = Number(req.params.id);
        if (!Number.isInteger(physicianId) || physicianId <= 0) {
          return res.status(400).json({ error: 'Invalid physician ID.' });
        }
        await togglePhysicianActiveDb(physicianId);
        const snapshot = await getDatabaseSnapshotForUser(req.dbUser!);
        res.json({ db: snapshot });
      } catch (err) {
        handleRouteError(res, err, 'Failed to toggle physician');
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediTrace server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
