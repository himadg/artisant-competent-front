import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { Subject, debounceTime, filter, switchMap } from 'rxjs';
import { CompletionReportService } from '../../../core/services/completion-report.service';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { GeocodingService } from '../../../core/services/geocoding.service';
import { ALLOWED_DOCUMENT_TYPES, ALLOWED_IMAGE_TYPES, isFileTypeAllowed } from '../../../core/utils/file-types';
import { AddressSuggestion } from '../../interfaces/address-suggestion';
import { MissionAttachment } from '../../interfaces/mission';
import {
  CompletionReportDocument,
  CompletionReportPrefill,
  CompletionReportPreviewData,
  ReservationLeveeStatus,
  ReservationSeverity,
} from '../../interfaces/mission-completion-report';
import { PreviewDocument } from '../../interfaces/preview-document';
import { DocModal } from '../doc-modal/doc-modal';
import { LocalizedDatePipe } from '../../pipes/localized-date.pipe';
import { YoutrustSignatureWidget } from '../youtrust-signature-widget/youtrust-signature-widget';

interface ReservationDraft {
  location: string;
  severity: ReservationSeverity;
  description: string;
  files: File[];
  previews: string[];
}

function emptyReservationDraft(): ReservationDraft {
  return { location: '', severity: 'MINOR', description: '', files: [], previews: [] };
}

/** Photos d'une prestation : existantes (signées) vs pas encore uploadées. */
interface WorkLineDraft {
  description: string;
  existingPhotos: MissionAttachment[];
  files: File[];
  previews: string[];
}

function emptyWorkLineDraft(): WorkLineDraft {
  return { description: '', existingPhotos: [], files: [], previews: [] };
}

/** Aperçu + gestion du PV — même architecture que `quote-preview` (printMode/UI interactive). */
@Component({
  selector: 'completion-report-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule, NgTemplateOutlet, YoutrustSignatureWidget, DocModal, LocalizedDatePipe],
  templateUrl: './completion-report-preview.html',
  styleUrl: './completion-report-preview.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class CompletionReportPreview {
  readonly data = input.required<CompletionReportPreviewData | null>();
  readonly missionId = input.required<string>();
  readonly printMode = input(false);
  readonly phase = input<'initial' | 'levee'>('initial');
  /** Pré-remplit la section 1 au premier remplissage, jamais écrasé si déjà saisi. */
  readonly prefill = input<CompletionReportPrefill | null>(null);

  /** Modale lecture seule depuis l'onglet Documents, PV pas encore signé des 2 parties. */
  readonly previewMode = input(false);
  readonly closePreview = output<void>();

  /** Calculé par le parent depuis les profils liés à la conversation */
  readonly viewerRole = input<'pro' | 'client' | 'cmod'>('client');

  /** Le parent recharge sa ressource après toute action qui change l'état du PV. */
  readonly changed = output<void>();

  private readonly service = inject(CompletionReportService);
  private readonly flash = inject(FlashMessageService);
  private readonly geocodingService = inject(GeocodingService);
  private readonly destroyRef = inject(DestroyRef);

  // ── Aperçu plein écran d'une photo (prestations, réserves, levée, refus) ─
  readonly docToPreview = signal<PreviewDocument | null>(null);

  openImage(url: string, title?: string): void {
    this.docToPreview.set({ url, title });
  }

  // Images converties en .webp à l'upload, PDF gardent leur extension.
  isPdfDocument(fileKey: string): boolean {
    return fileKey.endsWith('.pdf');
  }

  formatRetainedAmount(cents: number): string {
    return (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Masque le formulaire entre la signature et la mise à jour réelle du statut (délai webhook),
  // le temps que l'effet plus bas détecte le changement via le rechargement du parent.
  readonly awaitingStatusUpdate = signal(false);
  private lastKnownStatus: string | null | undefined = undefined;

  // ── Signature (widget partagé entre les 2 cycles) ────────────────────────
  readonly signatureLink = signal<string | null>(null);
  readonly isSandbox = signal(false);
  readonly signing = signal(false);

  private async openSignWidget(reportId: string, levee: boolean): Promise<void> {
    if (this.signing()) return;
    this.signing.set(true);
    try {
      const result = levee
        ? await this.service.signLevee(this.missionId(), reportId)
        : await this.service.sign(this.missionId(), reportId);
      if (!result.signatureLink) {
        this.flash.set({ type: 'error', key: 'errors.unknown' });
        return;
      }
      this.signatureLink.set(result.signatureLink);
      this.isSandbox.set(result.isSandbox);
    } catch {
      this.flash.set({ type: 'error', key: 'errors.unknown' });
    } finally {
      this.signing.set(false);
    }
  }

  signInitial(): void {
    const report = this.data();
    if (report) void this.openSignWidget(report.id, false);
  }

  signLevee(): void {
    const report = this.data();
    if (report) void this.openSignWidget(report.id, true);
  }

  onSigned(): void {
    this.signatureLink.set(null);
    this.awaitingStatusUpdate.set(true);
    this.changed.emit();
  }

  onSignatureWidgetClosed(): void {
    this.signatureLink.set(null);
  }

  // ── Section 1 (pro) ───────────────────────────────────────────────────────
  readonly savingSection1 = signal(false);
  /** Évite de réécraser une saisie en cours après un saveSection1(). */
  private section1Hydrated = false;
  readonly section1 = signal({
    siteAddress: '',
    siteAddressAdditionalInfo: '',
    clientFullName: '',
    companyName: '',
    decennaleInsurer: '',
    decennalePolicyNumber: '',
    rcProInsurer: '',
    rcProPolicyNumber: '',
    workPerformedLines: [emptyWorkLineDraft()] as WorkLineDraft[],
    documentsHandedOver: [] as CompletionReportDocument[],
  });

  // ── Documents remis (section 1) ───────────────────────────────────────────
  readonly addingDocument = signal(false);
  readonly newDocumentName = signal('');
  readonly newDocumentFile = signal<File | null>(null);
  readonly uploadingDocument = signal(false);

  startAddDocument(): void {
    this.newDocumentName.set('');
    this.newDocumentFile.set(null);
    this.addingDocument.set(true);
  }

  cancelAddDocument(): void {
    this.addingDocument.set(false);
  }

  async onDocumentFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_DOCUMENT_TYPES))) {
      this.flash.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      input.value = '';
      return;
    }
    this.newDocumentFile.set(file);
  }

  async addDocument(): Promise<void> {
    const file = this.newDocumentFile();
    const name = this.newDocumentName().trim();
    if (!file || !name) return;

    this.uploadingDocument.set(true);
    try {
      const [fileKey] = await this.service.uploadDocuments(this.missionId(), [file]);
      // Pas d'URL signée avant rechargement : une URL blob: locale suffit pour la preview immédiate.
      this.section1.update((s) => ({
        ...s,
        documentsHandedOver: [
          ...s.documentsHandedOver,
          { name, fileKey, fileName: file.name, url: URL.createObjectURL(file) },
        ],
      }));
      this.addingDocument.set(false);
    } catch {
      this.flash.set({ type: 'error', key: 'errors.unknown' });
    } finally {
      this.uploadingDocument.set(false);
    }
  }

  removeDocument(fileKey: string): void {
    this.section1.update((s) => ({
      ...s,
      documentsHandedOver: s.documentsHandedOver.filter((doc) => doc.fileKey !== fileKey),
    }));
  }

  // Autocomplétion d'adresse, stockée en simple chaîne (pas de décomposition structurée).
  readonly addressSuggestions = signal<AddressSuggestion[]>([]);
  readonly addressOpen = signal(false);
  private readonly addressSearch$ = new Subject<string>();

  constructor() {
    // Angular réutilise cette instance en changeant de mission (route missions/:id) : reset
    // explicite pour ne pas garder les brouillons de la mission précédente.
    effect(() => {
      this.missionId();
      untracked(() => this.resetLocalState());
    });

    this.addressSearch$
      .pipe(
        debounceTime(200),
        filter((query) => query.length >= 3),
        switchMap((query) => this.geocodingService.search(query)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((suggestions) => {
        this.addressSuggestions.set(suggestions);
        this.addressOpen.set(suggestions.length > 0);
      });

    // Pré-remplit la section 1 dès que le prefill arrive, sans écraser un champ déjà saisi.
    effect(() => {
      const prefill = this.prefill();
      if (this.data() || !prefill) return;
      this.section1.update((s) => ({
        ...s,
        clientFullName: s.clientFullName || prefill.clientFullName,
        companyName: s.companyName || prefill.companyName,
        rcProInsurer: s.rcProInsurer || prefill.rcProInsurer,
        rcProPolicyNumber: s.rcProPolicyNumber || prefill.rcProPolicyNumber,
        decennaleInsurer: s.decennaleInsurer || prefill.decennaleInsurer,
        decennalePolicyNumber: s.decennalePolicyNumber || prefill.decennalePolicyNumber,
      }));
    });

    effect(() => {
      const status = this.data()?.status ?? null;
      if (status !== this.lastKnownStatus) {
        this.lastKnownStatus = status;
        this.awaitingStatusUpdate.set(false);
      }
    });

    // Charge section1 depuis un brouillon existant, une seule fois (jamais après un saveSection1
    // de cette session, pour ne pas écraser une saisie en cours).
    effect(() => {
      const report = this.data();
      if (report?.status !== 'DRAFT' || this.section1Hydrated) return;
      this.section1Hydrated = true;
      this.section1.set({
        siteAddress: report.siteAddress ?? '',
        siteAddressAdditionalInfo: report.siteAddressAdditionalInfo ?? '',
        clientFullName: report.clientFullName ?? '',
        companyName: report.companyName ?? '',
        decennaleInsurer: report.decennaleInsurer ?? '',
        decennalePolicyNumber: report.decennalePolicyNumber ?? '',
        rcProInsurer: report.rcProInsurer ?? '',
        rcProPolicyNumber: report.rcProPolicyNumber ?? '',
        workPerformedLines: report.workPerformedLines.length
          ? report.workPerformedLines.map((line) => ({
              description: line.description,
              existingPhotos: line.photos ?? [],
              files: [],
              previews: [],
            }))
          : [emptyWorkLineDraft()],
        documentsHandedOver: report.documentsHandedOver ?? [],
      });
    });
  }

  private resetLocalState(): void {
    this.section1Hydrated = false;
    this.lastKnownStatus = undefined;
    this.section1.set({
      siteAddress: '',
      siteAddressAdditionalInfo: '',
      clientFullName: '',
      companyName: '',
      decennaleInsurer: '',
      decennalePolicyNumber: '',
      rcProInsurer: '',
      rcProPolicyNumber: '',
      workPerformedLines: [emptyWorkLineDraft()],
      documentsHandedOver: [],
    });
    this.invalidFields.set(new Set());
    this.savingSection1.set(false);
    this.addingDocument.set(false);
    this.newDocumentName.set('');
    this.newDocumentFile.set(null);
    this.uploadingDocument.set(false);
    this.addressSuggestions.set([]);
    this.addressOpen.set(false);
    this.startingNewReport.set(false);
    this.docToPreview.set(null);
    this.awaitingStatusUpdate.set(false);
    this.signatureLink.set(null);
    this.isSandbox.set(false);
    this.signing.set(false);
    this.decisionChoice.set(null);
    this.consentChecked.set(false);
    this.reservationDrafts.set([emptyReservationDraft()]);
    this.refusMotif.set('');
    this.refusFiles.set([]);
    this.refusPreviews.set([]);
    this.submittingDecision.set(false);
    this.leveeDrafts.set({});
    this.submittingLevee.set(false);
    this.reservationStatusOverrides.set({});
  }

  readonly startingNewReport = signal(false);

  startNewReportFromRefused(refused: CompletionReportPreviewData): void {
    this.section1Hydrated = true;
    this.section1.set({
      siteAddress: refused.siteAddress ?? '',
      siteAddressAdditionalInfo: refused.siteAddressAdditionalInfo ?? '',
      clientFullName: refused.clientFullName ?? '',
      companyName: refused.companyName ?? '',
      decennaleInsurer: refused.decennaleInsurer ?? '',
      decennalePolicyNumber: refused.decennalePolicyNumber ?? '',
      rcProInsurer: refused.rcProInsurer ?? '',
      rcProPolicyNumber: refused.rcProPolicyNumber ?? '',
      workPerformedLines: refused.workPerformedLines.length
        ? refused.workPerformedLines.map((line) => ({
            description: line.description,
            existingPhotos: line.photos ?? [],
            files: [],
            previews: [],
          }))
        : [emptyWorkLineDraft()],
      documentsHandedOver: refused.documentsHandedOver ?? [],
    });
    this.startingNewReport.set(true);
  }

  onAddressInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.section1.update((s) => ({ ...s, siteAddress: value }));
    if (!value.trim()) {
      this.addressSuggestions.set([]);
      this.addressOpen.set(false);
      return;
    }
    this.addressSearch$.next(value);
  }

  selectAddress(suggestion: AddressSuggestion): void {
    this.section1.update((s) => ({ ...s, siteAddress: suggestion.label }));
    this.addressSuggestions.set([]);
    this.addressOpen.set(false);
  }

  closeAddressSuggestions(): void {
    setTimeout(() => this.addressOpen.set(false), 150);
  }

  updateAddressAdditionalInfo(value: string): void {
    this.section1.update((s) => ({ ...s, siteAddressAdditionalInfo: value }));
  }

  addWorkLine(): void {
    this.section1.update((s) => ({ ...s, workPerformedLines: [...s.workPerformedLines, emptyWorkLineDraft()] }));
  }

  removeWorkLine(index: number): void {
    const line = this.section1().workPerformedLines[index];
    for (const url of line?.previews ?? []) URL.revokeObjectURL(url);
    this.section1.update((s) => ({ ...s, workPerformedLines: s.workPerformedLines.filter((_, i) => i !== index) }));
  }

  updateWorkLine(index: number, description: string): void {
    this.section1.update((s) => ({
      ...s,
      workPerformedLines: s.workPerformedLines.map((l, i) => (i === index ? { ...l, description } : l)),
    }));
  }

  async onWorkLinePhotoSelected(index: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_IMAGE_TYPES))) {
      this.flash.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    this.section1.update((s) => ({
      ...s,
      workPerformedLines: s.workPerformedLines.map((l, i) =>
        i === index ? { ...l, files: [...l.files, file], previews: [...l.previews, URL.createObjectURL(file)] } : l,
      ),
    }));
  }

  removeWorkLineStagedPhoto(lineIndex: number, photoIndex: number): void {
    const line = this.section1().workPerformedLines[lineIndex];
    if (!line) return;
    URL.revokeObjectURL(line.previews[photoIndex]);
    this.section1.update((s) => ({
      ...s,
      workPerformedLines: s.workPerformedLines.map((l, i) =>
        i === lineIndex
          ? {
              ...l,
              files: l.files.filter((_, j) => j !== photoIndex),
              previews: l.previews.filter((_, j) => j !== photoIndex),
            }
          : l,
      ),
    }));
  }

  removeWorkLineExistingPhoto(lineIndex: number, key: string): void {
    this.section1.update((s) => ({
      ...s,
      workPerformedLines: s.workPerformedLines.map((l, i) =>
        i === lineIndex ? { ...l, existingPhotos: l.existingPhotos.filter((p) => p.key !== key) } : l,
      ),
    }));
  }

  /** Upload les photos en attente de chaque ligne, clés indexées comme workPerformedLines. */
  private async uploadWorkLinePhotos(workPerformedLines: WorkLineDraft[]): Promise<string[][]> {
    return Promise.all(
      workPerformedLines.map((line) =>
        line.files.length ? this.service.uploadPhotos(this.missionId(), line.files) : Promise.resolve([]),
      ),
    );
  }

  /** Retire les lignes de prestation vides — la validation stricte se fait à la soumission. */
  private async buildSaveSection1Payload() {
    const s = this.section1();
    const newKeysByLine = await this.uploadWorkLinePhotos(s.workPerformedLines);
    const workPerformedLines = s.workPerformedLines
      .map((line, i) => ({
        description: line.description,
        photoKeys: [...line.existingPhotos.map((p) => p.key), ...newKeysByLine[i]],
      }))
      .filter((line) => line.description.trim() !== '');
    return {
      siteAddress: s.siteAddress,
      siteAddressAdditionalInfo: s.siteAddressAdditionalInfo,
      clientFullName: s.clientFullName,
      companyName: s.companyName,
      decennaleInsurer: s.decennaleInsurer,
      decennalePolicyNumber: s.decennalePolicyNumber,
      rcProInsurer: s.rcProInsurer,
      rcProPolicyNumber: s.rcProPolicyNumber,
      workPerformedLines,
      documentsHandedOver: s.documentsHandedOver,
      newKeysByLine,
    };
  }

  /** `silent` : utilisé par submitSection1, pour ne pas afficher le toast "brouillon enregistré". */
  async saveSection1(opts: { silent?: boolean } = {}): Promise<void> {
    this.savingSection1.set(true);
    try {
      const { newKeysByLine, ...payload } = await this.buildSaveSection1Payload();
      await this.service.saveSection1(this.missionId(), payload);
      this.section1.update((s) => ({
        ...s,
        // Réutilise les previews locales comme URL d'affichage, pas besoin d'attendre un rechargement.
        workPerformedLines: s.workPerformedLines.map((line, i) => ({
          description: line.description,
          existingPhotos: [
            ...line.existingPhotos,
            ...line.files.map((_, j) => ({ key: newKeysByLine[i][j], url: line.previews[j] })),
          ],
          files: [],
          previews: [],
        })),
      }));
      if (!opts.silent) this.flash.set({ type: 'success', key: 'mission.completionReport.saveSuccess' });
      this.changed.emit();
    } catch (err) {
      if (!opts.silent) this.flash.set({ type: 'error', key: 'mission.completionReport.saveError' });
      if (opts.silent) throw err;
    } finally {
      this.savingSection1.set(false);
    }
  }

  /** Champs en échec à la dernière soumission, pilote l'encadré rouge sur chaque champ concerné. */
  readonly invalidFields = signal<ReadonlySet<string>>(new Set());

  private extractInvalidFields(err: unknown): Set<string> {
    const issues = err instanceof HttpErrorResponse ? (err.error?.errors as { path?: unknown[] }[] | undefined) : undefined;
    if (!issues) return new Set();
    return new Set(issues.map((issue) => issue.path?.[0]).filter((field): field is string => typeof field === 'string'));
  }

  async submitSection1(): Promise<void> {
    this.invalidFields.set(new Set());
    if (this.section1().workPerformedLines.some((line) => line.description.trim() === '')) {
      this.invalidFields.set(new Set(['workPerformedLines']));
      this.flash.set({ type: 'error', key: 'mission.completionReport.emptyWorkLine' });
      return;
    }
    try {
      await this.saveSection1({ silent: true });
    } catch {
      this.flash.set({ type: 'error', key: 'mission.completionReport.submitError' });
      return;
    }
    this.savingSection1.set(true);
    try {
      await this.service.submit(this.missionId());
      this.flash.set({ type: 'success', key: 'mission.completionReport.submitSuccess' });
      this.changed.emit();
    } catch (err) {
      this.invalidFields.set(this.extractInvalidFields(err));
      this.flash.set({ type: 'error', key: 'mission.completionReport.submitError' });
    } finally {
      this.savingSection1.set(false);
    }
  }

  // ── Décision du client ────────────────────────────────────────────────────
  readonly decisionChoice = signal<'SANS_RESERVE' | 'AVEC_RESERVES' | 'REFUS' | null>(null);
  readonly consentChecked = signal(false);
  readonly reservationDrafts = signal<ReservationDraft[]>([emptyReservationDraft()]);
  readonly refusMotif = signal('');
  readonly refusFiles = signal<File[]>([]);
  readonly refusPreviews = signal<string[]>([]);
  readonly submittingDecision = signal(false);

  selectDecision(choice: 'SANS_RESERVE' | 'AVEC_RESERVES' | 'REFUS'): void {
    this.decisionChoice.set(choice);
  }

  addReservationDraft(): void {
    this.reservationDrafts.update((rows) => [...rows, emptyReservationDraft()]);
  }

  removeReservationDraft(index: number): void {
    this.reservationDrafts.update((rows) => rows.filter((_, i) => i !== index));
  }

  updateReservationDraft(index: number, patch: Partial<ReservationDraft>): void {
    this.reservationDrafts.update((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  async onReservationPhotoSelected(index: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_IMAGE_TYPES))) {
      this.flash.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    this.reservationDrafts.update((rows) =>
      rows.map((r, i) =>
        i === index ? { ...r, files: [...r.files, file], previews: [...r.previews, URL.createObjectURL(file)] } : r,
      ),
    );
  }

  removeReservationPhoto(index: number, photoIndex: number): void {
    const draft = this.reservationDrafts()[index];
    if (!draft) return;
    URL.revokeObjectURL(draft.previews[photoIndex]);
    this.reservationDrafts.update((rows) =>
      rows.map((r, i) =>
        i === index
          ? { ...r, files: r.files.filter((_, j) => j !== photoIndex), previews: r.previews.filter((_, j) => j !== photoIndex) }
          : r,
      ),
    );
  }

  async onRefusPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_IMAGE_TYPES))) {
      this.flash.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    this.refusFiles.update((files) => [...files, file]);
    this.refusPreviews.update((urls) => [...urls, URL.createObjectURL(file)]);
  }

  removeRefusPhoto(photoIndex: number): void {
    URL.revokeObjectURL(this.refusPreviews()[photoIndex]);
    this.refusFiles.update((files) => files.filter((_, i) => i !== photoIndex));
    this.refusPreviews.update((urls) => urls.filter((_, i) => i !== photoIndex));
  }

  async submitDecision(): Promise<void> {
    const choice = this.decisionChoice();
    const report = this.data();
    if (!choice || !report) return;

    this.submittingDecision.set(true);
    try {
      if (choice === 'REFUS') {
        if (!this.refusMotif().trim() || this.refusFiles().length === 0) {
          this.flash.set({ type: 'error', key: 'mission.completionReport.refusIncomplete' });
          return;
        }
        const refusPhotoKeys = await this.service.uploadPhotos(this.missionId(), this.refusFiles());
        await this.service.recordDecision(this.missionId(), report.id, {
          decision: 'REFUS',
          refusMotif: this.refusMotif().trim(),
          refusPhotoKeys,
        });
      } else {
        if (!this.consentChecked()) {
          this.flash.set({ type: 'error', key: 'mission.completionReport.consentRequired' });
          return;
        }
        const consentFlags = {
          clientVisitedSite: true as const,
          clientStatedReservations: true as const,
          clientUnderstandsConsequences: true as const,
          clientAuthorizesFundRelease: true as const,
        };
        if (choice === 'SANS_RESERVE') {
          await this.service.recordDecision(this.missionId(), report.id, { decision: 'SANS_RESERVE', ...consentFlags });
        } else {
          const drafts = this.reservationDrafts().filter((r) => r.location.trim() && r.description.trim());
          if (drafts.length === 0) {
            this.flash.set({ type: 'error', key: 'mission.completionReport.reservationsIncomplete' });
            return;
          }
          const reservations = await Promise.all(
            drafts.map(async (draft) => ({
              location: draft.location.trim(),
              severity: draft.severity,
              description: draft.description.trim(),
              beforePhotoKeys:
                draft.files.length > 0 ? await this.service.uploadPhotos(this.missionId(), draft.files) : [],
            })),
          );
          if (reservations.some((r) => r.beforePhotoKeys.length === 0)) {
            this.flash.set({ type: 'error', key: 'mission.completionReport.reservationPhotoRequired' });
            return;
          }
          await this.service.recordDecision(this.missionId(), report.id, {
            decision: 'AVEC_RESERVES',
            ...consentFlags,
            reservations,
          });
        }
      }
      this.changed.emit();
      await this.openSignWidget(report.id, false);
    } catch {
      this.flash.set({ type: 'error', key: 'errors.unknown' });
    } finally {
      this.submittingDecision.set(false);
    }
  }

  // ── Levée de réserves (pro) ───────────────────────────────────────────────
  readonly leveeDrafts = signal<Record<string, { files: File[]; previews: string[]; note: string }>>({});
  readonly submittingLevee = signal(false);

  // Mise à jour optimiste locale, évite de recharger tout le rapport à chaque clic.
  readonly reservationStatusOverrides = signal<Record<string, ReservationLeveeStatus>>({});

  currentLeveeStatus(reservation: { id: string; leveeStatus: ReservationLeveeStatus }): ReservationLeveeStatus {
    return this.reservationStatusOverrides()[reservation.id] ?? reservation.leveeStatus;
  }

  getLeveeDraft(reservationId: string) {
    return this.leveeDrafts()[reservationId] ?? { files: [], previews: [], note: '' };
  }

  updateLeveeNote(reservationId: string, note: string): void {
    this.leveeDrafts.update((drafts) => ({
      ...drafts,
      [reservationId]: { ...this.getLeveeDraft(reservationId), note },
    }));
  }

  async onLeveePhotoSelected(reservationId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_IMAGE_TYPES))) {
      this.flash.set({ type: 'error', key: 'mission.followUp.invalidFormat' });
      return;
    }
    const current = this.getLeveeDraft(reservationId);
    this.leveeDrafts.update((drafts) => ({
      ...drafts,
      [reservationId]: {
        ...current,
        files: [...current.files, file],
        previews: [...current.previews, URL.createObjectURL(file)],
      },
    }));
  }

  removeLeveePhoto(reservationId: string, photoIndex: number): void {
    const current = this.getLeveeDraft(reservationId);
    URL.revokeObjectURL(current.previews[photoIndex]);
    this.leveeDrafts.update((drafts) => ({
      ...drafts,
      [reservationId]: {
        ...current,
        files: current.files.filter((_, i) => i !== photoIndex),
        previews: current.previews.filter((_, i) => i !== photoIndex),
      },
    }));
  }

  async setReservationLevee(reservationId: string, leveeStatus: 'LEVEE' | 'NON_LEVEE' | 'PARTIELLE'): Promise<void> {
    const draft = this.getLeveeDraft(reservationId);
    try {
      const afterPhotoKeys =
        draft.files.length > 0 ? await this.service.uploadPhotos(this.missionId(), draft.files) : undefined;
      await this.service.updateReservationLevee(this.missionId(), reservationId, {
        leveeStatus,
        afterPhotoKeys,
        leveeNote: draft.note || undefined,
      });
      this.reservationStatusOverrides.update((overrides) => ({ ...overrides, [reservationId]: leveeStatus }));
    } catch {
      this.flash.set({ type: 'error', key: 'errors.unknown' });
    }
  }

  async submitLevee(): Promise<void> {
    const report = this.data();
    if (!report) return;
    this.submittingLevee.set(true);
    try {
      await this.service.submitLevee(this.missionId(), report.id);
      this.changed.emit();
      await this.openSignWidget(report.id, true);
    } catch {
      this.flash.set({ type: 'error', key: 'mission.completionReport.leveeIncomplete' });
    } finally {
      this.submittingLevee.set(false);
    }
  }

}
