import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { FlashMessageService } from '../../../../../../core/services/flash-message.service';
import { SignatureService } from '../../../../../../core/services/signature.service';
import { SignatureEvidence, SignatureKind } from '../../../../../../shared/interfaces/signature';
import { LocalizedDatePipe } from '../../../../../../shared/pipes/localized-date.pipe';

/** Dossier de preuve d'un document signé en interne : versions, signatures, téléchargement du PDF. */
@Component({
  selector: 'signature-evidence-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule, LocalizedDatePipe],
  templateUrl: './signature-evidence-panel.html',
})
export class SignatureEvidencePanel {
  readonly kind = input.required<SignatureKind>();
  readonly targetId = input.required<string>();
  readonly label = input.required<string>();

  private readonly signatures = inject(SignatureService);
  private readonly flash = inject(FlashMessageService);

  readonly evidence = signal<SignatureEvidence | null>(null);
  readonly loading = signal(false);

  load(): void {
    this.run(async () => this.evidence.set(await this.signatures.evidence(this.kind(), this.targetId())));
  }

  download(): void {
    this.run(async () => {
      const url = URL.createObjectURL(await this.signatures.evidencePdf(this.kind(), this.targetId()));
      const link = document.createElement('a');
      link.href = url;
      link.download = `preuve-${this.kind()}-${this.targetId()}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  private run(action: () => Promise<void>): void {
    if (this.loading()) return;
    this.loading.set(true);
    action()
      .catch(() => this.flash.set({ type: 'error', key: 'errors.unknown' }))
      .finally(() => this.loading.set(false));
  }
}
