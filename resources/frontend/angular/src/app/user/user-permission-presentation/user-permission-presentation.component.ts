import { Component, EventEmitter, Input, Output } from '@angular/core';
import { User } from '@core/domain-classes/user';
import { TranslationService } from '@core/services/translation.service';
import { Page } from '@core/domain-classes/page';
import { BaseComponent } from 'src/app/base.component';
import { Action } from '@core/domain-classes/action';
import { MatCheckboxChange } from '@angular/material/checkbox';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';

@Component({
  selector: 'app-user-permission-presentation',
  templateUrl: './user-permission-presentation.component.html',
  styleUrls: ['./user-permission-presentation.component.css'],
})
export class UserPermissionPresentationComponent extends BaseComponent {
  @Input() pages: Page[];
  @Input() user: User;
  @Output() manageUserClaimAction: EventEmitter<User> =
    new EventEmitter<User>();
  step = 0;
  constructor(public translationService: TranslationService) {
    super();
  }

  checkPermission(actionId: string): boolean {
    if (!this.user || !this.user.userClaims) {
      return false;
    }
    const pageAction = this.user.userClaims.find(
      (c) => c.actionId === actionId
    );
    if (pageAction) {
      return true;
    } else {
      return false;
    }
  }

  onPermissionChange(flag: MatSlideToggleChange, page: Page, action: Action) {
    if (!this.user) return;
    
    if (!this.user.userClaims) {
      this.user.userClaims = [];
    }
    
    if (flag.checked) {
      this.user.userClaims.push({
        userId: this.user.id,
        claimType: action.code,
        claimValue: '',
        actionId: action.id,
      });
    } else {
      const roleClaimToRemove = this.user.userClaims.find(
        (c) => c.actionId === action.id
      );
      const index = this.user.userClaims.indexOf(roleClaimToRemove, 0);
      if (index > -1) {
        this.user.userClaims.splice(index, 1);
      }
    }
  }

  onPageSelect(event: MatCheckboxChange, page: Page) {
    if (!this.user) return;
    
    if (!this.user.userClaims) {
      this.user.userClaims = [];
    }
    
    if (event.checked) {
      page.pageActions.forEach((action) => {
        if (!this.checkPermission(action.id)) {
          this.user.userClaims.push({
            userId: this.user.id,
            claimType: action.code,
            claimValue: '',
            actionId: action.id,
          });
        }
      });
    } else {
      const actions = page.pageActions?.map((c) => c.id);
      this.user.userClaims = this.user.userClaims.filter(
        (c) => actions.indexOf(c.actionId) < 0
      );
    }
  }

  saveUserClaim() {
    this.manageUserClaimAction.emit(this.user);
  }

  selecetAll(event: MatCheckboxChange) {
    if (!this.user) return;
    
    if (!this.user.userClaims) {
      this.user.userClaims = [];
    }
    
    if (event.checked) {
      this.pages.forEach((page) => {
        page.pageActions.forEach((action) => {
          if (!this.checkPermission(action.id)) {
            this.user.userClaims.push({
              userId: this.user.id,
              claimType: action.code,
              claimValue: '',
              actionId: action.id,
            });
          }
        });
      });
    } else {
      this.user.userClaims = [];
    }
  }

  /**
   * Check if all permissions are selected
   */
  isAllSelected(): boolean {
    if (!this.user || !this.user.userClaims || !this.pages) {
      return false;
    }
    
    const totalActions = this.pages.reduce((total, page) => total + (page.pageActions?.length || 0), 0);
    const selectedActions = this.user.userClaims.length;
    
    return totalActions > 0 && selectedActions === totalActions;
  }

  /**
   * Check if a specific page is fully selected
   */
  isPageSelected(page: Page): boolean {
    if (!this.user || !this.user.userClaims || !page.pageActions) {
      return false;
    }
    
    const pageActionIds = page.pageActions.map(action => action.id);
    const selectedPageActions = this.user.userClaims.filter(claim => 
      pageActionIds.includes(claim.actionId)
    );
    
    return pageActionIds.length > 0 && selectedPageActions.length === pageActionIds.length;
  }
}
