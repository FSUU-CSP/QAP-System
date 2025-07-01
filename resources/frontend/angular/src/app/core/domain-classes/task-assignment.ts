import { DocumentInfo } from './document-info';
import { User } from './user';
import { FacultyFolder } from './faculty-folder';

export interface TaskAssignment {
  id?: string;
  title?: string;
  description?: string;
  documentId?: string;
  assignedToUserId?: string;
  assignedByUserId?: string;
  folderId?: string;
  status?: 'pending' | 'in_progress' | 'completed' | 'overdue';
  dueDate?: Date;
  completedDate?: Date;
  notes?: string;
  isActive?: boolean;
  createdDate?: Date;
  createdBy?: string;
  modifiedDate?: Date;
  modifiedBy?: string;
  isDeleted?: boolean;
  deletedBy?: string;
  
  // Related objects
  document?: DocumentInfo;
  assignedToUser?: User;
  assignedByUser?: User;
  folder?: FacultyFolder;
  createdByUser?: User;
  modifiedByUser?: User;
  
  // Computed properties
  isOverdue?: boolean;
  statusColor?: string;
  daysUntilDue?: number;
} 