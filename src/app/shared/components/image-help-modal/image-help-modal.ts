import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';

/** Fenêtre d'aide en images (mode d'emploi) : pagination affichée seulement s'il y a plusieurs images. */
@Component({
  selector: 'image-help-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule],
  templateUrl: './image-help-modal.html',
  styleUrl: './image-help-modal.scss',
})
export class ImageHelpModal {
  readonly images = input.required<readonly string[]>();
  /** Clé i18n du texte alternatif des images. */
  readonly altKey = input.required<string>();
  readonly closed = output<void>();

  readonly index = signal(0);
  readonly current = computed(() => this.images()[this.index()]);

  previous(): void {
    this.index.update((i) => Math.max(0, i - 1));
  }

  next(): void {
    this.index.update((i) => Math.min(this.images().length - 1, i + 1));
  }

  // Fermeture au clic sur le fond uniquement, pas sur l'image ou les boutons.
  onOverlayClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
