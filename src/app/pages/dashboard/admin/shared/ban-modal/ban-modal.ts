import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { BanDuration, BanUserPayload } from '../../../../../shared/interfaces/ban';

const BAN_REASON_MAX_LENGTH = 1000;

@Component({
  selector: 'ban-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslocoModule],
  templateUrl: './ban-modal.html',
  styleUrl: './ban-modal.scss',
})
export class BanModal {
  readonly displayName = input.required<string>();
  readonly submitting = input(false);

  readonly cancelled = output<void>();
  readonly confirmed = output<BanUserPayload>();

  private readonly fb = inject(FormBuilder);

  readonly reasonMaxLength = BAN_REASON_MAX_LENGTH;

  readonly form = this.fb.nonNullable.group({
    duration: this.fb.nonNullable.control<BanDuration | ''>('', Validators.required),
    reason: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(BAN_REASON_MAX_LENGTH)]),
  });

  readonly reasonValue = toSignal(this.form.controls.reason.valueChanges, { initialValue: '' });
  readonly formStatus = toSignal(this.form.statusChanges, { initialValue: this.form.status });

  close() {
    if (!this.submitting()) this.cancelled.emit();
  }

  submit() {
    if (this.form.invalid || this.submitting()) return;
    const { duration, reason } = this.form.getRawValue();
    this.confirmed.emit({ duration: duration as BanDuration, reason: reason.trim() });
  }
}
