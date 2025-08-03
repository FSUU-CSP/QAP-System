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
      name: [''],
      email: [''],
      phoneNumber: [''],
      rank_position: [''],
      rank: [''],
      position: [''],
      program_office: [''],
      place_of_birth: [''],
      date_of_birth: [''],
      home_address: [''],
      telephone: [''],
      civil_status: [''],
      profile_picture: [''],
      // Undergraduate fields
      undergraduate_degree: [''],
      undergraduate_major_minor: [''],
      undergraduate_school: [''],
      undergraduate_year_graduated: [''],
      undergraduate_awards: [''],
      undergraduate_special_order: [''],
      // Graduate fields
      graduate_degree: [''],
      graduate_major_minor: [''],
      graduate_school: [''],
      graduate_year_graduated: [''],
      graduate_awards: [''],
      graduate_special_order: [''],
      // Other Qualifications fields
      other_qualification_1_title: [''],
      other_qualification_1_school: [''],
      other_qualification_1_year: [''],
      other_qualification_2_title: [''],
      other_qualification_2_school: [''],
      other_qualification_2_year: [''],
      other_qualification_3_title: [''],
      other_qualification_3_school: [''],
      other_qualification_3_year: [''],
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
            rank: res.userProfile.rank || '',
            position: res.userProfile.position || '',
            program_office: res.userProfile.programOffice || '',
            place_of_birth: res.userProfile.placeOfBirth || '',
            date_of_birth: res.userProfile.dateOfBirth || '',
            home_address: res.userProfile.homeAddress || '',
            telephone: res.userProfile.telephone || '',
            civil_status: res.userProfile.civilStatus || '',
            // Undergraduate fields
            undergraduate_degree: res.userProfile.undergraduateDegree || '',
            undergraduate_major_minor: res.userProfile.undergraduateMajorMinor || '',
            undergraduate_school: res.userProfile.undergraduateSchool || '',
            undergraduate_year_graduated: res.userProfile.undergraduateYearGraduated || '',
            undergraduate_awards: res.userProfile.undergraduateAwards || '',
            undergraduate_special_order: res.userProfile.undergraduateSpecialOrder || '',
            // Graduate fields
            graduate_degree: res.userProfile.graduateDegree || '',
            graduate_major_minor: res.userProfile.graduateMajorMinor || '',
            graduate_school: res.userProfile.graduateSchool || '',
            graduate_year_graduated: res.userProfile.graduateYearGraduated || '',
            graduate_awards: res.userProfile.graduateAwards || '',
            graduate_special_order: res.userProfile.graduateSpecialOrder || '',
            // Other Qualifications fields
            other_qualification_1_title: res.userProfile.otherQualification1Title || '',
            other_qualification_1_school: res.userProfile.otherQualification1School || '',
            other_qualification_1_year: res.userProfile.otherQualification1Year || '',
            other_qualification_2_title: res.userProfile.otherQualification2Title || '',
            other_qualification_2_school: res.userProfile.otherQualification2School || '',
            other_qualification_2_year: res.userProfile.otherQualification2Year || '',
            other_qualification_3_title: res.userProfile.otherQualification3Title || '',
            other_qualification_3_school: res.userProfile.otherQualification3School || '',
            other_qualification_3_year: res.userProfile.otherQualification3Year || '',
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
    // Allow saving partial data - no validation required
    const formData = new FormData();
    formData.append('name', this.extendedUserForm.get('name').value || '');
    formData.append('email', this.extendedUserForm.get('email').value || '');
    formData.append('phoneNumber', this.extendedUserForm.get('phoneNumber').value || '');
    formData.append('rank_position', this.extendedUserForm.get('rank_position').value || '');
    formData.append('rank', this.extendedUserForm.get('rank').value || '');
    formData.append('position', this.extendedUserForm.get('position').value || '');
    formData.append('program_office', this.extendedUserForm.get('program_office').value || '');
    formData.append('place_of_birth', this.extendedUserForm.get('place_of_birth').value || '');
    formData.append('date_of_birth', this.extendedUserForm.get('date_of_birth').value || '');
    formData.append('home_address', this.extendedUserForm.get('home_address').value || '');
    formData.append('telephone', this.extendedUserForm.get('telephone').value || '');
    formData.append('civil_status', this.extendedUserForm.get('civil_status').value || '');
    // Undergraduate fields
    formData.append('undergraduate_degree', this.extendedUserForm.get('undergraduate_degree').value || '');
    formData.append('undergraduate_major_minor', this.extendedUserForm.get('undergraduate_major_minor').value || '');
    formData.append('undergraduate_school', this.extendedUserForm.get('undergraduate_school').value || '');
    formData.append('undergraduate_year_graduated', this.extendedUserForm.get('undergraduate_year_graduated').value || '');
    formData.append('undergraduate_awards', this.extendedUserForm.get('undergraduate_awards').value || '');
    formData.append('undergraduate_special_order', this.extendedUserForm.get('undergraduate_special_order').value || '');
    // Graduate fields
    formData.append('graduate_degree', this.extendedUserForm.get('graduate_degree').value || '');
    formData.append('graduate_major_minor', this.extendedUserForm.get('graduate_major_minor').value || '');
    formData.append('graduate_school', this.extendedUserForm.get('graduate_school').value || '');
    formData.append('graduate_year_graduated', this.extendedUserForm.get('graduate_year_graduated').value || '');
    formData.append('graduate_awards', this.extendedUserForm.get('graduate_awards').value || '');
    formData.append('graduate_special_order', this.extendedUserForm.get('graduate_special_order').value || '');
    // Other Qualifications fields
    formData.append('other_qualification_1_title', this.extendedUserForm.get('other_qualification_1_title').value || '');
    formData.append('other_qualification_1_school', this.extendedUserForm.get('other_qualification_1_school').value || '');
    formData.append('other_qualification_1_year', this.extendedUserForm.get('other_qualification_1_year').value || '');
    formData.append('other_qualification_2_title', this.extendedUserForm.get('other_qualification_2_title').value || '');
    formData.append('other_qualification_2_school', this.extendedUserForm.get('other_qualification_2_school').value || '');
    formData.append('other_qualification_2_year', this.extendedUserForm.get('other_qualification_2_year').value || '');
    formData.append('other_qualification_3_title', this.extendedUserForm.get('other_qualification_3_title').value || '');
    formData.append('other_qualification_3_school', this.extendedUserForm.get('other_qualification_3_school').value || '');
    formData.append('other_qualification_3_year', this.extendedUserForm.get('other_qualification_3_year').value || '');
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
  }

  changePassword(): void {
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: Object.assign({}, this.user.user),
    });
  }
}
