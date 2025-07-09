import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { UserService } from '../user.service';
import { SecurityService } from '@core/security/security.service';
import { MatDialog } from '@angular/material/dialog';
import { ChangePasswordComponent } from '../change-password/change-password.component';

@Component({
  selector: 'app-account-profile',
  templateUrl: './account-profile.component.html',
  styleUrls: ['./account-profile.component.scss']
})
export class AccountProfileComponent implements OnInit {
  accountForm: FormGroup;
  isLoading = false;

  constructor(
    private fb: FormBuilder,
    private userService: UserService,
    private toastr: ToastrService,
    private securityService: SecurityService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.accountForm = this.fb.group({
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
      phoneNumber: ['', Validators.required],
    });
    this.loadAccountProfile();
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
}
