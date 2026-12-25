import { MissingProfileField } from './professional-profile';
import { ProRejectionReason } from './user';

/** Onglets « Validés » / « Refusés » / « Bannis » / « Supprimés » de la page Pros (filtre `status` de `GET /admin/professionals`). */
export type AdminProfessionalListStatus = 'ACTIVE' | 'REJECTED' | 'BANNED' | 'DELETED';

export interface AdminProfessionalListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  status: string;
  role: { code: string };
  rejectedAt: string | null;
  rejectionReason: ProRejectionReason | null;
  professionalProfile: { companyName: string; isCmod: boolean } | null;
}

/** Pré-inscrit dont le profil n'est pas complet (`GET /admin/professionals/incomplete`). */
export interface AdminIncompleteProfessional {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  companyName: string | null;
  trades: string[];
  status: string;
  createdAt: string;
  reminderCount: number;
  lastReminderAt: string | null;
  missingFields: MissingProfileField[];
}
