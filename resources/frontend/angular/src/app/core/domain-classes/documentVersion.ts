export interface DocumentVersion {
  id?: string;
  documentId?: string;
  url?: string;
  createdBy?: string; // backend returns createdBy; optional for filtering by current user
  createdByUser?: string;
  isCurrentVersion?: boolean;
  fileData?: any;
  extension?: string;
  modifiedDate?: Date;
  location?: string;
  // Optional event-related metadata supplied during upload
  originalName: string;
  hostOrganizer?: string;
  eventDates?: string; // free-text date/s input
  venue?: string;
}
