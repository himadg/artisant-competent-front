import { Component, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AnnouncementBanner } from './core/layout/announcement-banner/announcement-banner';
import { PrelaunchBanner } from './core/layout/prelaunch-banner/prelaunch-banner';
import { Header } from './core/layout/header/header';
import { Footer } from './core/layout/footer/footer';
import { Toast } from './shared/components/toast/toast';
import { filter, map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';

/** Routes sans header ni footer (`data.showHeader/showFooter: false` dans app.routes.ts). */
const LAYOUTLESS_PATHS = /^\/(dashboard|print)(\/|$)/;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, TranslocoModule, AnnouncementBanner, PrelaunchBanner, Header, Footer, Toast],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);

  private readonly routeData = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => {
        let route = this.activatedRoute;
        while (route.firstChild) route = route.firstChild;
        return route.snapshot.data;
      }),
    ),
  );

  /** Avant la 1re navigation, les données de route sont inconnues : on se base sur l'URL demandée pour ne pas
   * afficher brièvement le header/footer publics sur les pages qui les masquent (rendues côté client uniquement). */
  private readonly startsWithoutLayout = LAYOUTLESS_PATHS.test(inject(DOCUMENT).location?.pathname ?? '');

  readonly showHeader = computed(() => this.layoutFlag('showHeader'));
  readonly showFooter = computed(() => this.layoutFlag('showFooter'));

  private layoutFlag(key: 'showHeader' | 'showFooter'): boolean {
    const data = this.routeData();
    // L'URL ne sert qu'avant la 1re navigation ; ensuite, seule la route compte (affiché par défaut).
    return data ? (data[key] ?? true) : !this.startsWithoutLayout;
  }
}
