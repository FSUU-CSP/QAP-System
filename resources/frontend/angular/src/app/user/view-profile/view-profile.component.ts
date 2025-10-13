import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { User } from '@core/domain-classes/user';
import { UserProfile } from '@core/domain-classes/user-profile';
import { CommonError } from '@core/error-handler/common-error';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { UserService } from '../user.service';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-view-profile',
  templateUrl: './view-profile.component.html',
  styleUrls: ['./view-profile.component.scss'],
})
export class ViewProfileComponent extends BaseComponent implements OnInit {
  user: User;
  userProfile: UserProfile;
  isLoading = false;
  isGeneratingProfile = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService,
    private toastrService: ToastrService,
    private translationService: TranslationService,
    private commonDialogService: CommonDialogService,
    private http: HttpClient
  ) {
    super();
  }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      const userId = params['id'];
      if (userId) {
        this.loadUserProfile(userId);
      }
    });
  }

  loadUserProfile(userId: string): void {
    this.isLoading = true;
    console.log('Loading user profile for ID:', userId);

    // First get the user basic info
    this.sub$.sink = this.userService.getUser(userId).subscribe(
      (userData: User | CommonError) => {
        if (userData instanceof Object && 'id' in userData) {
          this.user = userData as User;
          console.log('User data loaded:', this.user);

          // Then get the profile data
          this.http.get<any>(`user/${userId}/profile`).subscribe({
            next: (res) => {
              console.log('Profile response received:', res);
              this.isLoading = false;

              // Handle both response formats: user_profile (expected) and userProfile (actual)
              let profileData = null;
              if (res.user_profile) {
                profileData = res.user_profile;
                console.log('Using user_profile format');
              } else if (res.userProfile) {
                profileData = res.userProfile;
                console.log('Using userProfile format');
              } else if (res) {
                // If the response is directly the profile data
                profileData = res;
                console.log('Using direct profile data format');
              }

              if (profileData) {
                console.log('User profile data:', profileData);

                // Map camelCase fields from backend to snake_case expected by interface
                const mappedProfileData = {
                  id: profileData.id,
                  user_id: profileData.userId,
                  name: profileData.name,
                  email: profileData.email,
                  phone_number: profileData.phoneNumber || profileData.phone_number,
                  rank: profileData.rank,
                  position: profileData.position,
                  program_office: profileData.programOffice || profileData.program_office,
                  place_of_birth: profileData.placeOfBirth || profileData.place_of_birth,
                  date_of_birth: profileData.dateOfBirth || profileData.date_of_birth,
                  home_address: profileData.homeAddress || profileData.home_address,
                  telephone: profileData.telephone,
                  civil_status: profileData.civilStatus || profileData.civil_status,
                  profile_picture: profileData.profilePicture || profileData.profile_picture,
                  // Academic degrees
                  undergraduate_degree: profileData.undergraduateDegree || profileData.undergraduate_degree,
                  undergraduate_major_minor: profileData.undergraduateMajorMinor || profileData.undergraduate_major_minor,
                  undergraduate_school: profileData.undergraduateSchool || profileData.undergraduate_school,
                  undergraduate_year_graduated: profileData.undergraduateYearGraduated || profileData.undergraduate_year_graduated,
                  undergraduate_awards: profileData.undergraduateAwards || profileData.undergraduate_awards,
                  undergraduate_special_order: profileData.undergraduateSpecialOrder || profileData.undergraduate_special_order,
                  graduate_degree: profileData.graduateDegree || profileData.graduate_degree,
                  graduate_major_minor: profileData.graduateMajorMinor || profileData.graduate_major_minor,
                  graduate_school: profileData.graduateSchool || profileData.graduate_school,
                  graduate_year_graduated: profileData.graduateYearGraduated || profileData.graduate_year_graduated,
                  graduate_awards: profileData.graduateAwards || profileData.graduate_awards,
                  graduate_special_order: profileData.graduateSpecialOrder || profileData.graduate_special_order,
                  post_graduate_degree: profileData.postGraduateDegree || profileData.post_graduate_degree,
                  post_graduate_major_minor: profileData.postGraduateMajorMinor || profileData.post_graduate_major_minor,
                  post_graduate_school: profileData.postGraduateSchool || profileData.post_graduate_school,
                  post_graduate_year_graduated: profileData.postGraduateYearGraduated || profileData.post_graduate_year_graduated,
                  post_graduate_awards: profileData.postGraduateAwards || profileData.post_graduate_awards,
                  post_graduate_special_order: profileData.postGraduateSpecialOrder || profileData.post_graduate_special_order,
                  additional_notes: profileData.additionalNotes || profileData.additional_notes,
                  // Arrays
                  qualifications: profileData.qualifications || [],
                  teaching_fsuu: profileData.teachingFsuu || profileData.teaching_fsuu || [],
                  teaching_outside: profileData.teachingOutside || profileData.teaching_outside || [],
                  professional_experience: profileData.professionalExperience || profileData.professional_experience || [],
                  examinations_passed: profileData.examinationsPassed || profileData.examinations_passed || [],
                  productive_scholarships: profileData.productiveScholarships || profileData.productive_scholarships || [],
                  seminars_training: profileData.seminarsTraining || profileData.seminars_training || [],
                  honors_awards: profileData.honorsAwards || profileData.honors_awards || [],
                  professional_organizations: profileData.professionalOrganizations || profileData.professional_organizations || [],
                  scholarship_activities: profileData.scholarshipActivities || profileData.scholarship_activities || [],
                  paper_presentations: profileData.paperPresentations || profileData.paper_presentations || [],
                  publications: profileData.publications || [],
                  community_on_campus: profileData.communityOnCampus || profileData.community_on_campus || [],
                  community_off_campus: profileData.communityOffCampus || profileData.community_off_campus || [],
                  subjects_taught: profileData.subjectsTaught || profileData.subjects_taught || [],
                  short_courses: profileData.shortCourses || profileData.short_courses || [],
                  // Semester and School Year
                  semester: profileData.semester,
                  school_year: profileData.schoolYear || profileData.school_year,
                  // Hyperlinks
                  undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || profileData.undergraduate_degree_hyperlink,
                  graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || profileData.graduate_degree_hyperlink,
                  post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || profileData.post_graduate_degree_hyperlink,
                  created_at: profileData.createdAt || profileData.created_at,
                  updated_at: profileData.updatedAt || profileData.updated_at,
                };

                console.log('Mapped profile data:', mappedProfileData);
                this.userProfile = mappedProfileData as UserProfile;
              } else {
                console.warn('No profile data found in response');
                this.userProfile = {} as UserProfile;
              }
            },
            error: (error) => {
              console.error('Error loading profile:', error);
              this.isLoading = false;
              this.toastrService.error('Error loading user profile');
            }
          });
        } else {
          this.isLoading = false;
          this.toastrService.error('User not found');
          this.router.navigate(['/users']);
        }
      },
      (err: CommonError) => {
        this.isLoading = false;
        if (err.messages && err.messages.length > 0) {
          err.messages.forEach((msg) => {
            this.toastrService.error(msg);
          });
        } else {
          this.toastrService.error('Error loading user data');
        }
        this.router.navigate(['/users']);
      }
    );
  }

  generateProfile(): void {
    if (!this.user || !this.userProfile) {
      this.toastrService.error('No user profile data to generate.');
      return;
    }
    const name = `${this.user.firstName || ''} ${this.user.lastName || ''}`.trim();
    const title = 'Generate Profile';
    const message = `Are you sure you want to generate ${name ? name + "'s" : 'this'} profile?`;
    this.commonDialogService.confirmDialog(title, message, 'Generate', 'Cancel').subscribe(result => {
      if (result === true) {
        this.isGeneratingProfile = true;
        setTimeout(() => {
          const profileData = {
            user: this.user,
            userProfile: this.userProfile
          };
          const json = JSON.stringify(profileData, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `user-profile-${this.user.userName || this.user.id}.json`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          this.isGeneratingProfile = false;
          this.toastrService.success(this.translationService.getValue('PROFILE_DOWNLOADED_SUCCESSFULLY'));
        }, 800);
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/users']);
  }

  hasProductiveScholarshipsData(): boolean {
    if (!this.userProfile.productive_scholarships || this.userProfile.productive_scholarships.length === 0) {
      return false;
    }

    return this.userProfile.productive_scholarships.some(scholarship =>
      scholarship.title ||
      scholarship.activityEvent || scholarship.activity_event ||
      scholarship.sponsor ||
      scholarship.venueDate || scholarship.venue_date
    );
  }

  // Helper method to check if array has any non-empty data
  hasArrayData(array: any[] | null | undefined): boolean {
    if (!array || !Array.isArray(array) || array.length === 0) {
      return false;
    }

    return array.some(item => {
      if (!item || typeof item !== 'object') return false;

      return Object.values(item).some(value =>
        value !== null &&
        value !== undefined &&
        value !== '' &&
        value !== 0 &&
        value !== false
      );
    });
  }
} 