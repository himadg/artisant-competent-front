import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionDemandDetails, DirectionDemandListItem, DirectionDemandStatus } from '../../../../../shared/interfaces/direction';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'direction-demands-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, LocalizedDatePipe, DocModal, ListPagination],
  templateUrl: './direction-demands-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionDemandsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);
  private readonly router = inject(Router);

  readonly items = signal<DirectionDemandListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly status = signal<DirectionDemandStatus | ''>('');
  readonly loading = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly selectedDetails = signal<DirectionDemandDetails | null>(null);
  readonly modalDocument = signal<PreviewDocument | null>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.directionApi
      .listDemands({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined, status: this.status() || undefined })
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
    this.status.set(value as DirectionDemandStatus | '');
    this.page.set(1);
    this.load();
  }

  onPageChange(page: number) {
    this.page.set(page);
    this.load();
  }

  viewDetails(id: string) {
    this.selectedId.set(id);
    this.directionApi.getDemandDetails(id).subscribe({ next: (demand) => this.selectedDetails.set(demand) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }

  goToMission(missionId: string) {
    this.router.navigate(['/dashboard/missions'], { queryParams: { id: missionId } });
  }
}
