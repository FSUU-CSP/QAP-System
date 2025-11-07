import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, Inject, OnInit } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { FileInfo } from '@core/domain-classes/file-info';
import { TranslationService } from '@core/services/translation.service';
import { environment } from '@environments/environment';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentService } from '../document.service';
import { DocumentInfo } from '@core/domain-classes/document-info';

@Component({
  selector: 'app-document-upload-new-version',
  templateUrl: './document-upload-new-version.component.html',
  styleUrls: ['./document-upload-new-version.component.scss'],
})
export class DocumentUploadNewVersionComponent
  extends BaseComponent
  implements OnInit
{
  documentForm: UntypedFormGroup;
  extension = '';
  isFileUpload = false;
  showProgress = false;
  progress = 0;
  fileInfo: FileInfo;
  fileData: any;
  
  // PDF Conversion properties
  isConverting = false;
  conversionMessage = '';
  willBeConverted = false;
  supportedFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'txt', 'rtf'];
  // Dynamic category fields
  isDynamicCategory = false;
  originalNameLabel: string = 'Name';
  dynamicFields: Array<{ field_key: string; label: string; input_type?: string; required?: boolean; placeholder?: string; __cn?: string }> = [];
  dynamicExtras: Array<{ field_key: string; label: string; input_type?: string; required?: boolean; placeholder?: string; __cn?: string }> = [];

  constructor(
    private fb: UntypedFormBuilder,
    @Inject(MAT_DIALOG_DATA) public data: DocumentInfo,
    private httpClient: HttpClient,
    private cd: ChangeDetectorRef,
    private dialogRef: MatDialogRef<DocumentUploadNewVersionComponent>,
    private documentService: DocumentService,
    private toastrService: ToastrService,
    private translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.createDocumentForm();
    this.loadDynamicFields();
  }

  createDocumentForm() {
    this.documentForm = this.fb.group({
      url: ['', [Validators.required]],
      extension: [''],
      originalName: [''],
      hostOrganizer: [''],
      eventDates: [''],
      venue: [''],
    });
  }

  private slugify(label: string): string {
    return (label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  private loadDynamicFields() {
    // The dialog data is a DocumentInfo; try to resolve category by id first, then by name
    const categoryId = (this.data as any)?.categoryId || (this.data as any)?.category?.id;
    const loadById = (id: string) => {
      if (!id) { return; }
      this.httpClient.get(`category/${id}/fields`).subscribe((fs: any) => {
        const defs = (fs || []).map((f: any) => ({
          field_key: (f.field_key || f.key || this.slugify(f.label)) as string,
          label: f.label,
          input_type: f.input_type || 'text',
          required: !!f.required,
          placeholder: f.placeholder || ''
        }));
        if (defs.length > 0) {
          this.isDynamicCategory = true;
          this.originalNameLabel = defs[0]?.label || this.originalNameLabel;
          this.dynamicFields = defs.map((d, idx) => ({ ...d, __cn: `cf_${(d.field_key || '').toString().trim() || 'i' + idx}` }));
          this.dynamicFields.forEach((f, idx) => {
            const controlName = f.__cn as string;
            this.documentForm.addControl(controlName, this.fb.control(''));
            if (idx === 0) {
              this.documentForm.get(controlName)?.valueChanges?.subscribe((v) => {
                this.documentForm.get('originalName')?.patchValue(v || '', { emitEvent: false });
              });
            }
          });
          this.dynamicExtras = this.dynamicFields.slice(1);
        }
      });
    };

    if (categoryId) {
      loadById(categoryId);
      return;
    }
    const name = ((this.data as any)?.categoryName || (this.data as any)?.category?.name || '').toLowerCase();
    if (!name) { return; }
    this.httpClient.get(`category/dropdown`).subscribe((cats: any) => {
      const match = (cats || []).find((c: any) => ((c?.name || '') + '').toLowerCase() === name);
      if (match?.id) { loadById(match.id); }
    });
  }

  upload(files) {
    if (files.length === 0) return;
    this.extension = files[0].name.split('.').pop().toLowerCase();
    this.cd.markForCheck();
    this.fileData = files[0];
    this.fileUploadValidation(files[0].name);
    this.isFileUpload = true;
    // Default the display name to the selected file name
    this.documentForm.patchValue({ originalName: files[0].name });
    
    // Check if file will be converted to PDF
    this.willBeConverted = this.supportedFormats.includes(this.extension);
    if (this.willBeConverted) {
      this.conversionMessage = `This ${this.extension.toUpperCase()} file will be automatically converted to PDF format.`;
    }
  }

  fileUploadValidation(fileName: string) {
    this.documentForm.patchValue({
      url: fileName,
    });
    this.documentForm.get('url').markAsTouched();
    this.documentForm.updateValueAndValidity();
  }

  SaveDocument() {
    if (this.documentForm.invalid) {
      this.documentForm.markAllAsTouched();
      return;
    }

    // Show conversion progress if file will be converted
    if (this.willBeConverted) {
      this.isConverting = true;
      this.showProgress = true;
      this.progress = 0;
      
      // Simulate progress for conversion
      const progressInterval = setInterval(() => {
        this.progress += 10;
        if (this.progress >= 90) {
          clearInterval(progressInterval);
        }
      }, 200);
    }

    const documentversion: DocumentVersion = {
      documentId: this.data.id,
      url: this.fileData.fileName,
      fileData: this.fileData,
      extension: this.extension,
      location: this.data.location,
      originalName: (this.documentForm.get('originalName')?.value || '').trim() || this.fileData?.name,
      hostOrganizer: this.documentForm.get('hostOrganizer').value,
      eventDates: this.documentForm.get('eventDates').value,
      venue: this.documentForm.get('venue').value,
    };
    
    this.sub$.sink = this.documentService
      .saveNewVersionDocument(documentversion)
      .subscribe(
        (response: any) => {
          this.isConverting = false;
          this.showProgress = false;
          this.progress = 100;
          
          // Show success message with conversion info
          let successMessage = this.translationService.getValue('DOCUMENT_SAVE_SUCCESSFULLY');
          
          if (response.conversion_info && response.conversion_info.converted) {
            successMessage += ` ${response.conversion_info.message}`;
            this.toastrService.success(successMessage, 'Document Uploaded & Converted', {
              timeOut: 5000,
              extendedTimeOut: 2000
            });
          } else {
            this.toastrService.success(successMessage);
          }
          
          // After upload, persist dynamic extraData if present
          let versionId = response?.versionId || response?.id || response?.data?.id;
          if (versionId && this.isDynamicCategory && this.dynamicFields.length > 0) {
            const extra: any = {};
            this.dynamicExtras.forEach((f) => {
              const cn = f.__cn as string;
              const val = this.documentForm.get(cn)?.value;
              const key = (f.field_key || this.slugify(f.label) || cn) as string;
              if (val != null && val !== '') extra[key] = val;
            });
            if (Object.keys(extra).length > 0) {
              (this as any).httpClient.post(`documentversion/${versionId}/fields`, { extraData: JSON.stringify(extra) }).subscribe({ next: () => {}, error: () => {} });
            }
          }

          this.dialogRef.close(true);
        },
        (error) => {
          this.isConverting = false;
          this.showProgress = false;
          this.progress = 0;
          
          let errorMessage = 'Error uploading document';
          if (error.error && error.error.message) {
            errorMessage = error.error.message;
          }
          
          this.toastrService.error(errorMessage);
        }
      );
  }

  closeDialog() {
    this.dialogRef.close(false);
  }
}
