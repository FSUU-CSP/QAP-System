import { Component, Inject, OnInit, NgZone } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { DocumentService } from '../document.service';

interface EditDialogData {
  version: DocumentVersion;
  documentId?: string;
  dynamicLabels: string[];
  dynamicKeys: string[];
}

@Component({
  selector: 'app-document-version-edit',
  templateUrl: './document-version-edit.component.html',
  styleUrls: ['./document-version-edit.component.scss']
})
export class DocumentVersionEditComponent implements OnInit {
  form: FormGroup;
  fileToUpload: File | null = null;
  labels: string[] = [];
  keys: string[] = [];
  loading = false;
  // Conversion UX (match upload modal)
  extension: string = '';
  willBeConverted = false;
  isConverting = false;
  showProgress = false;
  progress = 0;
  private progressTimer: any = null;
  private supportedFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'txt', 'rtf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<DocumentVersionEditComponent>,
    @Inject(MAT_DIALOG_DATA) public data: EditDialogData,
    private documentService: DocumentService,
    private toastr: ToastrService,
    private zone: NgZone
  ) {
    this.labels = (data?.dynamicLabels || []).slice();
    this.keys = (data?.dynamicKeys || []).slice();
    // Ensure originalName is included as first field
    if (!this.keys.includes('originalName')) {
      const firstLabel = (data?.dynamicLabels && data.dynamicLabels.length > 0) ? data.dynamicLabels[0] : 'Name/Title';
      this.keys = ['originalName', ...this.keys];
      this.labels = [firstLabel, ...this.labels];
      // Remove the first dynamic field (it represents originalName in your category config)
      const firstDynamicKey = (data?.dynamicKeys && data.dynamicKeys.length > 0) ? data.dynamicKeys[0] : null;
      if (firstDynamicKey) {
        const removeIdx = this.keys.indexOf(firstDynamicKey);
        if (removeIdx > -1) {
          this.keys.splice(removeIdx, 1);
          this.labels.splice(removeIdx, 1);
        }
      }
    }
    // Build form dynamically
    const controls: any = {};
    const existingExtra = this.parseExtra(data?.version);
    this.keys.forEach((k, idx) => {
      // index alignment: these keys drive the table's dynamic columns.
      // Use stored value from extraData if present; otherwise empty.
      if (k === 'originalName') {
        controls[k] = [(data?.version?.originalName || '')];
      } else {
        controls[k] = [existingExtra[k] ?? ''];
      }
    });
    this.form = this.fb.group(controls);
  }

  ngOnInit(): void {}

  private parseExtra(v: DocumentVersion): any {
    try {
      const raw = (v as any)?.extraData;
      return typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    } catch {
      return {};
    }
  }

  save(): void {
    if (!this.data?.version?.id) { this.dialogRef.close(); return; }
    const extraObj: any = {};
    // Build extraData from dynamic keys excluding originalName
    this.keys.filter(k => k !== 'originalName').forEach(k => { extraObj[k] = this.form.get(k)?.value ?? ''; });
    // Collect additional fields
    const addl: any = {
      originalName: this.form.get('originalName')?.value ?? '',
      extraData: JSON.stringify(extraObj)
    };

    // If a file is selected, create a new own-version submission
    if (this.fileToUpload && this.data?.documentId) {
      const payload: any = {
        fileData: this.fileToUpload,
        originalName: addl.originalName,
        location: 'local',
        extraData: extraObj
      };
      this.loading = true;
      // Simulated progress while server converts
      if (this.willBeConverted) {
        this.isConverting = true;
        this.showProgress = true;
        this.progress = 0;
        if (this.progressTimer) { clearInterval(this.progressTimer); }
        this.progressTimer = setInterval(() => {
          this.zone.run(() => {
            this.progress = Math.min(90, this.progress + 8);
            if (this.progress >= 90 && this.progressTimer) {
              clearInterval(this.progressTimer);
              this.progressTimer = null;
            }
          });
        }, 200);
      }
      this.documentService.replaceVersionFile(this.data.version.id as string, payload).subscribe({
        next: () => {
          if (this.progressTimer) { clearInterval(this.progressTimer); this.progressTimer = null; }
          if (this.showProgress) { this.progress = 100; this.isConverting = false; this.showProgress = false; }
          this.toastr.success('Submission updated');
          this.loading = false;
          this.dialogRef.close({ uploadedNew: true, originalName: addl.originalName });
        },
        error: () => {
          if (this.progressTimer) { clearInterval(this.progressTimer); this.progressTimer = null; }
          this.isConverting = false;
          this.showProgress = false;
          this.progress = 0;
          this.loading = false;
          this.toastr.error('Failed to replace submission file');
        }
      });
      return;
    }

    // Otherwise, update the current version's fields
    this.loading = true;
    this.documentService.updateVersionFields(this.data.version.id as string, addl).subscribe({
      next: () => {
        this.toastr.success('Submission updated');
        this.loading = false;
        this.dialogRef.close({ extraData: extraObj, originalName: addl.originalName });
      },
      error: () => {
        this.loading = false;
        this.toastr.error('Failed to update submission');
      }
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  onFileSelected(event: Event): void {
    try {
      const input = event.target as HTMLInputElement;
      this.fileToUpload = (input && input.files && input.files.length > 0) ? input.files[0] : null;
      this.extension = (this.fileToUpload?.name || '').split('.').pop()?.toLowerCase() || '';
      this.willBeConverted = !!this.extension && this.supportedFormats.includes(this.extension);
    } catch {
      this.fileToUpload = null;
    }
  }
}


