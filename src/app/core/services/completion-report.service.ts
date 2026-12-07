import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  CompletionReportPreviewData,
  CompletionReportQuoteReference,
  MissionCompletionReport,
  RecordDecisionPayload,
  ReservationLeveeUpdatePayload,
} from '../../shared/interfaces/mission-completion-report';
import { SignatureLinkResult } from '../../shared/interfaces/quote';
import { LangService } from './lang.service';

@Injectable({ providedIn: 'root' })
export class CompletionReportService {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);

  private base(missionId: string): string {
    return `/missions/${missionId}/completion-report`;
  }

  /** Rapport courant + historique (le plus récent en premier) pour une mission — chaque rapport
   * inclut le devis de référence (dates prévisionnelles + numéro), nécessaire pour le PDF/aperçu. */
  getForMission(missionId: string): Promise<(MissionCompletionReport & { quote: CompletionReportQuoteReference })[]> {
    return firstValueFrom(
      this.http.get<(MissionCompletionReport & { quote: CompletionReportQuoteReference })[]>(this.base(missionId)),
    );
  }

  saveSection1(missionId: string, dto: Partial<MissionCompletionReport>): Promise<MissionCompletionReport> {
    return firstValueFrom(this.http.put<MissionCompletionReport>(`${this.base(missionId)}/section1`, dto));
  }

  /** Upload générique (photos ou documents) — ne pousse rien automatiquement, l'appelant référence
   * les clés renvoyées dans le payload JSON pertinent ensuite. */
  uploadPhotos(missionId: string, files: File[]): Promise<string[]> {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return firstValueFrom(this.http.post<string[]>(`${this.base(missionId)}/photos`, form));
  }

  uploadDocuments(missionId: string, files: File[]): Promise<string[]> {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return firstValueFrom(this.http.post<string[]>(`${this.base(missionId)}/documents`, form));
  }

  submit(missionId: string): Promise<MissionCompletionReport> {
    return firstValueFrom(this.http.post<MissionCompletionReport>(`${this.base(missionId)}/submit`, {}));
  }

  recordDecision(missionId: string, reportId: string, dto: RecordDecisionPayload): Promise<{ created: boolean }> {
    return firstValueFrom(this.http.post<{ created: boolean }>(`${this.base(missionId)}/${reportId}/decision`, dto));
  }

  sign(missionId: string, reportId: string): Promise<SignatureLinkResult> {
    return firstValueFrom(
      this.http.post<SignatureLinkResult>(`${this.base(missionId)}/${reportId}/sign`, {
        lang: this.langService.lang(),
      }),
    );
  }

  updateReservationLevee(missionId: string, reservationId: string, dto: ReservationLeveeUpdatePayload): Promise<void> {
    return firstValueFrom(this.http.patch<void>(`${this.base(missionId)}/reservations/${reservationId}/levee`, dto));
  }

  submitLevee(missionId: string, reportId: string): Promise<{ created: boolean }> {
    return firstValueFrom(this.http.post<{ created: boolean }>(`${this.base(missionId)}/${reportId}/levee/submit`, {}));
  }

  signLevee(missionId: string, reportId: string): Promise<SignatureLinkResult> {
    return firstValueFrom(
      this.http.post<SignatureLinkResult>(`${this.base(missionId)}/${reportId}/levee/sign`, {
        lang: this.langService.lang(),
      }),
    );
  }

  /** Réservé à la route d'impression : l'autorisation vient du jeton posé par Playwright en
   * en-tête (X-Print-Token), jamais d'une session utilisateur — cf. QuoteService.getPrintData. */
  getPrintData(reportId: string): Promise<CompletionReportPreviewData> {
    return firstValueFrom(this.http.get<CompletionReportPreviewData>(`/print/mission-completion-reports/${reportId}`));
  }
}
