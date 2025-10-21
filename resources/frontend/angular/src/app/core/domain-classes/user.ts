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
  disabled?: boolean;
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
