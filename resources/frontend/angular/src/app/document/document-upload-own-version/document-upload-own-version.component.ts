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
  selector: 'app-document-upload-own-version',
  templateUrl: './document-upload-own-version.component.html',
  styleUrls: ['./document-upload-own-version.component.scss'],
})
export class DocumentUploadOwnVersionComponent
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
  constructor(
    private fb: UntypedFormBuilder,
    @Inject(MAT_DIALOG_DATA) public data: DocumentInfo,
    private httpClient: HttpClient,
    private cd: ChangeDetectorRef,
    private dialogRef: MatDialogRef<DocumentUploadOwnVersionComponent>,
    private documentService: DocumentService,
    private toastrService: ToastrService,
    private translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.createDocumentForm();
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
      .saveOwnVersionDocument(documentversion)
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
          
          // Notify listeners that a new version was uploaded and close dialog
          try {
            // CommonService is provided via DocumentService dependency path
            (this.documentService as any).commonService?.notifyVersionUploaded?.(this.data.id);
          } catch {}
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
