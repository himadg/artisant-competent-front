export type BanDuration = 'ONE_WEEK' | 'ONE_MONTH' | 'PERMANENT';

export interface BanUserPayload {
  duration: BanDuration;
  reason: string;
}

export interface DeleteProfessionalPayload {
  reason: string;
  confirmation: string;
}

/** Résultat commun à toute action admin déclenchant un email (ban, suppression...). */
export interface AdminMailActionResult {
  mailSent: boolean;
  email: string;
}
