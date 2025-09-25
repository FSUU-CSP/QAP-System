import { Component } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { SecurityService } from '@core/security/security.service';
import { BaseComponent } from 'src/app/base.component';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.component.html',
  styleUrls: ['./forgot-password.component.scss']
})
export class ForgotPasswordComponent extends BaseComponent {
  form: UntypedFormGroup;
  isSubmitting = false;
  constructor(private fb: UntypedFormBuilder, private securityService: SecurityService, private toastr: ToastrService) {
    super();
    this.form = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.isSubmitting = true;
    this.sub$.sink = this.securityService.forgotPassword(this.form.value.email).subscribe(
      () => {
        this.isSubmitting = false;
        this.toastr.success('Password reset link sent to your email');
      },
      () => {
        this.isSubmitting = false;
        this.toastr.error('Failed to send reset email');
      }
    );
  }
}


