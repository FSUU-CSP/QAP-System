import { DocumentRolePermission } from './document-role-permission';
import { DocumentUserPermission } from './document-user-permission';
import { DocumentMetaData } from './documentMetaData';
import { DocumentVersion } from './documentVersion';
import { FacultyFolder } from './faculty-folder';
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
  folderId?: string;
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
  fileData?: any;
  location?: string;
  deletedBy?: string;
  
  // Related objects
  folder?: FacultyFolder;
  assignedToUser?: User;
  
  // Computed properties
  humanReadableFileSize?: string;
  isFolder?: boolean;
  fileExtension?: string;
}
