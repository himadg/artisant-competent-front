import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  HostListener,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'direction-dashboard-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, TranslocoModule],
  templateUrl: './direction-dashboard-shell.html',
  styleUrl: './direction-dashboard-shell.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class DirectionDashboardShell {
  readonly authService = inject(AuthService);

  // Même pattern que GoodPracticesTabs : flèches ‹ › explicites plutôt que de compter sur la
  // barre de scroll native (peu fiable comme indice visuel selon OS/navigateur).
  private readonly tabsRow = viewChild<ElementRef<HTMLDivElement>>('tabsRow');
  readonly canScrollTabsLeft = signal(false);
  readonly canScrollTabsRight = signal(false);

  private resizeTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.updateTabsScrollState());
  }

  // Coupe les transitions CSS des panneaux liste/détail pendant un redimensionnement actif —
  // sinon le passage en position fixe au franchissement du breakpoint mobile se joue comme une
  // animation de fermeture (cf. styles.css `body.resize-no-transition`).
  @HostListener('window:resize')
  onWindowResize() {
    document.body.classList.add('resize-no-transition');
    clearTimeout(this.resizeTimeout);
    this.resizeTimeout = setTimeout(() => document.body.classList.remove('resize-no-transition'), 150);
  }

  @HostListener('window:resize')
  onWindowResizeForTabs() {
    this.updateTabsScrollState();
  }

  onTabsScroll(): void {
    this.updateTabsScrollState();
  }

  scrollTabsBy(direction: 1 | -1): void {
    const el = this.tabsRow()?.nativeElement;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' });
  }

  private updateTabsScrollState(): void {
    const el = this.tabsRow()?.nativeElement;
    if (!el) return;
    this.canScrollTabsLeft.set(el.scrollLeft > 1);
    this.canScrollTabsRight.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }
}
