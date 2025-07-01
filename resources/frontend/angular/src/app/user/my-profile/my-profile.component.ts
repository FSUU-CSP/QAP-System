import { Component, OnInit } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
} from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { User } from '@core/domain-classes/user';
import { UserAuth } from '@core/domain-classes/user-auth';
import { SecurityService } from '@core/security/security.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { ChangePasswordComponent } from '../change-password/change-password.component';
import { UserService } from '../user.service';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-my-profile',
  templateUrl: './my-profile.component.html',
  styleUrls: ['./my-profile.component.css'],
})
export class MyProfileComponent extends BaseComponent implements OnInit {
  userForm: UntypedFormGroup;
  extendedUserForm: UntypedFormGroup;
  user: UserAuth;
  isSuperAdmin: boolean = false;
  profilePictureUrl: SafeUrl | string = '';
  selectedProfilePicture: File = null;
  isLoading: boolean = false;

  constructor(
    private router: Router,
    private fb: UntypedFormBuilder,
    private userService: UserService,
    private toastrService: ToastrService,
    private dialog: MatDialog,
    private securityService: SecurityService,
    private translationService: TranslationService,
    private http: HttpClient,
    private sanitizer: DomSanitizer
  ) {
    super();
  }

  ngOnInit(): void {
    this.user = this.securityService.getUserDetail();
    console.log('User claims:', this.user.claims);
    
    // Super Admin has USER_EDIT_USER, USER_CREATE_USER, USER_DELETE_USER, USER_VIEW_USERS claims
    // Non-Admin users only have basic claims like ASSIGNED_DOCUMENTS_CREATE_DOCUMENT, DASHBOARD_VIEW_DASHBOARD, etc.
    this.isSuperAdmin = this.user.claims && (
      this.user.claims.includes('USER_EDIT_USER') && 
      this.user.claims.includes('USER_CREATE_USER') && 
      this.user.claims.includes('USER_DELETE_USER') && 
      this.user.claims.includes('USER_VIEW_USERS')
    );
    
    console.log('Is Super Admin:', this.isSuperAdmin);
    
    this.createUserForm();
    if (!this.isSuperAdmin) {
      this.createExtendedUserForm();
      this.loadExtendedProfile();
    } else {
      if (this.user) {
        this.userForm.patchValue(this.user.user);
      }
    }
  }

  createUserForm() {
    this.userForm = this.fb.group({
      id: [''],
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
      phoneNumber: ['', [Validators.required]],
    });
  }

  createExtendedUserForm() {
    this.extendedUserForm = this.fb.group({
      id: [''],
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
      phoneNumber: ['', [Validators.required]],
      rank_position: [''],
      program_office: [''],
      place_of_birth: [''],
      date_of_birth: [''],
      home_address: [''],
      telephone: [''],
      civil_status: [''],
      profile_picture: [''],
    });
  }

  loadExtendedProfile() {
    this.isLoading = true;
    this.http.get<any>('user/profile').subscribe({
      next: (res) => {
        this.extendedUserForm.patchValue(res);
        if (res.user_profile) {
          this.extendedUserForm.patchValue({
            rank_position: res.user_profile.rank_position,
            program_office: res.user_profile.program_office,
            place_of_birth: res.user_profile.place_of_birth,
            date_of_birth: res.user_profile.date_of_birth,
            home_address: res.user_profile.home_address,
            telephone: res.user_profile.telephone,
            civil_status: res.user_profile.civil_status,
          });
          if (res.user_profile.profile_picture) {
            this.profilePictureUrl = res.user_profile.profile_picture;
          }
        }
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  onProfilePictureChange(event: any) {
    if (event.target.files && event.target.files[0]) {
      this.selectedProfilePicture = event.target.files[0];
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.profilePictureUrl = this.sanitizer.bypassSecurityTrustUrl(e.target.result);
      };
      reader.readAsDataURL(this.selectedProfilePicture);
    }
  }

  updateProfile() {
    if (this.isSuperAdmin) {
      // Original logic for Super Admin
      if (this.userForm.valid) {
        const user = this.createBuildObject();
        this.sub$.sink = this.userService
          .updateUserProfile(user)
          .subscribe((user: User) => {
            this.user.user.firstName = user.firstName;
            this.user.user.lastName = user.lastName;
            this.user.user.phoneNumber = user.phoneNumber;
            this.toastrService.success(
              this.translationService.getValue('PROFILE_UPDATED_SUCCESSFULLY')
            );
            this.securityService.setUserDetail(this.user);
            this.router.navigate(['/']);
          });
      } else {
        this.userForm.markAllAsTouched();
      }
    } else {
      // Extended logic for other roles
      if (this.extendedUserForm.valid) {
        const formData = new FormData();
        formData.append('firstName', this.extendedUserForm.get('firstName').value);
        formData.append('lastName', this.extendedUserForm.get('lastName').value);
        formData.append('email', this.extendedUserForm.get('email').value);
        formData.append('phoneNumber', this.extendedUserForm.get('phoneNumber').value);
        formData.append('rank_position', this.extendedUserForm.get('rank_position').value);
        formData.append('program_office', this.extendedUserForm.get('program_office').value);
        formData.append('place_of_birth', this.extendedUserForm.get('place_of_birth').value);
        formData.append('date_of_birth', this.extendedUserForm.get('date_of_birth').value);
        formData.append('home_address', this.extendedUserForm.get('home_address').value);
        formData.append('telephone', this.extendedUserForm.get('telephone').value);
        formData.append('civil_status', this.extendedUserForm.get('civil_status').value);
        if (this.selectedProfilePicture) {
          formData.append('profile_picture', this.selectedProfilePicture);
        }
        
        this.isLoading = true;
        this.http.post<any>('user/profile', formData).subscribe({
          next: () => {
            this.toastrService.success('Profile updated successfully');
            this.isLoading = false;
            this.loadExtendedProfile();
          },
          error: () => {
            this.isLoading = false;
          }
        });
      } else {
        this.extendedUserForm.markAllAsTouched();
      }
    }
  }

  createBuildObject(): User {
    const user: User = {
      id: this.userForm.get('id').value,
      firstName: this.userForm.get('firstName').value,
      lastName: this.userForm.get('lastName').value,
      email: this.userForm.get('email').value,
      phoneNumber: this.userForm.get('phoneNumber').value,
      userName: this.userForm.get('email').value,
    };
    return user;
  }

  changePassword(): void {
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: Object.assign({}, this.user.user),
    });
  }
}
