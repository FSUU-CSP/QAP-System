import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, Inject, OnInit, NgZone } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { DocumentMetaData } from '@core/domain-classes/documentMetaData';
import { FileInfo } from '@core/domain-classes/file-info';
import { TranslationService } from '@core/services/translation.service';
import { environment } from '@environments/environment';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentService } from '../document.service';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { CategoryService } from '@core/services/category.service';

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
  
  
  isConverting = false;
  conversionMessage = '';
  willBeConverted = false;
  supportedFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'txt', 'rtf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
  
  isTOR = false;
  isCreative = false;
  isSeminar = false;
  isOtherCredentials = false;
  isProfessional = false;
  isCommunityOnCampus = false;
  isCommunityOffCampus = false;
  isResearch = false;
  
  isDynamicCategory = false;
  dynamicFields: Array<{ field_key: string; label: string; input_type?: string; required?: boolean; placeholder?: string; __cn?: string }> = [];
  originalNameLabel: string = 'Name/Title of Document';
  dynamicExtras: Array<{ field_key: string; label: string; input_type?: string; required?: boolean; placeholder?: string; __cn?: string }> = [];
  // Anchor the date picker to an earlier year so past certificates are easy to set
  anchorDate: Date = new Date(2020, 0, 1);
  constructor(
    private fb: UntypedFormBuilder,
    @Inject(MAT_DIALOG_DATA) public data: DocumentInfo,
    private httpClient: HttpClient,
    private cd: ChangeDetectorRef,
    private dialogRef: MatDialogRef<DocumentUploadOwnVersionComponent>,
    private documentService: DocumentService,
    private toastrService: ToastrService,
    private translationService: TranslationService,
    private categoryService: CategoryService,
    private zone: NgZone
  ) {
    super();
  }

  private slugify(label: string): string {
    return (label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  ngOnInit(): void {
    this.createDocumentForm();
    this.configureCategory();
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
      
      torDegree: [''],
      torMinorMajor: [''],
      torSchoolAttended: [''],
      torYearGraduated: [''],
      torAwardsReceived: [''],
      torSpecialOrderNumber: [''],
      
      creTitle: [''],
      creDesignation: [''],
      creInclusiveDates: [''],
      creVenue: [''],
      
      ocSchoolAttended: [''],
      ocYearDate: [''],
 
      peRankPosition: [''],
      peInstitution: [''],
      peDates: [''],
      peYears: [''],
      
      ciOnRole: [''],
      ciOnInclusiveDates: [''],
      
      ciOffAgencyOrganization: [''],
      ciOffNatureOfActivity: [''],
      ciOffRole: [''],
      ciOffInclusiveDates: [''],

      resConferenceOrganizer: [''],
      resVenueDate: [''],
    });
  }

  private configureCategory() {
    const cat = (this.data?.categoryName || (this.data as any)?.category?.name || '').toLowerCase();
    this.isTOR = cat === 'tor';
    this.isCreative = cat === 'creative efforts';
    this.isOtherCredentials = cat.includes('other credentials') || cat.includes('other qualifications');
    this.isProfessional = cat.includes('professional experience');
    this.isCommunityOnCampus = cat.includes('on campus');
    this.isCommunityOffCampus = cat.includes('off campus');
    this.isResearch = cat.includes('research');
    this.isSeminar = !this.isTOR && !this.isCreative && !this.isOtherCredentials && !this.isProfessional && !this.isCommunityOnCampus && !this.isCommunityOffCampus && !this.isResearch; // default existing labels
  }

  private loadDynamicFields() {
    const categoryId = (this.data?.categoryId || (this.data as any)?.categoryId || (this.data as any)?.category?.id);
    const loadById = (id: string) => this.categoryService.getCategoryFields(id).subscribe((fs: any[]) => {
      const defs = (fs || []).map(f => ({
        field_key: (f.field_key ?? f.fieldKey ?? f.key ?? this.slugify(f.label)) as string,
        label: f.label,
        input_type: ((f.input_type ?? f.inputType ?? 'text') as string).toLowerCase(),
        required: !!(f.required ?? false),
        placeholder: (f.placeholder ?? '') as string
      }));
      try { console.log('Dynamic field defs loaded for category', id, defs); } catch {}
      if (defs.length > 0) {
        this.isDynamicCategory = true;
        
        this.originalNameLabel = defs[0]?.label || this.originalNameLabel;
        
        this.dynamicFields = defs.map((d, idx) => ({
          ...d,
          
          __cn: `cf_${(d.field_key || '').toString().trim() || 'i' + idx}`
        }));
        
        this.dynamicFields.forEach((f, idx: number) => {
          const controlName = f.__cn as string;
          this.documentForm.addControl(controlName, this.fb.control(''));

          // If field is a date type, also add start/end controls and keep combined value in main control
          if (f.input_type === 'date') {
            const startCn = `${controlName}_start`;
            const endCn = `${controlName}_end`;
            this.documentForm.addControl(startCn, this.fb.control(''));
            this.documentForm.addControl(endCn, this.fb.control(''));
            this.documentForm.get(startCn)?.valueChanges?.subscribe((v) => {
              const e = this.documentForm.get(endCn)?.value || '';
              const combined = this.combineDateRange(v, e);
              this.documentForm.get(controlName)?.patchValue(combined, { emitEvent: false });
            });
            this.documentForm.get(endCn)?.valueChanges?.subscribe((v) => {
              const s = this.documentForm.get(startCn)?.value || '';
              const combined = this.combineDateRange(s, v);
              this.documentForm.get(controlName)?.patchValue(combined, { emitEvent: false });
            });
          }
          if (idx === 0) {
            
            try {
              this.documentForm.get(controlName)?.valueChanges?.subscribe((v) => {
                this.documentForm.get('originalName')?.patchValue(v || '', { emitEvent: false });
              });
            } catch {}
          }
        });
        this.dynamicExtras = this.dynamicFields.slice(1);
        try { this.cd.detectChanges(); } catch {}
      }
    });

    if (categoryId) {
      loadById(categoryId);
    } else {
      
      const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
      if (!name) return;
      this.categoryService.getAllCategoriesForDropDown().subscribe((cats: any[]) => {
        const match = (cats || []).find(c => (c?.name || '').toLowerCase() === name.toLowerCase());
        if (match?.id) {
          loadById(match.id);
        } else {
          try { console.warn('No category match by name for dynamic fields:', name); } catch {}
        }
      });
    }
  }

  private combineDateRange(start?: string, end?: string): string {
    const parse = (v: any): Date | null => {
      if (!v) return null;
      if (v instanceof Date) return v;
      const str = ('' + v).trim();
      if (!str) return null;
      const d = new Date(str);
      return isNaN(d.getTime()) ? null : d;
    };
    const sd = parse(start);
    const ed = parse(end);
    const fmtFull = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
    const monthName = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
    if (sd && ed) {
      if (sameMonth(sd, ed)) {
        return `${monthName(sd)} ${sd.getDate()}–${ed.getDate()}, ${sd.getFullYear()}`;
      }
      if (sd.getFullYear() === ed.getFullYear()) {
        return `${monthName(sd)} ${sd.getDate()} – ${monthName(ed)} ${ed.getDate()}, ${sd.getFullYear()}`;
      }
      return `${fmtFull(sd)} – ${fmtFull(ed)}`;
    }
    if (sd) return fmtFull(sd);
    if (ed) return fmtFull(ed);
    return '';
  }

  upload(files) {
    if (files.length === 0) return;
    this.extension = files[0].name.split('.').pop().toLowerCase();
    this.cd.markForCheck();
    this.fileData = files[0];
    this.fileUploadValidation(files[0].name);
    this.isFileUpload = true;
    
    this.documentForm.patchValue({ originalName: files[0].name });
    
    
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

    
    if (this.willBeConverted) {
      this.isConverting = true;
      this.showProgress = true;
      this.progress = 0;
      const progressInterval = setInterval(() => {
        this.zone.run(() => {
          this.progress = Math.min(90, this.progress + 10);
          if (this.progress >= 90) {
            clearInterval(progressInterval);
          }
        });
      }, 200);
    }

    const documentversion: any = {
      documentId: this.data.id,
      url: this.fileData.fileName,
      fileData: this.fileData,
      extension: this.extension,
      location: this.data.location,
      originalName: (this.documentForm.get('originalName')?.value || '').trim() || this.fileData?.name,
    
      hostOrganizer: this.isCreative ? this.documentForm.get('creDesignation').value : this.documentForm.get('hostOrganizer').value,
      eventDates: this.isCreative ? this.documentForm.get('creInclusiveDates').value : this.documentForm.get('eventDates').value,
      venue: this.isCreative ? this.documentForm.get('creVenue').value : this.documentForm.get('venue').value,
    };
    
    if (this.isTOR) {
      documentversion.torDegree = this.documentForm.get('torDegree').value;
      documentversion.torMinorMajor = this.documentForm.get('torMinorMajor').value;
      documentversion.torSchoolAttended = this.documentForm.get('torSchoolAttended').value;
      documentversion.torYearGraduated = this.documentForm.get('torYearGraduated').value;
      documentversion.torAwardsReceived = this.documentForm.get('torAwardsReceived').value;
      documentversion.torSpecialOrderNumber = this.documentForm.get('torSpecialOrderNumber').value;
    }
    if (this.isCreative) {
      documentversion.creTitle = this.documentForm.get('creTitle').value;
      documentversion.creDesignation = this.documentForm.get('creDesignation').value;
      documentversion.creInclusiveDates = this.documentForm.get('creInclusiveDates').value;
      documentversion.creVenue = this.documentForm.get('creVenue').value;
    }
    
   
    documentversion.peInstitution = this.documentForm.get('peInstitution')?.value || '';
    documentversion.peDates = this.documentForm.get('peDates')?.value || '';
    documentversion.peYears = this.documentForm.get('peYears')?.value || '';

    documentversion.ocSchoolAttended = this.documentForm.get('ocSchoolAttended')?.value || '';
    documentversion.ocYearDate = this.documentForm.get('ocYearDate')?.value || '';

    documentversion.ciOnRole = this.documentForm.get('ciOnRole')?.value || '';
    documentversion.ciOnInclusiveDates = this.documentForm.get('ciOnInclusiveDates')?.value || '';

    documentversion.ciOffAgencyOrganization = this.documentForm.get('ciOffAgencyOrganization')?.value || '';
    documentversion.ciOffNatureOfActivity = this.documentForm.get('ciOffNatureOfActivity')?.value || '';
    documentversion.ciOffInclusiveDates = this.documentForm.get('ciOffInclusiveDates')?.value || '';

    documentversion.resConferenceOrganizer = this.documentForm.get('resConferenceOrganizer')?.value || '';
    documentversion.resVenueDate = this.documentForm.get('resVenueDate')?.value || '';
    
    if (this.isDynamicCategory && this.dynamicFields.length > 0) {
      const extraData: any = {};
      
      this.dynamicExtras.forEach((f) => {
        const controlName = f.__cn as string;
        const val = this.documentForm.get(controlName)?.value;
        const key = (f.field_key || this.slugify(f.label) || controlName) as string;
        if (val != null && val !== '') extraData[key] = val;
      });
      documentversion.extraData = JSON.stringify(extraData);
    }
    
    this.sub$.sink = this.documentService
      .saveOwnVersionDocument(documentversion)
      .subscribe(
        (response: any) => {
          this.isConverting = false;
          this.showProgress = false;
          this.progress = 100;
          
          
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
          
        
          let versionId = response?.versionId || response?.id || response?.data?.id;
          if (versionId && typeof versionId !== 'string') {
            versionId = (versionId as any)?.uuid || (versionId as any)?.toString?.() || '';
          }
          if (versionId) {
            const fieldsPayload: any = {
              peInstitution: documentversion.peInstitution,
              peDates: documentversion.peDates,
              peYears: documentversion.peYears,
              ocSchoolAttended: documentversion.ocSchoolAttended,
              ocYearDate: documentversion.ocYearDate,
              ciOnRole: documentversion.ciOnRole,
              ciOnInclusiveDates: documentversion.ciOnInclusiveDates,
              ciOffAgencyOrganization: documentversion.ciOffAgencyOrganization,
              ciOffNatureOfActivity: documentversion.ciOffNatureOfActivity,
              ciOffInclusiveDates: documentversion.ciOffInclusiveDates,
              resConferenceOrganizer: documentversion.resConferenceOrganizer,
              resVenueDate: documentversion.resVenueDate,
            };
            if (documentversion.extraData) {
              fieldsPayload.extraData = documentversion.extraData;
            }
            this.documentService.updateVersionFields(versionId, fieldsPayload).subscribe({ next: () => {}, error: () => {} });
          }
          
        
          try {
            
            (this.documentService as any).commonService?.notifyVersionUploaded?.(this.data.id);
          } catch {}
          
          const meta: DocumentMetaData[] = [];
          if (this.isTOR) {
            const push = (k: string, v: string) => { if ((v || '').toString().trim()) meta.push({ metatag: `${k}:${v}` }); };
            push('TOR_Degree', this.documentForm.get('torDegree').value);
            push('TOR_MinorMajor', this.documentForm.get('torMinorMajor').value);
            push('TOR_SchoolAttended', this.documentForm.get('torSchoolAttended').value);
            push('TOR_YearGraduated', this.documentForm.get('torYearGraduated').value);
            push('TOR_AwardsReceived', this.documentForm.get('torAwardsReceived').value);
            push('TOR_SpecialOrderNumber', this.documentForm.get('torSpecialOrderNumber').value);
          }
          if (this.isCreative) {
            const push = (k: string, v: string) => { if ((v || '').toString().trim()) meta.push({ metatag: `${k}:${v}` }); };
            push('CRE_Title', this.documentForm.get('creTitle').value);
            push('CRE_DesignationRole', this.documentForm.get('creDesignation').value);
            push('CRE_InclusiveDates', this.documentForm.get('creInclusiveDates').value);
            push('CRE_Venue', this.documentForm.get('creVenue').value);
          }
          

          if (meta.length > 0) {
            
            this.httpClient.post(`document/${this.data.id}/append-metadata`, { documentMetaDatas: meta })
              .subscribe({
                next: () => this.dialogRef.close(true),
                error: () => this.dialogRef.close(true)
              });
          } else {
          this.dialogRef.close(true);
          }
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
