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
    this.createExtendedUserForm();
    this.checkUserRole();
    this.loadExtendedProfile();
  }

  checkUserRole() {
    this.user = this.securityService.getUserDetail();
    // For now, assume non-admin users should see the extended profile
    // You can add proper role checking logic here later
    this.isSuperAdmin = false;
  }

  createExtendedUserForm() {
    this.extendedUserForm = this.fb.group({
      name: ['', [Validators.required]],
      email: [''],
      phoneNumber: [''],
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
        if (res.userProfile) {
          this.extendedUserForm.patchValue({
            name: res.userProfile.name || '',
            email: res.userProfile.email || '',
            phoneNumber: res.userProfile.phoneNumber || '',
            rank_position: res.userProfile.rankPosition || '',
            program_office: res.userProfile.programOffice || '',
            place_of_birth: res.userProfile.placeOfBirth || '',
            date_of_birth: res.userProfile.dateOfBirth || '',
            home_address: res.userProfile.homeAddress || '',
            telephone: res.userProfile.telephone || '',
            civil_status: res.userProfile.civilStatus || '',
          });
          if (res.userProfile.profilePicture) {
            this.profilePictureUrl = res.userProfile.profilePicture;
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
    if (this.extendedUserForm.valid) {
      const formData = new FormData();
      formData.append('name', this.extendedUserForm.get('name').value);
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

  changePassword(): void {
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: Object.assign({}, this.user.user),
    });
  }
}
