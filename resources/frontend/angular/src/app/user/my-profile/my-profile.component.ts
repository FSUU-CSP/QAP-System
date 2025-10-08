import { Component, OnInit } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
  UntypedFormArray,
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
import { HyperlinkModalComponent } from '../../shared/hyperlink-modal/hyperlink-modal.component';

// Import export libraries
import jsPDF from 'jspdf';
import {
  Document as DocxDocument,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  VerticalAlign,
  TabStopType,
  Media,
  BorderStyle,
  Header,
  ImageRun,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  TextWrappingType,
  convertInchesToTwip,
  Numbering,
  LevelFormat,
  LevelSuffix,
  Tab,
  PageBreak,
  ExternalHyperlink,
} from 'docx';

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
  isExporting: boolean = false;
  lastSavedHyperlinks = {
    undergraduate_degree_hyperlink: '',
    graduate_degree_hyperlink: '',
    post_graduate_degree_hyperlink: ''
  };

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
    
    // Add a small delay to ensure form is fully initialized before loading data
    setTimeout(() => {
      this.loadExtendedProfile();
    }, 100);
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
      phone_number: [''],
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
      // Post Graduate fields
      post_graduate_degree: [''],
      post_graduate_major_minor: [''],
      post_graduate_school: [''],
      post_graduate_year_graduated: [''],
      post_graduate_awards: [''],
      post_graduate_special_order: [''],
      // Hyperlink settings
      undergraduate_degree_hyperlink: [''],
      graduate_degree_hyperlink: [''],
      post_graduate_degree_hyperlink: [''],
      // Dynamic arrays for qualifications and teaching experience
      qualifications: this.fb.array([]),
      teaching_fsuu: this.fb.array([]),
      teaching_outside: this.fb.array([]),
      additional_notes: [''],
    });

    // Initialize with default rows
    this.addQualificationRow();
    this.addTeachingFsuuRow();
    this.addTeachingOutsideRow();
  }

  // Form array getters
  get qualificationsArray() {
    return this.extendedUserForm.get('qualifications') as UntypedFormArray;
  }

  get teachingFsuuArray() {
    return this.extendedUserForm.get('teaching_fsuu') as UntypedFormArray;
  }

  get teachingOutsideArray() {
    return this.extendedUserForm.get('teaching_outside') as UntypedFormArray;
  }

  // Hyperlink getters for template
  hasUndergraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('undergraduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  hasGraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('graduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  hasPostGraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('post_graduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  getUndergraduateHyperlink(): string {
    return this.extendedUserForm.get('undergraduate_degree_hyperlink')?.value || '';
  }

  getGraduateHyperlink(): string {
    return this.extendedUserForm.get('graduate_degree_hyperlink')?.value || '';
  }

  getPostGraduateHyperlink(): string {
    return this.extendedUserForm.get('post_graduate_degree_hyperlink')?.value || '';
  }

  // Add/remove qualification rows
  addQualificationRow() {
    const qualificationGroup = this.fb.group({
      title: [''],
      school: [''],
      yearOrDate: [''],
    });
    this.qualificationsArray.push(qualificationGroup);
  }

  removeQualificationRow(index: number) {
    if (this.qualificationsArray.length > 1) {
      this.qualificationsArray.removeAt(index);
    }
  }

  // Add/remove teaching FSUU rows
  addTeachingFsuuRow() {
    const teachingGroup = this.fb.group({
      rank_position: [''],
      institution: [''],
      dates: [''],
      years: [''],
    });
    this.teachingFsuuArray.push(teachingGroup);
  }

  removeTeachingFsuuRow(index: number) {
    if (this.teachingFsuuArray.length > 1) {
      this.teachingFsuuArray.removeAt(index);
    }
  }

  // Add/remove teaching outside rows
  addTeachingOutsideRow() {
    const teachingGroup = this.fb.group({
      rank_position: [''],
      institution: [''],
      dates: [''],
      years: [''],
    });
    this.teachingOutsideArray.push(teachingGroup);
  }

  removeTeachingOutsideRow(index: number) {
    if (this.teachingOutsideArray.length > 1) {
      this.teachingOutsideArray.removeAt(index);
    }
  }

  loadExtendedProfile() {
    this.isLoading = true;
    console.log('Loading extended profile...');
    this.http.get<any>('user/profile').subscribe({
      next: (res) => {
        console.log('Profile response received:', res);
        
        // Handle both response formats: user_profile (expected) and userProfile (actual)
        let profileData = null;
        if (res.user_profile) {
          profileData = res.user_profile;
          console.log('Using user_profile format');
        } else if (res.userProfile) {
          profileData = res.userProfile;
          console.log('Using userProfile format');
        }
        
        if (profileData) {
          console.log('User profile data:', profileData);
          // Set basic form values
          this.extendedUserForm.patchValue({
            name: profileData.name || '',
            email: profileData.email || '',
            phone_number: profileData.phone_number || profileData.phoneNumber || '',
            rank: profileData.rank || profileData.rank_position || '',
            position: profileData.position || '',
            program_office: profileData.program_office || profileData.programOffice || '',
            place_of_birth: profileData.place_of_birth || profileData.placeOfBirth || '',
            date_of_birth: profileData.date_of_birth || profileData.dateOfBirth || '',
            home_address: profileData.home_address || profileData.homeAddress || '',
            telephone: profileData.telephone || '',
            civil_status: profileData.civil_status || profileData.civilStatus || '',
            // Undergraduate fields
            undergraduate_degree: profileData.undergraduate_degree || profileData.undergraduateDegree || '',
            undergraduate_major_minor: profileData.undergraduate_major_minor || profileData.undergraduateMajorMinor || '',
            undergraduate_school: profileData.undergraduate_school || profileData.undergraduateSchool || '',
            undergraduate_year_graduated: profileData.undergraduate_year_graduated || profileData.undergraduateYearGraduated || '',
            undergraduate_awards: profileData.undergraduate_awards || profileData.undergraduateAwards || '',
            undergraduate_special_order: profileData.undergraduate_special_order || profileData.undergraduateSpecialOrder || '',
            // Graduate fields
            graduate_degree: profileData.graduate_degree || profileData.graduateDegree || '',
            graduate_major_minor: profileData.graduate_major_minor || profileData.graduateMajorMinor || '',
            graduate_school: profileData.graduate_school || profileData.graduateSchool || '',
            graduate_year_graduated: profileData.graduate_year_graduated || profileData.graduateYearGraduated || '',
            graduate_awards: profileData.graduate_awards || profileData.graduateAwards || '',
            graduate_special_order: profileData.graduate_special_order || profileData.graduateSpecialOrder || '',
            // Post Graduate fields
            post_graduate_degree: profileData.post_graduate_degree || profileData.postGraduateDegree || '',
            post_graduate_major_minor: profileData.post_graduate_major_minor || profileData.postGraduateMajorMinor || '',
            post_graduate_school: profileData.post_graduate_school || profileData.postGraduateSchool || '',
            post_graduate_year_graduated: profileData.post_graduate_year_graduated || profileData.postGraduateYearGraduated || '',
            post_graduate_awards: profileData.post_graduate_awards || profileData.postGraduateAwards || '',
            post_graduate_special_order: profileData.post_graduate_special_order || profileData.postGraduateSpecialOrder || '',
            additional_notes: profileData.additional_notes || profileData.additionalNotes || '',
            // Hyperlink settings - backend uses camelCase
            undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || '',
          });

          console.log('Form values after patchValue:', this.extendedUserForm.value);
          console.log('Hyperlink data from backend:', {
            undergraduateDegreeHyperlink: profileData.undergraduateDegreeHyperlink,
            graduateDegreeHyperlink: profileData.graduateDegreeHyperlink,
            postGraduateDegreeHyperlink: profileData.postGraduateDegreeHyperlink,
          });

          // Force change detection for hyperlink fields
          setTimeout(() => {
            this.extendedUserForm.updateValueAndValidity();
          }, 0);

          // Handle form arrays separately
          // Clear existing arrays first
          this.qualificationsArray.clear();
          this.teachingFsuuArray.clear();
          this.teachingOutsideArray.clear();

          // Load qualifications if they exist
          const qualifications = profileData.qualifications || [];
          if (qualifications.length > 0) {
            console.log('Loading qualifications:', qualifications);
            qualifications.forEach((qual: any) => {
              const qualificationGroup = this.fb.group({
                title: [qual.title || ''],
                school: [qual.school || ''],
                yearOrDate: [qual.yearOrDate || ''],
              });
              this.qualificationsArray.push(qualificationGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addQualificationRow();
          }

          // Load teaching experience if they exist
          const teachingFsuu = profileData.teaching_fsuu || profileData.teachingFsuu || [];
          if (teachingFsuu.length > 0) {
            console.log('Loading teaching_fsuu:', teachingFsuu);
            teachingFsuu.forEach((teaching: any) => {
              const teachingGroup = this.fb.group({
                rank_position: [teaching.rank_position || teaching.rankPosition || ''],
                institution: [teaching.institution || ''],
                dates: [teaching.dates || ''],
                years: [teaching.years || ''],
              });
              this.teachingFsuuArray.push(teachingGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addTeachingFsuuRow();
          }

          const teachingOutside = profileData.teaching_outside || profileData.teachingOutside || [];
          if (teachingOutside.length > 0) {
            console.log('Loading teaching_outside:', teachingOutside);
            teachingOutside.forEach((teaching: any) => {
              const teachingGroup = this.fb.group({
                rank_position: [teaching.rank_position || teaching.rankPosition || ''],
                institution: [teaching.institution || ''],
                dates: [teaching.dates || ''],
                years: [teaching.years || ''],
              });
              this.teachingOutsideArray.push(teachingGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addTeachingOutsideRow();
          }

          if (profileData.profile_picture || profileData.profilePicture) {
            this.profilePictureUrl = profileData.profile_picture || profileData.profilePicture;
          }

          // Store the loaded hyperlink values for comparison
          this.lastSavedHyperlinks = {
            undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || ''
          };
        } else {
          // If no profile exists, ensure form arrays have at least one row each
          this.qualificationsArray.clear();
          this.teachingFsuuArray.clear();
          this.teachingOutsideArray.clear();
          this.addQualificationRow();
          this.addTeachingFsuuRow();
          this.addTeachingOutsideRow();
        }
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        // Ensure form arrays have at least one row each even on error
        this.qualificationsArray.clear();
        this.teachingFsuuArray.clear();
        this.teachingOutsideArray.clear();
        this.addQualificationRow();
        this.addTeachingFsuuRow();
        this.addTeachingOutsideRow();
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
    const formValue = this.extendedUserForm.value;
    
    console.log('Submitting form with values:', formValue);
    
    // Personal data
    formData.append('name', formValue.name || '');
    formData.append('email', formValue.email || '');
    formData.append('phone_number', formValue.phone_number || '');
    formData.append('rank', formValue.rank || '');
    formData.append('position', formValue.position || '');
    formData.append('program_office', formValue.program_office || '');
    formData.append('place_of_birth', formValue.place_of_birth || '');
    formData.append('date_of_birth', formValue.date_of_birth || '');
    formData.append('home_address', formValue.home_address || '');
    formData.append('telephone', formValue.telephone || '');
    formData.append('civil_status', formValue.civil_status || '');
    
    // Academic degrees
    formData.append('undergraduate_degree', formValue.undergraduate_degree || '');
    formData.append('undergraduate_major_minor', formValue.undergraduate_major_minor || '');
    formData.append('undergraduate_school', formValue.undergraduate_school || '');
    formData.append('undergraduate_year_graduated', formValue.undergraduate_year_graduated || '');
    formData.append('undergraduate_awards', formValue.undergraduate_awards || '');
    formData.append('undergraduate_special_order', formValue.undergraduate_special_order || '');
    
    formData.append('graduate_degree', formValue.graduate_degree || '');
    formData.append('graduate_major_minor', formValue.graduate_major_minor || '');
    formData.append('graduate_school', formValue.graduate_school || '');
    formData.append('graduate_year_graduated', formValue.graduate_year_graduated || '');
    formData.append('graduate_awards', formValue.graduate_awards || '');
    formData.append('graduate_special_order', formValue.graduate_special_order || '');
    
    formData.append('post_graduate_degree', formValue.post_graduate_degree || '');
    formData.append('post_graduate_major_minor', formValue.post_graduate_major_minor || '');
    formData.append('post_graduate_school', formValue.post_graduate_school || '');
    formData.append('post_graduate_year_graduated', formValue.post_graduate_year_graduated || '');
    formData.append('post_graduate_awards', formValue.post_graduate_awards || '');
    formData.append('post_graduate_special_order', formValue.post_graduate_special_order || '');

    // Hyperlink settings - backend expects snake_case
    formData.append('undergraduate_degree_hyperlink', formValue.undergraduate_degree_hyperlink || '');
    formData.append('graduate_degree_hyperlink', formValue.graduate_degree_hyperlink || '');
    formData.append('post_graduate_degree_hyperlink', formValue.post_graduate_degree_hyperlink || '');

    // Qualifications and teaching experience
    formData.append('qualifications', JSON.stringify(formValue.qualifications || []));
    formData.append('teaching_fsuu', JSON.stringify(formValue.teaching_fsuu || []));
    formData.append('teaching_outside', JSON.stringify(formValue.teaching_outside || []));
    formData.append('additional_notes', formValue.additional_notes || '');
    
    if (this.selectedProfilePicture) {
      formData.append('profile_picture', this.selectedProfilePicture);
    }
    
    console.log('FormData prepared with form values:', formValue);
    console.log('Hyperlink values being sent:', {
      undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink,
      graduate_degree_hyperlink: formValue.graduate_degree_hyperlink,
      post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink,
    });

    this.isLoading = true;
    this.http.post<any>('user/profile', formData).subscribe({
      next: (response) => {
        console.log('Profile update response:', response);
        this.toastrService.success('Profile updated successfully');
        this.isLoading = false;

        // Update the last saved hyperlinks with current form values
        const formValue = this.extendedUserForm.value;
        this.lastSavedHyperlinks = {
          undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink || '',
          graduate_degree_hyperlink: formValue.graduate_degree_hyperlink || '',
          post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink || ''
        };

        // Also update with backend response values for consistency
        if (response.userProfile) {
          this.lastSavedHyperlinks = {
            undergraduate_degree_hyperlink: response.userProfile.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: response.userProfile.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: response.userProfile.postGraduateDegreeHyperlink || ''
          };
        }

        // Form values are already updated via patchValue above

        // Reload the profile data to ensure form is populated
        console.log('Reloading profile data...');
        this.loadExtendedProfile();
      },
      error: (error) => {
        console.error('Profile update error:', error);
        this.isLoading = false;
        this.toastrService.error('Error updating profile');
      }
    });
  }

  // Auto-save before export if hyperlinks have been modified
  private async saveBeforeExportIfNeeded(): Promise<void> {
    const formValue = this.extendedUserForm.value;
    const currentHyperlinks = {
      undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink || '',
      graduate_degree_hyperlink: formValue.graduate_degree_hyperlink || '',
      post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink || ''
    };

    // Check if any hyperlinks have been modified
    const hasUnsavedChanges =
      currentHyperlinks.undergraduate_degree_hyperlink !== this.lastSavedHyperlinks.undergraduate_degree_hyperlink ||
      currentHyperlinks.graduate_degree_hyperlink !== this.lastSavedHyperlinks.graduate_degree_hyperlink ||
      currentHyperlinks.post_graduate_degree_hyperlink !== this.lastSavedHyperlinks.post_graduate_degree_hyperlink;

    if (hasUnsavedChanges) {
      console.log('Unsaved hyperlink changes detected, saving before export...');
      return new Promise((resolve, reject) => {
        // Create FormData for saving
        const formData = new FormData();
        const saveFormValue = this.extendedUserForm.value;

        // Personal data
        formData.append('name', saveFormValue.name || '');
        formData.append('email', saveFormValue.email || '');
        formData.append('phone_number', saveFormValue.phone_number || '');
        formData.append('rank', saveFormValue.rank || '');
        formData.append('position', saveFormValue.position || '');
        formData.append('program_office', saveFormValue.program_office || '');
        formData.append('place_of_birth', saveFormValue.place_of_birth || '');
        formData.append('date_of_birth', saveFormValue.date_of_birth || '');
        formData.append('home_address', saveFormValue.home_address || '');
        formData.append('telephone', saveFormValue.telephone || '');
        formData.append('civil_status', saveFormValue.civil_status || '');

        // Academic degrees (including hyperlinks)
        formData.append('undergraduate_degree', saveFormValue.undergraduate_degree || '');
        formData.append('undergraduate_major_minor', saveFormValue.undergraduate_major_minor || '');
        formData.append('undergraduate_school', saveFormValue.undergraduate_school || '');
        formData.append('undergraduate_year_graduated', saveFormValue.undergraduate_year_graduated || '');
        formData.append('undergraduate_awards', saveFormValue.undergraduate_awards || '');
        formData.append('undergraduate_special_order', saveFormValue.undergraduate_special_order || '');
        formData.append('undergraduate_degree_hyperlink', currentHyperlinks.undergraduate_degree_hyperlink);

        formData.append('graduate_degree', saveFormValue.graduate_degree || '');
        formData.append('graduate_major_minor', saveFormValue.graduate_major_minor || '');
        formData.append('graduate_school', saveFormValue.graduate_school || '');
        formData.append('graduate_year_graduated', saveFormValue.graduate_year_graduated || '');
        formData.append('graduate_awards', saveFormValue.graduate_awards || '');
        formData.append('graduate_special_order', saveFormValue.graduate_special_order || '');
        formData.append('graduate_degree_hyperlink', currentHyperlinks.graduate_degree_hyperlink);

        formData.append('post_graduate_degree', saveFormValue.post_graduate_degree || '');
        formData.append('post_graduate_major_minor', saveFormValue.post_graduate_major_minor || '');
        formData.append('post_graduate_school', saveFormValue.post_graduate_school || '');
        formData.append('post_graduate_year_graduated', saveFormValue.post_graduate_year_graduated || '');
        formData.append('post_graduate_awards', saveFormValue.post_graduate_awards || '');
        formData.append('post_graduate_special_order', saveFormValue.post_graduate_special_order || '');
        formData.append('post_graduate_degree_hyperlink', currentHyperlinks.post_graduate_degree_hyperlink);

        // Qualifications and teaching experience
        formData.append('qualifications', JSON.stringify(saveFormValue.qualifications || []));
        formData.append('teaching_fsuu', JSON.stringify(saveFormValue.teaching_fsuu || []));
        formData.append('teaching_outside', JSON.stringify(saveFormValue.teaching_outside || []));
        formData.append('additional_notes', saveFormValue.additional_notes || '');

        if (this.selectedProfilePicture) {
          formData.append('profile_picture', this.selectedProfilePicture);
        }

        this.http.post<any>('user/profile', formData).subscribe({
          next: (response) => {
            console.log('Auto-saved hyperlinks before export');
            // Update the last saved hyperlinks
            this.lastSavedHyperlinks = { ...currentHyperlinks };
            resolve();
          },
          error: (error) => {
            console.error('Error auto-saving before export:', error);
            this.toastrService.error('Error saving hyperlinks before export');
            reject(error);
          }
        });
      });
    } else {
      // No unsaved changes, resolve immediately
      return Promise.resolve();
    }
  }

  // Export functionality
  async exportToPDF() {
    this.isExporting = true;
    try {
      // Auto-save before export to ensure hyperlinks are persisted
      await this.saveBeforeExportIfNeeded();

      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      let y = 48;
      
      // Title
      doc.setFontSize(16);
      doc.text('Personnel Profile', 48, y);
      y += 24;

      // Personal Data Section
      doc.setFontSize(13);
      doc.text('A. Personal Data', 48, y);
      y += 18;
      
      const formValue = this.extendedUserForm.value;
             const personalData = [
        ['Name', formValue.name || ''],
        ['Rank', formValue.rank || ''],
        ['Position', formValue.position || ''],
         ['Program/Office', formValue.program_office || ''],
        ['Place of Birth', formValue.place_of_birth || ''],
        ['Date of Birth', formValue.date_of_birth || ''],
        ['Home Address', formValue.home_address || ''],
        ['Telephone #', formValue.telephone || ''],
        ['Cellphone #', formValue.phone_number || ''],
        ['Email Address', formValue.email || ''],
        ['Civil Status', formValue.civil_status || ''],
      ];

      personalData.forEach(([label, value]) => {
        doc.setFontSize(11);
        const text = `${label}: ${value}`;
        const split = doc.splitTextToSize(text, 500);
        doc.text(split, 48, y);
        y += split.length * 14;
        if (y > 770) { doc.addPage(); y = 48; }
      });

      // Academic Degrees Section
      doc.setFontSize(13);
      doc.text('B. Academic Degrees', 48, y);
      y += 18;
      
      // Undergraduate
      y = this.addDegreeSectionToPDF(doc, y, 'a. Undergraduate', {
        degree: formValue.undergraduate_degree,
        majorMinor: formValue.undergraduate_major_minor,
        school: formValue.undergraduate_school,
        yearGraduated: formValue.undergraduate_year_graduated,
        awards: formValue.undergraduate_awards,
        specialOrder: formValue.undergraduate_special_order,
      });

      // Graduate
      y = this.addDegreeSectionToPDF(doc, y, 'b. Graduate Studies', {
        degree: formValue.graduate_degree,
        majorMinor: formValue.graduate_major_minor,
        school: formValue.graduate_school,
        yearGraduated: formValue.graduate_year_graduated,
        awards: formValue.graduate_awards,
        specialOrder: formValue.graduate_special_order,
      });

      // Add Post Graduate Studies (PDF)
      doc.setFontSize(12);
      doc.text('c. Post Graduate Studies', 48, y);
      y += 16;
      const pgLines: [string, string][] = [
        ['i. Degree', formValue.post_graduate_degree],
        ['ii. Major/minor', formValue.post_graduate_major_minor],
        ['iii. School Attended', formValue.post_graduate_school],
        ['iv. Year Graduated', formValue.post_graduate_year_graduated],
      ];
      pgLines.forEach(([label, value]) => {
        const chunk = doc.splitTextToSize(`${label}: ${value || ''}`, 500);
        doc.text(chunk, 48, y);
        y += chunk.length * 14;
        if (y > 770) { doc.addPage(); y = 48; }
      });

      // Other Qualifications
      doc.setFontSize(12);
      doc.text('d. Other Qualifications', 48, y);
      y += 16;
      
      (formValue.qualifications || []).forEach((qual: any) => {
        const text = `â€¢ ${qual.title || ''} - School: ${qual.school || ''} | Year/Date: ${qual.yearOrDate || ''}`;
        const split = doc.splitTextToSize(text, 500);
        doc.text(split, 48, y);
        y += split.length * 14;
        if (y > 770) { doc.addPage(); y = 48; }
      });

      // Teaching Experience
      doc.setFontSize(13);
      doc.text('C. Educational and Professional Training', 48, y);
      y += 16;
      
      doc.setFontSize(12);
      doc.text('1. Teaching Experience (FSUU)', 48, y);
      y += 16;
      
      (formValue.teaching_fsuu || []).forEach((teaching: any) => {
        const text = `â€¢ ${teaching.rank_position || ''} - ${teaching.institution || ''} | ${teaching.dates || ''} | ${teaching.years || ''} years`;
        const split = doc.splitTextToSize(text, 500);
        doc.text(split, 48, y);
        y += split.length * 14;
        if (y > 770) { doc.addPage(); y = 48; }
      });

      doc.text('2. Teaching Experience (Outside FSUU)', 48, y);
      y += 16;
      
      (formValue.teaching_outside || []).forEach((teaching: any) => {
        const text = `â€¢ ${teaching.rank_position || ''} - ${teaching.institution || ''} | ${teaching.dates || ''} | ${teaching.years || ''} years`;
        const split = doc.splitTextToSize(text, 500);
        doc.text(split, 48, y);
        y += split.length * 14;
        if (y > 770) { doc.addPage(); y = 48; }
      });

      // Additional Notes
      if (formValue.additional_notes?.trim()) {
        doc.setFontSize(12);
        doc.text('Additional Notes', 48, y);
        y += 16;
        const split = doc.splitTextToSize(formValue.additional_notes, 500);
        doc.text(split, 48, y);
      }

      // Save PDF
      const safeName = this.getSafeFileName(formValue.name);
      doc.save(`${safeName}-personnel-profile.pdf`);
      this.toastrService.success('PDF exported successfully');
    } catch (error) {
      console.error('PDF export error:', error);
      this.toastrService.error('Error exporting PDF');
    } finally {
      this.isExporting = false;
    }
  }

  // Create header with logo and university branding
  private async createHeaderWithLogo(): Promise<Header> {
    try {
      // Try different asset paths for the built Angular app
      const candidates = [
        '/assets/angular/assets/images/headerlogo.png',
        '/assets/images/headerlogo.png', 
        'assets/images/headerlogo.png'
      ];
      let blob: Blob | null = null;
      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (res.ok) { blob = await res.blob(); break; }
        } catch (_) { /* try next */ }
      }
      if (!blob) throw new Error('Logo not found via asset paths');

      const arrayBuffer = await blob.arrayBuffer();
      const imageData = new Uint8Array(arrayBuffer);
      
      // Create image using ImageRun
      const image = new ImageRun({
        data: imageData,
        transformation: { width: Math.round(0.7 * 96), height: Math.round(0.75 * 96) },
        type: 'png',
        floating: {
          horizontalPosition: {
            relative: HorizontalPositionRelativeFrom.COLUMN,
            offset: Math.round(1.33 * 914400),
          },
          verticalPosition: {
            relative: VerticalPositionRelativeFrom.PARAGRAPH,
            offset: Math.round(-0.1 * 914400),
          },
          wrap: { type: TextWrappingType.NONE },
          behindDocument: true,
          allowOverlap: true,
        },
      });

      return new Header({
        children: [
          // Logo and university name side by side
          new Paragraph({
            children: [
              image,
              new TextRun({
                text: '    Father Saturnino Urios University',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // University city
          new Paragraph({
            children: [
              new TextRun({
                text: 'Butuan City',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),

          // Extra blank line
          new Paragraph({
            text: '',
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),

          // Blank line (double space) before accreditation
          new Paragraph({
            text: '',
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // Accreditation line
          new Paragraph({
            children: [
              new TextRun({
                text: 'Accreditation: Philippine Accrediting Association of Schools, Colleges and Universities (PAASCU)',
                font: 'Calibri',
                size: 20, // 10pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // Separator line
          new Paragraph({
            children: [new TextRun({ text: ' ' })],
            border: {
              bottom: {
                color: '000000',
                style: BorderStyle.SINGLE,
                size: 8, // 1pt
                space: 1,
              },
            },
            indent: { start: 0, end: 0 },
            spacing: { before: 0, after: 0 },
          }),
        ],
      });
    } catch (error) {
      console.error('Error loading logo:', error);
      // Fallback to text-based header if image loading fails
      return new Header({
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: 'Father Saturnino Urios University',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Butuan City',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Accreditation: Philippine Accrediting Association of Schools, Colleges and Universities (PAASCU)',
                font: 'Calibri',
                size: 20, // 10pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: '________________________________________________________________________________',
                size: 48,
                bold: true,
              })
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
        ],
      });
    }
  }

  async exportToWord() {
    this.isExporting = true;
    try {
      // Auto-save before export to ensure hyperlinks are persisted
      await this.saveBeforeExportIfNeeded();

      const formValue = this.extendedUserForm.value;
      
      // Create header with logo
      const header = await this.createHeaderWithLogo();
      
      // Prebuild async blocks
      const personalDataTable = await this.createPersonalDataTable(formValue);

      // Create document with logo in header
      const doc = new DocxDocument({
        styles: {
          default: {
            document: {
              run: {
                font: 'Calibri',
                size: 22, // 11pt
                color: '000000',
              },
              paragraph: {
                border: undefined,
              },
            },
          },
        },
        defaultTabStop: convertInchesToTwip(0.25),
        numbering: {
          config: [
            {
              reference: 'alphaTop',
              levels: [
                {
                  level: 0,
                  format: LevelFormat.UPPER_LETTER,
                  text: '%1.',
                  start: 1,
                  alignment: AlignmentType.LEFT,
                  style: {
                    run: { bold: true, font: 'Calibri', size: 22, color: '000000' },
                    paragraph: { indent: { start: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } },
                  },
                  suffix: LevelSuffix.SPACE,
                },
              ],
            },
          ],
        },
        sections: [
          {
            properties: {
              page: {
                size: {
                  width: 12240, // 8.5 inches in twips
                  height: 20160, // 14 inches in twips
                },
                margin: {
                  top: 1440, // 1 inch
                  right: 1152, // 0.8 inch
                  bottom: 2160, // 1.5 inch
                  left: 1152, // 0.8 inch
                  header: convertInchesToTwip(0.5),
                  footer: convertInchesToTwip(0.5),
                },
              },
            },
            headers: {
              default: header,
            },
            children: [

              // Blank line (double space) before Personal Data
              new Paragraph({
               text: '',
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
              }),

              // Personal Data Section (numbered, normal style)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'PERSONAL DATA', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 400 },
              }),
              personalDataTable,
              
              // Academic Degrees Section (numbered)
              new Paragraph({
                text: '',
                 alignment: AlignmentType.CENTER,
                 spacing: { before: 0, after: 0 },
               }),
               
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'ACADEMIC DEGREES', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
                alignment: AlignmentType.JUSTIFIED,
              }),
              ...this.createDegreeSection('a. Undergraduate', {
                degree: formValue.undergraduate_degree,
                majorMinor: formValue.undergraduate_major_minor,
                school: formValue.undergraduate_school,
                yearGraduated: formValue.undergraduate_year_graduated,
                awards: formValue.undergraduate_awards,
                specialOrder: formValue.undergraduate_special_order,
                hyperlink: formValue.undergraduate_degree_hyperlink || null,
              }),
              // Add spacing after undergraduate section
              new Paragraph({
                text: '',
                spacing: { before: 200, after: 0 },
              }),
              ...this.createDegreeSection('b. Graduate Studies', {
                degree: formValue.graduate_degree,
                majorMinor: formValue.graduate_major_minor,
                school: formValue.graduate_school,
                yearGraduated: formValue.graduate_year_graduated,
                awards: formValue.graduate_awards,
                specialOrder: formValue.graduate_special_order,
                hyperlink: formValue.graduate_degree_hyperlink || null,
              }),
              // Add spacing after graduate studies section
              new Paragraph({
                text: '',
                spacing: { before: 200, after: 0 },
              }),
              // Post Graduate Studies (short - 4 lines)
              ...this.createPostGraduateSection('c. Post Graduate Studies', {
                degree: formValue.post_graduate_degree,
                majorMinor: formValue.post_graduate_major_minor,
                school: formValue.post_graduate_school,
                yearGraduated: formValue.post_graduate_year_graduated,
                hyperlink: formValue.post_graduate_degree_hyperlink || null,
              }),

              // Add spacing before Other Qualifications
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 400 },
              }),

              // Other Qualifications Section (re-lettered back to 'd.')
              new Paragraph({
                children: [new TextRun({ text: 'd. Other Qualifications (Proficiency, Vocational, Technical, etc.)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 400, line: 360, lineRule: 'auto' },
                alignment: AlignmentType.JUSTIFIED,
                indent: { start: convertInchesToTwip(0.5) },
              }),
              this.createTableFromArray(
                ['Title', 'School Attended', 'Year/Date'],
                (formValue.qualifications || []).map((q: any) => [q.title || '', q.school || '', q.yearOrDate || '']),
                0.5
              ),

             

              // Add spacing after Other Qualifications table
              new Paragraph({
                text: '',
                spacing: { before: 100, after: 0 },
              }),

              // Educational and Professional Training Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'EDUCATIONAL AND PROFESSIONAL TRAINING', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0 },
              }),
              
              // Teaching Experience FSUU
              new Paragraph({ 
                children: [new TextRun({ text: '1. TEACHING EXPERIENCE (FSUU)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                (formValue.teaching_fsuu || []).map((t: any) => [t.rank_position || '', t.institution || '', t.dates || '', t.years || ''])
              ),
              
              // Teaching Experience Outside FSUU
              new Paragraph({ 
                children: [new TextRun({ text: '2. TEACHING EXPERIENCE (OUTSIDE FSUU)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                (formValue.teaching_outside || []).map((t: any) => [t.rank_position || '', t.institution || '', t.dates || '', t.years || ''])
              ),

              // Professional Experience Section
              new Paragraph({ 
                children: [new TextRun({ text: '3. PROFESSIONAL EXPERIENCE (OTHER THAN TEACHING)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                [] // Empty table for now, can be added later
              ),

              // Examinations Passed Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'EXAMINATION/S PASSED', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Title', 'Rating', 'Year/Date', 'License No.', 'Validity'],
                [] // Empty table for now, can be added later
              ),

              // Productive Scholarships Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'PRODUCTIVE SCHOLARSHIPS (within the last 5 years)', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0 },
              }),
              
              // Seminars and Training
              new Paragraph({ 
                children: [new TextRun({ text: 'SEMINARS AND TRAINING ATTENDED (2017 - 2021)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
                [] // Empty table for now, can be added later
              ),

              // Honors and Awards
              new Paragraph({ 
                children: [new TextRun({ text: 'HONORS AND AWARDS', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
                [] // Empty table for now, can be added later
              ),

              // Professional Organizations
              new Paragraph({ 
                children: [new TextRun({ text: 'MEMBERSHIP IN PROFESSIONAL ORGANIZATIONS', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Organization', 'Designation', 'Inclusive Dates'],
                [] // Empty table for now, can be added later
              ),

              // Scholarship Activities
              new Paragraph({ 
                children: [new TextRun({ text: 'SCHOLARSHIP ACTIVITIES AND CREATIVE EFFORTS (2017 - 2021)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Title/Topic/Activity', 'Designation/Role', 'Inclusive Date/s', 'Venue'],
                [] // Empty table for now, can be added later
              ),

              // Paper Presentations
              new Paragraph({ 
                children: [new TextRun({ text: 'PAPER PRESENTATIONS (2017 - 2021)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Title of Paper', 'Conference/Organizer', 'Venue and Date'],
                [] // Empty table for now, can be added later
              ),

              // Publications
              new Paragraph({ 
                children: [new TextRun({ text: 'LIST OF PUBLICATIONS (2017 - 2021)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Author/s', 'Title', 'Publication', 'Year Published'],
                [] // Empty table for now, can be added later
              ),

              // Community Involvement Section (numbered)
              new Paragraph({
                children: [new TextRun({ text: 'INVOLVEMENT IN COMMUNITY, BUSINESS AND INDUSTRY (2017 - 2021)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              
              // On Campus
              new Paragraph({ 
                children: [new TextRun({ text: '1. ON CAMPUS', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Name of Activity', 'Role', 'Inclusive Date/s'],
                [] // Empty table for now, can be added later
              ),

              // Off Campus
              new Paragraph({ 
                children: [new TextRun({ text: '2. OFF CAMPUS', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              this.createTableFromArray(
                ['Name of Activity', 'Name of Agency/Organization/Institution', 'Nature of Activity', 'Role', 'Inclusive Dates'],
                [] // Empty table for now, can be added later
              ),

              // Subjects Taught Section
              new Paragraph({ 
                children: [new TextRun({ text: 'SUBJECTS/ UNITS TAUGHT', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 0 },
              }),
              new Paragraph({ 
                text: 'Semester: _________________', 
                spacing: { after: 200 },
                alignment: AlignmentType.LEFT,
              }),
              new Paragraph({ 
                text: 'School Year: _________________', 
                spacing: { after: 200 },
                alignment: AlignmentType.LEFT,
              }),
              this.createSubjectsTable(),

              // Additional Notes
              ...(formValue.additional_notes?.trim()
                ? [
                    new Paragraph({ 
                      text: 'Additional Notes', 
                      heading: HeadingLevel.HEADING_2,
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({ 
                      text: formValue.additional_notes,
                      spacing: { before: 0, after: 0 },
                    })
                  ]
                : []),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const safeName = this.getSafeFileName(formValue.name);
      this.downloadBlob(blob, `${safeName}-FSUU-Personnel-Profile.docx`);
      this.toastrService.success('FSUU Personnel Profile exported successfully');
    } catch (error) {
      console.error('Word export error:', error);
      this.toastrService.error('Error exporting Word document');
    } finally {
      this.isExporting = false;
    }
  }

  // Helper methods for PDF export
  private addDegreeSectionToPDF(doc: jsPDF, y: number, title: string, degree: any): number {
    doc.setFontSize(12);
    doc.text(title, 48, y);
    y += 14;
    
    const lines: [string, string][] = [
      ['Degree', degree.degree],
      ['Major/minor', degree.majorMinor],
      ['School Attended', degree.school],
      ['Year Graduated', degree.yearGraduated],
      ['Awards Received', degree.awards],
      ['Special Order no.', degree.specialOrder],
    ];
    
    lines.forEach(([key, value]) => {
      const chunk = doc.splitTextToSize(`${key}: ${value || ''}`, 500);
      doc.text(chunk, 48, y);
      y += chunk.length * 14;
      if (y > 770) { doc.addPage(); y = 48; }
    });
    
    return y;
  }



  private getSafeFileName(name: string): string {
    const safeName = (name || 'personnel-profile').trim().replace(/[^\w\-]+/g, '_');
    return safeName;
  }

  private downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  changePassword(): void {
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: Object.assign({}, this.user.user),
    });
  }

  openHyperlinkModal(degreeType: string): void {
    // Ensure form is loaded before accessing values
    if (!this.extendedUserForm) {
      console.error('Form not initialized yet');
      return;
    }

    // Map degree type to form control name
    let formControlName = '';
    if (degreeType === 'undergraduate_degree') {
      formControlName = 'undergraduate_degree_hyperlink';
    } else if (degreeType === 'graduate_degree') {
      formControlName = 'graduate_degree_hyperlink';
    } else if (degreeType === 'post_graduate_degree') {
      formControlName = 'post_graduate_degree_hyperlink';
    }

    const formControl = this.extendedUserForm.get(formControlName);
    if (!formControl) {
      console.error(`Form control ${formControlName} not found`);
      return;
    }

    const currentUrl = formControl.value || '';
    console.log(`Opening hyperlink modal for ${degreeType}`);
    console.log(`Form control value:`, currentUrl);
    console.log(`Form control object:`, formControl);
    console.log(`All form values:`, this.extendedUserForm.value);

    const dialogRef = this.dialog.open(HyperlinkModalComponent, {
      width: '400px',
      data: {
        title: `Add Hyperlink for ${degreeType.replace('_', ' ').toUpperCase()}`,
        currentUrl: currentUrl
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result !== null && result.trim()) {
        // Update the hyperlink URL for this specific degree type
        this.extendedUserForm.patchValue({
          [formControlName]: result.trim()
        });
        console.log(`Updated ${formControlName} with:`, result.trim());
      } else if (result === null) {
        // User cancelled, do nothing
      } else {
        // Empty result, clear the hyperlink
        this.extendedUserForm.patchValue({
          [formControlName]: null
        });
      }
    });
  }



  // Helper function to format date for Word document (MM/DD/YYYY â†’ Month Day, Year)
  private formatDateForWord(dateString: string): string {
    if (!dateString) return "";

    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString; // Return original if invalid date

      const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];

      const month = months[date.getMonth()];
      const day = date.getDate();
      const year = date.getFullYear();

      return `${month} ${day}, ${year}`;
    } catch (error) {
      return dateString; // Return original if formatting fails
    }
  }

  // Create personal data form using clean table structure with tabs and underlines
  private async createPersonalDataTable(formValue: any): Promise<Table> {
    // Attempt to resolve a 2x2in (192x192px) profile picture
    const photoParagraphs: Paragraph[] = [];
    try {
      let blob: Blob | null = null;
      if (this.selectedProfilePicture) {
        blob = this.selectedProfilePicture;
      } else {
        const urlCandidate = (typeof this.profilePictureUrl === 'string' && this.profilePictureUrl)
          ? this.profilePictureUrl as string
          : (formValue.profile_picture || '');
        if (urlCandidate) {
          const response = await fetch(urlCandidate, { cache: 'no-cache' });
          if (response.ok) {
            blob = await response.blob();
          }
        }
      }

      if (blob) {
        const buffer = await blob.arrayBuffer();
        const mime = (blob as any).type || '';
        const imgType: 'jpg' | 'png' | 'gif' | 'bmp' | 'svg' =
          mime.includes('png') ? 'png' :
          (mime.includes('jpeg') || mime.includes('jpg')) ? 'jpg' :
          mime.includes('gif') ? 'gif' :
          mime.includes('bmp') ? 'bmp' : 'png';
        const imageRun = new ImageRun({
          data: new Uint8Array(buffer),
          transformation: { width: 192, height: 192 },
          type: imgType,
        });
        photoParagraphs.push(new Paragraph({
          children: [imageRun],
          alignment: AlignmentType.CENTER,
        }));
      }
    } catch (_) {
      // Fallback to placeholder if loading fails
    }

    if (photoParagraphs.length === 0) {
      photoParagraphs.push(
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Photo", size: 22 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '2" x 2"', size: 22 })] })
      );
    }

    return new Table({
      width: {
        size: 100,
        type: WidthType.PERCENTAGE,
      },
      margins: { left: 360 }, // Indent to align with "A. " from numbering
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      },
      rows: [
        // Name row
        new TableRow({
          children: [
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Name:", size: 22 }),
                    new TextRun({ text: "\t\t\t\t" }),
                    new TextRun({
                    text: formValue.name || "________________________________",
                    bold: true,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 30, type: WidthType.PERCENTAGE },
              rowSpan: 7,
              children: photoParagraphs,
              borders: photoParagraphs.length === 1 ? {
                top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              } : {
                top: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                left: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                right: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
              },
            }),
          ],
        }),

        // Rank row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Rank:", size: 22 }),
                    new TextRun({ text: "\t\t\t\t" }),
                    new TextRun({
                      text: formValue.rank || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Position row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Position:", size: 22 }),
                    new TextRun({ text: "\t\t\t" }),
                    new TextRun({
                      text: formValue.position || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Program/Office row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Program/Office:", size: 22 }),
                    new TextRun({ text: "\t" }),
                    new TextRun({
                      text: formValue.program_office || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Place of Birth row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Place of Birth:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.place_of_birth || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Date of Birth row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Date of Birth:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: this.formatDateForWord(formValue.date_of_birth) || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

         // Home Address row (single cell with multiple lines)
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Home Address:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.home_address || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { after: 200 },
                  children: [
                    new TextRun({ text: "", size: 22 }),
                    new TextRun({ text: "\t\t\t\t\t" }),
                    new TextRun({
                      text: "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        

        // Telephone row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Telephone #:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.telephone || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Cellphone row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Cellphone #:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.phone_number || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Email Address row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Email Address:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.email || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Civil Status row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Civil Status:", size: 22 }),
                    new TextRun({ text: "\t\t\t" }),
                    new TextRun({
                      text: formValue.civil_status || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  // Create degree section with Roman numerals and blank lines
  private createDegreeSection(title: string, degree: any) {
    const hyperlink = degree.hyperlink;
    return [
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: title, 
            font: 'Calibri',
            size: 22, // 11pt
            bold: false,
          }),
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.5) },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: 'i. Degree: ',
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t\t\t" }),
          ...(hyperlink && degree.degree ?
            [new ExternalHyperlink({
              children: [new TextRun({
                text: degree.degree,
                font: 'Calibri',
                size: 22, // 11pt
                bold: true,
                color: '0000FF', // Blue color
              })],
              link: hyperlink,
            })] :
            [new TextRun({
              text: degree.degree || '_____________________________',
              font: 'Calibri',
              size: 22, // 11pt
              bold: true,
            })]
          )
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'ii. Major/minor: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ 
            text: degree.majorMinor || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'iii. School Attended: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.school || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'iv. Year Graduated: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.yearGraduated || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'v. Awards Received: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.awards || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'vi. Special Order no: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.specialOrder || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    ];
  }

  // Create short post graduate section (degree, major/minor, school, year only)
  private createPostGraduateSection(title: string, degree: any) {
    const hyperlink = degree.hyperlink;
    return [
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: title, 
            font: 'Calibri',
            size: 22, // 11pt
            bold: false,
          }),
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.5) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'i. Degree :', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t\t" }),
          ...(hyperlink && degree.degree ?
            [new ExternalHyperlink({
              children: [new TextRun({
                text: degree.degree,
                font: 'Calibri',
                size: 22,
                bold: true,
                color: '0000FF', // Blue color
              })],
              link: hyperlink,
            })] :
            [new TextRun({
              text: degree.degree || '_____________________________',
              font: 'Calibri',
              size: 22,
              bold: true,
            })]
          )
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'ii. Major/minor:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ text: degree.majorMinor || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'iii. School Attended:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: degree.school || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'iv. Year Graduated:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: degree.yearGraduated || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360 },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    ];
  }

  // Create table with proper headers and empty rows for data entry
  private createTableFromArray(headers: string[], rows: string[][], indent?: number) {
    const headerRow = new TableRow({
      children: headers.map(h => new TableCell({
        width: { size: 100 / headers.length, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ 
          children: [new TextRun({ 
            text: h, 
            bold: true,
            font: 'Calibri',
            size: 22, // 11pt
          })],
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
        })],
        margins: { top: 100, bottom: 100, left: 100, right: 100 },
      })),
    });

    // Create 3 empty rows for data entry (matching the template)
    const emptyRows = Array(3).fill(null).map(() =>
      new TableRow({
        children: headers.map(() => new TableCell({ 
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        })),
      })
    );

    // If we have actual data, replace empty rows
    const bodyRows = rows.length > 0 
      ? rows.map(r =>
          new TableRow({
            children: r.map(cell =>
              new TableCell({
                children: [new Paragraph({
                  children: [new TextRun({
                    text: cell || '',
                    font: 'Calibri',
                    size: 22, // 11pt
                  })],
                  spacing: { before: 0, after: 0 },
                })],
                margins: { top: 100, bottom: 100, left: 100, right: 100 },
              })
            ),
          })
        )
      : emptyRows;

    return new Table({
      width: { size: 93, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
      indent: {
        size: indent ? convertInchesToTwip(indent) : 0,
        type: WidthType.DXA
      },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
      },
    });
  }

  // Create subjects taught table with complex header
  private createSubjectsTable() {
    const headerRow = new TableRow({
      children: [
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'General Education Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Professional Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Professional Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
      ],
    });

    const dataRow = new TableRow({
      children: [
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
      ],
    });

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, dataRow],
      margins: { top: 200, bottom: 400 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
      },
    });
  }
}