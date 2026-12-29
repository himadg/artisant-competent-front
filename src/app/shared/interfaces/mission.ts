import {
  CompletionReportDecision,
  CompletionReportDocument,
  MissionCompletionReportStatus,
} from './mission-completion-report';

export type MissionStatus = 'IN_PROGRESS' | 'DISPUTED' | 'STOPPED' | 'AWAITING_PAYMENT' | 'COMPLETED';

export interface MissionSummary {
  id: string;
  reference: string;
  status: MissionStatus;
  createdAt: string;
  demand: { description: string };
}

export interface MissionDetail {
  id: string;
  reference: string;
  status: MissionStatus;
  createdAt: string;
  invoiceKey: string | null;
  demand: {
    id: string;
    description: string;
    photoKeys: string[];
    address: unknown;
    trade: { id: string; name: string };
    individualProfile: { photoKey: string | null; user: { firstName: string; lastName: string; email: string } } | null;
    professionalProfile: {
      companyName: string;
      companyLogoKey: string | null;
      user: { firstName: string; lastName: string; email: string };
    } | null;
  };
  quote: {
    id: string;
    quoteNumber: string;
    status: string;
    estimatedStartDate: string | null;
    earlyStartAccepted: boolean;
    rcProInsurer: string | null;
    rcProPolicyNumber: string | null;
    decennaleInsurer: string | null;
    decennalePolicyNumber: string | null;
  };
  conversation: {
    id: string;
    recipientProfessionalProfile: {
      id: string;
      companyName: string;
      companyLogoKey: string | null;
      managerPhone: string;
      user: { firstName: string; lastName: string };
    };
  };
  cmodProfile: { id: string; companyName: string; user: { firstName: string; lastName: string } } | null;
}

export interface MissionAttachment {
  key: string;
  url: string;
}

export interface MissionFollowUpEntry {
  id: string;
  missionId: string;
  date: string | null;
  note: string | null;
  photoKeys: string[];
  photos: MissionAttachment[];
  authorUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MissionDocumentAttachment {
  key?: string;
  id?: string;
  type?: string;
  createdAt?: string;
  url: string | null;
}

export interface MissionCompletionReportSummary {
  id: string;
  number: string;
  status: MissionCompletionReportStatus;
  decision: CompletionReportDecision;
  createdAt: string;
  signedPdfUrl: string | null;
  documentsHandedOver: CompletionReportDocument[];
}

export interface MissionDocuments {
  completionReports: MissionCompletionReportSummary[];
  invoiceUrl: string | null;
  invoiceValidated: boolean;
  quoteSignedPdfUrl: string | null;
  demandPhotos: MissionDocumentAttachment[];
  messageAttachments: MissionDocumentAttachment[];
}
