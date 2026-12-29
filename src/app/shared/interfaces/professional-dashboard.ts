import { Address } from './address';
import { ProRejectionReason, Role } from './user';

export interface Trade { id: string; name: string; }

export interface OpeningHoursInterval { start: string; end: string; }
export interface OpeningHoursDay { day: string; closed: boolean; onCall: boolean; intervals: OpeningHoursInterval[]; }
export interface OpeningHours { days: OpeningHoursDay[]; }

export interface ProfessionalProfile {
  /** Date à laquelle le profil est devenu complet ; null pour un pré-inscrit qui n'a pas fini. */
  profileCompletedAt?: string | null;
  companyName: string;
  description: string;
  managerPhone: string;
  professionalEmail: string | null;
  photoKey: string;
  photoUrl: string | null;
  companyLogoKey: string;
  logoUrl: string | null;
  idFrontKey: string;
  idFrontUrl: string | null;
  idBackKey: string;
  idBackUrl: string | null;
  diplomas: { id: string; documentName: string; expiryDate: string; fileKey: string; url: string | null; isRcPro: boolean; isDecennial: boolean }[];
  // RIB désactivé (plus demandé aux pros)
  // ribKey: string;
  // ribUrl: string | null;
  siret: string;
  companyStatus: 'COMPANY' | 'INDIVIDUAL';
  legalForm: string;
  yearsExperience: number;
  isCmod: boolean;
  onCall: boolean;
  openingHours: OpeningHours | null;
  trustedContactName: string | null;
  trustedContactPhone: string | null;
  suppliers: string[];
  workAddress: Address;
  trades: Trade[];
  mediatorName?: string | null;
  mediatorAddress?: string | null;
  mediatorWebsite?: string | null;
  mediatorContactMethod?: string | null;
  mediatorAdditionalInfo?: string | null;
  additionalRemarks?: string | null;
  companyRemarks?: string | null;
  stripeAccountId?: string | null;
  stripeDetailsSubmitted?: boolean;
  stripeTransfersEnabled?: boolean;
  stripePayoutsEnabled?: boolean;
}

export interface ProfessionalDashboardData {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  gender: string;
  birthDate: string;
  createdAt: string;
  status: 'PENDING_VALIDATION' | 'ACTIVE' | 'REJECTED';
  rejectedAt: string | null;
  rejectionReason: ProRejectionReason | null;
  rejectionDetails: string | null;
  role: Role;
  address: Address;
  professionalProfile: ProfessionalProfile;
}

export interface PersonalInfoEditFields {
  gender: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  email: string;
  professionalEmail: string;
  managerPhone: string;
  address: { streetNumber: string; streetName: string; additionalInfo: string; postalCode: string; city: string };
}

export interface CompanyExtraEditFields {
  yearsExperience: number;
  onCall: boolean;
  workAddress: { streetNumber: string; streetName: string; additionalInfo: string; postalCode: string; city: string };
}

export interface MediatorEditFields {
  mediatorName: string;
  mediatorAddress: string;
  mediatorWebsite: string;
  mediatorContactMethod: string;
  mediatorAdditionalInfo: string;
}
