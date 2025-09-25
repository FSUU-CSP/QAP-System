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
        this.userProfile = data.userProfile as UserProfile;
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
          rank: this.userProfile.rank,
          position: this.userProfile.position,
          program_office: this.userProfile.program_office,
          civil_status: this.userProfile.civil_status,
          place_of_birth: this.userProfile.place_of_birth,
          date_of_birth: this.userProfile.date_of_birth,
          home_address: this.userProfile.home_address,
          telephone: this.userProfile.telephone,
          profile_picture: this.userProfile.profile_picture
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