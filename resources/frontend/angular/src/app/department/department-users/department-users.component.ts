import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { User, Department } from '@core/domain-classes/user';
import { UserService } from '../../user/user.service';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-department-users',
  templateUrl: './department-users.component.html',
  styleUrls: ['./department-users.component.scss']
})
export class DepartmentUsersComponent implements OnInit {
  users: User[] = [];
  department: Department;
  departmentId: string;
  displayedColumns: string[] = ['email', 'firstName', 'lastName', 'phoneNumber'];
  isLoadingResults = false;

  constructor(
    private userService: UserService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
    private securityService: SecurityService
  ) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      this.departmentId = params.get('id');
      if (this.departmentId) {
        // If user has an assigned department, prevent viewing other departments
        try {
          const auth = this.securityService.getUserDetail();
          const myDeptId = auth?.user?.departmentId || null;
          if (myDeptId && myDeptId !== this.departmentId) {
            this.router.navigate(['/departments/users', myDeptId]);
            return;
          }
        } catch {}
        this.loadDepartmentUsers();
        this.loadDepartment();
      }
    });
  }

  loadDepartmentUsers() {
    this.isLoadingResults = true;
    this.userService.getUsersByDepartment(this.departmentId).subscribe(
      (users: User[]) => {
        this.users = users;
        this.isLoadingResults = false;
      },
      (error) => {
        this.toastr.error('Error loading users');
        this.isLoadingResults = false;
      }
    );
  }

  loadDepartment() {
    this.userService.getDepartment(this.departmentId).subscribe(
      (department: Department) => {
        this.department = department;
      },
      (error) => {
        this.toastr.error('Error loading department');
      }
    );
  }

  backToDepartments() {
    this.router.navigate(['/departments']);
  }

  editUser(userId: string) {
    this.router.navigate(['/users/manage', userId]);
  }
} 