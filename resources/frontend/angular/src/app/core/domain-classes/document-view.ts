export interface DocumentView {
  documentId: string;
  isRestricted: boolean;
  extension: string;
  name: string;
  isVersion: boolean;
  isFromPreview?:boolean;
  id?: string;
  categoryName?: string;
  categoryId?: string;
  // Optional: pre-fetched dynamic field metadata
  dynamicLabels?: string[];
  dynamicKeys?: string[];
}
