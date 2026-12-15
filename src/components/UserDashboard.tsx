import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  FilePlus2,
  FileText,
  Paperclip,
  Search,
  Star,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type {
  AuthUser,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  Department,
} from '../types/grievance';
import {
  formatDateTime,
  formatShortDate,
  StatusHistoryTimeline,
  StatusIndicator,
  StatusProgressRail,
} from './StatusIndicator';

type DashboardTab = 'list' | 'new' | 'profile';

interface UserDashboardProps {
  user: AuthUser;
  departments: Department[];
  categories: ComplaintCategory[];
  initialTab?: DashboardTab;
  onTabChange?: (tab: DashboardTab) => void;
  preselectedDepartmentId?: number;
  onUserUpdated: (user: AuthUser) => void;
  onTrackCode: (code: string) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onDataChanged: () => void;
}

const STATUS_FILTERS: Array<'All' | ComplaintStatus> = [
  'All',
  'Submitted',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
];

export function UserDashboard({
  user,
  departments,
  categories,
  initialTab = 'list',
  onTabChange,
  preselectedDepartmentId,
  onUserUpdated,
  onTrackCode,
  onNotify,
  onDataChanged,
}: UserDashboardProps) {
  const [activeTab, setActiveTabState] = useState<DashboardTab>(initialTab);
  const setActiveTab = (tab: DashboardTab) => {
    setActiveTabState(tab);
    onTabChange?.(tab);
  };
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);

  // New complaint form state
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [departmentId, setDepartmentId] = useState<string>(
    preselectedDepartmentId ? String(preselectedDepartmentId) : '',
  );
  const [priority, setPriority] = useState<ComplaintPriority>('Normal');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [justSubmittedCode, setJustSubmittedCode] = useState<string | null>(null);

  // Feedback form state
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setActiveTabState(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (preselectedDepartmentId) {
      setDepartmentId(String(preselectedDepartmentId));
    }
  }, [preselectedDepartmentId]);

  useEffect(() => {
    setProfileName(user.name);
    setProfilePhone(user.phone);
  }, [user]);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

      const res = await authFetch(`/api/complaints/mine?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Unable to load your complaints.');
        return;
      }
      setComplaints(data.complaints ?? []);
    } catch {
      onNotify('error', 'Failed to reach server while loading complaints.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchTerm, onNotify]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  const handleCategoryChange = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId);
    const matched = categories.find((c) => String(c.id) === nextCategoryId);
    if (matched?.defaultDepartmentId) {
      setDepartmentId(String(matched.defaultDepartmentId));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setAttachment(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('error', 'Attachment must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }
    setAttachment(file);
  };

  const handleCreateComplaint = async (e: FormEvent) => {
    e.preventDefault();
    if (!categoryId || !departmentId) {
      onNotify('error', 'Please select both a category and a department.');
      return;
    }
    setSubmitting(true);
    setJustSubmittedCode(null);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('categoryId', categoryId);
      formData.append('departmentId', departmentId);
      formData.append('priority', priority);
      formData.append('location', location.trim());
      formData.append('description', description.trim());
      if (attachment) {
        formData.append('attachment', attachment);
      }

      const res = await authFetch('/api/complaints', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Could not submit complaint.');
        return;
      }

      const created: ComplaintRecord = data.complaint;
      setJustSubmittedCode(created.complaintCode);
      setTitle('');
      setLocation('');
      setDescription('');
      setPriority('Normal');
      setAttachment(null);
      onNotify(
        'success',
        `Complaint ${created.complaintCode} submitted successfully.`,
      );
      onDataChanged();
      await loadComplaints();
    } catch {
      onNotify('error', 'Network error while submitting complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    setSavingFeedback(true);
    try {
      const res = await authFetch(
        `/api/complaints/${selectedComplaint.id}/feedback`,
        {
          method: 'POST',
          body: JSON.stringify({
            rating: feedbackRating,
            comments: feedbackComments,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Could not submit feedback.');
        return;
      }

      const updatedComplaint: ComplaintRecord = {
        ...selectedComplaint,
        feedback: data.feedback,
      };
      setSelectedComplaint(updatedComplaint);
      setComplaints((prev) =>
        prev.map((c) => (c.id === updatedComplaint.id ? updatedComplaint : c)),
      );
      setFeedbackComments('');
      onNotify('success', 'Thank you — your resolution feedback has been recorded.');
      onDataChanged();
    } catch {
      onNotify('error', 'Failed to submit feedback.');
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Profile update failed.');
        return;
      }
      onUserUpdated(data.user);
      onNotify('success', 'Profile details saved.');
    } catch {
      onNotify('error', 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await authFetch('/api/profile/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Password change failed.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      onNotify('success', 'Your password has been updated.');
    } catch {
      onNotify('error', 'Unable to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const totalCount = complaints.length;
  const activeCount = complaints.filter(
    (c) => c.status === 'Submitted' || c.status === 'Under Review' || c.status === 'In Progress',
  ).length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const feedbackGivenCount = complaints.filter((c) => Boolean(c.feedback)).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:w-60 shrink-0 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <p className="text-xs font-medium text-slate-500">Citizen Account</p>
            <p className="mt-1 font-display text-base font-semibold text-slate-900 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>

          <nav aria-label="Citizen workspace" className="flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setSelectedComplaint(null);
                setActiveTab('list');
              }}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>My Complaints</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedComplaint(null);
                setActiveTab('new');
              }}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'new'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>File New Complaint</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedComplaint(null);
                setActiveTab('profile');
              }}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <UserIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Profile Settings</span>
            </button>
          </nav>
        </aside>

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Tab 1: My Complaints List */}
          {activeTab === 'list' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    My Complaints
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Inspect status history, officer responses, and submit feedback after resolution.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  File New Complaint
                </button>
              </div>

              {/* Citizen Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-lg p-5">
                <div>
                  <span className="text-xs text-slate-500">Total Filed</span>
                  <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {totalCount}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Active Cases</span>
                  <p className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                    {activeCount}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Resolved</span>
                  <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                    {resolvedCount}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Feedback Given</span>
                  <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {feedbackGivenCount}
                  </p>
                </div>
              </div>

              {/* Search & Segmented Status Filter */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative w-full md:w-80">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by ID or title..."
                    aria-label="Search my complaints"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {STATUS_FILTERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        statusFilter === st
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Complaint Rows */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {loading ? (
                  <div className="p-6 space-y-4 animate-pulse">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-12 bg-slate-100 rounded" />
                    ))}
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <FileText className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      No complaints found
                    </h2>
                    <p className="text-sm text-slate-600 max-w-md mx-auto">
                      {statusFilter !== 'All' || searchTerm
                        ? 'Try clearing your search or selecting All statuses.'
                        : 'You have not filed any grievances yet. Submit your first complaint to receive a tracking ID.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('new')}
                      className="mt-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                    >
                      File First Complaint
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {complaints.map((item) => (
                      <div
                        key={item.id}
                        className="p-5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-900">
                              {item.complaintCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.categoryName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.departmentName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatShortDate(item.createdAt)}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                            {item.title}
                          </h3>
                          {item.adminRemarks && (
                            <p className="text-xs text-slate-600 truncate">
                              Latest remark: {item.adminRemarks}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-5 shrink-0">
                          <StatusIndicator status={item.status} />
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedComplaint(item);
                              setFeedbackRating(item.feedback?.rating ?? 5);
                              setFeedbackComments(item.feedback?.comments ?? '');
                            }}
                            className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                          >
                            {item.status === 'Resolved' && !item.feedback
                              ? 'View & Rate'
                              : 'Inspect'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Complaint Detail Inspector Panel */}
              {selectedComplaint && (
                <div className="bg-white border border-slate-300 rounded-lg p-6 sm:p-8 space-y-6">
                  <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {selectedComplaint.complaintCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedComplaint.departmentName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedComplaint.priority} Priority</span>
                      </div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        {selectedComplaint.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedComplaint(null)}
                      aria-label="Close complaint details"
                      className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <StatusProgressRail status={selectedComplaint.status} />

                  <div className="space-y-2">
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {selectedComplaint.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                      {selectedComplaint.location && (
                        <span>Location: {selectedComplaint.location}</span>
                      )}
                      <span>
                        Filed: <span className="font-mono">{formatDateTime(selectedComplaint.createdAt)}</span>
                      </span>
                      {selectedComplaint.attachmentPath && (
                        <a
                          href={`/api/attachments/${encodeURIComponent(
                            selectedComplaint.attachmentPath,
                          )}?code=${encodeURIComponent(selectedComplaint.complaintCode)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedComplaint.attachmentName || 'Attachment'}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Feedback Form (for Resolved complaints) */}
                  {selectedComplaint.status === 'Resolved' && (
                    <div className="pt-6 border-t border-slate-200 space-y-4">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {selectedComplaint.feedback
                          ? 'Your Submitted Service Feedback'
                          : 'Rate Resolution & Service Quality'}
                      </h3>

                      {selectedComplaint.feedback ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-4 w-4 ${
                                  s <= selectedComplaint.feedback!.rating
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-slate-300'
                                }`}
                              />
                            ))}
                            <span className="ml-2 font-mono text-xs font-semibold text-slate-800">
                              {selectedComplaint.feedback.rating}/5
                            </span>
                          </div>
                          <p className="text-sm text-slate-700">
                            {selectedComplaint.feedback.comments}
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={handleSubmitFeedback} className="space-y-4 max-w-xl">
                          <div>
                            <span className="block text-sm font-medium text-slate-700 mb-2">
                              Overall Satisfaction Rating
                            </span>
                            <div className="flex items-center gap-2">
                              {[1, 2, 3, 4, 5].map((starVal) => (
                                <button
                                  key={starVal}
                                  type="button"
                                  onClick={() => setFeedbackRating(starVal)}
                                  aria-label={`Rate ${starVal} out of 5 stars`}
                                  className="p-1.5 rounded hover:bg-slate-100 cursor-pointer"
                                >
                                  <Star
                                    className={`h-6 w-6 ${
                                      starVal <= feedbackRating
                                        ? 'fill-amber-500 text-amber-500'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </button>
                              ))}
                              <span className="ml-2 font-mono text-sm font-medium text-slate-700">
                                {feedbackRating} / 5
                              </span>
                            </div>
                          </div>
                          <div>
                            <label
                              htmlFor="feedback-comments"
                              className="block text-sm font-medium text-slate-700 mb-1.5"
                            >
                              Service Comments
                            </label>
                            <textarea
                              id="feedback-comments"
                              rows={3}
                              required
                              minLength={3}
                              value={feedbackComments}
                              onChange={(e) => setFeedbackComments(e.target.value)}
                              placeholder="Share how effectively and promptly the department addressed your issue..."
                              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={savingFeedback}
                            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                          >
                            {savingFeedback ? 'Submitting...' : 'Submit Feedback'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Status History
                    </h3>
                    <StatusHistoryTimeline items={selectedComplaint.history} />
                  </div>
                </div>
              )}
            </>
          )}

          {/* Tab 2: File New Complaint */}
          {activeTab === 'new' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Submit a New Complaint
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Provide accurate details and an optional supporting photo or PDF document.
                  A unique Complaint ID is generated immediately upon submission.
                </p>
              </div>

              {justSubmittedCode && (
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold text-emerald-900">
                        Complaint registered with Tracking ID{' '}
                        <span className="font-mono">{justSubmittedCode}</span>
                      </p>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        Save this reference code to track status updates at any time.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTrackCode(justSubmittedCode)}
                    className="px-4 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Track Now
                  </button>
                </div>
              )}

              <form
                onSubmit={handleCreateComplaint}
                className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5"
              >
                <div>
                  <label
                    htmlFor="cmp-title"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Complaint Title
                  </label>
                  <input
                    id="cmp-title"
                    type="text"
                    required
                    minLength={5}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Concise summary of the issue (e.g. Broken water main outside Ward 4 clinic)"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="cmp-category"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Complaint Category
                    </label>
                    <select
                      id="cmp-category"
                      required
                      value={categoryId}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    >
                      <option value="">Select category...</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-department"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Department
                    </label>
                    <select
                      id="cmp-department"
                      required
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    >
                      <option value="">Select department...</option>
                      {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name} ({dept.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="cmp-location"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Location / Street Address
                    </label>
                    <input
                      id="cmp-location"
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Street name, landmark, ward number"
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-priority"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Urgency Level
                    </label>
                    <select
                      id="cmp-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    >
                      <option value="Low">Low</option>
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cmp-description"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Detailed Description
                  </label>
                  <textarea
                    id="cmp-description"
                    rows={5}
                    required
                    minLength={15}
                    maxLength={3000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain what happened, when it started, and any safety hazards or relevant details..."
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cmp-file"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Supporting Image or Document (optional, max 5 MB)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="cmp-file"
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>Choose JPG, PNG, WEBP, or PDF</span>
                    </label>
                    <input
                      id="cmp-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                    {attachment && (
                      <div className="inline-flex items-center gap-2 text-xs text-slate-700">
                        <Paperclip className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span className="truncate max-w-xs">{attachment.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachment(null)}
                          className="text-red-700 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('list')}
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Submitting Complaint...' : 'Submit Complaint'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Tab 3: Profile Management */}
          {activeTab === 'profile' && (
            <div className="space-y-8 max-w-2xl">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Profile Settings
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Keep your contact details current so municipal departments can reach you regarding
                  your complaints.
                </p>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Personal Details
                </h2>
                <div>
                  <label
                    htmlFor="prof-email"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full h-11 px-3.5 text-sm text-slate-500 bg-slate-100 border border-slate-200 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      minLength={2}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-phone"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Phone Number
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    />
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleSavePassword}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {user.hasPassword ? 'Change Password' : 'Set Account Password'}
                </h2>
                {user.hasPassword && (
                  <div>
                    <label
                      htmlFor="prof-cur-pw"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Current Password
                    </label>
                    <input
                      id="prof-cur-pw"
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                    />
                  </div>
                )}
                <div>
                  <label
                    htmlFor="prof-new-pw"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <input
                    id="prof-new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
                  />
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="px-5 py-2.5 text-sm font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                  >
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
