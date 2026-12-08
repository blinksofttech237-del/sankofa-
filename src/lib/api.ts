import type {
  AppConfig,
  AuthResponse,
  BillingResponse,
  ConversationListResponse,
  KycResponse,
  KycSubmitPayload,
  LikesReceivedResponse,
  LikeResponse,
  MatchesResponse,
  MeResponse,
  MessagesResponse,
  NotificationsResponse,
  Profile,
  ProfileDetailResponse,
  ProfileListResponse,
  RegisterPayload,
  SebpayCheckoutResponse,
  SebpayConfirmResponse,
  Message,
  MeetInfo,
} from './types';

const API_BASE = '/api';
const TOKEN_KEY = 'sankofa.token';

export class ApiError extends Error {
  status: number;
  code?: string;
  field?: string;

  constructor(message: string, status: number, code?: string, field?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export const tokenStore = {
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
  const token = tokenStore.get();
  if (options.auth !== false && token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'same-origin',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // Réseau coupé, serveur injoignable : message clair plutôt que « Failed to fetch ».
    throw new ApiError(
      navigator.onLine === false
        ? 'Vous semblez hors ligne. Vérifiez votre connexion internet.'
        : 'Le serveur est momentanément injoignable. Réessayez dans un instant.',
      0,
      'NETWORK',
    );
  }

  let data: unknown = null;
  if (response.status !== 204) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const payload = (data ?? {}) as { error?: string; code?: string; field?: string };
    if (!payload.error && response.status === 413) payload.error = 'Le fichier envoyé est trop volumineux.';
    if (!payload.error && response.status === 429) payload.error = 'Trop de requêtes. Patientez un instant.';
    if (!payload.error && response.status >= 500) payload.error = 'Le service est momentanément indisponible.';
    if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('sankofa:unauthorized'));
    }
    throw new ApiError(payload.error || 'Une erreur est survenue.', response.status, payload.code, payload.field);
  }

  return data as T;
}

export type ProfileFilters = Record<string, string | number | boolean | undefined | null>;

async function authBlob(path: string): Promise<string> {
  const token = tokenStore.get();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError('Document inaccessible.', response.status);
  return URL.createObjectURL(await response.blob());
}

export const api = {
  config: () => request<AppConfig>('/config', { auth: false }),

  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password }, auth: false }),

  register: (payload: RegisterPayload) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: payload, auth: false }),

  me: () => request<MeResponse>('/auth/me'),

  logout: (everywhere = false) =>
    request<{ ok: boolean }>('/auth/logout', { method: 'POST', body: { everywhere } }),

  profiles: (filters: ProfileFilters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    });
    const query = params.toString();
    return request<ProfileListResponse>(`/profiles${query ? `?${query}` : ''}`);
  },

  profile: (id: number) => request<ProfileDetailResponse>(`/profiles/${id}`),

  like: (id: number, kind: 'like' | 'super' = 'like') =>
    request<LikeResponse>(`/profiles/${id}/like`, { method: 'POST', body: { kind } }),

  pass: (id: number) => request<{ ok: boolean }>(`/profiles/${id}/pass`, { method: 'POST' }),

  likesReceived: () => request<LikesReceivedResponse>('/likes/received'),

  likesSent: () => request<{ items: Profile[]; count: number }>('/likes/sent'),

  matches: () => request<MatchesResponse>('/matches'),

  conversations: () => request<ConversationListResponse>('/conversations'),

  conversation: (id: number) => request<ConversationListResponse['items'][number]>(`/conversations/${id}`),

  startConversation: (userId: number) =>
    request<{ conversationId: number }>('/conversations', { method: 'POST', body: { userId } }),

  messages: (conversationId: number, after?: string) =>
    request<MessagesResponse>(
      `/conversations/${conversationId}/messages${after ? `?after=${encodeURIComponent(after)}` : ''}`,
    ),

  sendMessage: (conversationId: number, body: string) =>
    request<{ message: Message; contactsAllowed?: boolean }>(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { body },
    }),

  readConversation: (conversationId: number) =>
    request<{ ok: boolean }>(`/conversations/${conversationId}/read`, { method: 'POST' }),

  proposeMeet: (conversationId: number) =>
    request<{ ok: boolean; meet: MeetInfo }>(`/conversations/${conversationId}/meet`, { method: 'POST' }),

  acceptMeet: (meetId: number) =>
    request<{ ok: boolean; meet: MeetInfo }>(`/meets/${meetId}/accept`, { method: 'POST' }),

  declineMeet: (meetId: number) =>
    request<{ ok: boolean; meet: MeetInfo }>(`/meets/${meetId}/decline`, { method: 'POST' }),

  notifications: () => request<NotificationsResponse>('/notifications'),

  markNotificationsRead: (id?: number) =>
    request<{ ok: boolean }>('/notifications/read', { method: 'POST', body: id ? { id } : {} }),

  billing: () => request<BillingResponse>('/billing'),

  startSebpayCheckout: (payload: { plan: 'gold' | 'platinum'; country: string }) =>
    request<SebpayCheckoutResponse>('/billing/sebpay/checkout', { method: 'POST', body: payload }),

  confirmSebpayPayment: (checkoutSessionId: string) =>
    request<SebpayConfirmResponse>('/billing/sebpay/confirm', {
      method: 'POST',
      body: { checkoutSessionId },
    }),

  downgrade: () => request<MeResponse & { ok: boolean }>('/billing/downgrade', { method: 'POST' }),

  updateProfile: (payload: Record<string, unknown>) =>
    request<MeResponse>('/me/profile', { method: 'PUT', body: payload }),

  setAvatar: (avatar: string) =>
    request<{ avatar: string; photos: string[] }>('/me/avatar', { method: 'POST', body: { avatar } }),

  uploadPhoto: (dataUrl: string, replace?: string) =>
    request<{ photos: string[]; avatar: string }>('/me/photos', {
      method: 'POST',
      body: replace ? { dataUrl, replace } : { dataUrl },
    }),

  deletePhoto: (url: string) =>
    request<{ photos: string[]; avatar: string }>('/me/photos', { method: 'DELETE', body: { url } }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; token?: string }>('/me/password', {
      method: 'PUT',
      body: { currentPassword, newPassword },
    }),

  setPrivacy: (incognito: boolean) =>
    request<{ ok: boolean; incognito: boolean }>('/me/privacy', { method: 'PUT', body: { incognito } }),

  setNotificationPrefs: (prefs: Record<string, boolean>) =>
    request<{ ok: boolean }>('/me/notifications', { method: 'PUT', body: prefs }),

  blocks: () => request<{ items: Profile[] }>('/me/blocks'),

  block: (userId: number) =>
    request<{ ok: boolean }>(`/blocks/${userId}`, { method: 'POST' }),

  unblock: (userId: number) =>
    request<{ ok: boolean }>(`/blocks/${userId}`, { method: 'DELETE' }),

  report: (userId: number, reason: string, details: string) =>
    request<{ ok: boolean }>('/reports', { method: 'POST', body: { userId, reason, details } }),

  kycStatus: () => request<KycResponse>('/me/kyc'),

  submitKyc: (payload: KycSubmitPayload) =>
    request<{ ok: boolean; kyc: KycResponse['kyc']; detail: KycResponse['detail'] }>('/me/kyc', {
      method: 'POST',
      body: payload,
    }),

  cancelKyc: () => request<{ ok: boolean; kyc: KycResponse['kyc'] }>('/me/kyc', { method: 'DELETE' }),

  kycFile: (kind: 'front' | 'back' | 'selfie') => authBlob(`/me/kyc/file/${kind}`),

  deleteAccount: (password: string) => request<{ ok: boolean }>('/me', { method: 'DELETE', body: { password } }),
};
