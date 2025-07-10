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
    private commonDialogService: CommonDialogService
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
        if (data && data.user) {
          this.user = data.user;
          this.userProfile = data.userProfile;
        } else {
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
          this.toastrService.error('Error loading user profile');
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
} 