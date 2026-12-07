import { MissionAttachment } from './mission';

export type MissionCompletionReportStatus =
  | 'DRAFT'
  | 'PENDING_CLIENT_DECISION'
  | 'SIGNED_BY_CLIENT'
  | 'AWAITING_RESERVATIONS_LEVEE'
  | 'LEVEE_SIGNED_BY_PRO'
  | 'COMPLETED'
  | 'REFUSED';

export type CompletionReportDecision = 'NONE' | 'SANS_RESERVE' | 'AVEC_RESERVES' | 'REFUS';
export type ReservationSeverity = 'MINOR' | 'MEDIUM' | 'MAJOR';
export type ReservationLeveeStatus = 'PENDING' | 'LEVEE' | 'NON_LEVEE' | 'PARTIELLE';

/** `photos` n'est jamais envoyé (résolu uniquement en lecture, cf. `resolveReportPhotos` côté back) —
 * ce type sert aussi de DTO d'enregistrement de la section 1 (`CompletionReportService.saveSection1`
 * réutilise `Partial<MissionCompletionReport>`), d'où son caractère optionnel. */
export interface WorkPerformedLine {
  description: string;
  photoKeys: string[];
  photos?: MissionAttachment[];
}

/** Infos déjà connues de la mission (devis, identités) utilisées pour pré-remplir la section 1 du
 * PV — jamais resaisies par le pro quand elles existent déjà ailleurs. */
export interface CompletionReportPrefill {
  clientFullName: string;
  companyName: string;
  rcProInsurer: string;
  rcProPolicyNumber: string;
  decennaleInsurer: string;
  decennalePolicyNumber: string;
}

/** `url` n'est jamais envoyé (résolu uniquement en lecture, cf. `resolveReportPhotos` côté back) —
 * ce type sert aussi de DTO d'enregistrement de la section 1, d'où son caractère optionnel. */
export interface CompletionReportDocument {
  name: string;
  fileKey: string;
  fileName: string;
  url?: string;
}

export interface CompletionReportReservation {
  id: string;
  reportId: string;
  location: string;
  severity: ReservationSeverity;
  description: string;
  beforePhotoKeys: string[];
  beforePhotos: MissionAttachment[];
  leveeStatus: ReservationLeveeStatus;
  afterPhotoKeys: string[];
  afterPhotos: MissionAttachment[];
  leveeNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MissionCompletionReport {
  id: string;
  missionId: string;
  number: string;
  status: MissionCompletionReportStatus;

  siteAddress: string | null;
  siteAddressAdditionalInfo: string | null;
  clientFullName: string | null;
  companyName: string | null;
  decennaleInsurer: string | null;
  decennalePolicyNumber: string | null;
  rcProInsurer: string | null;
  rcProPolicyNumber: string | null;
  workPerformedLines: WorkPerformedLine[];
  documentsHandedOver: CompletionReportDocument[];

  submittedAt: string | null;
  decisionDeadlineAt: string | null;

  decision: CompletionReportDecision;
  decisionAt: string | null;
  refusMotif: string | null;
  refusPhotoKeys: string[];
  refusPhotos: MissionAttachment[];

  clientVisitedSite: boolean;
  clientStatedReservations: boolean;
  clientUnderstandsConsequences: boolean;
  clientAuthorizesFundRelease: boolean;

  proAcknowledgesClientDecision: boolean;
  proCommitsToLeveeDeadline: boolean;
  proConfirmsCompanyInfo: boolean;

  guaranteeStartDate: string | null;
  parfaitAchevementEndDate: string | null;
  bonFonctionnementEndDate: string | null;
  decennaleEndDate: string | null;
  proAcknowledgedGuarantees: boolean;
  clientAcknowledgedGuarantees: boolean;

  retainedAmountCents: number | null;
  retainedReleasedAt: string | null;

  clientSignedAt: string | null;
  proSignedAt: string | null;
  signedPdfKey: string | null;

  leveeSubmittedAt: string | null;
  leveeProSignedAt: string | null;
  leveeClientSignedAt: string | null;
  leveeSignedPdfKey: string | null;

  reservations: CompletionReportReservation[];

  createdAt: string;
  updatedAt: string;
}

/** Identité client/pro de la mission, nécessaire au rendu du PV mais pas stockée sur le rapport
 * lui-même. */
export interface CompletionReportParticipants {
  client: { firstName: string; lastName: string };
  professional: { firstName: string; lastName: string; companyName: string };
}

/** Infos du devis de référence (dates prévisionnelles + numéro), affichées dans le PDF du PV —
 * jamais dans le formulaire de la section 1, seulement dans le document final/l'aperçu. */
export interface CompletionReportQuoteReference {
  quoteNumber: string;
  estimatedStartDate: string | null;
  estimatedEndDate: string | null;
}

/** Données assemblées pour l'aperçu HTML du PV (`completion-report-preview`). En mode interactif,
 * `client`/`professional` viennent de `MissionDetail` déjà chargée (pas de endpoint "viewer" dédié,
 * contrairement au devis) ; en mode impression, du endpoint `getPrintData`. */
export type CompletionReportPreviewData = MissionCompletionReport &
  CompletionReportParticipants & { quote: CompletionReportQuoteReference };

export interface RecordDecisionPayload {
  decision: CompletionReportDecision;
  clientVisitedSite?: true;
  clientStatedReservations?: true;
  clientUnderstandsConsequences?: true;
  clientAuthorizesFundRelease?: true;
  reservations?: {
    location: string;
    severity: ReservationSeverity;
    description: string;
    beforePhotoKeys: string[];
  }[];
  refusMotif?: string;
  refusPhotoKeys?: string[];
}

export interface ReservationLeveeUpdatePayload {
  leveeStatus: 'LEVEE' | 'NON_LEVEE' | 'PARTIELLE';
  afterPhotoKeys?: string[];
  leveeNote?: string;
}
