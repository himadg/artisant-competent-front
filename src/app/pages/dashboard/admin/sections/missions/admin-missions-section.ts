import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AdminApiService } from '../../../../../core/services/admin-api.service';
import { AdminMissionDetails, AdminMissionListItem } from '../../../../../shared/interfaces/admin-mission';
import { MissionStatus } from '../../../../../shared/interfaces/mission';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { SignatureEvidencePanel } from './signature-evidence-panel/signature-evidence-panel';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

const ADMIN_MISSION_TABS = ['infos', 'documents', 'entryState', 'followUp', 'completionReports'] as const;
type AdminMissionTab = (typeof ADMIN_MISSION_TABS)[number];

@Component({
  selector: 'admin-missions-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, LocalizedDatePipe, DocModal, ListPagination, SignatureEvidencePanel],
  templateUrl: './admin-missions-section.html',
  styleUrl: './admin-missions-section.scss',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class AdminMissionsSection implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly adminApi = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly items = signal<AdminMissionListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly status = signal<MissionStatus | ''>('');
  readonly loading = signal(true);
  readonly pageSize = PAGE_SIZE;

  readonly selectedId = signal<string | null>(null);
  readonly mission = signal<AdminMissionDetails | null>(null);
  readonly loadingDetail = signal(false);
  readonly activeTab = signal<AdminMissionTab>('infos');
  readonly modalDocument = signal<PreviewDocument | null>(null);
  readonly mobileShowDetail = signal(false);

  ngOnInit() {
    this.load();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      // L'URL fait foi pour l'onglet (`infos` par défaut) ; seul un changement d'id recharge le détail.
      const tab = params.get('tab') as AdminMissionTab | null;
      this.activeTab.set(tab && ADMIN_MISSION_TABS.includes(tab) ? tab : 'infos');
      const id = params.get('id');
      if (id && id !== this.selectedId()) this.loadDetail(id);
    });
  }

  load() {
    this.loading.set(true);
    this.adminApi
      .listMissions({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined, status: this.status() || undefined })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  onSearchChange(value: string) {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  onStatusChange(value: string) {
    this.status.set(value as MissionStatus | '');
    this.page.set(1);
    this.load();
  }

  onPageChange(page: number) {
    this.page.set(page);
    this.load();
  }

  // Le client d'une demande (son auteur) peut être un particulier ou un professionnel (un pro
  // peut aussi passer commande) — jamais supposer individualProfile seul.
  clientName(demand: { individualProfile: { user: { firstName: string; lastName: string } } | null; professionalProfile: { companyName: string } | null }): string {
    if (demand.individualProfile) return `${demand.individualProfile.user.firstName} ${demand.individualProfile.user.lastName}`;
    return demand.professionalProfile?.companyName ?? '';
  }

  selectMission(id: string) {
    // Recliquer la mission déjà sélectionnée navigue vers une URL identique : le router l'ignore
    // (onSameUrlNavigation par défaut), donc rien ne redéclenche l'affichage du panneau mobile.
    if (this.selectedId() === id) {
      this.mobileShowDetail.set(true);
      return;
    }
    // La navigation (donc loadDetail, déclenché par queryParamMap) est asynchrone : sans ça, le
    // cadre vide/placeholder reste affiché un instant avant que le chargement ne s'affiche.
    this.loadingDetail.set(true);
    this.mobileShowDetail.set(true);
    this.router.navigate(['/dashboard/missions'], { queryParams: { id } });
  }

  private loadDetail(id: string) {
    this.selectedId.set(id);
    this.loadingDetail.set(true);
    this.mobileShowDetail.set(true);
    this.adminApi.getMissionDetails(id).subscribe({
      next: (mission) => {
        this.mission.set(mission);
        this.loadingDetail.set(false);
      },
      error: () => this.loadingDetail.set(false),
    });
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }

  selectTab(tab: AdminMissionTab) {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  goToLitige(reportId: string) {
    this.router.navigate(['/dashboard/conflicts'], { queryParams: { reportId } });
  }
}
