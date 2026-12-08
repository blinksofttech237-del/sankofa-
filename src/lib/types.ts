export type PlanId = 'free' | 'gold' | 'platinum';

export interface Profile {
  id: number;
  firstName: string;
  gender: string;
  seeking: string;
  age: number;
  birthdate?: string;
  country: string;
  city: string;
  originCountry: string;
  headline: string;
  bio: string;
  profession: string;
  education: string;
  heightCm: number | null;
  languages: string[];
  interests: string[];
  religion: string;
  children: string;
  smoking: string;
  drinking: string;
  relationshipGoal: string;
  avatar: string;
  photos: string[];
  verified: boolean;
  kycVerified: boolean;
  online: boolean;
  lastActive: string | null;
  prefAgeMin?: number;
  prefAgeMax?: number;
  prefCountries?: string[];
  plan?: PlanId;
  compatibility?: number;
  sharedInterests?: string[];
  sharedLanguages?: string[];
  likedByMe?: 'like' | 'super' | null;
  passedByMe?: boolean;
  matched?: boolean;
  matchedAt?: string | null;
  conversationId?: number | null;
  canMessage?: boolean;
  locked?: boolean;
  likedAt?: string;
  kind?: 'like' | 'super';
}

export interface User {
  id: number;
  email: string;
  plan: PlanId;
  planExpires: string | null;
  autoRenew: boolean;
  incognito: boolean;
  notifPrefs: {
    matches?: boolean;
    messages?: boolean;
    likes?: boolean;
    newsletter?: boolean;
  };
  createdAt: string;
}

export interface Stats {
  unreadNotifications: number;
  unreadMessages: number;
  likesYou: number;
  matches: number;
}

export interface MeResponse {
  user: User;
  profile: Profile;
  kyc: KycSummary;
  stats: Stats;
}

export interface AuthResponse extends MeResponse {
  token: string;
}

export interface ProfileListResponse {
  profiles: Profile[];
  total: number;
  page: number;
  pages: number;
  likesRemaining: number | null;
  dailyLikeLimit: number;
}

export interface ProfileDetailResponse {
  profile: Profile;
}

export interface LikeResponse {
  ok: boolean;
  matched: boolean;
  matchedNow: boolean;
  conversationId: number | null;
  likesRemaining: number | null;
}

export interface LikesReceivedResponse {
  items: Profile[];
  count: number;
  locked: boolean;
}

export interface Message {
  id: number;
  senderId: number;
  body: string;
  createdAt: string;
  readAt: string | null;
  mine: boolean;
  /** Des coordonnées ont été masquées (les deux membres ne sont pas Gold/Platinum). */
  contactMasked?: boolean;
}

export interface Conversation {
  id: number;
  createdAt: string;
  lastMessageAt: string | null;
  other: Profile;
  lastMessage: Message | null;
  unreadCount: number;
  matched: boolean;
  canMessage: boolean;
}

export interface ConversationListResponse {
  items: Conversation[];
}

export interface MessagesResponse {
  messages: Message[];
  /** Date du dernier de mes messages lu par l'autre membre (Gold/Platinum). */
  readUpTo?: string | null;
  /** Vrai si les deux membres sont Gold/Platinum : coordonnées visibles. */
  contactsAllowed?: boolean;
  other: Profile | null;
  matched: boolean;
  canMessage: boolean;
  meet?: MeetInfo | null;
}

export interface MeetPackageItem {
  id: string;
  label: string;
  detail: string;
}

export interface MeetInfo {
  id: number;
  conversationId: number;
  status: 'proposed' | 'accepted' | 'funded' | 'declined';
  proposedBy: number;
  mine: boolean;
  package: MeetPackageItem[];
  createdAt: string;
  decidedAt: string | null;
  fundedAt: string | null;
  other: { id: number; firstName: string; avatar: string } | null;
}

export interface MatchItem {
  matchId: number;
  matchedAt: string;
  profile: Profile;
  conversationId: number | null;
  lastMessage: Message | null;
  unreadCount: number;
  lastActivity: string;
}

export interface MatchesResponse {
  items: MatchItem[];
  count: number;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unread: number;
}

export interface PlanPrice {
  total: number;
  perMonth: number;
}

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  currency?: string;
  features: string[];
  prices?: Record<string, PlanPrice>;
  localPrices?: Record<string, number>;
}

export interface MobileMoneyCountry {
  code: string;
  name: string;
  currency: string;
  prefix: string;
}

export interface PaymentOptions {
  provider: 'sebpay';
  enabled: boolean;
  countries: MobileMoneyCountry[];
  prices: Record<'gold' | 'platinum', Record<string, number>>;
  currencies: string[];
}

export type SebpayPaymentStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface SebpayCheckoutResponse {
  ok: boolean;
  checkoutUrl: string;
  sessionId: string;
  reference: string;
  amount: number;
  currency: string;
  country: string;
}

export interface SebpayConfirmResponse {
  ok: boolean;
  status: SebpayPaymentStatus;
  retryable?: boolean;
  checkoutUrl?: string | null;
  me: MeResponse | null;
}

export interface BillingRecord {
  id: number;
  plan: PlanId;
  months: number;
  amount: number;
  currency: string;
  status: string;
  provider?: string;
  reference?: string;
  providerAmount?: number | null;
  providerCurrency?: string | null;
  createdAt: string;
}

export interface BillingResponse {
  plans: Record<PlanId, Plan>;
  payment: PaymentOptions;
  current: { plan: PlanId; planExpires: string | null; autoRenew: boolean };
  history: BillingRecord[];
}

export interface AppConfig {
  interests: string[];
  languages: string[];
  countries: string[];
  genders: string[];
  seeking: string[];
  goals: string[];
  plans: Record<PlanId, Plan>;
  payment: PaymentOptions;
  dailyLikeLimit: number;
}

export interface RegisterPayload {
  firstName: string;
  email: string;
  password: string;
  gender: string;
  seeking: string;
  birthdate: string;
  country: string;
  city: string;
  originCountry?: string;
  headline?: string;
  bio?: string;
  profession?: string;
  education?: string;
  heightCm?: number;
  languages?: string[];
  interests?: string[];
  religion?: string;
  children?: string;
  smoking?: string;
  drinking?: string;
  relationshipGoal?: string;
  avatar?: string;
  prefAgeMin?: number;
  prefAgeMax?: number;
  prefCountries?: string[];
}

export type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type KycDocType = 'cni' | 'passport' | 'license';

export interface KycSummary {
  status: KycStatus;
  docType: KycDocType | null;
  reviewedAt: string | null;
  rejectReason: string;
  submittedAt: string | null;
}

export interface KycDetail {
  docType: KycDocType;
  fullName: string;
  docNumber: string;
  birthdate: string;
  issuingCountry: string;
  expiresAt: string | null;
  hasFront: boolean;
  hasBack: boolean;
  hasSelfie: boolean;
  updatedAt: string;
}

export interface KycDocTypeOption {
  id: KycDocType;
  label: string;
  backRequired: boolean;
}

export interface KycResponse {
  kyc: KycSummary;
  detail: KycDetail | null;
  verified: boolean;
  kycVerified: boolean;
  docTypes: KycDocTypeOption[];
}

export interface KycSubmitPayload {
  docType: KycDocType;
  fullName: string;
  docNumber: string;
  birthdate: string;
  issuingCountry: string;
  expiresAt?: string | null;
  front: string;
  back?: string | null;
  selfie: string;
}
