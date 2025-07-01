import { UserClaim } from './user-claim';
import { UserRoles } from './user-roles';

export interface User {
  id?: string;
  firstName?: string;
  lastName?: string;
  userName?: string;
  email: string;
  password?: string;
  phoneNumber?: string;
  emailConfirmed?: boolean;
  phoneNumberConfirmed?: boolean;
  twoFactorEnabled?: boolean;
  lockoutEnabled?: boolean;
  accessFailedCount?: number;
  isDeleted?: boolean;
  departmentId?: string;
  department?: Department;
  userRoles?: UserRole[];
  userClaims?: UserClaim[];
  roleIds?: string[];
  assignedFolders?: FacultyFolder[];
  assignedTasks?: TaskAssignment[];
}

export interface UserRole {
  id: string;
  userId: string;
  roleId: string;
  role?: Role;
}

export interface Role {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  code: string;
  isActive: boolean;
  users?: User[];
}

export interface FacultyFolder {
  id: string;
  name: string;
  description?: string;
  departmentId: string;
  department?: Department;
  parentFolderId?: string;
  parentFolder?: FacultyFolder;
  folderType: 'department' | 'faculty' | 'individual';
  assignedUserId?: string;
  assignedUser?: User;
  path: string;
  isActive: boolean;
  createdBy?: string;
  createdByUser?: User;
  modifiedBy?: string;
  modifiedByUser?: User;
  createdDate?: Date;
  modifiedDate?: Date;
  childFolders?: FacultyFolder[];
}

export interface TaskAssignment {
  id: string;
  title: string;
  description?: string;
  assignedToUserId: string;
  assignedToUser?: User;
  assignedByUserId: string;
  assignedByUser?: User;
  dueDate?: Date;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  isActive: boolean;
  createdDate?: Date;
  modifiedDate?: Date;
}
