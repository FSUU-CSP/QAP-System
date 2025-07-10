import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { User } from '@core/domain-classes/user';
import { UserProfile } from '@core/domain-classes/user-profile';
import { CommonError } from '@core/error-handler/common-error';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { UserService } from '../user.service';

@Component({
  selector: 'app-generate-profile',
  templateUrl: './generate-profile.component.html',
  styleUrls: ['./generate-profile.component.scss'],
})
export class GenerateProfileComponent extends BaseComponent implements OnInit {
  user: User;
  userProfile: UserProfile;
  isLoading = false;
  isGenerating = false;
  generatedProfile: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService,
    private toastrService: ToastrService,
    private translationService: TranslationService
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
    this.sub$.sink = this.userService.getUserProfile(userId).subscribe(
      (data: any) => {
        this.isLoading = false;
        this.user = data.user;
        this.userProfile = this.mapUserProfileToCamelCase(data.userProfile) as UserProfile;
      },
      (err: CommonError) => {
        this.isLoading = false;
        err.messages.forEach((msg) => {
          this.toastrService.error(msg);
        });
        this.router.navigate(['/users']);
      }
    );
  }

  mapUserProfileToCamelCase(profile: any): UserProfile {
    if (!profile) return null;
    return {
      ...profile,
      rankPosition: profile.rank_position,
      programOffice: profile.program_office,
      placeOfBirth: profile.place_of_birth,
      dateOfBirth: profile.date_of_birth,
      homeAddress: profile.home_address,
      civilStatus: profile.civil_status,
      profilePicture: profile.profile_picture,
    };
  }

  generateProfile(): void {
    if (!this.user) return;
    
    this.isGenerating = true;
    // Simulate profile generation - in a real app, this would call an API
    setTimeout(() => {
      this.generatedProfile = {
        userId: this.user.id,
        userName: this.user.userName,
        fullName: `${this.user.firstName} ${this.user.lastName}`,
        email: this.user.email,
        phoneNumber: this.user.phoneNumber,
        department: this.user.department?.name || 'Not Assigned',
        status: this.user.isDeleted ? 'Inactive' : 'Active',
        profileGeneratedAt: new Date(),
        summary: `Profile report for ${this.user.firstName} ${this.user.lastName}`,
        basicInformation: {
          firstName: this.user.firstName,
          lastName: this.user.lastName,
          email: this.user.email,
          userName: this.user.userName,
          phoneNumber: this.user.phoneNumber,
          department: this.user.department?.name || 'Not Assigned',
          departmentCode: this.user.department?.code || 'N/A',
          status: this.user.isDeleted ? 'Inactive' : 'Active'
        },
        credentialProfile: this.userProfile ? {
          name: this.userProfile.name,
          rankPosition: this.userProfile.rankPosition,
          programOffice: this.userProfile.programOffice,
          civilStatus: this.userProfile.civilStatus,
          placeOfBirth: this.userProfile.placeOfBirth,
          dateOfBirth: this.userProfile.dateOfBirth,
          homeAddress: this.userProfile.homeAddress,
          telephone: this.userProfile.telephone,
          profilePicture: this.userProfile.profilePicture
        } : null,
        activities: [
          { type: 'Profile Generated', date: new Date(), description: 'Profile report was generated' },
          { type: 'Profile Updated', date: new Date(), description: 'Profile information was last updated' }
        ]
      };
      this.isGenerating = false;
      this.toastrService.success(this.translationService.getValue('PROFILE_GENERATED_SUCCESSFULLY'));
    }, 2000);
  }

  downloadProfile(): void {
    if (!this.generatedProfile) return;
    
    const profileData = JSON.stringify(this.generatedProfile, null, 2);
    const blob = new Blob([profileData], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `user-profile-${this.user.userName}-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    
    this.toastrService.success(this.translationService.getValue('PROFILE_DOWNLOADED_SUCCESSFULLY'));
  }

  goBack(): void {
    this.router.navigate(['/users']);
  }
} 