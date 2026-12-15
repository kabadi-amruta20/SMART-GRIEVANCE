import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  ClipboardList,
  MessageSquare,
  Paperclip,
  Search,
  Star,
  Users,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type {
  AdminFeedbackItem,
  AdminUserSummary,
  AuthUser,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  Department,
  PublicStats,
} from '../types/grievance';
import {
  formatDateTime,
  formatShortDate,
  StatusHistoryTimeline,
  StatusIndicator,
} from './StatusIndicator';

type AdminTab = 'complaints' | 'users' | 'feedback' | 'departments';

interface AdminDashboardProps {
  user: AuthUser;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onDataChanged: () => void;
}

const ALL_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
];

export function AdminDashboard({
  user,
  onNotify,
  onDataChanged,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('complaints');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [usersList, setUsersList] = useState<AdminUserSummary[]>([]);
  const [feedbackList, setFeedbackList] = useState<AdminFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterCategory, setFilterCategory] = useState('');

  // Selected complaint management drawer
  const [managing, setManaging] = useState<ComplaintRecord | null>(null);
  const [editStatus, setEditStatus] = useState<ComplaintStatus>('Submitted');
  const [editDeptId, setEditDeptId] = useState<string>('');
  const [editRemarks, setEditRemarks] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/dashboard');
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Failed to load admin overview.');
        return;
      }
      setStats(data.stats);
      setDepartments(data.departments ?? []);
      setCategories(data.categories ?? []);
    } catch {
      onNotify('error', 'Unable to reach admin overview API.');
    }
  }, [onNotify]);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (filterStatus !== 'All') params.set('status', filterStatus);
      if (filterDepartment) params.set('departmentId', filterDepartment);
      if (filterCategory) params.set('categoryId', filterCategory);

      const res = await authFetch(`/api/admin/complaints?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Failed to load complaints queue.');
        return;
      }
      setComplaints(data.complaints ?? []);
    } catch {
      onNotify('error', 'Failed to load complaints queue.');
    } finally {
      setLoading(false);
    }
  }, [search, filterStatus, filterDepartment, filterCategory, onNotify]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/users');
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Failed to load users.');
        return;
      }
      setUsersList(data.users ?? []);
    } catch {
      onNotify('error', 'Failed to load registered users.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/feedback');
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Failed to load feedback.');
        return;
      }
      setFeedbackList(data.feedback ?? []);
    } catch {
      onNotify('error', 'Failed to load citizen feedback.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'complaints') {
      void loadComplaints();
    } else if (activeTab === 'users') {
      void loadUsers();
    } else if (activeTab === 'feedback') {
      void loadFeedback();
    }
  }, [activeTab, loadComplaints, loadUsers, loadFeedback]);

  const openManagePanel = (record: ComplaintRecord) => {
    setManaging(record);
    setEditStatus(record.status);
    setEditDeptId(String(record.departmentId));
    setEditRemarks(record.adminRemarks ?? '');
  };

  const handleSaveAdminUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!managing) return;
    setSavingUpdate(true);
    try {
      const res = await authFetch(`/api/admin/complaints/${managing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          departmentId: Number(editDeptId),
          remarks: editRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Failed to update complaint.');
        return;
      }

      const updated: ComplaintRecord = data.complaint;
      setManaging(updated);
      setComplaints((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      onNotify(
        'success',
        `Updated ${updated.complaintCode} to ${updated.status}.`,
      );
      onDataChanged();
      await loadOverview();
    } catch {
      onNotify('error', 'Network error while saving update.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setFilterStatus('All');
    setFilterDepartment('');
    setFilterCategory('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Admin Sidebar */}
        <aside className="lg:w-60 shrink-0 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <p className="text-xs font-medium text-blue-700">Administration</p>
            <p className="mt-1 font-display text-base font-semibold text-slate-900 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {user.adminDesignation || 'Grievance Officer'}
              {user.adminEmployeeCode ? ` · ${user.adminEmployeeCode}` : ''}
            </p>
          </div>

          <nav aria-label="Admin sections" className="flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('complaints')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'complaints'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Complaints Queue</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'users'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Registered Users</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('feedback')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'feedback'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Citizen Feedback</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('departments')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'departments'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Departments</span>
            </button>
          </nav>
        </aside>

        {/* Main Admin Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Top KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-lg p-5">
            <div>
              <p className="text-xs text-slate-500">Total Complaints</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {stats ? stats.totalComplaints : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Pending Review</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {stats ? stats.pendingComplaints : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">In Progress</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                {stats ? stats.inProgressComplaints : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Resolved</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {stats ? stats.resolvedComplaints : '—'}
              </p>
            </div>
          </div>

          {/* View 1: Complaints Queue */}
          {activeTab === 'complaints' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    Complaints Management Queue
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Search by Complaint ID, filter by department or status, and record official
                    officer actions.
                  </p>
                </div>
                {(search || filterStatus !== 'All' || filterDepartment || filterCategory) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-blue-700 hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Filter Toolbar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-lg p-4">
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Complaint ID, title, citizen..."
                    aria-label="Search complaints"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:border-blue-700"
                  />
                </div>
                <select
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:border-blue-700"
                >
                  <option value="All">All Statuses</option>
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by department"
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:border-blue-700"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by category"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:border-blue-700"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Compact Data Table */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">Complaint ID</th>
                      <th className="py-3 px-4">Subject & Citizen</th>
                      <th className="py-3 px-4 whitespace-nowrap">Department</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">Updated</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                          Loading complaints queue...
                        </td>
                      </tr>
                    ) : complaints.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                          No complaints match the current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      complaints.map((item) => (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            managing?.id === item.id ? 'bg-blue-50/50' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {item.complaintCode}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <p className="font-medium text-slate-900 truncate">{item.title}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.citizenName} · {item.categoryName}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {item.departmentName}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <StatusIndicator status={item.status} />
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right whitespace-nowrap tabular-nums">
                            {formatShortDate(item.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openManagePanel(item)}
                              className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Admin Complaint Management Panel */}
              {managing && (
                <div className="bg-white border border-slate-300 rounded-lg p-6 sm:p-8 space-y-6">
                  <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {managing.complaintCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{managing.categoryName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{managing.priority} Priority</span>
                      </div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        {managing.title}
                      </h2>
                      <p className="text-xs text-slate-600">
                        Filed by {managing.citizenName}
                        {managing.citizenEmail ? ` (${managing.citizenEmail})` : ''}
                        {managing.citizenPhone ? ` · ${managing.citizenPhone}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManaging(null)}
                      aria-label="Close management panel"
                      className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-6 space-y-4">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-500">
                          Citizen Description
                        </h3>
                        <p className="mt-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {managing.description}
                        </p>
                      </div>
                      {managing.location && (
                        <div>
                          <h3 className="text-xs font-semibold text-slate-500">Location</h3>
                          <p className="mt-1 text-sm text-slate-800">{managing.location}</p>
                        </div>
                      )}
                      {managing.attachmentPath && (
                        <div>
                          <h3 className="text-xs font-semibold text-slate-500 mb-1">
                            Attached Evidence
                          </h3>
                          <a
                            href={`/api/attachments/${encodeURIComponent(
                              managing.attachmentPath,
                            )}?code=${encodeURIComponent(managing.complaintCode)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
                          >
                            <Paperclip className="h-4 w-4" aria-hidden="true" />
                            <span>{managing.attachmentName || 'Download Attachment'}</span>
                          </a>
                        </div>
                      )}
                    </div>

                    <form
                      onSubmit={handleSaveAdminUpdate}
                      className="lg:col-span-6 space-y-4 lg:border-l lg:border-slate-200 lg:pl-8"
                    >
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Update Assignment & Status
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="adm-dept"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Assigned Department
                          </label>
                          <select
                            id="adm-dept"
                            value={editDeptId}
                            onChange={(e) => setEditDeptId(e.target.value)}
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-blue-700"
                          >
                            {departments.map((dept) => (
                              <option key={dept.id} value={dept.id}>
                                {dept.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="adm-status"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Complaint Status
                          </label>
                          <select
                            id="adm-status"
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(e.target.value as ComplaintStatus)
                            }
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-blue-700"
                          >
                            {ALL_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="adm-remarks"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Official Remarks & Response
                        </label>
                        <textarea
                          id="adm-remarks"
                          rows={4}
                          required
                          value={editRemarks}
                          onChange={(e) => setEditRemarks(e.target.value)}
                          placeholder="Record field inspection findings, crew dispatch details, or closure confirmation..."
                          className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingUpdate}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {savingUpdate ? 'Saving Update...' : 'Save Status & Remark'}
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-slate-200">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Case Audit History
                    </h3>
                    <StatusHistoryTimeline items={managing.history} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* View 2: Registered Users */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Registered Users
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  All citizens and administrative accounts registered in the system.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4 text-right">Complaints</th>
                      <th className="py-3 px-4 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {u.name}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{u.email}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {u.phone || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 capitalize">
                          {u.role}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-900 text-right tabular-nums">
                          {u.complaintCount}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right whitespace-nowrap tabular-nums">
                          {formatShortDate(u.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* View 3: Citizen Feedback */}
          {activeTab === 'feedback' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    Citizen Service Feedback
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Post-resolution ratings and service comments submitted by citizens.
                  </p>
                </div>
                {stats && stats.feedbackCount > 0 && (
                  <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    Average Rating: {stats.avgRating.toFixed(1)} / 5 ({stats.feedbackCount} reviews)
                  </p>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                {feedbackList.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No citizen feedback entries have been submitted yet.
                  </p>
                ) : (
                  feedbackList.map((fb) => (
                    <div key={fb.id} className="p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-900">
                            {fb.complaintCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{fb.departmentName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{fb.citizenName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDateTime(fb.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`h-4 w-4 ${
                                s <= fb.rating
                                  ? 'fill-amber-500 text-amber-500'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                          <span className="ml-1.5 font-mono text-xs font-semibold text-slate-900">
                            {fb.rating}/5
                          </span>
                        </div>
                      </div>
                      <p className="text-sm font-medium text-slate-900">{fb.complaintTitle}</p>
                      <p className="text-sm text-slate-700">{fb.comments}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* View 4: Departments & Categories */}
          {activeTab === 'departments' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Departments & Complaint Categories
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Active municipal departments, SLA targets, and category routing mappings.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4 text-right">SLA Target</th>
                      <th className="py-3 px-4 text-right">Cases</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {departments.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                          {d.code}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{d.name}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">{d.contactEmail}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 text-right tabular-nums">
                          {d.slaHours}h
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-900 text-right tabular-nums">
                          {d.complaintCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Complaint Category</th>
                      <th className="py-3 px-4">Default Department</th>
                      <th className="py-3 px-4 text-right">Cases</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {categories.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {c.defaultDepartmentName || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-900 text-right tabular-nums">
                          {c.complaintCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
