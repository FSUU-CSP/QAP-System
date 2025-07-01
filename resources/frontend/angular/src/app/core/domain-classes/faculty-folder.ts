import { Department } from './department';
import { User } from './user';

export interface FacultyFolder {
  id?: string;
  name?: string;
  description?: string;
  departmentId?: string;
  parentFolderId?: string;
  folderType?: 'department' | 'faculty' | 'individual';
  assignedUserId?: string;
  path?: string;
  isActive?: boolean;
  createdDate?: Date;
  createdBy?: string;
  modifiedDate?: Date;
  modifiedBy?: string;
  isDeleted?: boolean;
  deletedBy?: string;
  
  // Related objects
  department?: Department;
  parentFolder?: FacultyFolder;
  childFolders?: FacultyFolder[];
  assignedUser?: User;
  documents?: any[];
  taskAssignments?: any[];
  createdByUser?: User;
  modifiedByUser?: User;
  
  // Computed properties
  fullPath?: string;
  documentCount?: number;
  folderCount?: number;
} 