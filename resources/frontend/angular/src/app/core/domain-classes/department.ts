export interface Department {
  id?: string;
  name?: string;
  description?: string;
  code?: string;
  isActive?: boolean;
  createdDate?: Date;
  createdBy?: string;
  modifiedDate?: Date;
  modifiedBy?: string;
  isDeleted?: boolean;
  deletedBy?: string;
  // Optional relations/aggregates returned by API
  users_count?: number;
  usersCount?: number;
  users?: any[];
} 