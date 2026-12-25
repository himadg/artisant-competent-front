import { Component, ChangeDetectionStrategy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CompletionReportService } from '../../../core/services/completion-report.service';
import { CompletionReportPreviewData } from '../../../shared/interfaces/mission-completion-report';
import { CompletionReportPreview } from '../../../shared/components/completion-report-preview/completion-report-preview';

/**
 * Page dédiée, chargée uniquement par le navigateur headless (Playwright) lors de la génération PDF
 * du PV — jamais par un utilisateur. Même principe que QuotePrintPage : authentification par jeton
 * d'impression, rendu CSR. `?phase=levee` distingue le rendu du cycle de levée de réserves.
 */
@Component({
  selector: 'completion-report-print-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CompletionReportPreview],
  templateUrl: './completion-report-print.html',
  styleUrl: './completion-report-print.scss',
})
export class CompletionReportPrintPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CompletionReportService);

  readonly data = signal<CompletionReportPreviewData | null>(null);
  readonly phase = signal<'initial' | 'levee'>('initial');

  ngOnInit(): void {
    document.documentElement.style.backgroundColor = '#fff';
    document.body.style.backgroundColor = '#fff';

    const reportId = this.route.snapshot.paramMap.get('reportId');
    if (!reportId) return;

    this.phase.set(this.route.snapshot.queryParamMap.get('phase') === 'levee' ? 'levee' : 'initial');
    this.service.getPrintData(reportId).then((data) => this.data.set(data));
  }
}
