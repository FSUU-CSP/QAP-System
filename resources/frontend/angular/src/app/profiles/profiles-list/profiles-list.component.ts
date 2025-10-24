import { Component, OnInit, AfterViewInit, ViewChild } from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { UserService } from '../../user/user.service';
import { User, Department } from '@core/domain-classes/user';
import { UserAuth } from '@core/domain-classes/user-auth';
import { Router } from '@angular/router';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-profiles-list',
  templateUrl: './profiles-list.component.html',
  styleUrls: ['./profiles-list.component.scss'],
})
export class ProfilesListComponent implements OnInit, AfterViewInit {
  profiles: Array<{ id: string; name: string; position?: string; program_office?: string; email: string }>
    = [];
  isLoading = false;
  totalCount = 0;
  pageSize = 12;
  skip = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator;
  // search filters
  searchName = '';
  selectedEmail = '';
  selectedDepartmentId: string = '';
  departments: Department[] = [];
  emails: string[] = [];
  currentUserDepartmentId: string | null = null;
  constructor(private userService: UserService, private router: Router, private securityService: SecurityService) {}
  ngOnInit(): void {
    const auth: UserAuth = this.securityService.getUserDetail();
    this.currentUserDepartmentId = (auth?.user as any)?.departmentId || null;
    this.selectedDepartmentId = this.currentUserDepartmentId || '';
    this.loadProfiles();
    // preload departments for dropdown
    this.userService.getPublicDepartments().subscribe((deps: any) => {
      this.departments = (deps || []).map((d: any) => ({ ...d, disabled: this.shouldDisableDepartment(d.id) }));
      if (!this.currentUserDepartmentId && (auth?.user as any)?.id) {
        this.userService.getUser((auth.user as any).id).subscribe((u: any) => {
          const deptId = u?.departmentId || u?.department?.id || null;
          if (deptId) {
            this.currentUserDepartmentId = deptId;
            this.selectedDepartmentId = deptId;
            this.departments = (this.departments || []).map((d: any) => ({ ...d, disabled: this.shouldDisableDepartment(d.id) }));
            this.onDepartmentChange();
          }
        });
      }
    });
  }
  private shouldDisableDepartment(id: string): boolean {
    if (!this.currentUserDepartmentId) return false; // super admins or users without dept
    return id !== this.currentUserDepartmentId;
  }
  loadProfiles() {
    this.isLoading = true;
    this.userService.getProfiles({
      name: this.searchName || undefined,
      email: this.selectedEmail || undefined,
      departmentId: this.selectedDepartmentId || undefined,
      pageSize: this.pageSize,
      skip: this.skip,
    }).subscribe({
      next: (resp: any) => {
        this.isLoading = false;
        this.profiles = resp?.items || [];
        this.totalCount = resp?.totalCount || 0;
        this.pageSize = resp?.pageSize || this.pageSize;
        this.skip = resp?.skip || 0;
        // build unique emails list for dropdown
        const set = new Set<string>();
        (this.profiles || []).forEach((p: any) => { if (p.email) set.add(p.email); });
        this.emails = Array.from(set).sort();
      },
      error: () => (this.isLoading = false),
    });
  }
  ngAfterViewInit(): void {
    if (this.paginator) {
      this.paginator.page.subscribe(() => {
        this.skip = this.paginator.pageIndex * this.paginator.pageSize;
        this.pageSize = this.paginator.pageSize;
        this.loadProfiles();
      });
    }
  }
  onSearchChange() { this.loadProfiles(); }
  onEmailChange() { this.loadProfiles(); }
  onDepartmentChange() { this.loadProfiles(); }
  viewProfile(id: string) {
    this.router.navigate(['/profiles', id]);
  }
}


