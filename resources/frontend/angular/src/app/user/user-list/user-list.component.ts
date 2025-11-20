import { Component, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { User } from '@core/domain-classes/user';
import { Department } from '@core/domain-classes/department';
import { CommonError } from '@core/error-handler/common-error';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { ResetPasswordComponent } from '../reset-password/reset-password.component';
import { UserService } from '../user.service';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-user-list',
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.scss'],
})
export class UserListComponent extends BaseComponent implements OnInit {
  users: User[] = [];
  filteredUsers: User[] = [];
  departments: Department[] = [];
  searchName: string = '';
  selectedDepartmentId: string = '';
  // Pagination state
  pageIndex = 0;
  pageSize = 10;
  total = 0;
  currentDepartmentId: string | null = null;
  displayedColumns: string[] = [
    'action',
    'email',
    'firstName',
    'lastName',
    'phoneNumber',
    'department',
  ];
  isLoadingResults = false;
  constructor(
    private userService: UserService,
    private toastrService: ToastrService,
    private commonService: CommonService,
    private commonDialogService: CommonDialogService,
    private dialog: MatDialog,
    private router: Router,
    private translationService: TranslationService,
    private securityService: SecurityService
  ) {
    super();
  }

  ngOnInit(): void {
    try {
      const auth = this.securityService.getUserDetail();
      this.currentDepartmentId = auth?.user?.departmentId || null;
    } catch { this.currentDepartmentId = null; }
    this.getUsers();
    this.getDepartments();
  }

  deleteUser(user: User) {
    this.sub$.sink = this.commonDialogService
      .deleteConformationDialog(
        this.translationService.getValue('ARE_YOU_SURE_YOU_WANT_TO_DELETE'),
        user.userName
      )
      .subscribe((isTrue: boolean) => {
        if (isTrue) {
          this.sub$.sink = this.userService
            .deleteUser(user.id)
            .subscribe(() => {
              this.toastrService.success(
                this.translationService.getValue('USER_DELETED_SUCCESSFULLY')
              );
              this.getUsers();
            });
        }
      });
  }

  getUsers(): void {
    this.isLoadingResults = true;
    const skip = this.pageIndex * this.pageSize;
    this.sub$.sink = this.commonService.getUsersPaged({
      skip,
      pageSize: this.pageSize,
      search: (this.searchName || '').trim() || undefined,
      departmentId: (this.selectedDepartmentId || undefined) as any
    }).subscribe(
      (resp: any) => {
        this.isLoadingResults = false;
        const items: User[] = resp?.items || [];
        this.total = Number(resp?.total || items.length || 0);
        this.users = items;
        this.filteredUsers = items;
      },
      (err: CommonError) => {
        try { err.messages.forEach((m) => this.toastrService.error(m)); } catch {}
        this.isLoadingResults = false;
      }
    );
  }

  getDepartments(): void {
    this.sub$.sink = this.userService.getPublicDepartments().subscribe(
      (result: Department[] | CommonError) => {
        if (Array.isArray(result)) {
          const active = result.filter(dept => dept.isActive);
          if (this.currentDepartmentId) {
            this.departments = active.map(d => ({ ...d, disabled: d.id !== this.currentDepartmentId } as any));
            // Default selection to current department
            this.selectedDepartmentId = this.currentDepartmentId;
          } else {
            this.departments = active;
          }
        } else {
          console.error('Error loading departments:', result);
        }
      },
      (err: CommonError) => {
        console.error('Error loading departments:', err);
      }
    );
  }

  onSearchChange(): void {
    this.pageIndex = 0;
    this.getUsers();
  }

  onDepartmentChange(departmentId: string): void {
    this.selectedDepartmentId = departmentId;
    this.pageIndex = 0;
    this.getUsers();
  }

  // Pagination event
  onPage(event: any) {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.getUsers();
  }

  resetPassword(user: User): void {
    this.dialog.open(ResetPasswordComponent, {
      width: '350px',
      data: Object.assign({}, user),
    });
  }

  editUser(userId: string) {
    this.router.navigate(['/users/manage', userId]);
  }
  userPermission(userId: string) {
    this.router.navigate(['/users/permission', userId]);
  }

  viewProfile(userId: string) {
    this.router.navigate(['/users/profile', userId]);
  }

  generateProfile(userId: string) {
    this.router.navigate(['/users/generate-profile', userId]);
  }
}
