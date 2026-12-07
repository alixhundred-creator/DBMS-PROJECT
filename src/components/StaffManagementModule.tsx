import React, { useState } from 'react';
import { ShieldCheck, Stethoscope, UserCog, X } from 'lucide-react';
import { MediTraceDatabase, StaffRole, StaffSubTab } from '../types/meditrace';
import {
  createStaffAccountApi,
  togglePhysicianActiveApi,
  toggleStaffActiveApi,
} from '../lib/api';
import { StatusLabel } from './StatusText';

interface StaffManagementModuleProps {
  db: MediTraceDatabase;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
}

const ROLE_MATRIX = [
  {
    role: 'Administrator',
    modules: 'Home Analytics, Patients (Register, Appointments, Directory & History), Laboratory (Tests, Lab Samples, Results), Reports, Staff Management',
    scope: 'Full clinic & laboratory governance, staff provisioning, and report exports.',
  },
  {
    role: 'Receptionist',
    modules: 'Home Analytics, Patients (Register Patient, Call & Walk-in Appointments, Directory & Patient History)',
    scope: 'Front-desk intake, appointment scheduling, check-in, and portal password resets.',
  },
  {
    role: 'Physician',
    modules: 'Home Analytics, Patients (Appointments, Directory & History), Laboratory (Tests)',
    scope: 'Clinical consultations, diagnosis entry, and ordering diagnostic lab tests for assigned visits.',
  },
  {
    role: 'LabTechnician',
    modules: 'Home Analytics, Laboratory (Lab Samples, Results)',
    scope: 'Specimen barcode verification, sample status progression, and lab result entry.',
  },
];

export const StaffManagementModule: React.FC<StaffManagementModuleProps> = ({
  db,
  onUpdateDb,
}) => {
  const [subTab, setSubTab] = useState<StaffSubTab>('doctors');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('Receptionist');
  const [specialization, setSpecialization] = useState('');
  const [phone, setPhone] = useState('');

  const staffUsers = db.users.filter((u) => u.role !== 'Patient');

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (password.length < 6) {
        throw new Error('Temporary password must be at least 6 characters.');
      }
      const res = await createStaffAccountApi({
        full_name: fullName,
        username,
        email: staffEmail,
        password,
        role,
        specialization,
        phone,
      });
      onUpdateDb(res.db);
      setFullName('');
      setUsername('');
      setStaffEmail('');
      setPassword('');
      setSpecialization('');
      setPhone('');
      setFeedback({ type: 'ok', text: `Staff account "${username}" created successfully.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create staff account.',
      });
    }
  };

  const toggleAccountActive = async (userId: number) => {
    try {
      const res = await toggleStaffActiveApi(userId);
      onUpdateDb(res.db);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update staff status.',
      });
    }
  };

  const toggleDoctorActive = async (physicianId: number) => {
    try {
      const res = await togglePhysicianActiveApi(physicianId);
      onUpdateDb(res.db);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update physician status.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-3xl font-light text-[#14181F] tracking-tight">
            Staff Management
          </h1>
          <p className="text-sm text-[#526071] mt-0.5">
            Doctors &amp; staff directory, user accounts, and role permissions
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-full">
          <button
            type="button"
            onClick={() => setSubTab('doctors')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'doctors'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Doctors &amp; Staff</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('accounts')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'accounts'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>Staff Accounts</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'roles'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Roles &amp; Permissions</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-medium flex items-center justify-between gap-4 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {subTab === 'doctors' && (
        <div className="space-y-6">
          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">Physicians Directory</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Doctor ID</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Specialization</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.physicians.map((doc) => (
                    <tr key={doc.physician_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-tabular">#{doc.physician_id}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#14181F]">{doc.full_name}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{doc.specialization}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">
                        {doc.phone ?? '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={doc.is_active ? 'Active' : 'Inactive'} />
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleDoctorActive(doc.physician_id)}
                          className="px-3 py-1 text-xs font-medium border border-[#D4DDE8] rounded-full hover:border-[#14181F] cursor-pointer"
                        >
                          {doc.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">Clinical &amp; Front-Desk Staff</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Staff ID</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {staffUsers.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-tabular">#{u.user_id}</td>
                      <td className="py-2.5 px-3 font-medium text-[#14181F]">{u.full_name}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{u.role}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={u.is_active ? 'Active' : 'Inactive'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'accounts' && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#14181F]">Create Staff Account</h2>
            <form onSubmit={handleCreateAccount} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Full Name</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Username</label>
                <input value={username} onChange={(e) => setUsername(e.target.value)} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Google Email (for Staff Sign-In)
                </label>
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="staff@gmail.com"
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Temporary Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Role</label>
                <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white">
                  <option value="Receptionist">Receptionist</option>
                  <option value="Physician">Physician</option>
                  <option value="LabTechnician">LabTechnician</option>
                  <option value="Administrator">Administrator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Specialization (for Physician)
                </label>
                <input
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="e.g. Cardiology"
                  required={role === 'Physician'}
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Phone</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          </section>

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">All Staff Accounts</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Full Name</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {staffUsers.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-tabular">#{u.user_id}</td>
                      <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#14181F]">{u.username}</td>
                      <td className="py-2.5 px-3 font-medium text-[#14181F]">{u.full_name}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{u.role}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={u.is_active ? 'Active' : 'Inactive'} />
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleAccountActive(u.user_id)}
                          className="px-3 py-1 text-xs font-medium border border-[#D4DDE8] rounded-full hover:border-[#14181F] cursor-pointer"
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'roles' && (
        <section className="surface-card p-6">
          <h2 className="text-base font-bold text-[#14181F] mb-4">Roles &amp; Permissions Matrix</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Accessible Modules</th>
                  <th className="py-2.5 px-3">Operational Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {ROLE_MATRIX.map((item) => (
                  <tr key={item.role} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-3 font-bold text-[#14181F] whitespace-nowrap">
                      {item.role}
                    </td>
                    <td className="py-3 px-3 text-[#526071]">{item.modules}</td>
                    <td className="py-3 px-3 text-[#526071]">{item.scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
