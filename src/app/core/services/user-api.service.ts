import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthUser } from '../../shared/interfaces/user';
import { MissingProfileField } from '../../shared/interfaces/professional-profile';

type OpeningHoursUpdate = {
  days: { day: string; closed: boolean; intervals: { start: string; end: string }[] }[];
};

@Injectable({ providedIn: 'root' })
export class UserApiService {
  private readonly http = inject(HttpClient);

  registerIndividual(
    payload: Record<string, unknown>,
    captchaToken: string,
  ): Observable<{ userId: string; profileId: string; accessToken: string; user: AuthUser }> {
    return this.http.post<{ userId: string; profileId: string; accessToken: string; user: AuthUser }>('/individuals', payload, {
      headers: { 'x-turnstile-token': captchaToken },
    });
  }

  createIndividualDocuments(userId: string, formData: FormData): Observable<void> {
    return this.http.patch<void>(`/individuals/${userId}/documents`, formData);
  }

  updateUser(userId: string, data: Partial<{
    firstName: string;
    lastName: string;
    email: string;
    birthDate: string;
    gender: string;
    address: { streetNumber: string; streetName: string; additionalInfo: string | null; postalCode: string; city: string };
  }>): Observable<void> {
    return this.http.patch<void>(`/users/${userId}`, data);
  }

  updateIndividualProfile(userId: string, data: Partial<{
    phone: string;
  }>): Observable<void> {
    return this.http.patch<void>(`/individuals/${userId}`, data);
  }

  updateProfessional(userId: string, data: Partial<{
    companyName: string;
    description: string;
    managerPhone: string;
    professionalEmail: string | null;
    trustedContactName: string | null;
    trustedContactPhone: string | null;
    tradeIds: string[];
    serviceIds: string[];
    suppliers: string[];
    openingHours: OpeningHoursUpdate;
    yearsExperience: number;
    onCall: boolean;
    workAddress: { streetNumber: string; streetName: string; additionalInfo: string | null; postalCode: string; city: string };
    mediatorName: string | null;
    mediatorAddress: string | null;
    mediatorWebsite: string | null;
    mediatorContactMethod: string | null;
    mediatorAdditionalInfo: string | null;
    additionalRemarks: string | null;
    companyRemarks: string | null;
  }>): Observable<void> {
    return this.http.patch<void>(`/professionals/${userId}`, data);
  }

  /** Ce qui manque pour que le profil soit complet, et ce qui bloque la visibilité (profil / validation / Stripe). */
  getProfessionalStatus(userId: string): Observable<ProfessionalStatus> {
    return this.http.get<ProfessionalStatus>(`/professionals/${userId}/status`);
  }

  /** Dossier refusé puis corrigé : le renvoie en validation (profil complet obligatoire). */
  resubmitProfessional(userId: string): Observable<void> {
    return this.http.post<void>(`/professionals/${userId}/resubmit`, {});
  }

  /** Sauvegarde partielle du profil entreprise : seuls les champs envoyés sont modifiés. */
  patchProfessional(userId: string, data: Record<string, unknown>): Observable<void> {
    return this.http.patch<void>(`/professionals/${userId}`, data);
  }

  deleteProfessionalDocument(userId: string, documentId: string): Observable<unknown> {
    return this.http.delete(`/professionals/${userId}/diplomas/${documentId}`);
  }

  /** Photo, logo et documents (RC Pro / diplôme), à tout moment. */
  saveProfessionalFiles(userId: string, formData: FormData): Observable<unknown> {
    return this.http.patch(`/professionals/${userId}/files`, formData);
  }

  registerProfessional(
    payload: Record<string, unknown>,
    captchaToken: string,
  ): Observable<{ userId: string; profileId: string; accessToken: string; user: AuthUser }> {
    return this.http.post<{ userId: string; profileId: string; accessToken: string; user: AuthUser }>('/professionals', payload, {
      headers: { 'x-turnstile-token': captchaToken },
    });
  }

  createProfessionalDocuments(userId: string, formData: FormData): Observable<{ mailSent: boolean; user: AuthUser }> {
    return this.http.patch<{ mailSent: boolean; user: AuthUser }>(`/professionals/${userId}/documents`, formData);
  }

  getAllTrades(): Observable<{ id: string; name: string }[]> {
    return this.http.get<{ id: string; name: string }[]>('/trades');
  }

}

export interface ProfessionalStatus {
  profileComplete: boolean;
  missingFields: MissingProfileField[];
  blockers: ('PROFILE_INCOMPLETE' | 'NOT_VALIDATED' | 'STRIPE_NOT_READY')[];
  visible: boolean;
}
