import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';
import { DashboardDataService } from '../../../core/services/dashboard-data.service';
import { UserApiService } from '../../../core/services/user-api.service';
import { AffiliationApiService } from '../../../core/services/affiliation-api.service';
import { DemandService } from '../../../core/services/demand.service';
import { StoryApiService } from '../../../core/services/story-api.service';
import { Story } from '../../../shared/interfaces/story';
import { UploadService } from '../../../core/services/upload.service';
import { FlashMessageService } from '../../../core/services/flash-message.service';
import { buildStoryUploadErrorMessage } from '../../../core/utils/story-upload-error';
import {
  ProfessionalDashboardData,
  OpeningHoursDay,
  PersonalInfoEditFields,
  CompanyExtraEditFields,
  MediatorEditFields,
} from '../../../shared/interfaces/professional-dashboard';
import { AffiliationDashboard } from '../../../shared/interfaces/affiliation';
import { DemandDetail, DemandSummary } from '../../../shared/interfaces/demand';
import { PreviewDocument } from '../../../shared/interfaces/preview-document';
import { StripeConnectStatus } from '../../../shared/interfaces/stripe-connect';

export type ProSection = 'profile' | 'requests' | 'messages' | 'payments' | 'practices' | 'legal' | 'affiliation';
export type ProTab = 'personal' | 'company' | 'reviews' | 'documents';
export type RequestsTab = 'mine' | 'received';
export type StoryTriggerType = 'PRESENTATION' | 'TIPS';

// 1 story PRESENTATION et 1 story TIPS par professionnel (aligné sur MAX_STORIES_PER_TYPE côté backend).
const MAX_STORIES_PER_TYPE: Record<StoryTriggerType, number> = {
  PRESENTATION: 1,
  TIPS: 1,
};

/**
 * État partagé entre le shell et les sections routées du dashboard pro (fourni une seule fois par
 * le shell) : données du dashboard + tout ce qui doit être lu/modifié depuis plusieurs composants
 * distincts (modale de demande dans le shell, sous-onglet piloté par le shell, etc.).
 */
@Injectable()
export class ProfessionalDashboardStateService {
  private readonly dashboardData = inject(DashboardDataService);
  private readonly userApi = inject(UserApiService);
  private readonly affiliationApi = inject(AffiliationApiService);
  private readonly demandService = inject(DemandService);
  private readonly storyApi = inject(StoryApiService);
  private readonly uploadService = inject(UploadService);
  private readonly flashMessage = inject(FlashMessageService);
  private readonly transloco = inject(TranslocoService);

  readonly data = signal<ProfessionalDashboardData | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Dossier refusé : la rubrique Paiements est verrouillée jusqu'au renvoi du dossier. */
  readonly paymentsLocked = computed(() => this.data()?.status === 'REJECTED');

  readonly stripeSetupNeeded = computed(() => {
    const profile = this.data()?.professionalProfile;
    return !this.paymentsLocked() && !!profile && !profile.stripeDetailsSubmitted;
  });

  readonly stripeActionNeeded = computed(() => {
    const profile = this.data()?.professionalProfile;
    return (
      !this.paymentsLocked() &&
      !!profile &&
      profile.stripeDetailsSubmitted === true &&
      (!profile.stripeTransfersEnabled || !profile.stripePayoutsEnabled)
    );
  });

  updateStripeStatus(status: StripeConnectStatus): void {
    this.data.update((current) =>
      current
        ? {
            ...current,
            professionalProfile: {
              ...current.professionalProfile,
              stripeDetailsSubmitted: status.detailsSubmitted,
              stripeTransfersEnabled: status.transfersEnabled,
              stripePayoutsEnabled: status.payoutsEnabled,
            },
          }
        : current,
    );
  }

  /** Piloté par le shell (barre d'onglets dans l'en-tête), lu par la section profil. */
  readonly activeTab = signal<ProTab>('personal');

  readonly requestsTab = signal<RequestsTab>('mine');
  readonly myDemands = signal<DemandSummary[] | null>(null);
  readonly receivedDemands = signal<DemandSummary[] | null>(null);
  readonly demandsLoading = signal(false);

  readonly selectedDemandId = signal<string | null>(null);
  readonly selectedDemandEditable = signal(false);
  readonly pendingConversationId = signal<string | null>(null);

  readonly affiliationData = signal<AffiliationDashboard | null>(null);
  readonly affiliationLoading = signal(false);

  /** Modale d'aperçu de document (pièce d'identité, RIB, diplôme...), déclenchée depuis l'onglet
   * "documents" de la section profil mais rendue au niveau du shell. */
  readonly docToPreview = signal<PreviewDocument | null>(null);

  openDocModal(url: string | null | undefined, labelKey: string): void {
    if (!url) return;
    this.docToPreview.set({ url, title: this.transloco.translate(labelKey) });
  }

  // ── Stories ──────────────────────────────────────────────────────────────
  // Le cercle bleu (photo) porte la story "Présentation", le cercle blanc (logo) la story "Tips" —
  // une seule de chaque par pro (MAX_STORIES_PER_TYPE). Le viewer/state restent basés sur des tableaux
  // (navigation prev/next incluse) pour absorber sans refonte un futur passage à plusieurs stories.
  readonly myStories = signal<Story[]>([]);
  readonly uploadingStoryType = signal<StoryTriggerType | null>(null);
  /** Type en cours d'enregistrement : pilote l'affichage de la modale <story-recorder>. */
  readonly recordingStoryType = signal<StoryTriggerType | null>(null);

  readonly presentationStories = computed(() => this.myStories().filter((s) => s.type === 'PRESENTATION'));
  readonly tipsStories = computed(() => this.myStories().filter((s) => s.type === 'TIPS'));

  readonly canAddPresentationStory = computed(
    () => this.presentationStories().length < MAX_STORIES_PER_TYPE.PRESENTATION,
  );
  readonly canAddTipsStory = computed(() => this.tipsStories().length < MAX_STORIES_PER_TYPE.TIPS);

  readonly viewingStories = signal<Story[]>([]);
  readonly viewingIndex = signal(0);
  readonly viewingStoryUrl = signal<string | null>(null);

  readonly viewingStory = computed<Story | null>(() => this.viewingStories()[this.viewingIndex()] ?? null);
  readonly hasPrevStory = computed(() => this.viewingIndex() > 0);
  readonly hasNextStory = computed(() => this.viewingIndex() < this.viewingStories().length - 1);

  loadStories(): void {
    this.storyApi.getMine().subscribe({ next: (stories) => this.myStories.set(stories) });
  }

  onStoryCircleClick(type: StoryTriggerType): void {
    const stories = type === 'PRESENTATION' ? this.presentationStories() : this.tipsStories();
    if (stories.length > 0) {
      this.openStoryViewer(stories, 0);
    } else {
      this.recordingStoryType.set(type);
    }
  }

  onAddStoryClick(type: StoryTriggerType): void {
    const canAdd = type === 'PRESENTATION' ? this.canAddPresentationStory() : this.canAddTipsStory();
    if (!canAdd) return;
    this.recordingStoryType.set(type);
  }

  closeRecorder(): void {
    this.recordingStoryType.set(null);
  }

  onStoryFileReady(file: File): void {
    const type = this.recordingStoryType();
    if (!type) return;
    this.recordingStoryType.set(null);
    this.uploadStoryFile(file, type);
  }

  openStoryViewer(stories: Story[], startIndex: number): void {
    this.viewingStories.set(stories);
    this.viewingIndex.set(startIndex);
    this.loadViewingUrl();
  }

  private loadViewingUrl(): void {
    this.viewingStoryUrl.set(null);
    const story = this.viewingStory();
    if (!story) return;
    this.uploadService.getSignedUrl(story.videoKey).subscribe({
      next: (url) => this.viewingStoryUrl.set(url),
    });
  }

  nextStory(): void {
    if (!this.hasNextStory()) return;
    this.viewingIndex.update((i) => i + 1);
    this.loadViewingUrl();
  }

  prevStory(): void {
    if (!this.hasPrevStory()) return;
    this.viewingIndex.update((i) => i - 1);
    this.loadViewingUrl();
  }

  closeStoryViewer(): void {
    this.viewingStories.set([]);
    this.viewingStoryUrl.set(null);
  }

  deleteViewingStory(): void {
    const story = this.viewingStory();
    if (!story) return;
    this.storyApi.delete(story.id).subscribe({
      next: () => {
        this.loadStories();
        const remaining = this.viewingStories().filter((s) => s.id !== story.id);
        if (remaining.length === 0) {
          this.closeStoryViewer();
          return;
        }
        this.viewingStories.set(remaining);
        this.viewingIndex.set(Math.min(this.viewingIndex(), remaining.length - 1));
        this.loadViewingUrl();
      },
    });
  }

  private uploadStoryFile(file: File, type: StoryTriggerType): void {
    this.uploadingStoryType.set(type);
    this.storyApi.upload(file, type).subscribe({
      next: () => {
        this.uploadingStoryType.set(null);
        this.loadStories();
      },
      error: (err) => {
        this.uploadingStoryType.set(null);
        this.flashMessage.set(buildStoryUploadErrorMessage(err));
      },
    });
  }

  readonly workCity = computed(() => {
    const professional = this.data()?.professionalProfile;
    // Un pré-inscrit n'a pas encore d'adresse de travail.
    if (!professional?.workAddress) return '';
    return `${professional.workAddress.additionalInfo ?? ''} ${professional.workAddress.streetNumber}
      ${professional.workAddress.streetName}, ${professional.workAddress.postalCode} ${professional.workAddress.city}`;
  });

  load(): void {
    this.dashboardData
      .loadOwn<ProfessionalDashboardData>()
      .then((data) => {
        this.data.set(data);
        this.loading.set(false);
        this.loadStories();
      })
      .catch(() => {
        this.error.set('dashboard.errors.load');
        this.loading.set(false);
      });
  }

  /** Relit les données après une écriture : sans invalider le cache, on resservirait l'ancienne version. */
  reload(): void {
    this.dashboardData.invalidate();
    this.load();
  }

  loadDemands(): void {
    this.demandsLoading.set(true);
    Promise.all([this.demandService.getMine(), this.demandService.getReceived()])
      .then(([mine, received]) => {
        this.myDemands.set(mine);
        this.receivedDemands.set(received);
      })
      .finally(() => this.demandsLoading.set(false));
  }

  onDemandUpdated(updated: DemandDetail): void {
    const merge = (list: DemandSummary[]) =>
      list.map((d) =>
        d.id === updated.id
          ? { ...d, description: updated.description, status: updated.status, photoKeys: updated.photoKeys }
          : d,
      );
    this.myDemands.update((list) => (list ? merge(list) : list));
    this.receivedDemands.update((list) => (list ? merge(list) : list));
  }

  loadAffiliationDashboard(): void {
    this.affiliationLoading.set(true);
    this.affiliationApi.getDashboard().subscribe({
      next: (data) => {
        this.affiliationData.set(data);
        this.affiliationLoading.set(false);
      },
      error: () => this.affiliationLoading.set(false),
    });
  }

  generateAffiliateCode(): void {
    this.affiliationApi.generateCode().subscribe({
      next: () => this.loadAffiliationDashboard(),
    });
  }
}
