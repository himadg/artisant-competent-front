import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  Quote,
  QuotePaymentState,
  QuoteViewerData,
  SaveQuoteDraftPayload,
} from '../../shared/interfaces/quote';
import { LangService } from './lang.service';

@Injectable({ providedIn: 'root' })
export class QuoteService {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);

  /** Upsert : un seul brouillon actif par pro et par demande, sauvegarder met toujours à jour le même.
   * `newDocuments` : fichiers sélectionnés depuis la dernière sauvegarde (jamais encore uploadés) —
   * uploadés dans cette même requête, tout-ou-rien avec le reste du devis (cf. QuoteService backend). */
  saveDraft(demandId: string, payload: SaveQuoteDraftPayload, newDocuments: { name: string; file: File }[]): Promise<Quote> {
    const form = new FormData();
    form.append('data', JSON.stringify({ ...payload, newDocumentNames: newDocuments.map((d) => d.name) }));
    for (const { file } of newDocuments) form.append('files', file);

    return firstValueFrom(this.http.put<Quote>(`/demands/${demandId}/quote`, form));
  }

  /** `null` si aucun brouillon n'existe encore pour cette demande. */
  getDraft(demandId: string): Promise<Quote | null> {
    return firstValueFrom(this.http.get<Quote | null>(`/demands/${demandId}/quote`));
  }

  /** Valide le devis et fige son PDF : l'artisan peut ensuite le signer (cf. SignatureDialog). */
  send(demandId: string): Promise<{ quoteId: string }> {
    return firstValueFrom(this.http.post<{ quoteId: string }>(`/demands/${demandId}/quote/send`, {}));
  }

  /** Reprend un devis envoyé, tant que le client ne l'a pas signé : les deux devront signer la nouvelle version. */
  reopen(demandId: string): Promise<Quote> {
    return firstValueFrom(this.http.post<Quote>(`/demands/${demandId}/quote/reopen`, {}));
  }

  /** Lecture par un viewer qui n'est pas le pro propriétaire (client, cmod plus tard) — identifié
   * par le devis précis (`quoteId`, connu via le message qui l'a annoncé), jamais "le devis
   * courant" d'une conversation. Un devis encore en brouillon n'est jamais renvoyé à ce viewer. */
  getForViewer(quoteId: string): Promise<QuoteViewerData> {
    return firstValueFrom(this.http.get<QuoteViewerData>(`/quotes/${quoteId}`));
  }

  /** URL signée temporaire vers le PDF final signé par les 2 parties. */
  getSignedPdfUrl(quoteId: string): Promise<{ url: string }> {
    return firstValueFrom(this.http.get<{ url: string }>(`/quotes/${quoteId}/signed-pdf-url`));
  }

  /** Refus du client : ne signe rien. */
  decline(quoteId: string): Promise<Quote> {
    return firstValueFrom(this.http.post<Quote>(`/quotes/${quoteId}/decline`, {}));
  }

  /** Quitte l'application pour la page de paiement Stripe (ou la page de retour s'il n'y a plus rien
   * à saisir). Le devis ne passe PAID que sur confirmation de Stripe au backend, jamais d'ici.
   * `replacePending` : abandonne un virement attendu pour choisir un autre moyen. */
  async redirectToCheckout(quoteId: string, replacePending = false): Promise<void> {
    const { url } = await firstValueFrom(
      this.http.post<{ url: string }>(`/quotes/${quoteId}/checkout`, {
        lang: this.langService.lang(),
        replacePending,
      }),
    );
    window.location.assign(url);
  }

  getPayment(quoteId: string): Promise<QuotePaymentState> {
    return firstValueFrom(this.http.get<QuotePaymentState>(`/quotes/${quoteId}/payment`));
  }

  /** Réservé à la route d'impression (`/print/quote/:quoteId`) : l'autorisation vient du jeton posé
   * par Playwright en en-tête (X-Print-Token), jamais d'une session utilisateur — cet appel n'a donc
   * de sens que chargé par le navigateur headless de génération PDF, jamais par un vrai utilisateur. */
  getPrintData(quoteId: string): Promise<QuoteViewerData> {
    return firstValueFrom(this.http.get<QuoteViewerData>(`/print/quotes/${quoteId}`));
  }
}
