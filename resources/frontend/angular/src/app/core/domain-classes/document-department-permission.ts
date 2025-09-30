export interface DocumentDepartmentPermission {
  id?: string;
  documentId?: string;
  departmentId: string;
  isTimeBound?: boolean;
  startDate?: any;
  endDate?: any;
  isAllowDownload?: boolean;
}


