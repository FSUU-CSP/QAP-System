import { Component, OnInit } from '@angular/core';
import { CdkDragDrop, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Role } from '@core/domain-classes/role';
import { CommonService } from '@core/services/common.service';
import { User } from '@core/domain-classes/user';
import { UserRoles } from '@core/domain-classes/user-roles';
import { RoleService } from '../role.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-role-users-dashboard',
  templateUrl: './role-users-dashboard.component.html',
  styleUrls: ['./role-users-dashboard.component.scss']
})
export class RoleUsersDashboardComponent extends BaseComponent implements OnInit {
  // View management
  viewMode: 'dashboard' | 'users' | 'roles' = 'dashboard';
  
  // Data
  roles: Role[] = [];
  allUsers: User[] = [];
  selectedRole: Role = null;
  roleUsers: UserRoles[] = [];
  otherUsers: UserRoles[] = [];
  selectedRoleId: string;
  
  // Search and filtering
  userSearchTerm: string = '';
  userSearchFilter: string = '';
  filteredUsers: User[] = [];
  filteredOtherUsers: UserRoles[] = [];
  showUserSearch: boolean = false;
  
  // Role assignments cache
  roleAssignments: Map<string, UserRoles[]> = new Map();

  constructor(
    private commonService: CommonService,
    private roleService: RoleService,
    private toastrService: ToastrService,
    private securityService: SecurityService
  ) {
    super();
  }

  ngOnInit(): void {
    this.getRoles();
    this.getUsers();
  }

  // View Mode Management
  setViewMode(mode: 'dashboard' | 'users' | 'roles'): void {
    this.viewMode = mode;
    if (mode === 'users') {
      this.filterUsers();
    } else if (mode === 'roles') {
      this.onRoleChange();
    }
  }

  // Dashboard Statistics
  getTotalRoleAssignments(): number {
    let total = 0;
    this.roleAssignments.forEach(assignments => {
      total += assignments.length;
    });
    return total;
  }

  getUnassignedUsers(): number {
    const assignedUserIds = new Set<string>();
    this.roleAssignments.forEach(assignments => {
      assignments.forEach(assignment => {
        assignedUserIds.add(assignment.userId);
      });
    });
    return this.allUsers.filter(user => !assignedUserIds.has(user.id)).length;
  }

  getRoleUserCount(roleId: string): number {
    const assignments = this.roleAssignments.get(roleId);
    return assignments ? assignments.length : 0;
  }

  getRoleUsers(roleId: string): UserRoles[] {
    return this.roleAssignments.get(roleId) || [];
  }

  getUserRoles(userId: string): UserRoles[] {
    const userRoles: UserRoles[] = [];
    this.roleAssignments.forEach((assignments, roleId) => {
      const userAssignment = assignments.find(assignment => assignment.userId === userId);
      if (userAssignment) {
        userRoles.push({ ...userAssignment, roleId });
      }
    });
    return userRoles;
  }

  getRoleName(roleId: string): string {
    const role = this.roles.find(r => r.id === roleId);
    return role ? role.name : 'Unknown Role';
  }

  getUserInitials(user: any): string {
    if (!user) return '??';
    const firstName = user.firstName || '';
    const lastName = user.lastName || '';
    return (firstName.charAt(0) + lastName.charAt(0)).toUpperCase() || user.userName?.charAt(0).toUpperCase() || '?';
  }

  // Role Management
  selectRole(role: Role): void {
    this.selectedRole = role;
    this.selectedRoleId = role.id;
    this.setViewMode('roles');
  }

  openRoleDetails(role: Role, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.selectedRole = role;
    // Open modal logic here
    console.log('Opening role details for:', role.name);
  }

  manageRoleUsers(role: Role, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.selectedRole = role;
    this.selectedRoleId = role.id;
    this.setViewMode('roles');
  }

  editRole(role: Role): void {
    console.log('Editing role:', role.name);
    // Implement role editing logic
  }

  viewRolePermissions(role: Role): void {
    console.log('Viewing permissions for role:', role.name);
    // Implement permission viewing logic
  }

  // User Management
  filterUsers(): void {
    if (!this.userSearchTerm.trim()) {
      this.filteredUsers = [...this.allUsers];
    } else {
      const searchTerm = this.userSearchTerm.toLowerCase();
      this.filteredUsers = this.allUsers.filter(user => 
        user.firstName?.toLowerCase().includes(searchTerm) ||
        user.lastName?.toLowerCase().includes(searchTerm) ||
        user.userName?.toLowerCase().includes(searchTerm) ||
        user.email?.toLowerCase().includes(searchTerm)
      );
    }
  }

  filterAvailableUsers(): void {
    if (!this.userSearchFilter.trim()) {
      this.filteredOtherUsers = [...this.otherUsers];
    } else {
      const searchTerm = this.userSearchFilter.toLowerCase();
      this.filteredOtherUsers = this.otherUsers.filter(user => 
        user.firstName?.toLowerCase().includes(searchTerm) ||
        user.lastName?.toLowerCase().includes(searchTerm) ||
        user.userName?.toLowerCase().includes(searchTerm)
      );
    }
  }

  searchUsers(): void {
    this.showUserSearch = !this.showUserSearch;
    if (!this.showUserSearch) {
      this.userSearchFilter = '';
      this.filteredOtherUsers = [...this.otherUsers];
    }
  }

  editUserRoles(user: User): void {
    console.log('Editing roles for user:', user.userName);
    // Implement user role editing logic
  }

  openBulkAssignment(): void {
    console.log('Opening bulk assignment');
    // Implement bulk assignment logic
  }

  // Drag and Drop Operations
  addUser(event: CdkDragDrop<UserRoles[]>): void {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      const userRolesToSave = [...this.roleUsers];
      userRolesToSave.push(event.previousContainer.data[event.previousIndex]);
      
      this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, userRolesToSave).subscribe(() => {
        transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
        this.updateRoleAssignments();
        this.toastrService.success(`User added to role ${this.selectedRole.name}`);
      }, () => {
        this.toastrService.error(`Error adding user to role ${this.selectedRole.name}`);
      });
    }
  }

  removeUser(event: CdkDragDrop<UserRoles[]>): void {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      const userRolesToSave = this.roleUsers.filter(d => 
        event.previousContainer.data[event.previousIndex].userId !== d.userId
      );
      
      this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, userRolesToSave).subscribe(() => {
        transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
        this.updateRoleAssignments();
        this.toastrService.success(`User removed from role ${this.selectedRole.name}`);
      }, () => {
        this.toastrService.error(`Error removing user from role ${this.selectedRole.name}`);
      });
    }
  }

  // Single User Operations
  addSingleUser(user: UserRoles, event: Event): void {
    event.stopPropagation();
    const userRolesToSave = [...this.roleUsers, user];
    
    this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, userRolesToSave).subscribe(() => {
      this.roleUsers.push(user);
      this.otherUsers = this.otherUsers.filter(u => u.userId !== user.userId);
      this.updateRoleAssignments();
      this.toastrService.success(`User added to role ${this.selectedRole.name}`);
    }, () => {
      this.toastrService.error(`Error adding user to role ${this.selectedRole.name}`);
    });
  }

  removeSingleUser(user: UserRoles, event: Event): void {
    event.stopPropagation();
    const userRolesToSave = this.roleUsers.filter(u => u.userId !== user.userId);
    
    this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, userRolesToSave).subscribe(() => {
      this.roleUsers = this.roleUsers.filter(u => u.userId !== user.userId);
      this.otherUsers.push(user);
      this.updateRoleAssignments();
      this.toastrService.success(`User removed from role ${this.selectedRole.name}`);
    }, () => {
      this.toastrService.error(`Error removing user from role ${this.selectedRole.name}`);
    });
  }

  // Bulk Operations
  addAllUser(): void {
    const userRolesToSave = this.allUsers.map(user => ({
      userId: user.id,
      roleId: this.selectedRole.id,
      userName: user.userName,
      firstName: user.firstName,
      lastName: user.lastName
    }));
    
    this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, userRolesToSave).subscribe(() => {
      this.toastrService.success(`All users added to role ${this.selectedRole.name}`);
      this.roleUsers = userRolesToSave;
      this.otherUsers = [];
      this.updateRoleAssignments();
    }, () => {
      this.toastrService.error(`Error adding all users to role ${this.selectedRole.name}`);
    });
  }

  removeAllUser(): void {
    this.sub$.sink = this.roleService.updateRoleUsers(this.selectedRole.id, []).subscribe(() => {
      this.toastrService.success(`All users removed from role ${this.selectedRole.name}`);
      this.roleUsers = [];
      this.otherUsers = this.allUsers.map(user => ({
        userId: user.id,
        roleId: this.selectedRole.id,
        userName: user.userName,
        firstName: user.firstName,
        lastName: user.lastName
      }));
      this.updateRoleAssignments();
    }, () => {
      this.toastrService.error(`Error removing all users from role ${this.selectedRole.name}`);
    });
  }

  // Utility Methods
  exportRoleUsers(): void {
    console.log('Exporting role users');
    // Implement export functionality
  }

  // Data Loading
  onRoleChange(): void {
    this.selectedRole = this.roles.find(role => role.id === this.selectedRoleId);
    if (this.selectedRole) {
      this.sub$.sink = this.roleService.getRoleUsers(this.selectedRole.id).subscribe((users: UserRoles[]) => {
        this.roleUsers = users;
        const selectedUserIds = this.roleUsers.map(u => u.userId);
        this.otherUsers = this.allUsers
          .filter(user => !selectedUserIds.includes(user.id))
          .map(user => ({
            userId: user.id,
            roleId: this.selectedRole.id,
            userName: user.userName,
            firstName: user.firstName,
            lastName: user.lastName
          }));
        this.filteredOtherUsers = [...this.otherUsers];
        this.updateRoleAssignments();
      });
    }
  }

  getRoles(): void {
    this.sub$.sink = this.commonService.getRolesForDropdown().subscribe((roles: Role[]) => {
      this.roles = roles;
      if (this.roles.length > 0 && !this.selectedRoleId) {
        this.selectedRole = this.roles[0];
        this.selectedRoleId = this.roles[0].id;
        this.loadAllRoleAssignments();
      }
    });
  }

  getUsers(): void {
    this.sub$.sink = this.commonService.getUsersForDropdown().subscribe((users: User[]) => {
      try {
        const auth = this.securityService.getUserDetail();
        const deptId = auth?.user?.departmentId || null;
        this.allUsers = deptId ? (users || []).filter(u => (u as any)?.departmentId === deptId) : users;
      } catch {
        this.allUsers = users;
      }
      this.filteredUsers = [...users];
      if (this.roles.length > 0) {
        this.loadAllRoleAssignments();
      }
    });
  }

  loadAllRoleAssignments(): void {
    this.roleAssignments.clear();
    this.roles.forEach(role => {
      this.sub$.sink = this.roleService.getRoleUsers(role.id).subscribe((users: UserRoles[]) => {
        this.roleAssignments.set(role.id, users);
      });
    });
  }

  updateRoleAssignments(): void {
    if (this.selectedRole) {
      this.roleAssignments.set(this.selectedRole.id, [...this.roleUsers]);
    }
  }
}
