import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { SecurityService } from '@core/security/security.service';
import { BaseComponent } from 'src/app/base.component';

@Component({
  selector: 'app-reset-password',
  templateUrl: './reset-password.component.html',
  styleUrls: ['./reset-password.component.scss']
})
export class ResetPasswordComponent extends BaseComponent implements OnInit, OnDestroy {
  form: UntypedFormGroup;
  isSubmitting = false;
  token = '';
  email = '';
  channel: BroadcastChannel | null = null;
  broadcasted = false;

  constructor(private route: ActivatedRoute, private fb: UntypedFormBuilder, private securityService: SecurityService, private toastr: ToastrService) {
    super();
    this.form = this.fb.group({
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: this.matchPasswords });
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe(p => {
      this.token = p['token'] || '';
      this.email = p['email'] || '';
      this.broadcastToken();
    });
  }

  override ngOnDestroy(): void {
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }

  private broadcastToken() {
    try {
      this.channel = new BroadcastChannel('password-reset');
      this.channel.postMessage({ type: 'reset-token', token: this.token, email: this.email });
      this.broadcasted = true;
    } catch {
      // Fallback to localStorage event
      try {
        localStorage.setItem('password-reset', JSON.stringify({ token: this.token, email: this.email, ts: Date.now() }));
        // keep key to allow other tab to read via storage event
      } catch { }
    }
  }

  matchPasswords(group: UntypedFormGroup) {
    const p = group.get('password')?.value;
    const c = group.get('confirmPassword')?.value;
    return p === c ? null : { mismatch: true };
  }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.isSubmitting = true;
    this.sub$.sink = this.securityService.resetPassword({ email: this.email, token: this.token, password: this.form.value.password, password_confirmation: this.form.value.confirmPassword })
      .subscribe(() => {
        this.isSubmitting = false;
        this.toastr.success('Password has been reset');
      }, () => {
        this.isSubmitting = false;
        this.toastr.error('Failed to reset password');
      });
  }
}


