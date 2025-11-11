import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { UserService } from '../user.service';
import { SecurityService } from '@core/security/security.service';
import { MatDialog } from '@angular/material/dialog';
import { ChangePasswordComponent } from '../change-password/change-password.component';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-account-profile',
  templateUrl: './account-profile.component.html',
  styleUrls: ['./account-profile.component.scss']
})
export class AccountProfileComponent implements OnInit {
  accountForm: FormGroup;
  isLoading = false;

  // Two-Factor Authentication (2FA) state
  twoFactorEnabled = false;
  twoFactorConfigured = false;
  twoFactorLoading = false;
  twoFactorSetupSecret = '';
  twoFactorOtpauthUrl = '';
  twoFactorQrUrl = '';
  twoFactorQrSafeUrl: SafeUrl | '' = '';
  twoFactorCode = '';
  disablePassword = '';

  constructor(
    private fb: FormBuilder,
    private userService: UserService,
    private toastr: ToastrService,
    private securityService: SecurityService,
    private dialog: MatDialog,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.accountForm = this.fb.group({
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
      phoneNumber: ['', Validators.required],
    });
    this.loadAccountProfile();
    this.loadTwoFactorStatus();
  }

  loadAccountProfile() {
    const user = this.securityService.getUserDetail()?.user;
    if (user) {
      this.accountForm.patchValue({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        phoneNumber: user.phoneNumber || '',
      });
    }
  }

  save() {
    if (this.accountForm.valid) {
      this.isLoading = true;
      const user = {
        ...this.securityService.getUserDetail()?.user,
        ...this.accountForm.getRawValue(),
      };
      this.userService.updateUserProfile(user).subscribe({
        next: (updatedUser: any) => {
          this.toastr.success('Account profile updated successfully');
          // Update local storage/session
          const userAuth = this.securityService.getUserDetail();
          if (userAuth) {
            userAuth.user = updatedUser;
            this.securityService.setUserDetail(userAuth);
          }
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
        }
      });
    } else {
      this.accountForm.markAllAsTouched();
    }
  }

  changePassword(): void {
    const user = this.securityService.getUserDetail()?.user;
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: { ...user },
    });
  }

  // 2FA: fetch status
  loadTwoFactorStatus(): void {
    this.twoFactorLoading = true;
    this.securityService.getTwoFactorStatus().subscribe({
      next: (resp: any) => {
        this.twoFactorLoading = false;
        this.twoFactorEnabled = !!resp?.twoFactorEnabled;
        this.twoFactorConfigured = !!resp?.twoFactorConfigured;
      },
      error: () => {
        this.twoFactorLoading = false;
      }
    });
  }

  // 2FA: setup to generate secret and QR
  startTwoFactorSetup(): void {
    this.twoFactorLoading = true;
    this.securityService.setupTwoFactor().subscribe({
      next: (resp: any) => {
        this.twoFactorLoading = false;
        this.twoFactorSetupSecret = resp?.secret || '';
        this.twoFactorOtpauthUrl = resp?.otpauthUrl || '';
        // Use Google Chart API for QR without adding new deps
        this.twoFactorQrUrl = this.twoFactorOtpauthUrl
          ? `https://chart.googleapis.com/chart?chs=200x200&cht=qr&chl=${encodeURIComponent(this.twoFactorOtpauthUrl)}`
          : '';
        this.twoFactorQrSafeUrl = this.twoFactorQrUrl
          ? this.sanitizer.bypassSecurityTrustUrl(this.twoFactorQrUrl)
          : '';
        this.twoFactorConfigured = true;
      },
      error: () => {
        this.twoFactorLoading = false;
      }
    });
  }

  // 2FA: enable after entering code
  confirmEnableTwoFactor(): void {
    if (!this.twoFactorCode || this.twoFactorCode.length < 6) {
      this.toastr.warning('Please enter the 6-digit code from your authenticator app.');
      return;
    }
    this.twoFactorLoading = true;
    this.securityService.enableTwoFactor(this.twoFactorCode).subscribe({
      next: () => {
        this.twoFactorLoading = false;
        this.twoFactorEnabled = true;
        this.toastr.success('Two-factor authentication enabled.');
      },
      error: () => {
        this.twoFactorLoading = false;
        this.toastr.error('Invalid two-factor code.');
      }
    });
  }

  // 2FA: disable with password
  confirmDisableTwoFactor(): void {
    if (!this.disablePassword) {
      this.toastr.warning('Please enter your password to disable 2FA.');
      return;
    }
    this.twoFactorLoading = true;
    this.securityService.disableTwoFactor(this.disablePassword).subscribe({
      next: () => {
        this.twoFactorLoading = false;
        this.twoFactorEnabled = false;
        this.twoFactorConfigured = false;
        this.twoFactorSetupSecret = '';
        this.twoFactorOtpauthUrl = '';
        this.twoFactorQrUrl = '';
        this.twoFactorCode = '';
        this.disablePassword = '';
        this.toastr.success('Two-factor authentication disabled.');
      },
      error: () => {
        this.twoFactorLoading = false;
        this.toastr.error('Failed to disable 2FA. Check your password and try again.');
      }
    });
  }

  onQrError(): void {
    if (this.twoFactorOtpauthUrl) {
      const fallback = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(this.twoFactorOtpauthUrl)}`;
      this.twoFactorQrSafeUrl = this.sanitizer.bypassSecurityTrustUrl(fallback);
    }
  }
}
