import { Address } from './address';

/** Champs du profil pro qui peuvent manquer (miroir de `MISSING_PROFILE_FIELDS` côté back). */
export type MissingProfileField =
  | 'photo' | 'birthDate' | 'gender' | 'personalAddress' | 'companyName' | 'siret'
  | 'companyStatus' | 'workAddress' | 'description' | 'trade' | 'openingHours' | 'document';

/** Assurance obligatoire : l'une des deux suffit, un document n'est jamais les deux. */
export type InsuranceType = 'RC_PRO' | 'DECENNIAL';

/** Ce qu'il faut pour afficher le nom d'un document (voir `diploma-label`). */
export interface DiplomaLabelSource {
  documentName: string;
  isRcPro?: boolean;
  isDecennial?: boolean;
}

export interface OpeningHoursInterval {
  start: string;
  end: string;
}

export interface OpeningHoursDay {
  day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  closed: boolean;
  onCall: boolean;
  intervals: OpeningHoursInterval[];
}

export interface OpeningHours {
  timezone?: string;
  days: OpeningHoursDay[];
}

export interface ProfessionalProfile {
  id: string;
  userId: string;
  managerPhone: string;
  professionalEmail: string;
  photoKey: string;
  idFrontKey: string;
  idBackKey: string;
  diplomas: { id: string; documentName: string; expiryDate: string; fileKey: string }[];
  companyLogoKey: string;
  companyName: string;
  workAddressId: string;
  workAddress: Address;
  siret: string;
  companyStatus: 'COMPANY' | 'INDIVIDUAL';
  // RIB désactivé (plus demandé aux pros)
  // ribKey: string;
  trades: string[];
  yearsExperience: number;
  isCmod: boolean;
  onCall: boolean;
  openingHours: OpeningHours;
  description: string;
  trustedContactName?: string;
  trustedContactPhone?: string;
  suppliers: string[];
}

export interface ProfessionalSearchResult extends Omit<ProfessionalProfile, 'trades'> {
  distance: number;
  trades: { id: string; name: string }[];
}
