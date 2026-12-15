import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, LogIn, Paperclip, Upload } from 'lucide-react';
import { authFetch, setMemorySessionToken, signInWithGoogle } from '../lib/firebase';
import type {
  AuthUser,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintRecord,
  Department,
} from '../types/grievance';

export interface ComplaintDraft {
  title: string;
  categoryId: string;
  departmentId: string;
  priority: ComplaintPriority;
  location: string;
  description: string;
}

interface ComplaintFormPageProps {
  user: AuthUser | null;
  departments: Department[];
  categories: ComplaintCategory[];
  draft: ComplaintDraft;
  onDraftChange: (next: ComplaintDraft) => void;
  onAuthenticated: (user: AuthUser, message: string, stayOnSubmit?: boolean) => void;
  onRequireSignIn: () => void;
  onTrackCode: (code: string) => void;
  onOpenDashboard: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onDataChanged: () => void;
}

export function ComplaintFormPage({
  user,
  departments,
  categories,
  draft,
  onDraftChange,
  onAuthenticated,
  onRequireSignIn,
  onTrackCode,
  onOpenDashboard,
  onNotify,
  onDataChanged,
}: ComplaintFormPageProps) {
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [justSubmittedCode, setJustSubmittedCode] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!draft.departmentId && draft.categoryId) {
      const matched = categories.find((c) => String(c.id) === draft.categoryId);
      if (matched?.defaultDepartmentId) {
        onDraftChange({ ...draft, departmentId: String(matched.defaultDepartmentId) });
      }
    }
  }, [categories, draft, onDraftChange]);

  const handleCategoryChange = (nextCategoryId: string) => {
    const matched = categories.find((c) => String(c.id) === nextCategoryId);
    onDraftChange({
      ...draft,
      categoryId: nextCategoryId,
      departmentId: matched?.defaultDepartmentId
        ? String(matched.defaultDepartmentId)
        : draft.departmentId,
    });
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

  const handleQuickGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      setMemorySessionToken(null);
      await signInWithGoogle();
      const res = await authFetch('/api/auth/me');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete Google sign-in.');
      }
      onAuthenticated(data.user, `Signed in as ${data.user.name}. Ready to submit.`, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      onNotify('error', msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!user) {
      onNotify('error', 'Please sign in or create an account to submit your complaint.');
      onRequireSignIn();
      return;
    }

    if (!draft.categoryId || !draft.departmentId) {
      onNotify('error', 'Please select both a complaint category and a department.');
      return;
    }

    setSubmitting(true);
    setJustSubmittedCode(null);

    try {
      const formData = new FormData();
      formData.append('title', draft.title.trim());
      formData.append('categoryId', draft.categoryId);
      formData.append('departmentId', draft.departmentId);
      formData.append('priority', draft.priority);
      formData.append('location', draft.location.trim());
      formData.append('description', draft.description.trim());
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
      onDraftChange({
        title: '',
        categoryId: '',
        departmentId: '',
        priority: 'Normal',
        location: '',
        description: '',
      });
      setAttachment(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      onNotify('success', `Complaint ${created.complaintCode} submitted successfully.`);
      onDataChanged();
    } catch {
      onNotify('error', 'Network error while submitting complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            File a New Complaint
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Describe your civic issue, select the category and responsible department, and attach
            supporting photos or documents to generate a unique tracking ID.
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={onOpenDashboard}
            className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            View My Complaints →
          </button>
        )}
      </div>

      {/* Inline Sign-In Banner when signed out (preserves form draft) */}
      {!user && (
        <div className="p-5 bg-white border border-slate-200 rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              Sign in required to submit
            </p>
            <p className="text-xs text-slate-600">
              You can fill out the complaint details below right now — sign in with Google or your
              account before clicking submit, and your draft will be preserved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={signingIn}
              onClick={handleQuickGoogleSignIn}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {signingIn ? 'Signing in...' : 'Continue with Google'}
            </button>
            <button
              type="button"
              onClick={onRequireSignIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In / Register</span>
            </button>
          </div>
        </div>
      )}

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
                Your complaint has been routed to the selected department for review.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onTrackCode(justSubmittedCode)}
              className="px-4 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
            >
              Track Now
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
            >
              My Dashboard
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5"
      >
        <div>
          <label
            htmlFor="standalone-cmp-title"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Complaint Title
          </label>
          <input
            id="standalone-cmp-title"
            type="text"
            required
            minLength={5}
            maxLength={160}
            value={draft.title}
            onChange={(e) => onDraftChange({ ...draft, title: e.target.value })}
            placeholder="Concise summary of the issue (e.g. Broken streetlight on Oak Avenue)"
            className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="standalone-cmp-category"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Complaint Category
            </label>
            <select
              id="standalone-cmp-category"
              required
              value={draft.categoryId}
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
              htmlFor="standalone-cmp-department"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Department
            </label>
            <select
              id="standalone-cmp-department"
              required
              value={draft.departmentId}
              onChange={(e) => onDraftChange({ ...draft, departmentId: e.target.value })}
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
              htmlFor="standalone-cmp-location"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Location / Street Address
            </label>
            <input
              id="standalone-cmp-location"
              type="text"
              required
              value={draft.location}
              onChange={(e) => onDraftChange({ ...draft, location: e.target.value })}
              placeholder="Street name, landmark, ward number"
              className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
            />
          </div>

          <div>
            <label
              htmlFor="standalone-cmp-priority"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Urgency Level
            </label>
            <select
              id="standalone-cmp-priority"
              value={draft.priority}
              onChange={(e) =>
                onDraftChange({ ...draft, priority: e.target.value as ComplaintPriority })
              }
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
            htmlFor="standalone-cmp-description"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Detailed Description
          </label>
          <textarea
            id="standalone-cmp-description"
            rows={5}
            required
            minLength={15}
            maxLength={3000}
            value={draft.description}
            onChange={(e) => onDraftChange({ ...draft, description: e.target.value })}
            placeholder="Explain what happened, when it started, and any safety hazards or relevant details..."
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:border-blue-700"
          />
        </div>

        <div>
          <label
            htmlFor="standalone-cmp-file"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Supporting Image or Document (optional, max 5 MB)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="standalone-cmp-file"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Choose JPG, PNG, WEBP, or PDF</span>
            </label>
            <input
              ref={fileInputRef}
              id="standalone-cmp-file"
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
                  onClick={() => {
                    setAttachment(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-red-700 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            {user ? `Submitting as ${user.name} (${user.email})` : 'Draft saved while you sign in'}
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {submitting
              ? 'Submitting Complaint...'
              : user
                ? 'Submit Complaint'
                : 'Sign In & Submit'}
          </button>
        </div>
      </form>
    </div>
  );
}
