import { ResourceParameter } from './resource-parameter';

export class DocumentResource extends ResourceParameter {
  id?: string = '';
  createdBy?: string = '';
  categoryId?: string = '';
  location?: string = '';
  createDate?: string;
  // Certificate date range (derived from version fields, not createdDate)
  certificateFrom?: string;
  certificateTo?: string;
  deletedDate?: string;
  deletedBy?: string= '';
  departmentId?: string = '';
}
