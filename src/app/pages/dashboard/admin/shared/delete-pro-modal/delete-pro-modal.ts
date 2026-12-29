import { ChangeDetectionStrategy, Component, OnInit, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { DeleteProfessionalPayload } from '../../../../../shared/interfaces/ban';

const DELETION_REASON_MAX_LENGTH = 1000;

@Component({
  selector: 'delete-pro-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoModule],
  templateUrl: './delete-pro-modal.html',
  styleUrl: './delete-pro-modal.scss',
})
export class DeleteProModal implements OnInit {
  readonly companyName = input.required<string>();
  readonly submitting = input(false);

  readonly cancelled = output<void>();
  readonly confirmed = output<DeleteProfessionalPayload>();

  private readonly fb = inject(FormBuilder);

  readonly reasonMaxLength = DELETION_REASON_MAX_LENGTH;

  readonly form = this.fb.nonNullable.group({
    reason: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(DELETION_REASON_MAX_LENGTH)]),
    confirmation: this.fb.nonNullable.control('', Validators.required),
  });

  readonly reasonValue = toSignal(this.form.controls.reason.valueChanges, { initialValue: '' });
  readonly formStatus = toSignal(this.form.statusChanges, { initialValue: this.form.status });

  ngOnInit() {
    const matchesCompanyName = (control: AbstractControl): ValidationErrors | null => {
      const expected = this.companyName().trim().toLowerCase();
      const actual = (control.value ?? '').trim().toLowerCase();
      return actual === expected ? null : { mismatch: true };
    };
    this.form.controls.confirmation.addValidators(matchesCompanyName);
    this.form.controls.confirmation.updateValueAndValidity();
  }

  close() {
    if (!this.submitting()) this.cancelled.emit();
  }

  submit() {
    if (this.form.invalid || this.submitting()) return;
    const { reason, confirmation } = this.form.getRawValue();
    this.confirmed.emit({ reason: reason.trim(), confirmation: confirmation.trim() });
  }
}
