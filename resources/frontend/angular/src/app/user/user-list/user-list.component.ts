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
    private translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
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
    this.sub$.sink = this.commonService.getUsers().subscribe(
      (data: User[]) => {
        this.isLoadingResults = false;
        this.users = data;
        this.filteredUsers = [...this.users];
        this.applyFilters();
      },
      (err: CommonError) => {
        err.messages.forEach((msg) => {
          this.toastrService.error(msg);
          this.isLoadingResults = false;
        });
      }
    );
  }

  getDepartments(): void {
    this.sub$.sink = this.userService.getPublicDepartments().subscribe(
      (result: Department[] | CommonError) => {
        if (Array.isArray(result)) {
          this.departments = result.filter(dept => dept.isActive);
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
    this.applyFilters();
  }

  onDepartmentChange(departmentId: string): void {
    this.selectedDepartmentId = departmentId;
    this.applyFilters();
  }

  applyFilters(): void {
    let filtered = [...this.users];

    // Filter by name (first name or last name)
    if (this.searchName && this.searchName.trim()) {
      const searchTerm = this.searchName.toLowerCase().trim();
      filtered = filtered.filter(user => 
        (user.firstName && user.firstName.toLowerCase().includes(searchTerm)) ||
        (user.lastName && user.lastName.toLowerCase().includes(searchTerm)) ||
        (user.firstName && user.lastName && 
         `${user.firstName} ${user.lastName}`.toLowerCase().includes(searchTerm))
      );
    }

    // Filter by department
    if (this.selectedDepartmentId && this.selectedDepartmentId !== '') {
      filtered = filtered.filter(user => 
        user.departmentId === this.selectedDepartmentId
      );
    }

    this.filteredUsers = filtered;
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
