import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { fetchCurrentUser, updateCurrentUserProfile } from '../lib/authApi';

const PHONE_PATTERN = /^$|^[+0-9()\s-]{5,32}$/;

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(160, 'Display name must be at most 160 characters.'),
  bio: z.string().max(1000, 'Bio must be at most 1000 characters.'),
  dateOfBirth: z
    .string()
    .refine(
      (val) => !val || val <= new Date().toISOString().slice(0, 10),
      'Birthday cannot be in the future.',
    ),
  gender: z.string().max(32),
  phoneNumber: z
    .string()
    .trim()
    .max(32, 'Phone number must be at most 32 characters.')
    .refine(
      (val) => PHONE_PATTERN.test(val),
      'Enter a valid phone number (5 to 32 digits, spaces, +, -, or parentheses).',
    ),
  avatarDataUrl: z.string().nullable(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const GENDER_OPTIONS = [
  { value: '', label: 'Not specified' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'NON_BINARY', label: 'Non-binary' },
  { value: 'OTHER', label: 'Other' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
] as const;

async function readAndCompressImage(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read file.'));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 400;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

const PROFILE_QUERY_KEY = ['users', 'me'] as const;

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not verified';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveOverviewRoute(roles: readonly string[]): string {
  if (roles.includes('SUPER_ADMIN')) return ROUTES.superAdmin;
  if (roles.includes('ADMIN')) return ROUTES.admin;
  if (roles.includes('PROFESSOR')) return ROUTES.professor;
  if (roles.includes('STUDENT')) return ROUTES.student;
  return ROUTES.home;
}

function toSafeProfileError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 400) {
    return error.message || 'Check your display name and try again.';
  }
  if (error.status === 401) {
    return 'Your session expired. Sign in again to update your profile.';
  }
  return 'Unable to save profile changes right now.';
}

export function ProfilePage() {
  const { user, isAuthenticated, isRestoring, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{
    tone: 'teal' | 'neutral';
    message: string;
  } | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const profileQuery = useQuery({
    queryKey: PROFILE_QUERY_KEY,
    queryFn: ({ signal }) => fetchCurrentUser(signal),
    enabled: isAuthenticated,
    initialData: user ?? undefined,
  });

  const activeProfile = profileQuery.data ?? user;

  const toFormValues = (
    p: typeof activeProfile,
  ): ProfileFormValues => ({
    displayName: p?.displayName ?? '',
    bio: p?.bio ?? '',
    dateOfBirth: p?.dateOfBirth ?? '',
    gender: p?.gender ?? '',
    phoneNumber: p?.phoneNumber ?? '',
    avatarDataUrl: p?.avatarDataUrl ?? null,
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toFormValues(activeProfile),
    values: activeProfile ? toFormValues(activeProfile) : undefined,
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const currentAvatar = watch('avatarDataUrl');
  const currentBio = watch('bio') ?? '';

  function stopCamera() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      updateCurrentUserProfile({
        displayName: values.displayName.trim(),
        bio: values.bio.trim() || null,
        dateOfBirth: values.dateOfBirth || null,
        gender: values.gender || null,
        phoneNumber: values.phoneNumber.trim() || null,
        avatarDataUrl: values.avatarDataUrl || null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
      updateUser(updated);
      reset(toFormValues(updated));
      setFeedback({
        tone: 'teal',
        message: 'Profile changes saved to your account.',
      });
    },
    onError: (unknownError) => {
      setFeedback(null);
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (
            fieldError.field === 'displayName' ||
            fieldError.field === 'bio' ||
            fieldError.field === 'dateOfBirth' ||
            fieldError.field === 'gender' ||
            fieldError.field === 'phoneNumber'
          ) {
            setError(fieldError.field, { message: fieldError.message });
          }
        }
      }
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Account Profile"
        title="Restoring your session."
        description="Verifying your session cookie before loading your private profile."
      >
        <div role="status" aria-live="polite" className="space-y-3 py-6">
          <StatusBadge tone="neutral" label="Checking session" />
          <p className="text-sm text-[var(--text-secondary)]">
            Please wait while UniSphere restores your active session…
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (!isAuthenticated || !activeProfile) {
    return (
      <AuthLayout
        eyebrow="401 / Authentication Required"
        title="Sign in to view your profile."
        description="Your private account profile, verified email, and role assignments are protected behind authentication."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in to view or update your
            account profile.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <ActionLink to={ROUTES.login} variant="primary" className="flex-1">
              Sign in to UniSphere
            </ActionLink>
            <ActionLink to={ROUTES.home} variant="secondary">
              Back to home
            </ActionLink>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const overviewRoute = resolveOverviewRoute(activeProfile.roles);
  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Role Overview',
      href: overviewRoute,
      icon: LayoutDashboard,
    },
    {
      label: 'Profile',
      href: ROUTES.profile,
      icon: UserCheck,
      active: true,
    },
  ];

  const onSubmit = handleSubmit((values) => {
    if (updateMutation.isPending) {
      return;
    }
    setFeedback(null);
    updateMutation.reset();
    updateMutation.mutate(values);
  });

  async function handleAvatarFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    setMediaError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setMediaError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    try {
      const dataUrl = await readAndCompressImage(file);
      if (dataUrl.length > 750_000) {
        setMediaError('Image is too large even after compression. Choose a smaller picture.');
        return;
      }
      setValue('avatarDataUrl', dataUrl, { shouldDirty: true });
    } catch {
      setMediaError('Unable to read the selected image.');
    }
  }

  async function handleOpenCamera() {
    setMediaError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMediaError('Camera access is not available in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setMediaError('Camera permission was denied or no camera was detected.');
    }
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth || 400;
    const height = video.videoHeight || 400;
    const scale = Math.min(1, 400 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setValue('avatarDataUrl', dataUrl, { shouldDirty: true });
    }
    stopCamera();
  }

  function handleCancel() {
    reset(toFormValues(activeProfile), { keepDirtyValues: false });
    setMediaError(null);
    stopCamera();
    updateMutation.reset();
    setFeedback({
      tone: 'neutral',
      message: 'Unsaved edits discarded.',
    });
  }

  const saveError = updateMutation.error
    ? normalizeApiError(updateMutation.error)
    : null;

  return (
    <AppShell
      roleLabel="Account Profile"
      eyebrow="Users / Me"
      title={activeProfile.displayName}
      subtitle="Manage your supported account details and review your verified roles."
      navItems={navItems}
      headerActions={
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/16"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="profile-edit-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div className="flex items-center gap-4">
              {currentAvatar ? (
                <img
                  src={currentAvatar}
                  alt={`${activeProfile.displayName} profile picture`}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-white/25 object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="font-display grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-white/25 bg-[#123842] text-xl font-medium text-white"
                >
                  {getInitials(activeProfile.displayName)}
                </div>
              )}
              <div>
                <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                  Editable Profile
                </p>
                <h2
                  id="profile-edit-heading"
                  className="font-display mt-0.5 text-xl font-medium text-white"
                >
                  Account &amp; personal details
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload profile picture"
                onChange={(e) => void handleAvatarFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={updateMutation.isPending}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/16"
              >
                <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                Upload photo
              </button>
              <button
                type="button"
                onClick={() => void handleOpenCamera()}
                disabled={updateMutation.isPending}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/16"
              >
                <Camera aria-hidden="true" className="h-3.5 w-3.5" />
                Take photo
              </button>
              {currentAvatar ? (
                <button
                  type="button"
                  onClick={() =>
                    setValue('avatarDataUrl', null, { shouldDirty: true })
                  }
                  disabled={updateMutation.isPending}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#f0836d]/40 px-3 py-1.5 text-xs font-medium text-[#ffd7ce] hover:bg-[#361613]/60"
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Remove
                </button>
              ) : null}
            </div>
          </div>

          {cameraOpen ? (
            <div className="mt-4 space-y-3 rounded-xl border border-white/15 bg-black/30 p-4">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-64 w-full rounded-xl bg-black object-cover"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#081217]"
                >
                  Capture photo
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-white/20 px-4 py-2 text-xs text-white"
                >
                  Cancel camera
                </button>
              </div>
            </div>
          ) : null}

          {mediaError ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-3 text-xs text-[#ffd7ce]"
            >
              {mediaError}
            </div>
          ) : null}

          {profileQuery.isError ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-4 text-xs text-[#ffd7ce]"
            >
              <p>{normalizeApiError(profileQuery.error).message}</p>
            </div>
          ) : null}

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="profile-display-name"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                autoComplete="name"
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby={
                  errors.displayName
                    ? 'profile-display-name-hint profile-display-name-error'
                    : 'profile-display-name-hint'
                }
                disabled={updateMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.displayName
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('displayName')}
              />
              <p
                id="profile-display-name-hint"
                className="mt-1.5 text-xs text-white/55"
              >
                Shown across your UniSphere workspace (2 to 160 characters).
              </p>
              {errors.displayName ? (
                <p
                  id="profile-display-name-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.displayName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="profile-bio"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Bio
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={1000}
                disabled={updateMutation.isPending}
                placeholder="Share a short introduction, academic focus, or office hours."
                className="w-full rounded-xl border border-white/18 bg-white/8 p-3.5 text-sm text-white placeholder:text-white/40 focus:border-white/55 focus:outline-none disabled:opacity-60"
                {...register('bio')}
              />
              <p className="mt-1 text-xs text-white/55">
                {currentBio.length} / 1000 characters
              </p>
              {errors.bio ? (
                <p role="alert" className="mt-1 text-xs text-[#ffb4a4]">
                  {errors.bio.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="profile-birthday"
                  className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
                >
                  Birthday
                </label>
                <input
                  id="profile-birthday"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  disabled={updateMutation.isPending}
                  className="min-h-11 w-full rounded-xl border border-white/18 bg-white/8 px-3 text-sm text-white focus:border-white/55 focus:outline-none disabled:opacity-60"
                  {...register('dateOfBirth')}
                />
                {errors.dateOfBirth ? (
                  <p role="alert" className="mt-1 text-xs text-[#ffb4a4]">
                    {errors.dateOfBirth.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="profile-gender"
                  className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
                >
                  Gender
                </label>
                <select
                  id="profile-gender"
                  disabled={updateMutation.isPending}
                  className="min-h-11 w-full rounded-xl border border-white/18 bg-[#0e1c23] px-3 text-sm text-white focus:border-white/55 focus:outline-none disabled:opacity-60"
                  {...register('gender')}
                >
                  {GENDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
                >
                  Phone number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+216 00 000 000"
                  disabled={updateMutation.isPending}
                  className="min-h-11 w-full rounded-xl border border-white/18 bg-white/8 px-3 text-sm text-white placeholder:text-white/40 focus:border-white/55 focus:outline-none disabled:opacity-60"
                  {...register('phoneNumber')}
                />
                {errors.phoneNumber ? (
                  <p role="alert" className="mt-1 text-xs text-[#ffb4a4]">
                    {errors.phoneNumber.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-email-readonly"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address (read-only)
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                readOnly
                value={activeProfile.email}
                className="min-h-11 w-full cursor-not-allowed rounded-xl border border-white/12 bg-white/4 px-3.5 text-sm text-white/70 focus:outline-none"
              />
            </div>

            {feedback ? (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-3.5 text-xs ${
                  feedback.tone === 'teal'
                    ? 'border-[#84c5d2]/35 bg-[#123842]/70 text-[#b6e8f2]'
                    : 'border-white/18 bg-white/8 text-white/85'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{feedback.message}</span>
                </div>
              </div>
            ) : null}

            {saveError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/40 bg-[#3a1613]/75 p-3.5 text-xs text-[#ffd7ce]"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#f0836d]"
                  />
                  <div className="space-y-1">
                    <p className="font-medium">{toSafeProfileError(saveError)}</p>
                    {saveError.requestId ? (
                      <p className="font-technical text-[10px] text-white/60">
                        REQ / {saveError.requestId}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={updateMutation.isPending || !isDirty}
                aria-busy={updateMutation.isPending}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <span>Save changes</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleCancel}
                disabled={updateMutation.isPending || !isDirty}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/25 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>

        <aside
          aria-labelledby="account-security-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-white/10 pb-4">
            <KeyRound aria-hidden="true" className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2
              id="account-security-heading"
              className="font-display text-xl font-medium text-white"
            >
              Account &amp; access posture
            </h2>
          </div>

          <dl className="mt-5 space-y-4 text-xs">
            <div className="glass-card-inset flex items-center justify-between rounded-xl px-4 py-3">
              <dt className="font-technical text-white/60 uppercase">Status</dt>
              <dd>
                <StatusBadge
                  tone={activeProfile.status === 'ACTIVE' ? 'teal' : 'brass'}
                  label={activeProfile.status}
                />
              </dd>
            </div>

            <div className="glass-card-inset flex items-center justify-between gap-2 rounded-xl px-4 py-3">
              <dt className="font-technical text-white/60 uppercase">
                Email verified
              </dt>
              <dd className="text-right text-white">
                {formatDateTime(activeProfile.emailVerifiedAt)}
              </dd>
            </div>

            <div className="glass-card-inset rounded-xl p-4">
              <dt className="font-technical text-white/60 uppercase">
                Assigned roles
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {activeProfile.roles.map((role) => (
                  <span
                    key={role}
                    className="font-technical rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] text-white"
                  >
                    {role}
                  </span>
                ))}
              </dd>
            </div>

            <div className="glass-card-inset rounded-xl p-4">
              <dt className="font-technical text-white/60 uppercase">
                Granular permissions ({activeProfile.permissions.length})
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {activeProfile.permissions.length > 0 ? (
                  activeProfile.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="font-technical rounded-full border border-white/15 bg-white/6 px-2.5 py-0.5 text-[10px] text-[var(--accent-mist)]"
                    >
                      {perm}
                    </span>
                  ))
                ) : (
                  <span className="text-white/60">Role-based defaults only</span>
                )}
              </dd>
            </div>
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Your display name, bio, birthday, gender, phone number, and profile
            picture are saved directly to your UniSphere account across all roles.
          </p>
        </aside>
      </div>
    </AppShell>
  );
}
