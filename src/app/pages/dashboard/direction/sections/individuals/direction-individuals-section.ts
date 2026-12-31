import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { DirectionApiService } from '../../../../../core/services/direction-api.service';
import { DirectionIndividualListItem } from '../../../../../shared/interfaces/direction';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { ListPagination } from '../../shared/list-pagination/list-pagination';
import { FILL_HEIGHT_HOST_STYLE } from '../../shared/fill-height.style';
import { LIST_DETAIL_PANES_STYLE } from '../../shared/list-detail-panes.style';

const PAGE_SIZE = 20;

@Component({
  selector: 'direction-individuals-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslocoModule, LocalizedDatePipe, ListPagination],
  templateUrl: './direction-individuals-section.html',
  styles: [FILL_HEIGHT_HOST_STYLE, LIST_DETAIL_PANES_STYLE],
})
export class DirectionIndividualsSection implements OnInit {
  private readonly directionApi = inject(DirectionApiService);

  readonly items = signal<DirectionIndividualListItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly selectedDetails = signal<any>(null);
  readonly mobileShowDetail = signal(false);
  readonly pageSize = PAGE_SIZE;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.directionApi.listIndividuals({ page: this.page(), pageSize: this.pageSize, search: this.search() || undefined }).subscribe({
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
