import { MissionStatus } from './mission';
import { CompletionReportDecision, MissionCompletionReportStatus } from './mission-completion-report';
import { MissingProfileField } from './professional-profile';
import { ProRejectionReason } from './user';

// Contrats des routes `/direction/*`, volontairement indépendants de ceux de l'admin.

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ListQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export type DirectionProfessionalListStatus = 'ACTIVE' | 'REJECTED';
export type DirectionDemandStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'CANCELLED';

interface DirectionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  status: string;
  role: { code: string };
}

export interface DirectionPendingProfessional extends DirectionUser {
  professionalProfile: { companyName: string } | null;
}

export interface DirectionProfessionalListItem extends DirectionUser {
  rejectedAt: string | null;
  rejectionReason: ProRejectionReason | null;
  professionalProfile: { companyName: string; isCmod: boolean } | null;
}

export interface DirectionIncompleteProfessional extends DirectionUser {
  phone: string | null;
  companyName: string | null;
  trades: string[];
  reminderCount: number;
  lastReminderAt: string | null;
  missingFields: MissingProfileField[];
}

export interface DirectionIndividualListItem extends DirectionUser {
  individualProfile: { phone: string } | null;
}

interface DirectionClient {
  individualProfile: { user: { firstName: string; lastName: string } } | null;
  professionalProfile: { companyName: string } | null;
}

interface DirectionCmod {
  cmodProfile: { id: string; companyName: string } | null;
  cmodUser: { id: string; firstName: string; lastName: string } | null;
}

export interface DirectionDemandListItem extends DirectionClient {
  id: string;
  description: string;
  status: DirectionDemandStatus;
  createdAt: string;
  trade: { id: string; name: string };
  mission: { id: string; reference: string; status: MissionStatus } | null;
}

export interface DirectionDemandDetails extends DirectionDemandListItem {
  photoUrls: (string | null)[];
  professionals: { id: string; companyName: string }[];
}

export interface DirectionMissionListItem extends DirectionCmod {
  id: string;
  reference: string;
  status: MissionStatus;
  createdAt: string;
  demand: DirectionClient & { trade: { id: string; name: string } };
  quote: { professionalProfile: { companyName: string } };
}

export interface DirectionMissionDetails extends DirectionCmod {
  id: string;
  reference: string;
  status: MissionStatus;
  statusBeforeDispute: MissionStatus | null;
  createdAt: string;
  demand: DirectionClient & { description: string; trade: { id: string; name: string } };
  quote: { quoteNumber: string; professionalProfile: { companyName: string } };
  quoteSignedPdfUrl: string | null;
  invoiceUrl: string | null;
  entryState: {
    id: string;
    status: string;
    submittedAt: string | null;
    validatedAt: string | null;
    items: { id: string; text: string; photoUrls: (string | null)[]; createdAt: string }[];
  } | null;
  followUpEntries: { id: string; date: string | null; note: string | null; photoUrls: (string | null)[]; createdAt: string }[];
  completionReports: {
    id: string;
    number: string;
    status: MissionCompletionReportStatus;
    decision: CompletionReportDecision;
    createdAt: string;
    signedPdfUrl: string | null;
    leveeSignedPdfUrl: string | null;
    reservations: { id: string; location: string; severity: string; description: string; leveeStatus: string }[];
  }[];
  conflictReports: { id: string; reason: string; status: string; createdAt: string }[];
}

export interface DirectionConflict {
  id: string;
  reason: string;
  createdAt: string;
  mission: DirectionCmod & { id: string; reference: string; status: MissionStatus };
}

export interface DirectionConflictMessage {
  id: string;
  type: string;
  content: string;
  fileUrl: string | null;
  createdAt: string;
  author: { firstName: string; lastName: string; role: { code: string } };
}
