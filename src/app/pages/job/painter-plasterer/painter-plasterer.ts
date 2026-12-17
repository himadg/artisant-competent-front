import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { Subscription, combineLatest } from 'rxjs';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { TRADES_MAP } from '../../../data/trades';
import { SeoService } from '../../../core/services/seo.service';
import type { City } from '../../../data/cities';
import { resolveTradeCity, tradeMetaParams } from '../../../core/utils/trade-city';
import type { NearbyTradeCity } from '../../../shared/interfaces/trade-city-state';
import { JobCitiesSection } from '../../../shared/components/job-cities-section/job-cities-section';
import { Accordion } from '../../../shared/components/accordion/accordion';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoModule, JobCitiesSection, RouterModule, Accordion],
  templateUrl: './painter-plasterer.html',
  styleUrl: './painter-plasterer.scss',
})
export class PainterPlastererPage implements OnInit, OnDestroy {
  private readonly meta = inject(Meta);
  private readonly titleService = inject(Title);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);

  private contentSub?: Subscription;
  private querySub?: Subscription;

  readonly trade = TRADES_MAP.get('painter-plasterer')!;
  tradeContent: any = null;

  city: City | null = null;
  nearbyCities: NearbyTradeCity[] = [];

  ngOnInit(): void {
    this.querySub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([params, query]) => {
      const state = resolveTradeCity(this.trade.slug, params, query);
      if (state.redirect) {
        this.router.navigate(state.redirect, { replaceUrl: true });
        return;
      }
      this.city = state.city;
      this.nearbyCities = state.nearbyCities;

      this.updateMetaTags();
      this.cdr.markForCheck();
    });

    this.contentSub = this.transloco.selectTranslateObject(`jobs.list.${this.trade.i18nKey}`).subscribe(content => {
      this.tradeContent = content;
      this.updateMetaTags();
      this.cdr.markForCheck();
    });
  }

  private updateMetaTags(): void {
    if (!this.tradeContent) return;

    const params = tradeMetaParams(this.transloco, this.city);

    this.titleService.setTitle(
      this.city
        ? this.transloco.translate<string>(`jobs.list.${this.trade.i18nKey}.metaTitle`, params)
        : this.tradeContent.pageTitle,
    );
    this.meta.updateTag({
      name: 'description',
      content: this.transloco.translate<string>(`jobs.list.${this.trade.i18nKey}.metaDescription`, params),
    });
    this.meta.updateTag({
      name: 'keywords',
      content: this.transloco.translate<string>(`jobs.list.${this.trade.i18nKey}.metaKeywords`, params),
    });

    this.meta.updateTag({ name: 'robots', content: 'index, follow' });
    this.seo.setTradeJsonLd(this.trade.slug, this.tradeContent, this.city);
  }

  ngOnDestroy(): void {
    this.contentSub?.unsubscribe();
    this.querySub?.unsubscribe();
    this.seo.removeTradeJsonLd();
  }

  getTradeUrl(tradeSlug: string, citySlug: string): string {
    return `/job/${tradeSlug}/${citySlug}`;
  }
}
