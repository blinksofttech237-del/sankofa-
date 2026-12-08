const BASE = '/api/admin';
const TOKEN_KEY = 'sankofa.adminToken';

export class AdminApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export const adminTokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // private mode
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
  },
};

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = adminTokenStore.get();
  if (options.auth !== false && token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new AdminApiError('Serveur injoignable. Vérifiez votre connexion.', 0);
  }
  let data: unknown = null;
  if (response.status !== 204) data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/login')) {
      adminTokenStore.clear();
      window.dispatchEvent(new Event('sankofa:admin-unauthorized'));
    }
    const payload = (data ?? {}) as { error?: string };
    throw new AdminApiError(payload.error || 'Une erreur est survenue.', response.status);
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

export interface Admin {
  id: number;
  email: string;
  name: string;
  role: 'superadmin' | 'moderator' | 'support' | string;
  active: boolean;
  createdAt: string;
  lastLogin: string | null;
  /** Droits accordés par le serveur selon le rôle (ex. « kyc.review »). */
  permissions?: string[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AdminUserSummary {
  id: number;
  email: string;
  firstName: string;
  city: string;
  country: string;
  avatar: string | null;
  plan: string;
  planExpires: string | null;
  verified: boolean;
  online: boolean;
  suspended: boolean;
  suspendedReason: string;
  matches: number;
  openReports: number;
  createdAt: string;
  lastSeen: string;
}

export interface AdminProfile {
  id: number;
  firstName: string;
  gender: string;
  seeking: string;
  age: number;
  city: string;
  country: string;
  originCountry: string;
  headline: string;
  bio: string;
  profession: string;
  education: string;
  languages: string[];
  interests: string[];
  relationshipGoal: string;
  avatar: string;
  photos: string[];
  verified: boolean;
  online: boolean;
}

export interface AdminUserDetail {
  user: {
    id: number;
    email: string;
    plan: string;
    planExpires: string | null;
    planMonths: number | null;
    autoRenew: boolean;
    incognito: boolean;
    createdAt: string;
    lastSeen: string;
    suspendedAt: string | null;
    suspendedReason: string;
  };
  profile: AdminProfile | null;
  stats: {
    matches: number;
    likesSent: number;
    likesReceived: number;
    conversations: number;
    messagesSent: number;
    notifications: number;
    blocks: number;
  };
  billing: Array<{
    id: number;
    plan: string;
    months: number;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
  reports: Array<{
    id: number;
    reporterId: number;
    reporterName: string;
    reason: string;
    details: string;
    status: string;
    resolutionNote: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  meets: Array<{
    id: number;
    status: string;
    adminStatus: string;
    adminNote: string;
    fundedAt: string | null;
    createdAt: string;
    other: { id: number; name: string; avatar: string | null };
  }>;
  audit: Array<{ id: number; action: string; adminName: string; details: string; createdAt: string }>;
}

export interface AdminReport {
  id: number;
  reporter: { id: number; name: string; avatar: string | null };
  reported: { id: number; name: string; avatar: string | null };
  reason: string;
  details: string;
  status: string;
  resolutionNote: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminMeet {
  id: number;
  conversationId: number;
  status: string;
  adminStatus: string;
  adminNote: string;
  adminUpdatedAt: string | null;
  createdAt: string;
  decidedAt: string | null;
  fundedAt: string | null;
  pair: Array<{ id: number; name: string; avatar: string | null }>;
}

export interface AuditEntry {
  id: number;
  action: string;
  adminName: string;
  adminEmail: string;
  targetType: string;
  targetId: number | null;
  details: string;
  createdAt: string;
}

export interface AdminDashboard {
  stats: {
    users: number;
    active: number;
    suspended: number;
    verified: number;
    matches: number;
    conversations: number;
    messages: number;
    likes: number;
    openReports: number;
    meets: number;
    acceptedMeets: number;
    fundedMeets: number;
    revenue: number;
    subscriptions: number;
    admins: number;
  };
  plans: { free: number; gold: number; platinum: number };
  countries: Array<{ country: string; count: number }>;
  series: Array<{ day: string; label: string; users: number; messages: number }>;
  recentReports: Array<{
    id: number;
    reporter_id: number;
    reported_id: number;
    reporter_name: string;
    reported_name: string;
    reported_avatar: string | null;
    reason: string;
    details: string;
    status: string;
    created_at: string;
  }>;
  recentMeets: AdminMeet[];
  recentAudit: AuditEntry[];
  generatedAt: string;
}

export interface AdminKycMember {
  id: number;
  name: string;
  avatar: string | null;
  email: string;
  country: string;
  city: string;
  age: number;
  verified: boolean;
  plan: string;
}

export interface AdminKycItem {
  id: number;
  userId: number;
  member: AdminKycMember;
  docType: string;
  docLabel: string;
  fullName: string;
  docNumberMasked: string;
  issuingCountry: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  rejectReason: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
}

export interface AdminKycSubmission extends AdminKycItem {
  docNumber: string;
  birthdate: string;
  expiresAt: string | null;
  hasFront: boolean;
  hasBack: boolean;
  hasSelfie: boolean;
  files: { front: string | null; back: string | null; selfie: string | null };
}

export interface AdminKycDetail {
  submission: AdminKycSubmission;
  member: AdminProfile;
  account: {
    email: string;
    plan: string;
    createdAt: string;
    lastSeen: string;
    suspended: boolean;
    suspendedReason: string;
  };
}

async function adminAuthBlob(path: string): Promise<string> {
  const token = adminTokenStore.get();
  const response = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new AdminApiError('Document inaccessible.', response.status);
  return URL.createObjectURL(await response.blob());
}

export const adminApi = {
  login: (email: string, password: string) =>
    request<{ token: string; admin: Admin }>('/auth/login', { method: 'POST', body: { email, password }, auth: false }),

  me: () => request<{ admin: Admin }>('/auth/me'),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  dashboard: () => request<AdminDashboard>('/dashboard'),

  users: (params: Record<string, string | number | undefined>) =>
    request<{ items: AdminUserSummary[]; pagination: Pagination }>(`/users${qs(params)}`),

  user: (id: number) => request<AdminUserDetail>(`/users/${id}`),

  verifyUser: (id: number, verified: boolean) =>
    request<{ ok: boolean; verified: boolean }>(`/users/${id}/verify`, { method: 'POST', body: { verified } }),

  suspendUser: (id: number, reason: string) =>
    request<{ ok: boolean }>(`/users/${id}/suspend`, { method: 'POST', body: { reason } }),

  restoreUser: (id: number) => request<{ ok: boolean }>(`/users/${id}/restore`, { method: 'POST' }),

  setUserPlan: (id: number, plan: string, months?: number) =>
    request<{ ok: boolean }>(`/users/${id}/plan`, { method: 'POST', body: { plan, months } }),

  deleteUser: (id: number) => request<{ ok: boolean }>(`/users/${id}`, { method: 'DELETE' }),

  reports: (params: Record<string, string | number | undefined>) =>
    request<{
      items: AdminReport[];
      counts: { open: number; resolved: number; dismissed: number };
      pagination: Pagination;
    }>(`/reports${qs(params)}`),

  resolveReport: (id: number, status: 'resolved' | 'dismissed', note: string) =>
    request<{ ok: boolean }>(`/reports/${id}/resolve`, { method: 'POST', body: { status, note } }),

  meets: (params: Record<string, string | number | undefined>) =>
    request<{
      items: AdminMeet[];
      counts: Record<string, number>;
      financingCounts: Record<string, number>;
      pagination: Pagination;
    }>(`/meets${qs(params)}`),

  meet: (id: number) => request<{ meet: AdminMeet }>(`/meets/${id}`),

  updateMeet: (id: number, adminStatus: string, note: string) =>
    request<{ ok: boolean }>(`/meets/${id}`, { method: 'PATCH', body: { adminStatus, note } }),

  drawMeets: (count = 3) =>
    request<{ ok: boolean; selected: AdminMeet[]; remaining: number }>('/meets/draw', {
      method: 'POST',
      body: { count },
    }),

  subscriptions: (params: Record<string, string | number | undefined>) =>
    request<{
      items: Array<{
        id: number;
        user: { id: number; name: string; email: string; avatar: string | null };
        plan: string;
        months: number;
        amount: number;
        currency: string;
        status: string;
        provider: string;
        reference: string;
        providerAmount: number | null;
        providerCurrency: string | null;
        createdAt: string;
      }>;
      stats: {
        revenue: number;
        payments: number;
        premium: number;
        autoRenew: number;
        sebpayPayments: number;
        pendingCheckouts: number;
        byPlan: Array<{ plan: string; count: number; revenue: number }>;
      };
      pagination: Pagination;
    }>(`/subscriptions${qs(params)}`),

  audience: (audience: string) =>
    request<{ audience: string; recipients: number }>(`/broadcast/audience${qs({ audience })}`),

  broadcast: (payload: { title: string; body: string; link: string; audience: string }) =>
    request<{ ok: boolean; recipients: number; audience: string }>('/broadcast', { method: 'POST', body: payload }),

  audit: (params: Record<string, string | number | undefined>) =>
    request<{ items: AuditEntry[]; pagination: Pagination }>(`/audit${qs(params)}`),

  admins: () => request<{ items: Admin[] }>('/admins'),

  createAdmin: (payload: { name: string; email: string; password: string; role: string }) =>
    request<{ ok: boolean; admin: Admin }>('/admins', { method: 'POST', body: payload }),

  updateAdmin: (id: number, payload: Record<string, unknown>) =>
    request<{ ok: boolean; admin: Admin }>(`/admins/${id}`, { method: 'PATCH', body: payload }),

  kycList: (params: Record<string, string | number | undefined>) =>
    request<{
      items: AdminKycItem[];
      counts: { pending: number; approved: number; rejected: number };
      pagination: Pagination;
    }>(`/kyc${qs(params)}`),

  kycDetail: (id: number) => request<AdminKycDetail>(`/kyc/${id}`),

  kycFile: (id: number, kind: 'front' | 'back' | 'selfie') => adminAuthBlob(`/kyc/${id}/file/${kind}`),

  approveKyc: (id: number) => request<{ ok: boolean; status: string }>(`/kyc/${id}/approve`, { method: 'POST' }),

  rejectKyc: (id: number, reason: string) =>
    request<{ ok: boolean; status: string }>(`/kyc/${id}/reject`, { method: 'POST', body: { reason } }),
};
