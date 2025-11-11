import { Component, OnInit, HostListener } from '@angular/core';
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
import { ForgotPasswordDialogComponent } from './forgot-password-dialog/forgot-password-dialog.component';
import { Department } from '@core/domain-classes/department';
import { TranslateService } from '@ngx-translate/core';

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
  // Track if submit was pressed to control when to show validation
  loginSubmitted = false;
  registerSubmitted = false;
  showPassword = false;
  lat: number;
  lng: number;
  logoImage = '';
  bannerImage = '';
  departments: Department[] = [];
  isDeptOpen = false;
  selectedDepartmentName = '';
  
  // Email verification properties
  showVerificationStep = false;
  isVerifying = false;
  isResending = false;
  verificationEmail = '';
  verificationUserId = '';
  verificationFormGroup: UntypedFormGroup;
  countdown = 300;
  countdownInterval: any;

  // Two-factor authentication
  showTwoFactorStep = false;
  isTwoFactorSubmitting = false;
  twoFactorFormGroup: UntypedFormGroup;
  pendingLoginEmail = '';
  pendingLoginPassword = '';

  constructor(
    private fb: UntypedFormBuilder,
    private router: Router,
    private securityService: SecurityService,
    private toastr: ToastrService,
    private userService: UserService,
    private dialog: MatDialog,
    private translateService: TranslateService
  ) {
    super();
    this.companyProfileSubscription();
  }

  ngOnInit(): void {
    this.createFormGroup();
    this.createRegisterFormGroup();
    this.createVerificationFormGroup();
    this.createTwoFactorFormGroup();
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
          const currentId = this.registerFormGroup?.get('departmentId')?.value;
          if (currentId) {
            const found = this.departments.find(d => d.id === currentId);
            this.selectedDepartmentName = found?.name || '';
          }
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
    this.loginSubmitted = true;
    if (this.loginFormGroup.valid) {
      this.isLoading = true;
      const userObject = {
        email: this.loginFormGroup.get('userName').value,
        password: this.loginFormGroup.get('password').value,
      };
      this.pendingLoginEmail = userObject.email;
      this.pendingLoginPassword = userObject.password;
      this.sub$.sink = this.securityService.login(userObject).subscribe(
        (c: UserAuth) => {
          this.isLoading = false;
          this.loginSubmitted = false;
          this.toastr.success('User login successfully.');
          if (this.securityService.hasClaim('dashboard_view_dashboard')) {
            this.router.navigate(['/dashboard']);
          } else {
            this.router.navigate(['/']);
          }
        },
        (err: CommonError) => {
          this.isLoading = false;
          // If server says verification is required, open verification modal automatically
          const httpCode: any = (err as any)?.code ?? (err as any)?.status;
          const serverCode: any = (err as any)?.error?.['code'];
          if (httpCode === 403 && serverCode === 'VERIFICATION_REQUIRED') {
            const email = (err as any)?.error?.['email'] || this.loginFormGroup.get('userName')?.value;
            const userId = (err as any)?.error?.['userId'] || '';
            this.verificationEmail = email;
            this.verificationUserId = userId;
            this.verificationFormGroup.reset();
            // Do not start a new countdown here; user can resend if needed
            this.countdown = 0;
            this.showVerificationStep = true;
            this.toastr.info((err as any)?.error?.['message'] || 'Please verify your email to continue.');
          } else if (httpCode === 401 && serverCode === 'TWO_FACTOR_REQUIRED') {
            this.showTwoFactorStep = true;
            this.twoFactorFormGroup.reset();
            this.toastr.info('Two-factor code required.');
          } else {
            this.toastr.error((err as any)?.error?.['message'] || 'Login failed');
          }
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
    
    // Debug: Log form state after creation
    console.log('Register form created, initial state:', {
      pristine: this.registerFormGroup.pristine,
      untouched: this.registerFormGroup.untouched,
      valid: this.registerFormGroup.valid,
      errors: this.registerFormGroup.errors
    });
    
    // Ensure form is marked as pristine and untouched
    this.registerFormGroup.markAsPristine();
    this.registerFormGroup.markAsUntouched();
  }

  createVerificationFormGroup(): void {
    this.verificationFormGroup = this.fb.group({
      verificationCode: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]],
    });
  }

  createTwoFactorFormGroup(): void {
    this.twoFactorFormGroup = this.fb.group({
      twoFactorCode: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]],
    });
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
    // Reset submit flags when switching modes
    this.loginSubmitted = false;
    this.registerSubmitted = false;
    
    // Reset form validation states when switching modes
    if (this.isRegisterMode) {
      this.registerFormGroup.reset();
      this.registerFormGroup.markAsUntouched();
      this.registerFormGroup.markAsPristine();
    } else {
      this.loginFormGroup.reset();
      this.loginFormGroup.markAsUntouched();
      this.loginFormGroup.markAsPristine();
    }
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  // Department dropdown (popover) logic
  toggleDepartmentDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.isDeptOpen = !this.isDeptOpen;
  }

  onSelectDepartment(dept: Department): void {
    this.registerFormGroup.patchValue({ departmentId: dept.id });
    this.selectedDepartmentName = dept.name;
    this.isDeptOpen = false;
  }

  // New: when using native <select>
  onSelectDepartmentById(deptId: string): void {
    const found = this.departments.find(d => d.id === deptId);
    this.selectedDepartmentName = found?.name || '';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(_: MouseEvent): void {
    if (this.isDeptOpen) {
      this.isDeptOpen = false;
    }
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

  openForgotPasswordModal(): void {
    const dialogRef = this.dialog.open(ForgotPasswordDialogComponent, {
      width: '420px',
      maxWidth: '90vw',
      disableClose: true,
      data: {}
    });
    dialogRef.afterClosed().subscribe();
  }

  onRegisterSubmit(): void {
    this.registerSubmitted = true;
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
        agreeToTerms: this.registerFormGroup.get('agreeToTerms').value === true,
      };

      console.log('Submitting registration for:', userData.email);

      this.sub$.sink = this.userService.sendVerification(userData).subscribe(
        (response: any) => {
          this.isLoading = false;
          if (response.status === 'success') {
            this.registerSubmitted = false;
            console.log('Registration successful, showing verification step');
            console.log('Full response:', response);
            console.log('Response userId:', response.userId);
            console.log('Response userId type:', typeof response.userId);
            console.log('Response userId constructor:', response.userId?.constructor?.name);
            console.log('Response userId keys:', Object.keys(response.userId || {}));
            console.log('Response userId toString():', response.userId?.toString?.());
            console.log('Response userId JSON:', JSON.stringify(response.userId));
            
            this.verificationEmail = userData.email;
            
            // Handle different possible formats of userId - more robust approach
            let userIdString = '';
            
            if (response.userId) {
              if (typeof response.userId === 'string') {
                userIdString = response.userId;
              } else if (typeof response.userId === 'object') {
                // Check if it's a LazyUuid object
                if (response.userId.uuid) {
                  userIdString = response.userId.uuid;
                } else if (response.userId.toString && response.userId.toString() !== '[object Object]') {
                  userIdString = response.userId.toString();
                } else if (response.userId.id) {
                  userIdString = response.userId.id;
                } else if (response.userId.value) {
                  userIdString = response.userId.value;
                } else {
                  // Try to get the first value that looks like a UUID
                  const keys = Object.keys(response.userId);
                  for (const key of keys) {
                    const value = response.userId[key];
                    if (typeof value === 'string' && value.length > 20 && value.includes('-')) {
                      userIdString = value;
                      break;
                    }
                  }
                  // If still no UUID found, try the first string value
                  if (!userIdString) {
                    for (const key of keys) {
                      const value = response.userId[key];
                      if (typeof value === 'string' && value !== '[object Object]') {
                        userIdString = value;
                        break;
                      }
                    }
                  }
                }
              } else {
                userIdString = String(response.userId);
              }
            }
            
            // Validate that we got a proper UUID
            if (!userIdString || userIdString === '[object Object]' || userIdString.length < 20) {
              console.error('Failed to extract valid userId from response:', response.userId);
              this.toastr.error('Failed to process user ID. Please try again.');
              return;
            }
            
            this.verificationUserId = userIdString;
            console.log('Final verification userId:', this.verificationUserId, 'Type:', typeof this.verificationUserId);
            console.log('Verification userId length:', this.verificationUserId.length);
            
            this.showVerificationStep = true;
            this.startCountdown();
            this.toastr.success(response.message);
          } else {
            this.toastr.error(response.message || 'Failed to send verification email');
          }
        },
        (err: CommonError) => {
          this.isLoading = false;
          if (err.error && err.error['errors']) {
            Object.keys(err.error['errors']).forEach(key => {
              this.toastr.error(err.error['errors'][key][0]);
            });
          } else {
            const httpCode: any = (err as any)?.status ?? (err as any)?.code;
            const message: string = (err as any)?.error?.['message'] || '';
            // If account already exists, try to resend OTP automatically and open verification modal
            if (httpCode === 409) {
              const email = this.registerFormGroup.get('email')?.value;
              if (email) {
                this.toastr.info('Account found. Sending verification code...');
                this.isResending = true;
                this.sub$.sink = this.userService.resendVerification(email).subscribe(
                  (res: any) => {
                    this.isResending = false;
                    if (res?.status === 'success') {
                      this.verificationEmail = email;
                      // extract userId robustly
                      let userIdString = '';
                      if (typeof res.userId === 'string') userIdString = res.userId;
                      else if (res.userId?.uuid) userIdString = res.userId.uuid;
                      else if (res.userId?.toString && res.userId.toString() !== '[object Object]') userIdString = res.userId.toString();
                      else userIdString = String(res.userId || '');

                      if (!userIdString || userIdString === '[object Object]' || userIdString.length < 20) {
                        this.toastr.warning('We sent a new code. Please check your email.');
                      } else {
                        this.verificationUserId = userIdString;
                      }
                      this.showVerificationStep = true;
                      this.startCountdown();
                      this.toastr.success(res.message || 'Verification code re-sent.');
                    } else {
                      this.toastr.error(res?.message || 'Failed to resend verification code.');
                    }
                  },
                  (resendErr: CommonError) => {
                    this.isResending = false;
                    const resendCode: any = (resendErr as any)?.status ?? (resendErr as any)?.code;
                    const resendMsg: string = (resendErr as any)?.error?.['message'] || '';
                    if (resendCode === 429) {
                      this.toastr.warning(resendMsg || 'Please wait before requesting another code.');
                    } else if (resendCode === 400 && /verified/i.test(resendMsg)) {
                      // Already verified → guide to login
                      const emailVal = this.registerFormGroup.get('email')?.value;
                      this.isRegisterMode = false;
                      this.loginFormGroup.patchValue({ userName: emailVal || '' });
                      this.toastr.info('Your account is already verified. Please log in.');
                    } else {
                      this.toastr.error(resendMsg || 'Failed to resend verification code.');
                    }
                  }
                );
              } else {
                this.toastr.error('This email address is already registered.');
              }
            } else {
              this.toastr.error(message || 'Registration failed');
            }
          }
        }
      );
    } else {
      this.registerFormGroup.markAllAsTouched();
    }
  }

  onVerificationSubmit(): void {
    if (this.verificationFormGroup.valid) {
      this.isVerifying = true;
      
      // Debug: Log the stored userId before creating verification data
      console.log('=== VERIFICATION SUBMISSION DEBUG ===');
      console.log('Stored verificationUserId:', this.verificationUserId);
      console.log('Stored verificationUserId type:', typeof this.verificationUserId);
      console.log('Stored verificationUserId length:', this.verificationUserId?.length);
      
      const verificationData = {
        userId: this.verificationUserId,
        verificationCode: this.verificationFormGroup.get('verificationCode').value
      };
      
      // Debug: Log the data being sent
      console.log('Verification data object:', verificationData);
      console.log('userId value:', verificationData.userId);
      console.log('userId type:', typeof verificationData.userId);
      console.log('userId length:', verificationData.userId?.length);
      console.log('verificationCode value:', verificationData.verificationCode);
      console.log('verificationCode type:', typeof verificationData.verificationCode);
      console.log('=== END DEBUG ===');

      this.sub$.sink = this.userService.verifyEmail(verificationData.userId, verificationData.verificationCode).subscribe(
        (response: any) => {
          this.isVerifying = false;
          if (response.status === 'success') {
            this.toastr.success(response.message);
            this.showVerificationStep = false;
            this.isRegisterMode = false;
            this.registerFormGroup.reset();
            this.verificationFormGroup.reset();
            this.verificationEmail = '';
            this.verificationUserId = '';
            this.stopCountdown();
          } else {
            this.toastr.error(response.message || 'Verification failed');
          }
        },
        (err: CommonError) => {
          this.isVerifying = false;
          const httpCode: any = (err as any)?.status ?? (err as any)?.code;
          const message: string = (err as any)?.error?.['message'] || 'Verification failed';
          if (httpCode === 400 && /expired/i.test(message)) {
            this.toastr.warning(message);
          } else if (httpCode === 400 && /invalid/i.test(message)) {
            this.toastr.error('Invalid verification code. Please try again.');
          } else {
            this.toastr.error(message);
          }
        }
      );
    } else {
      this.verificationFormGroup.markAllAsTouched();
    }
  }

  resendVerificationCode(): void {
    this.isResending = true;
    this.sub$.sink = this.userService.resendVerification(this.verificationEmail).subscribe(
      (response: any) => {
        this.isResending = false;
        if (response.status === 'success') {
          this.toastr.success(response.message);
          this.startCountdown(); // Restart countdown for new code
        } else {
          this.toastr.error(response.message || 'Failed to resend verification code');
        }
      },
      (err: CommonError) => {
        this.isResending = false;
        const httpCode: any = (err as any)?.status ?? (err as any)?.code;
        const message: string = (err as any)?.error?.['message'] || 'Failed to resend verification code';
        if (httpCode === 429) {
          this.toastr.warning(message);
        } else {
          this.toastr.error(message);
        }
      }
    );
  }

  onTwoFactorSubmit(): void {
    if (this.twoFactorFormGroup.valid) {
      this.isTwoFactorSubmitting = true;
      const twoFactorCode = this.twoFactorFormGroup.get('twoFactorCode').value;
      const entity = {
        email: this.pendingLoginEmail,
        password: this.pendingLoginPassword,
        twoFactorCode
      };
      this.sub$.sink = this.securityService.login(entity).subscribe(
        (c: UserAuth) => {
          this.isTwoFactorSubmitting = false;
          this.showTwoFactorStep = false;
          this.toastr.success('Login successful.');
          if (this.securityService.hasClaim('dashboard_view_dashboard')) {
            this.router.navigate(['/dashboard']);
          } else {
            this.router.navigate(['/']);
          }
        },
        (err: CommonError) => {
          this.isTwoFactorSubmitting = false;
          this.toastr.error((err as any)?.error?.['message'] || 'Invalid two-factor code');
        }
      );
    } else {
      this.twoFactorFormGroup.markAllAsTouched();
    }
  }

  startCountdown(): void {
    this.countdown = 300;
    this.countdownInterval = setInterval(() => {
      this.countdown--;
      if (this.countdown <= 0) {
        this.stopCountdown();
        this.toastr.warning('Verification code has expired. Please request a new one.');
      }
    }, 1000);
  }

  stopCountdown(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }

  getCountdownDisplay(): string {
    const minutes = Math.floor(this.countdown / 60);
    const seconds = this.countdown % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}
