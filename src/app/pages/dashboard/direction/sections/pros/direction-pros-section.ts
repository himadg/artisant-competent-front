import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionProfessionalListItem, DirectionProfessionalListStatus } from '../../../../../shared/interfaces/direction';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';
import { DocModal } from '../../../../../shared/components/doc-modal/doc-modal';
import { ProDetailView } from '../../shared/pro-detail-view/pro-detail-view';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'direction-pros-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, DocModal, ProDetailView, ListPagination, LocalizedDatePipe],
  templateUrl: './direction-pros-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionProsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);

  /** Onglet de la page Pros servi par cette section (`data.status` de la route). */
  readonly status: DirectionProfessionalListStatus = inject(ActivatedRoute).snapshot.data['status'] ?? 'ACTIVE';

  readonly items = signal<DirectionProfessionalListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly selectedDetails = signal<any>(null);
  readonly modalDocument = signal<PreviewDocument | null>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.directionApi.listProfessionals({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined, status: this.status }).subscribe({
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

  onPageChange(page: number) {
    this.page.set(page);
    this.load();
  }

  viewDetails(id: string) {
    this.selectedId.set(id);
    this.directionApi.getUserDetails(id).subscribe({ next: (user) => this.selectedDetails.set(user) });
    this.mobileShowDetail.set(true);
  }

  closeMobileDetail() {
    this.mobileShowDetail.set(false);
  }
}
