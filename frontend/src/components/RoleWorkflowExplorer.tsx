import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface RoleWorkflowSpec {
  id: 'STUDENT' | 'PROFESSOR' | 'ADMIN' | 'SUPER_ADMIN';
  label: string;
  headline: string;
  description: string;
  icon: LucideIcon;
  pipeline: readonly { step: string; title: string; detail: string }[];
  guarantees: readonly string[];
}

const ROLE_SPECS: readonly RoleWorkflowSpec[] = [
  {
    id: 'STUDENT',
    label: 'Student',
    headline: 'From open registration to verified daily schedule.',
    description:
      'Students register with personal email, verify with an expiring 6-digit OTP, discover eligible offerings, enroll atomically, and manage timetables, attendance, reservations, and complaints.',
    icon: BookOpen,
    pipeline: [
      {
        step: '01',
        title: 'Verify Identity',
        detail: 'Register & confirm single-use OTP',
      },
      {
        step: '02',
        title: 'Check Eligibility',
        detail: 'Filter open windows & prerequisites',
      },
      {
        step: '03',
        title: 'Atomic Enroll',
        detail: 'Seat lock + confirmation receipt',
      },
      {
        step: '04',
        title: 'Daily Campus',
        detail: 'Timetable, labs & private tickets',
      },
    ],
    guarantees: [
      'Prerequisite completion & credit-limit enforcement',
      'Private access to own enrollments, attendance & complaints',
      'In-app notifications and email preferences',
    ],
  },
  {
    id: 'PROFESSOR',
    label: 'Professor',
    headline: 'Assignment-scoped teaching, rosters, and attendance.',
    description:
      'Professors operate strictly within courses assigned to them—scheduling conflict-free sessions, reviewing live enrolled rosters, and recording session attendance.',
    icon: CalendarClock,
    pipeline: [
      {
        step: '01',
        title: 'Assigned Courses',
        detail: 'View active semester offerings',
      },
      {
        step: '02',
        title: 'Schedule Session',
        detail: 'Verify room, professor & student slots',
      },
      {
        step: '03',
        title: 'Inspect Roster',
        detail: 'Read enrolled students per session',
      },
      {
        step: '04',
        title: 'Record Attendance',
        detail: 'Present, absent, late or excused',
      },
    ],
    guarantees: [
      'Cannot alter courses or rosters outside teaching assignments',
      'Overlapping room, instructor, or student times are blocked',
      'Can reserve campus labs and equipment directly',
    ],
  },
  {
    id: 'ADMIN',
    label: 'Administrator',
    headline: 'Academic catalogue, capacity windows, and campus triage.',
    description:
      'University administrators maintain faculties, departments, courses, and offerings, open registration windows, approve room reservations, resolve complaints, and publish notices.',
    icon: ClipboardCheck,
    pipeline: [
      {
        step: '01',
        title: 'Build Catalogue',
        detail: 'Faculties, courses & prerequisites',
      },
      {
        step: '02',
        title: 'Open Windows',
        detail: 'Dates & max credits per semester',
      },
      {
        step: '03',
        title: 'Approve Resources',
        detail: 'Conflict-checked room/lab bookings',
      },
      {
        step: '04',
        title: 'Triage & Notify',
        detail: 'Complaints queue & role notices',
      },
    ],
    guarantees: [
      'Redis catalogue cache auto-invalidates on commit',
      'Internal staff notes remain invisible to students',
      'Soft archival protects historical academic integrity',
    ],
  },
  {
    id: 'SUPER_ADMIN',
    label: 'Super Admin',
    headline: 'Permission governance, security posture, and audit trails.',
    description:
      'Super administrators control account lifecycle, role assignments, granular permissions, security events, system metrics, and safe cross-domain audit logs.',
    icon: ShieldCheck,
    pipeline: [
      {
        step: '01',
        title: 'User Lifecycle',
        detail: 'Invite staff and manage account access',
      },
      {
        step: '02',
        title: 'Role Matrix',
        detail: 'Assign roles & fine-grained permissions',
      },
      {
        step: '03',
        title: 'Security Events',
        detail: 'Monitor auth & token-reuse signals',
      },
      {
        step: '04',
        title: 'Audit Search',
        detail: 'Inspect traced entity actions safely',
      },
    ],
    guarantees: [
      'Immediate authority reload invalidates revoked tokens',
      'Last active super-admin cannot be accidentally removed',
      'Invitees set their own password through a one-time email code',
    ],
  },
] as const;

export function RoleWorkflowExplorer() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const current = ROLE_SPECS[selectedIndex];
  const Icon = current.icon;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSelectedIndex((index + 1) % ROLE_SPECS.length);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSelectedIndex((index - 1 + ROLE_SPECS.length) % ROLE_SPECS.length);
    }
  }

  return (
    <section
      id="workflows"
      aria-labelledby="workflows-heading"
      className="glass-panel rounded-[24px] p-6 sm:p-8 lg:p-10"
    >
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="font-technical text-[11px] tracking-[0.14em] text-(--accent-mist) uppercase">
            01 / Role-Aware Workflows
          </p>
          <h2
            id="workflows-heading"
            className="font-display mt-2 text-[30px] leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-[38px]"
          >
            One platform, tailored to every campus perspective.
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Select campus role perspective"
          className="glass-card-inset grid grid-cols-2 gap-1.5 rounded-2xl p-1.5 md:grid-cols-3"
        >
          {ROLE_SPECS.map((role, index) => {
            const active = index === selectedIndex;
            return (
              <button
                key={role.id}
                id={`role-tab-${role.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`role-panel-${role.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSelectedIndex(index)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={`min-h-10 justify-self-center rounded-xl px-4 py-2 font-technical text-[11px] font-medium tracking-[0.06em] uppercase transition-all duration-150 ${
                  active
                    ? 'bg-white font-semibold text-[#081217]'
                    : 'text-white/70 hover:bg-white/8 hover:text-white'
                } ${index === ROLE_SPECS.length - 1 ? 'col-span-2 md:col-span-3' : ''}`}
              >
                {role.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        key={current.id}
        id={`role-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`role-tab-${current.id}`}
        className="animate-panel-reveal glass-card-inset mt-7 rounded-2xl p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-(--accent-mist)/30 bg-[#123842]/75 px-3 py-1 font-technical text-[11px] font-medium tracking-[0.08em] text-[#b6e8f2] uppercase">
              <Icon aria-hidden="true" className="h-3.5 w-3.5" />
              <span>ROLE / {current.id}</span>
            </div>

            <h3 className="font-display mt-4 text-[24px] leading-[1.2] font-normal text-white sm:text-[28px]">
              {current.headline}
            </h3>

            <p className="mt-3 text-sm leading-relaxed text-(--text-secondary)">
              {current.description}
            </p>

            <ul className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-sm text-white/85">
              {current.guarantees.map((guarantee) => (
                <li key={guarantee} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-(--accent-amber)"
                  />
                  <span>{guarantee}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7">
            <p className="font-technical text-[11px] tracking-[0.12em] text-white/55 uppercase">
              Operational Sequence
            </p>

            <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {current.pipeline.map((stage, idx) => (
                <li
                  key={stage.step}
                  className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#081217]/75 p-5 transition-colors duration-150 hover:border-white/30"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-2xl font-light text-(--accent-amber)">
                      {stage.step}
                    </span>
                    {idx < current.pipeline.length - 1 ? (
                      <ArrowRight aria-hidden="true" className="h-4 w-4 text-white/40" />
                    ) : (
                      <span className="font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                        Verified
                      </span>
                    )}
                  </div>

                  <div className="mt-5">
                    <p className="text-base font-medium text-white">{stage.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                      {stage.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
