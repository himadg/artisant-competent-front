import { MissionStatus } from './mission';
import { CompletionReportDecision, MissionCompletionReportStatus } from './mission-completion-report';

export interface AdminMissionListItem {
  id: string;
  reference: string;
  status: MissionStatus;
  createdAt: string;
  demand: {
    trade: { id: string; name: string };
    individualProfile: { user: { firstName: string; lastName: string } } | null;
    professionalProfile: { companyName: string } | null;
  };
  quote: { professionalProfile: { companyName: string } };
  cmodProfile: { companyName: string } | null;
  cmodUser: { firstName: string; lastName: string } | null;
}

export interface AdminEntryStateItem {
  id: string;
  text: string;
  photoKeys: string[];
  photoUrls: (string | null)[];
  createdAt: string;
}

export interface AdminEntryState {
  id: string;
  status: string;
  submittedAt: string | null;
  validatedAt: string | null;
  items: AdminEntryStateItem[];
}

export interface AdminFollowUpEntry {
  id: string;
  date: string | null;
  note: string | null;
  photoKeys: string[];
  photoUrls: (string | null)[];
  createdAt: string;
}

export interface AdminReservation {
  id: string;
  location: string;
  severity: string;
  description: string;
  beforePhotoUrls: (string | null)[];
  leveeStatus: string;
  afterPhotoUrls: (string | null)[];
  leveeNote: string | null;
}

export interface AdminCompletionReport {
  id: string;
  number: string;
  status: MissionCompletionReportStatus;
  decision: CompletionReportDecision;
  createdAt: string;
  signedPdfUrl: string | null;
  leveeSignedPdfUrl: string | null;
  refusMotif: string | null;
  refusPhotoUrls: (string | null)[];
  reservations: AdminReservation[];
}

export interface AdminConflictReportSummary {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
}

export interface AdminMissionDetails {
  id: string;
  reference: string;
  status: MissionStatus;
  statusBeforeDispute: MissionStatus | null;
  createdAt: string;
  demand: {
    description: string;
    trade: { id: string; name: string };
    individualProfile: { user: { firstName: string; lastName: string; email: string } } | null;
    professionalProfile: { companyName: string } | null;
  };
  quote: { id: string; quoteNumber: string; professionalProfile: { companyName: string } };
  quoteSignedPdfUrl: string | null;
  invoiceUrl: string | null;
  cmodProfile: { id: string; companyName: string } | null;
  cmodUser: { id: string; firstName: string; lastName: string } | null;
  entryState: AdminEntryState | null;
  followUpEntries: AdminFollowUpEntry[];
  completionReports: AdminCompletionReport[];
  conflictReports: AdminConflictReportSummary[];
}
