import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { LocalizedDatePipe } from '../../../../../shared/pipes/localized-date.pipe';
import { PreviewDocument } from '../../../../../shared/interfaces/preview-document';

// Forme renvoyée par DirectionApiService.getUserDetails — réutilisée telle quelle pour pending-pros
// et pros (même endpoint), jamais retypée en détail shape riche.
@Component({
  selector: 'direction-pro-detail-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslocoModule, LocalizedDatePipe],
  templateUrl: './pro-detail-view.html',
})
export class ProDetailView {
  /** La pièce d'identité n'est plus demandée aux prestataires : on ne l'affiche plus. */
  readonly showIdentityDocuments: boolean = false;

  user = input.required<any>();
  openDocument = output<PreviewDocument>();
}
