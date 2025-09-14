export interface Folder {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
  path: string;
  level: number;
  isDeleted: boolean;
  createdBy: string;
  modifiedBy: string;
  deletedBy?: string;
  createdDate: Date;
  modifiedDate: Date;
  createdByName?: string;
  modifiedByName?: string;
  children?: Folder[];
  documents?: any[];
  hasChildren?: boolean;
  hasDocuments?: boolean;
  isExpanded?: boolean;
  isSelected?: boolean;
}
