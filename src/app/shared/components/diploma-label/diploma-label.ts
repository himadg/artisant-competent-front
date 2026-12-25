import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { DiplomaLabelSource } from '../../interfaces/professional-profile';

/** Nom affiché d'un document : libellé traduit pour une assurance, nom saisi sinon. */
@Component({
  selector: 'diploma-label',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule],
  templateUrl: './diploma-label.html',
  styleUrl: './diploma-label.scss',
})
export class DiplomaLabel {
  readonly diploma = input.required<DiplomaLabelSource>();
}
