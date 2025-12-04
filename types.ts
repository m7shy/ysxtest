
export enum EmailStatus {
  SENT = 'SENT',
  REPLIED = 'REPLIED',
  NO_REPLY = 'NO_REPLY',
  FOLLOW_UP_DRAFTED = 'FOLLOW_UP_DRAFTED',
  FOLLOW_UP_SENT = 'FOLLOW_UP_SENT',
  SCHEDULED = 'SCHEDULED'
}

export interface FollowUpHistoryItem {
  date: string; // ISO string
  content: string;
  status: 'SENT' | 'SCHEDULED';
}

export interface AutoFollowUp {
  delayDays: number;
  content: string;
}

export interface Email {
  id: string;
  recipient: string;
  recipientName: string;
  subject: string;
  body: string;
  sentDate: string; // ISO string
  status: EmailStatus;
  company?: string;
  scheduledDate?: string; // ISO string for when the follow-up should be sent
  followupHistory?: FollowUpHistoryItem[];
  autoFollowUps?: AutoFollowUp[];
  provider?: 'ZOHO' | 'GMAIL';
}

export interface Recipient {
  email: string;
  name: string;
  company: string;
}

export interface Campaign {
  id: string;
  name: string; // Usually subject
  status: 'DRAFT' | 'SCHEDULED' | 'SENT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  recipients: Recipient[];
  subject: string;
  body: string;
  scheduledAt: string; // ISO date string
  createdAt: string;
  progress: number; // 0-100
  stats: {
    sent: number;
    clicked: number;
    replied: number;
    opportunities: number;
  };
  distributionMethod: 'INDIVIDUAL' | 'GROUP';
  autoFollowUps: AutoFollowUp[];
}

export enum FollowUpTone {
  PROFESSIONAL = 'Professional',
  FRIENDLY = 'Friendly',
  URGENT = 'Urgent',
  CASUAL = 'Casual'
}

export interface GeneratedDraft {
  subject: string;
  body: string;
  tone: FollowUpTone;
}

export interface SmartCampaignResult {
  recipientEmail?: string;
  recipientName?: string;
  subject?: string;
  body?: string;
  scheduledDate?: string;
  followUps?: {
    content: string;
    targetDate?: string; // The AI might extract a date
    delayDays?: number; // Or the AI calculates the delay
  }[];
}

export interface EmailAnalysisResult {
  score: number; // 0-100 (100 being best/safest)
  spamLikelihood: 'LOW' | 'MEDIUM' | 'HIGH';
  triggerWords: string[];
  suggestions: string[];
  toneAudit: string;
}

export interface UserSettings {
  zohoClientId: string;
  zohoClientSecret: string;
  zohoRegion: 'US' | 'EU' | 'CN' | 'IN' | 'AU';
  defaultTone: FollowUpTone;
  emailSignature: string;
  syncLookbackDays: number;
  autoSync: boolean;
  // Real API Configuration
  useRealApi: boolean;
  activeProvider: 'ZOHO' | 'GMAIL';
  
  zohoAccessToken: string;
  zohoAccountId?: string; // Cached account ID

  googleClientId: string;
  googleAccessToken: string;
  googleRefreshToken: string;
}

export type LeadStatus = 'NEW' | 'CONTACTED' | 'REPLIED' | 'CALL_BOOKED' | 'TRIAL' | 'CLIENT_CLOSED' | 'LOST';

export interface LeadIntelligence {
  postingFrequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'SPORADIC';
  hasPaidCommunity: boolean;
  offerType: 'HIGH_TICKET' | 'COURSE' | 'CONSULTING' | 'SAAS';
  targetKeywords: string[];
  lastPostDate: string;
}

export interface OfferFitAnalysis {
  product: string;
  maturity: 'Beginner' | 'Mid' | 'Pro';
  score: number;
  angle: string;
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  company: string;
  status: LeadStatus;
  source: string;
  lastContacted?: string;
  notes?: string;
  score?: number;
  intelligence?: LeadIntelligence;
}

export interface BrandBible {
  voiceProfile: {
    archetype: string;
    keywords: string[];
    description: string;
  };
  visualRules: {
    colorPalette: string[]; // Hex codes
    typography: string;
    vibeDescription: string;
  };
  doAndDonts: {
    dos: string[];
    donts: string[];
  };
  exampleScriptPrompts: string[];
}

export interface StoryIdea {
  id: string; // generated locally
  hook: string;
  coreStory: string;
  emotion: 'Funny' | 'Painful' | 'Inspiring' | 'Educational' | 'Controversial';
  format: 'Reel' | 'Long-form' | 'Carousel' | 'Story';
}

export interface CampaignSettings {
  accounts: string[];
  stopOnReply: boolean;
  openTracking: boolean;
  linkTracking: boolean;
  textOnly: boolean;
  firstEmailTextOnly: boolean;
  dailyLimit: number;
  stopOnAutoReply: boolean;
  unsubscribeHeader: boolean;
  allowRisky: boolean;
  disableBounceProtect: boolean;
  prioritizeNewLeads: boolean;
}