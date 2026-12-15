import { useEffect, useState, type FormEvent } from 'react';
import { FileText, MapPin, Paperclip, Search, Star } from 'lucide-react';
import { authFetch, getActiveBearerToken } from '../lib/firebase';
import type { ComplaintRecord, PublicStats } from '../types/grievance';
import {
  formatDateTime,
  StatusHistoryTimeline,
  StatusIndicator,
  StatusProgressRail,
} from './StatusIndicator';

interface TrackPageProps {
  initialCode?: string;
  stats: PublicStats | null;
}

export function TrackPage({ initialCode = '', stats }: TrackPageProps) {
  const [queryCode, setQueryCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complaint, setComplaint] = useState<ComplaintRecord | null>(null);

  const performLookup = async (codeToSearch: string) => {
    const trimmed = codeToSearch.trim().toUpperCase();
    if (!trimmed) {
      setError('Please enter a Complaint ID to track.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getActiveBearerToken();
      const response = token
        ? await authFetch(`/api/complaints/track/${encodeURIComponent(trimmed)}`)
        : await fetch(`/api/complaints/track/${encodeURIComponent(trimmed)}`);

      const data = await response.json();
      if (!response.ok) {
        setComplaint(null);
        setError(data.error || 'Complaint not found.');
      } else {
        setComplaint(data.complaint);
      }
    } catch {
      setError('Unable to reach the tracking service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setQueryCode(initialCode);
      void performLookup(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(queryCode);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Track Complaint Status
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your unique Complaint ID to view current progress, assigned department,
          and official officer updates.
        </p>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={queryCode}
              onChange={(e) => setQueryCode(e.target.value)}
              placeholder="Enter Complaint ID (e.g. GRV-2026-1001)"
              aria-label="Complaint ID"
              className="w-full h-11 pl-10 pr-4 font-mono text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-md placeholder:font-sans placeholder:text-slate-400 focus:bg-white focus:border-blue-700"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-11 px-6 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Searching...' : 'Track Complaint'}
          </button>
        </form>

        {stats && stats.sampleCodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 pt-1">
            <span>Recent public sample IDs:</span>
            {stats.sampleCodes.map((sample) => (
              <button
                key={sample.complaintCode}
                type="button"
                onClick={() => {
                  setQueryCode(sample.complaintCode);
                  void performLookup(sample.complaintCode);
                }}
                className="font-mono text-blue-700 hover:underline cursor-pointer"
              >
                {sample.complaintCode} ({sample.status})
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse">
          <div className="h-5 w-40 bg-slate-200 rounded" />
          <div className="h-7 w-2/3 bg-slate-200 rounded" />
          <div className="h-16 w-full bg-slate-100 rounded" />
        </div>
      )}

      {!loading && complaint && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-8">
          {/* Header & Unboxed Metadata */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-900">
                  {complaint.complaintCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{complaint.categoryName}</span>
                <span aria-hidden="true">·</span>
                <span>{complaint.departmentName}</span>
                <span aria-hidden="true">·</span>
                <span>{complaint.priority} Priority</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {complaint.title}
              </h2>
              <p className="text-xs text-slate-500">
                Filed by {complaint.citizenName} on{' '}
                <span className="font-mono tabular-nums">
                  {formatDateTime(complaint.createdAt)}
                </span>
              </p>
            </div>
            <div className="shrink-0">
              <StatusIndicator status={complaint.status} />
            </div>
          </div>

          {/* Stage Progress Rail */}
          <StatusProgressRail status={complaint.status} />

          {/* Description & Metadata Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-2">
            <div className="md:col-span-2 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">Complaint Description</h3>
                <p className="mt-2 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {complaint.description}
                </p>
              </div>

              {complaint.adminRemarks && (
                <div className="pt-4 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Latest Official Response
                  </h3>
                  <p className="mt-2 text-sm text-slate-900 leading-relaxed">
                    {complaint.adminRemarks}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-4 md:border-l md:border-slate-200 md:pl-6 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">Assigned Department</span>
                <span className="font-medium text-slate-900">
                  {complaint.departmentName} ({complaint.departmentCode})
                </span>
              </div>
              {complaint.location && (
                <div>
                  <span className="text-xs text-slate-500 block">Location</span>
                  <span className="inline-flex items-start gap-1.5 text-slate-800 mt-0.5">
                    <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{complaint.location}</span>
                  </span>
                </div>
              )}
              <div>
                <span className="text-xs text-slate-500 block">Last Updated</span>
                <span className="font-mono text-xs text-slate-800 tabular-nums">
                  {formatDateTime(complaint.updatedAt)}
                </span>
              </div>
              {complaint.attachmentPath && (
                <div>
                  <span className="text-xs text-slate-500 block mb-1">Supporting Document</span>
                  <a
                    href={`/api/attachments/${encodeURIComponent(
                      complaint.attachmentPath,
                    )}?code=${encodeURIComponent(complaint.complaintCode)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
                  >
                    <Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[200px]">
                      {complaint.attachmentName || 'View Attachment'}
                    </span>
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Citizen Feedback (if resolved & rated) */}
          {complaint.feedback && (
            <div className="pt-6 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-sm font-semibold text-slate-900">Citizen Resolution Feedback</h3>
                <div className="flex items-center gap-1 text-amber-600">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-4 w-4 ${
                        star <= complaint.feedback!.rating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  ))}
                  <span className="ml-1.5 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {complaint.feedback.rating}/5
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-700">{complaint.feedback.comments}</p>
            </div>
          )}

          {/* Complete Status History */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Status History & Audit Log
            </h3>
            <StatusHistoryTimeline items={complaint.history} />
          </div>
        </div>
      )}

      {!loading && !complaint && !error && (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <FileText className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Look up any complaint in seconds
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Enter a tracking code like <span className="font-mono text-slate-900">GRV-2026-1001</span> above,
            or click one of the recent sample IDs to inspect its complete timeline.
          </p>
        </div>
      )}
    </div>
  );
}
