export type BanDuration = 'ONE_WEEK' | 'ONE_MONTH' | 'PERMANENT';

export interface BanUserPayload {
  duration: BanDuration;
  reason: string;
}

export interface BanUserResult {
  mailSent: boolean;
  email: string;
}
