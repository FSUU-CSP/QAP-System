import { DocumentRolePermission } from './document-role-permission';
import { DocumentUserPermission } from './document-user-permission';
import { DocumentMetaData } from './documentMetaData';
import { DocumentVersion } from './documentVersion';
import { DocumentDepartmentPermission } from './document-department-permission';
// import { FacultyFolder } from './faculty-folder'; // Removed - not used
import { User } from './user';

export interface DocumentInfo {
  id?: string;
  name?: string;
  url?: string;
  description?: string;
  createdDate?: Date;
  createdBy?: string;
  categoryId?: string;
  categoryName?: string;
  // folderId?: string; // Removed - not used
  assignedToUserId?: string;
  documentType?: 'file' | 'folder';
  fileSize?: string;
  mimeType?: string;
  isTaskDocument?: boolean;
  documentSource?: string;
  extension?: string;
  isVersion?: boolean;
  viewerType?: string;
  expiredDate?: Date;
  isAllowDownload?: boolean;
  documentVersions?: DocumentVersion[];
  documentMetaDatas?: DocumentMetaData[];
  documentRolePermissions?: DocumentRolePermission[];
  documentUserPermissions?: DocumentUserPermission[];
  documentDepartmentPermissions?: DocumentDepartmentPermission[];
  fileData?: any;
  location?: string;
  deletedBy?: string;
  // Number of user-submitted versions for this document (child versions)
  documentsSubmitted?: number;
  // Count of unread comments for current user
  unreadComments?: number;
  
  // Related objects
  // folder?: FacultyFolder; // Removed - not used
  assignedToUser?: User;
  
  // Computed properties
  humanReadableFileSize?: string;
  isFolder?: boolean;
  fileExtension?: string;
}
