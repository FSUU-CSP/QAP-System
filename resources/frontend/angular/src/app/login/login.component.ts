import { Component, OnInit } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
  AbstractControl,
  ValidationErrors,
} from '@angular/forms';
import { BaseComponent } from '../base.component';
import { Router } from '@angular/router';
import { UserAuth } from '@core/domain-classes/user-auth';
import { SecurityService } from '@core/security/security.service';
import { ToastrService } from 'ngx-toastr';
import { CommonError } from '@core/error-handler/common-error';
import { UserService } from '../user/user.service';
import { MatDialog } from '@angular/material/dialog';
import { TermsModalComponent } from './terms-modal/terms-modal.component';
import { Department } from '@core/domain-classes/department';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent extends BaseComponent implements OnInit {
  loginFormGroup: UntypedFormGroup;
  registerFormGroup: UntypedFormGroup;
  isLoading = false;
  isRegisterMode = false;
  showPassword = false;
  lat: number;
  lng: number;
  logoImage = '';
  bannerImage = '';
  departments: Department[] = [];

  constructor(
    private fb: UntypedFormBuilder,
    private router: Router,
    private securityService: SecurityService,
    private toastr: ToastrService,
    private userService: UserService,
    private dialog: MatDialog
  ) {
    super();
    this.companyProfileSubscription();
  }

  ngOnInit(): void {
    this.createFormGroup();
    this.createRegisterFormGroup();
    this.loadDepartments();
    navigator.geolocation.getCurrentPosition((position) => {
      this.lat = position.coords.latitude;
      this.lng = position.coords.longitude;
    });
  }

  loadDepartments(): void {
    console.log('Loading departments...');
    console.log('Calling getPublicDepartments API...');
    this.sub$.sink = this.userService.getPublicDepartments().subscribe(
      (result: Department[] | CommonError) => {
        console.log('Departments API response:', result);
        console.log('Response type:', typeof result);
        console.log('Is array?', Array.isArray(result));
        if (Array.isArray(result)) {
          this.departments = result.filter(dept => dept.isActive);
          console.log('Filtered active departments:', this.departments);
          console.log('Departments array length:', this.departments.length);
        } else {
          console.log('API returned error instead of departments:', result);
        }
      },
      (err: CommonError) => {
        console.error('Error loading departments:', err);
        console.error('Error details:', err);
      }
    );
  }

  companyProfileSubscription() {
    this.securityService.companyProfile.subscribe((profile) => {
      if (profile) {
        this.logoImage = profile.logoUrl;
        this.bannerImage = profile.bannerUrl;
      }
    });
  }

  onLoginSubmit() {
    if (this.loginFormGroup.valid) {
      this.isLoading = true;
      const userObject = {
        email: this.loginFormGroup.get('userName').value,
        password: this.loginFormGroup.get('password').value,
      };
      this.sub$.sink = this.securityService.login(userObject).subscribe(
        (c: UserAuth) => {
          this.isLoading = false;
          this.toastr.success('User login successfully.');
          if (this.securityService.hasClaim('dashboard_view_dashboard')) {
            this.router.navigate(['/dashboard']);
          } else {
            this.router.navigate(['/']);
          }
        },
        (err: CommonError) => {
          this.isLoading = false;
          this.toastr.error(err.error['message']);
        }
      );
    }
    else {
      this.loginFormGroup.markAllAsTouched();
    }
  }

  createFormGroup(): void {
    this.loginFormGroup = this.fb.group({
      userName: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
      rememberMe: [false],
    });
  }

  createRegisterFormGroup(): void {
    this.registerFormGroup = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
      phoneNumber: [''],
      departmentId: ['', [Validators.required]],
      agreeToTerms: [false, [Validators.requiredTrue]],
    }, { validators: this.passwordMatchValidator });
  }

  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password');
    const confirmPassword = control.get('confirmPassword');
    
    if (password && confirmPassword && password.value !== confirmPassword.value) {
      return { passwordMismatch: true };
    }
    return null;
  }

  toggleMode(): void {
    this.isRegisterMode = !this.isRegisterMode;
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  openTermsModal(): void {
    const dialogRef = this.dialog.open(TermsModalComponent, {
      width: '600px',
      maxWidth: '90vw',
      maxHeight: '80vh',
      disableClose: true,
      data: {}
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result === true) {
        this.registerFormGroup.patchValue({ agreeToTerms: true });
      }
    });
  }

  onRegisterSubmit(): void {
    if (this.registerFormGroup.valid) {
      this.isLoading = true;
      const userData = {
        firstName: this.registerFormGroup.get('firstName').value,
        lastName: this.registerFormGroup.get('lastName').value,
        email: this.registerFormGroup.get('email').value,
        password: this.registerFormGroup.get('password').value,
        password_confirmation: this.registerFormGroup.get('confirmPassword').value,
        phoneNumber: this.registerFormGroup.get('phoneNumber').value,
        departmentId: this.registerFormGroup.get('departmentId').value,
      };

      this.sub$.sink = this.userService.register(userData).subscribe(
        (response: any) => {
          this.isLoading = false;
          this.toastr.success('Registration successful! Please login with your credentials.');
          this.isRegisterMode = false;
          this.registerFormGroup.reset();
        },
        (err: CommonError) => {
          this.isLoading = false;
          if (err.error && err.error['errors']) {
            Object.keys(err.error['errors']).forEach(key => {
              this.toastr.error(err.error['errors'][key][0]);
            });
          } else {
            this.toastr.error(err.error?.['message'] || 'Registration failed');
          }
        }
      );
    } else {
      this.registerFormGroup.markAllAsTouched();
    }
  }
}
