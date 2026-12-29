import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { Subject, debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs';
import { GeocodingService } from '../../../core/services/geocoding.service';
import { NAME_REGEXP, POSTAL_CODE_REGEXP, STREET_NUMBER_REGEXP } from '../../../core/utils/regexp';
import { AddressSuggestion } from '../../interfaces/address-suggestion';

/** Contrôles d'une adresse postale, avec les validateurs communs (utilisés par l'onglet perso et l'onglet entreprise). */
export const addressGroupControls = () => ({
  streetNumber: ['', [Validators.required, Validators.pattern(STREET_NUMBER_REGEXP)]],
  streetName: ['', [Validators.required, Validators.maxLength(150)]],
  additionalInfo: [''],
  postalCode: ['', [Validators.required, Validators.pattern(POSTAL_CODE_REGEXP)]],
  city: ['', [Validators.required, Validators.pattern(NAME_REGEXP)]],
});

/**
 * Champs d'adresse avec autocomplétion (API d'adresses via GeocodingService) : en saisissant le nom de voie,
 * la sélection d'une suggestion remplit voie, code postal et ville. Un code postal à 5 chiffres complète la ville.
 */
@Component({
  selector: 'address-fields',
  standalone: true,
  // Détection par défaut : les bordures rouges dépendent de l'état du FormGroup du parent (touched après un envoi refusé).
  imports: [ReactiveFormsModule, TranslocoModule],
  templateUrl: './address-fields.html',
  styleUrl: './address-fields.scss',
})
export class AddressFields {
  private readonly geocoding = inject(GeocodingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly group = input.required<FormGroup>();
  readonly legend = input.required<string>();
  /** Préfixe des id/name des champs, pour distinguer plusieurs adresses sur la même page. */
  readonly prefix = input('addr');

  readonly suggestions = signal<AddressSuggestion[]>([]);
  readonly open = signal(false);
  private readonly search$ = new Subject<string>();

  constructor() {
    this.search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        filter((q) => q.length >= 3),
        switchMap((q) => this.geocoding.search(q)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((s) => this.suggestions.set(s));
  }

  invalid(name: string): boolean {
    const c = this.group().get(name);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  onStreetInput(event: Event): void {
    const q = (event.target as HTMLInputElement).value;
    if (q.length < 3) {
      this.suggestions.set([]);
      return;
    }
    this.search$.next(q);
  }

  select(s: AddressSuggestion): void {
    this.suggestions.set([]);
    this.open.set(false);
    const g = this.group();
    const current = (g.get('streetNumber')?.value ?? '') as string;
    if (s.streetNumber && !/^\d/.test(current)) g.get('streetNumber')?.setValue(s.streetNumber);
    g.patchValue({ streetName: s.streetName, postalCode: s.postalCode, city: s.city });
    g.markAllAsTouched();
  }

  closeSuggestions(): void {
    setTimeout(() => this.open.set(false), 150);
  }

  onPostalCodeInput(event: Event): void {
    const code = (event.target as HTMLInputElement).value;
    if (code.length !== 5) return;
    this.geocoding
      .lookupCity(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((city) => {
        if (city) this.group().get('city')?.setValue(city);
      });
  }
}
