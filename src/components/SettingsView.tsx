import type { UserAccountRecord, UserRole } from '../types/pim.ts';

interface SettingsViewProps {
  users: UserAccountRecord[];
  currentUserEmail: string | null;
  currentUserRole: UserRole;
  isLiveDatabase: boolean;
  onUpdateUserRole: (userId: number, role: UserRole) => Promise<void>;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

const ROLE_MATRIX: {
  role: UserRole;
  summary: string;
  permissions: string;
}[] = [
  {
    role: 'ADMIN',
    summary: 'Full access to all modules, deletions, user roles, and system settings.',
    permissions: 'Create · Edit · Approve Price Lists · Delete · Manage Roles · Export',
  },
  {
    role: 'MARKETING',
    summary: 'Manage products, suppliers, brands, price list uploads, comparisons, and exports.',
    permissions: 'Create · Edit · Archive · Approve Price Lists · Update Stock · Export',
  },
  {
    role: 'SALES',
    summary: 'Search products, inspect approved prices and stock availability, export Excel.',
    permissions: 'Search · View Prices · View Stock · Export Approved Data',
  },
  {
    role: 'VIEWER',
    summary: 'Read-only access to the centralized catalog and historical records.',
    permissions: 'Read-Only',
  },
];

export function SettingsView({
  users,
  currentUserEmail,
  currentUserRole,
  isLiveDatabase,
  onUpdateUserRole,
  onOpenAuth,
  onSignOut,
}: SettingsViewProps) {
  const isAdmin = currentUserRole === 'ADMIN';

  return (
    <div className="space-y-6">
      {/* Account & Database Session */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Account &amp; Workspace Mode
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {isLiveDatabase && currentUserEmail
                ? `Signed in as ${currentUserEmail} (${currentUserRole}) — changes persist live in PostgreSQL.`
                : 'Currently viewing the interactive sample preview. Sign in with Google or Email to connect directly to the live Cloud SQL PostgreSQL database.'}
            </p>
          </div>
          {isLiveDatabase && currentUserEmail ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Sign In to Live Database
            </button>
          )}
        </div>
      </section>

      {/* Role-Based Access Definitions */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Role-Based Access Control (RBAC)</h3>
          <p className="text-xs text-slate-500">
            Server routes enforce token verification and role permissions on every mutation.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {ROLE_MATRIX.map((r) => (
            <div
              key={r.role}
              className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <span className="font-mono text-xs font-semibold text-slate-900">{r.role}</span>
                <p className="text-xs text-slate-600 mt-0.5">{r.summary}</p>
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap">{r.permissions}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Registered User Directory */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Users &amp; Assigned Roles</h3>
        </div>
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-3 py-2.5 font-medium">Email</th>
                <th className="px-3 py-2.5 font-medium">Joined</th>
                <th className="px-4 py-2.5 font-medium text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{u.displayName}</td>
                  <td className="px-3 py-2.5 text-slate-600">{u.email}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                    {u.createdAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {isAdmin && isLiveDatabase ? (
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        onChange={(e) => onUpdateUserRole(u.id, e.target.value as UserRole)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="MARKETING">MARKETING</option>
                        <option value="SALES">SALES</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                    ) : (
                      <span className="font-mono text-xs font-medium text-slate-800">{u.role}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Core Business Rules Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Data Governance &amp; Currency Rules
        </h3>
        <ul className="grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
          <li>• EUR, USD, and CNY list prices are stored separately with no auto-conversion.</li>
          <li>• Order Codes are strictly text strings to preserve leading zeros and hyphens.</li>
          <li>• Supplier price list uploads never overwrite prices without manual approval.</li>
          <li>• Inventory availability is managed independently from supplier price lists.</li>
          <li>• Every uploaded file, effective date, and price revision is retained in audit logs.</li>
          <li>• Exported Excel files lock ID and Order Code cells as text format (@).</li>
        </ul>
      </section>
    </div>
  );
}
