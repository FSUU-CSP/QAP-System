import { Component, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { Department } from '@core/domain-classes/user';
import { CommonError } from '@core/error-handler/common-error';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { UserService } from '../../user/user.service';

@Component({
  selector: 'app-department-list',
  templateUrl: './department-list.component.html',
  styleUrls: ['./department-list.component.scss'],
})
export class DepartmentListComponent extends BaseComponent implements OnInit {
  departments: Department[] = [];
  displayedColumns: string[] = [
    'action',
    'name',
    'code',
    'description',
    'userCount',
  ];
  isLoadingResults = false;

  constructor(
    private userService: UserService,
    private toastrService: ToastrService,
    private commonDialogService: CommonDialogService,
    private dialog: MatDialog,
    private router: Router,
    private translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.getDepartments();
  }

  getDepartments(): void {
    this.isLoadingResults = true;
    this.sub$.sink = this.userService.getDepartments().subscribe(
      (data: Department[]) => {
        this.isLoadingResults = false;
        this.departments = data;
      },
      (err: CommonError) => {
        err.messages.forEach((msg) => {
          this.toastrService.error(msg);
          this.isLoadingResults = false;
        });
      }
    );
  }

  editDepartment(departmentId: string) {
    this.router.navigate(['/departments/edit', departmentId]);
  }

  viewUsers(departmentId: string) {
    this.router.navigate(['/departments/users', departmentId]);
  }
} 