import { Component, OnDestroy, OnInit } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-forgot-password-dialog',
  templateUrl: './forgot-password-dialog.component.html'
})
export class ForgotPasswordDialogComponent implements OnInit, OnDestroy {
  form: UntypedFormGroup;
  resetForm: UntypedFormGroup;
  isSubmitting = false;
  stage: 'request' | 'waiting' | 'reset' | 'done' = 'request';
  private channel: BroadcastChannel | null = null;
  private pendingEmail = '';
  private token = '';
  showNewPassword = false;
  showConfirmPassword = false;

  constructor(
    private fb: UntypedFormBuilder,
    private dialogRef: MatDialogRef<ForgotPasswordDialogComponent>,
    private securityService: SecurityService,
    private toastr: ToastrService
  ) {
    this.form = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
    this.resetForm = this.fb.group({
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: this.passwordsMatch });
  }

  ngOnInit(): void {
    this.initChannel();
    this.tryPickupTokenFromStorage();
    // Listen for storage events as a secondary channel (works across tabs)
    try {
      window.addEventListener('storage', this.onStorageEvent);
    } catch {}
  }

  ngOnDestroy(): void {
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    try {
      window.removeEventListener('storage', this.onStorageEvent);
    } catch {}
  }

  private initChannel() {
    try {
      this.channel = new BroadcastChannel('password-reset');
      this.channel.onmessage = (ev: MessageEvent) => {
        const data: any = ev.data || {};
        if (data.type === 'reset-token' && data.email && data.token) {
          // Only proceed if matching email or if no pending email recorded
          if (!this.pendingEmail || this.pendingEmail.toLowerCase() === String(data.email).toLowerCase()) {
            this.token = data.token;
            this.pendingEmail = data.email;
            this.isSubmitting = false;
            this.stage = 'reset';
          }
        }
      };
    } catch { /* ignore if not supported */ }
  }

  private onStorageEvent = (ev: StorageEvent) => {
    if (ev.key === 'password-reset' && ev.newValue) {
      this.consumeStoredToken(ev.newValue);
    }
  };

  private tryPickupTokenFromStorage(): void {
    try {
      const raw = localStorage.getItem('password-reset');
      if (raw) this.consumeStoredToken(raw);
    } catch {}
  }

  private consumeStoredToken(raw: string): void {
    try {
      const data = JSON.parse(raw || '{}');
      if (data?.token && data?.email) {
        // Only proceed if matching email or if no pending email recorded
        if (!this.pendingEmail || this.pendingEmail.toLowerCase() === String(data.email).toLowerCase()) {
          this.token = data.token;
          this.pendingEmail = data.email;
          this.isSubmitting = false;
          this.stage = 'reset';
          // One-time consume
          localStorage.removeItem('password-reset');
        }
      }
    } catch {}
  }

  private passwordsMatch(group: UntypedFormGroup) {
    const p = group.get('password')?.value;
    const c = group.get('confirmPassword')?.value;
    return p === c ? null : { mismatch: true };
  }

  close() { this.dialogRef.close(); }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.isSubmitting = true;
    this.pendingEmail = this.form.value.email;
    this.stage = 'waiting';
    this.securityService.forgotPassword(this.pendingEmail).subscribe(() => {
      // keep modal open, waiting for link click which triggers BroadcastChannel
      this.toastr.success('Check your email for the reset link');
    }, (err) => {
      this.isSubmitting = false;
      this.stage = 'request';
      const serverMsg = err?.error?.message;
      if (serverMsg && serverMsg.toLowerCase().includes('email')) {
        this.toastr.error(serverMsg);
      } else {
        this.toastr.error('Failed to send reset link');
      }
    });
  }

  submitNewPassword() {
    if (this.resetForm.invalid) { this.resetForm.markAllAsTouched(); return; }
    this.isSubmitting = true;
    const payload = {
      email: this.pendingEmail,
      token: this.token,
      password: this.resetForm.value.password,
      password_confirmation: this.resetForm.value.confirmPassword
    };
    this.securityService.resetPassword(payload).subscribe(() => {
      this.isSubmitting = false;
      this.stage = 'done';
      this.toastr.success('Password has been reset');
      this.dialogRef.close(true);
    }, () => {
      this.isSubmitting = false;
      this.toastr.error('Failed to reset password');
    });
  }

  toggleShowNewPassword(): void {
    this.showNewPassword = !this.showNewPassword;
  }

  toggleShowConfirmPassword(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }
}


