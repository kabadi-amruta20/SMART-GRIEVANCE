import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2, Search } from 'lucide-react';
import type { AuthUser, Department, PublicStats } from '../types/grievance';

interface LandingPageProps {
  stats: PublicStats | null;
  departments: Department[];
  user: AuthUser | null;
  onStartFiling: (departmentId?: number) => void;
  onTrackCode: (code: string) => void;
  onOpenAuth: () => void;
}

const HERO_IMAGE = '/src/assets/images/hero_civic_portal_1797321459419.jpg';
const DESK_IMAGE = '/src/assets/images/civic_service_desk_1797321456292.jpg';

export function LandingPage({
  stats,
  departments,
  user,
  onStartFiling,
  onTrackCode,
  onOpenAuth,
}: LandingPageProps) {
  const [quickCode, setQuickCode] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  const handleQuickTrack = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quickCode.trim();
    if (!cleaned) return;
    onTrackCode(cleaned);
  };

  return (
    <div className="bg-slate-50">
      {/* Hero Section: Asymmetric 2-column split with stretched visual */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-sm font-medium text-blue-700">
                  Public Grievance Redressal Portal
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
                  Report civic issues online and track every step to resolution
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Submit complaints to municipal departments with supporting photos or
                  documents, receive an instant tracking ID, and follow verified officer
                  updates without visiting an office in person.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onStartFiling()}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>File a Complaint</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Citizen or Admin Sign In
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Complaint ID Lookup */}
              <div className="pt-6 border-t border-slate-200">
                <label
                  htmlFor="hero-track-input"
                  className="block text-sm font-medium text-slate-800 mb-2"
                >
                  Track an existing complaint by ID
                </label>
                <form onSubmit={handleQuickTrack} className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search
                      className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="hero-track-input"
                      type="text"
                      value={quickCode}
                      onChange={(e) => setQuickCode(e.target.value)}
                      placeholder="Enter Complaint ID (e.g. GRV-2026-1001)"
                      className="w-full h-11 pl-10 pr-4 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-md placeholder:font-sans placeholder:text-slate-400 focus:bg-white focus:border-blue-700"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-11 px-5 text-sm font-medium text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Check Status
                  </button>
                </form>

                {stats && stats.sampleCodes.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>Try sample IDs:</span>
                    {stats.sampleCodes.slice(0, 3).map((item) => (
                      <button
                        key={item.complaintCode}
                        type="button"
                        onClick={() => onTrackCode(item.complaintCode)}
                        className="font-mono text-blue-700 hover:underline cursor-pointer"
                      >
                        {item.complaintCode}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="w-full h-72 sm:h-96 lg:h-full min-h-[340px] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 relative">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Modern civic center building welcoming citizens"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-100 text-slate-600">
                    <Building2 className="h-10 w-10 text-slate-400 mb-3" />
                    <p className="font-display font-semibold text-slate-800">
                      Smart Grievance Civic Portal
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column live KPI strip below hero split */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Complaints Filed</p>
              <p className="mt-1.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {stats ? stats.totalComplaints : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Across {departments.length || 6} departments</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Resolved Cases</p>
              <p className="mt-1.5 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
                {stats ? stats.resolvedComplaints : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Verified with officer remarks</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Active In Progress</p>
              <p className="mt-1.5 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
                {stats ? stats.inProgressComplaints + stats.pendingComplaints : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Tracked against SLA targets</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Citizen Service Rating</p>
              <p className="mt-1.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {stats && stats.feedbackCount > 0 ? `${stats.avgRating.toFixed(1)} / 5` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats ? `From ${stats.feedbackCount} post-resolution reviews` : 'Verified feedback'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Numbered Process + Documentary Civic Visual */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-72 lg:h-full min-h-[320px] rounded-lg overflow-hidden border border-slate-200 bg-white">
              {!deskImgFailed ? (
                <img
                  src={DESK_IMAGE}
                  alt="Public service officer reviewing citizen grievance records at a desk"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-slate-500">
                  Municipal Grievance Review Desk
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              How your grievance moves from submission to closure
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Every filing generates a permanent reference ID and audit history shared between
              citizens and the assigned municipal department.
            </p>

            <ol className="mt-8 divide-y divide-slate-200 border-t border-b border-slate-200">
              <li className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                <span className="sm:col-span-4 font-display text-sm font-semibold text-slate-900">
                  01. Register and File
                </span>
                <p className="sm:col-span-8 text-sm text-slate-600">
                  Describe the issue, choose the category and department, attach supporting
                  photos or PDFs, and receive a unique tracking ID immediately.
                </p>
              </li>
              <li className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                <span className="sm:col-span-4 font-display text-sm font-semibold text-slate-900">
                  02. Department Review
                </span>
                <p className="sm:col-span-8 text-sm text-slate-600">
                  Grievance officers verify location details, reassign departments when needed,
                  and move the case to Under Review or In Progress.
                </p>
              </li>
              <li className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                <span className="sm:col-span-4 font-display text-sm font-semibold text-slate-900">
                  03. Live Status Timeline
                </span>
                <p className="sm:col-span-8 text-sm text-slate-600">
                  Enter your Complaint ID anytime to inspect official remarks, timestamps, and
                  every stage transition in one place.
                </p>
              </li>
              <li className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                <span className="sm:col-span-4 font-display text-sm font-semibold text-slate-900">
                  04. Resolution and Feedback
                </span>
                <p className="sm:col-span-8 text-sm text-slate-600">
                  Once resolved, rate the quality and timeliness of the response to keep
                  department service standards accountable.
                </p>
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* Section 3: Departments Directory */}
      <section className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Participating Municipal Departments
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Select a department below to file a complaint directly with the responsible unit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartFiling()}
              className="text-sm font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              Submit a new complaint →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="p-6 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-700">{dept.code}</span>
                    <span className="font-mono tabular-nums">
                      SLA {dept.slaHours}h · {dept.complaintCount} cases
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {dept.name}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {dept.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 truncate">{dept.contactEmail}</span>
                  <button
                    type="button"
                    onClick={() => onStartFiling(dept.id)}
                    className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Report issue
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
