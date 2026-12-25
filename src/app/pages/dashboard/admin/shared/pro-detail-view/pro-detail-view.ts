import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { DiplomaLabel } from '../../../../../shared/components/diploma-label/diploma-label';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';

// Forme renvoyée par AdminApiService.getUserDetails — réutilisée telle quelle pour pending-pros
// et pros (même endpoint), jamais retypée en détail (shape riche, propre à l'admin).
@Component({
  selector: 'admin-pro-detail-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, LocalizedDatePipe, DiplomaLabel],
  templateUrl: './pro-detail-view.html',
  styleUrl: './pro-detail-view.scss',
})
export class ProDetailView {
  /** La pièce d'identité n'est plus demandée aux prestataires : on ne l'affiche plus. */
  readonly showIdentityDocuments: boolean = false;

  user = input.required<any>();
  openDocument = output<PreviewDocument>();
}
