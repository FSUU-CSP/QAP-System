import { Component, Input, OnChanges, SimpleChanges, OnInit, Inject, Optional, HostBinding, ChangeDetectorRef } from '@angular/core';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { DocumentDownloadService } from '@core/services/document-download.service';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';
import { BaseComponent } from 'src/app/base.component';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { HttpEventType } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { TranslationService } from '@core/services/translation.service';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { CategoryService } from '@core/services/category.service';
 
import { DocumentService } from 'src/app/document/document.service';

@Component({
  selector: 'app-document-metadata-modal',
  templateUrl: './document-metadata-modal.component.html',
  styleUrls: ['./document-metadata-modal.component.scss']
})
export class DocumentMetadataModalComponent extends BaseComponent implements OnChanges, OnInit {
  @Input() document: DocumentView;
  @Input() documents?: DocumentView[]; // For bulk preview mode
  @Input() isBulkMode = false; // Flag to indicate bulk mode
  @Input() hideHeader = false; // Hide internal header when page provides its own
  @Input() allowedCreatorUserIds?: string[] | null; // Optional filter for creator user IDs
  @Input() certificateFrom?: string | null; // Inclusive lower bound (ISO string)
  @Input() certificateTo?: string | null;   // Inclusive upper bound (ISO string)

  // When used as embedded section (e.g., Document Submissions bulk view), reduce min-height
  @HostBinding('class.embedded') get embedded() { return this.hideHeader === true; }

  documentVersions: DocumentVersion[] = [];
  allDocumentVersions: { document: DocumentView; versions: DocumentVersion[] }[] = [];
  groupedDocumentVersions: { user: string; documents: DocumentVersion[] }[] = [];
  isLoading = false;
  // Determine layout (Seminars default, TOR, Creative)
  get isTorCategory(): boolean {
    // Bulk mode: all selected documents must be TOR
    if (this.isBulkMode && Array.isArray(this.documents) && this.documents.length > 0) {
      return this.documents.every((d: any) => (d?.categoryName || d?.category?.name || '').toLowerCase().includes('tor'));
    }
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('tor');
  }
  get isCreativeCategory(): boolean {
    // Bulk mode: all selected documents must be Creative Efforts
    if (this.isBulkMode && Array.isArray(this.documents) && this.documents.length > 0) {
      return this.documents.every((d: any) => (d?.categoryName || d?.category?.name || '').toLowerCase().includes('creative'));
    }
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('creative');
  }
  get isResearchCategory(): boolean {
    const all = (arr?: any[]) => Array.isArray(arr) && arr.length > 0 && arr.every((d: any) => ((d?.categoryName || d?.category?.name || '') + '').toLowerCase().includes('research'));
    if (this.isBulkMode) return all(this.documents);
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('research');
  }
  get isProfessionalCategory(): boolean {
    const all = (arr?: any[]) => Array.isArray(arr) && arr.length > 0 && arr.every((d: any) => ((d?.categoryName || d?.category?.name || '') + '').toLowerCase().includes('professional experience'));
    if (this.isBulkMode) return all(this.documents);
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('professional experience');
  }
  get isOtherCredentialsCategory(): boolean {
    const test = (n: string) => n.includes('other credentials') || n.includes('other qualifications');
    const all = (arr?: any[]) => Array.isArray(arr) && arr.length > 0 && arr.every((d: any) => test((((d?.categoryName || d?.category?.name || '') + '').toLowerCase())));
    if (this.isBulkMode) return all(this.documents);
    const name = ((this.document as any)?.categoryName || (this.document as any)?.category?.name || '').toLowerCase();
    return test(name);
  }
  get isCommunityOnCategory(): boolean {
    const all = (arr?: any[]) => Array.isArray(arr) && arr.length > 0 && arr.every((d: any) => ((d?.categoryName || d?.category?.name || '') + '').toLowerCase().includes('on campus'));
    if (this.isBulkMode) return all(this.documents);
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('on campus');
  }
  get isCommunityOffCategory(): boolean {
    const all = (arr?: any[]) => Array.isArray(arr) && arr.length > 0 && arr.every((d: any) => ((d?.categoryName || d?.category?.name || '') + '').toLowerCase().includes('off campus'));
    if (this.isBulkMode) return all(this.documents);
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('off campus');
  }
  hoveredVersion: DocumentVersion | null = null;
  previewUrl: SafeResourceUrl | null = null;
  isPreviewLoading = false;
  private hoverTimeout: any;
  private singleLoadToken = 0;
  private bulkLoadToken = 0;
  // Disable hover previews on touch devices; only allow on true hover-capable pointers
  isHoverEnabled = false;

  constructor(
    private commonService: CommonService,
    private documentDownloadService: DocumentDownloadService,
    private sanitizer: DomSanitizer,
    private toastrService: ToastrService,
    private translationService: TranslationService,
    private overlay: OverlayPanel,
    private categoryService: CategoryService,
    private documentService: DocumentService,
    private cdr: ChangeDetectorRef,
    @Optional() @Inject(MAT_DIALOG_DATA) private dialogData?: any
  ) {
    super();
  }

  ngOnInit(): void {
    // Detect if the current device truly supports hover (not emulated on touch)
    this.isHoverEnabled = this.detectHoverCapability();
    // Handle initialization for both dialog and overlay usage
    if (this.dialogData && !this.document) {
      // Dialog usage - initialize from injected data
      this.document = this.dialogData.document;
      this.documents = this.dialogData.documents;
      this.isBulkMode = this.dialogData.isBulkMode || false;

      // Prefetch dynamic fields ASAP from inputs (do not wait for versions)
      this.initDynamicFromInputs();

      if (this.document && !this.isBulkMode) {
        this.loadDocumentVersions();
      } else if (this.documents && this.isBulkMode) {
        this.loadBulkDocumentVersions();
      }
    }
    // For overlay usage, initialization happens through @Input properties and ngOnChanges
  }

  private detectHoverCapability(): boolean {
    try {
      const anyHover = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? (window.matchMedia('(any-hover: hover)').matches || window.matchMedia('(hover: hover)').matches)
        : false;
      const hasTouch = typeof navigator !== 'undefined'
        ? (('maxTouchPoints' in navigator && (navigator as any).maxTouchPoints > 0) ||
           ('msMaxTouchPoints' in navigator && (navigator as any).msMaxTouchPoints > 0) ||
           ('ontouchstart' in (window as any)))
        : false;
      return anyHover && !hasTouch;
    } catch {
      return false;
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Handle both single document and bulk mode
    if (changes['document'] && this.document && !this.isBulkMode) {
      this.initDynamicFromInputs();
      this.loadDocumentVersions();
    }
    if (changes['documents'] && this.documents && this.isBulkMode) {
      this.initDynamicFromInputs();
      this.loadBulkDocumentVersions();
    }

    // Re-apply filtering if allowedCreatorUserIds changes
    if (changes['allowedCreatorUserIds']) {
      if (this.isBulkMode && (this.documents && this.documents.length)) {
        this.loadBulkDocumentVersions();
      } else if (!this.isBulkMode && this.document) {
        this.loadDocumentVersions();
      }
    }

    // Also check if we have data from dialog injection and should initialize
    if (!changes['document'] && !changes['documents'] && this.dialogData && !this.document) {
      // Initialize from dialog data if @Input document is not set
      this.document = this.dialogData.document;
      this.documents = this.dialogData.documents;
      this.isBulkMode = this.dialogData.isBulkMode || false;
      if (this.document && !this.isBulkMode) {
        this.loadDocumentVersions();
      } else if (this.documents && this.isBulkMode) {
        this.loadBulkDocumentVersions();
      }
    }
    // Live refresh when a new version is uploaded elsewhere
    this.sub$.sink = this.commonService.versionUploaded$.subscribe((docId) => {
      if (!docId) return;
      if (!this.isBulkMode && this.document && this.document.documentId === docId) {
        this.loadDocumentVersions();
      }
      if (this.isBulkMode && this.documents && this.documents.some(d => d.documentId === docId)) {
        this.loadBulkDocumentVersions();
      }
    });
  }

  private initDynamicFromInputs() {
    if (!this.isBulkMode && this.document) {
      // If dynamic fields are pre-fetched from parent, use them immediately
      const preLabels = (this.document as any)?.dynamicLabels as string[] | undefined;
      const preKeys = (this.document as any)?.dynamicKeys as string[] | undefined;
      if (preLabels && preLabels.length > 0) {
        this.isDynamic = true;
        this.dynamicLabels = preLabels;
        this.dynamicKeys = (preKeys || preLabels.map(l => this.slugify(l)));
        return;
      }
      const passedCategoryId = (this.document as any)?.categoryId;
      if (passedCategoryId) {
        this.loadDynamicFieldsByCategoryId(passedCategoryId);
      } else {
        this.loadDynamicFieldsByDocumentId(this.document?.documentId);
        // Also try by category name as best-effort fallback
        const cname = (this.document as any)?.categoryName || (this.document as any)?.category?.name;
        if (cname) { this.loadDynamicFieldsForName(cname); }
      }
      return;
    }
    if (this.isBulkMode && this.documents && this.documents.length > 0) {
      const first = this.documents[0] as any;
      if (first?.dynamicLabels && first.dynamicLabels.length > 0) {
        this.isDynamic = true;
        this.dynamicLabels = first.dynamicLabels;
        this.dynamicKeys = (first.dynamicKeys || first.dynamicLabels.map((l: string) => this.slugify(l)));
        return;
      }
      if (first?.categoryId) {
        this.loadDynamicFieldsByCategoryId(first.categoryId);
      } else if (first?.documentId) {
        this.loadDynamicFieldsByDocumentId(first.documentId);
      }
    }
  }

  // ===== Dynamic category fields support =====
  isDynamic = false;
  dynamicLabels: string[] = [];
  dynamicKeys: string[] = [];
  // Simple in-memory cache to avoid repeated /category/{id}/fields calls
  private categoryFieldCache: { [categoryId: string]: { labels: string[]; keys: string[] } } = {};
  // Once headers are resolved (either from category fields or inferred),
  // don't allow later async paths to clear them
  private dynamicResolved = false;

  private slugify(label: string): string {
    return (label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  private loadDynamicFieldsForName(categoryName?: string) {
    const name = (categoryName || '').trim();
    if (!name) { this.isDynamic = false; this.dynamicLabels = []; this.dynamicKeys = []; return; }
    this.categoryService.getAllCategoriesForDropDown().subscribe((cats: any[]) => {
      const match = (cats || []).find((c: any) => ((c?.name || '') + '').toLowerCase() === name.toLowerCase());
      const id = match?.id;
      if (!id) { this.isDynamic = false; this.dynamicLabels = []; this.dynamicKeys = []; return; }
      const cached = this.categoryFieldCache[id];
      if (cached) {
        this.isDynamic = true;
        this.dynamicLabels = [...cached.labels];
        this.dynamicKeys = [...cached.keys];
        this.dynamicResolved = true;
        this.cdr.detectChanges();
        return;
      }
      this.categoryService.getCategoryFields(id).subscribe((fields: any[]) => {
        const defs = (fields || []).map((f: any) => ({
          label: f?.label || '',
          key: f?.field_key || f?.key || this.slugify(f?.label || '')
        }));
        if (defs.length > 0) {
          this.isDynamic = true;
          this.dynamicLabels = defs.map(d => d.label);
          this.dynamicKeys = defs.map(d => d.key);
          this.categoryFieldCache[id] = { labels: [...this.dynamicLabels], keys: [...this.dynamicKeys] };
          this.dynamicResolved = true;
          this.cdr.detectChanges();
        } else {
          // Keep any inferred labels; do not clear
          return;
        }
      }, () => { return; });
    });
  }

  private loadDynamicFieldsByDocumentId(documentId?: string) {
    const id = (documentId || '').trim();
    if (!id) { this.isDynamic = false; this.dynamicLabels = []; this.dynamicKeys = []; return; }
    this.documentService.getDocument(id).subscribe((doc: any) => {
      const categoryId = doc?.categoryId || doc?.categoryID || doc?.category_id;
      if (!categoryId) { this.isDynamic = false; this.dynamicLabels = []; this.dynamicKeys = []; return; }
      const cached = this.categoryFieldCache[categoryId];
      if (cached) {
        this.isDynamic = true;
        this.dynamicLabels = [...cached.labels];
        this.dynamicKeys = [...cached.keys];
        this.dynamicResolved = true;
        this.cdr.detectChanges();
        return;
      }
      this.categoryService.getCategoryFields(categoryId).subscribe((fields: any[]) => {
        const defs = (fields || []).map((f: any) => ({
          label: f?.label || '',
          key: f?.field_key || f?.key || this.slugify(f?.label || '')
        }));
        if (defs.length > 0) {
          this.isDynamic = true;
          this.dynamicLabels = defs.map(d => d.label);
          this.dynamicKeys = defs.map(d => d.key);
          this.categoryFieldCache[categoryId] = { labels: [...this.dynamicLabels], keys: [...this.dynamicKeys] };
          this.dynamicResolved = true;
          this.cdr.detectChanges();
        } else {
          // Keep any inferred labels; do not clear
          return;
        }
      }, () => { return; });
    }, () => { return; });
  }

  private loadDynamicFieldsByCategoryId(categoryId?: string) {
    const id = (categoryId || '').trim();
    if (!id) { this.isDynamic = false; this.dynamicLabels = []; this.dynamicKeys = []; return; }
    const cached = this.categoryFieldCache[id];
    if (cached) {
      this.isDynamic = true;
      this.dynamicLabels = [...cached.labels];
      this.dynamicKeys = [...cached.keys];
      this.dynamicResolved = true;
      this.cdr.detectChanges();
      return;
    }
    this.categoryService.getCategoryFields(id).subscribe((fields: any[]) => {
      const defs = (fields || []).map((f: any) => ({
        label: f?.label || '',
        key: f?.field_key || f?.key || this.slugify(f?.label || '')
      }));
      if (defs.length > 0) {
        this.isDynamic = true;
        this.dynamicLabels = defs.map(d => d.label);
        this.dynamicKeys = defs.map(d => d.key);
        this.categoryFieldCache[id] = { labels: [...this.dynamicLabels], keys: [...this.dynamicKeys] };
        this.dynamicResolved = true;
        this.cdr.detectChanges();
      } else {
        // Keep any inferred labels; do not clear
        return;
      }
    }, () => { return; });
  }

  get dynamicColSpan(): number {
    // Dynamic-only layout: number of dynamic labels (at least 1)
    return Math.max((this.dynamicLabels?.length || 0), 1);
  }
 

  getDynamicValue(version: DocumentVersion, index: number): string {
    if (!this.isDynamic) return '-';
    // index 0 corresponds to Field 1 (originalName)
    if (index === 0) { return (version?.originalName || '-') as any; }
    try {
      const key = this.dynamicKeys[index] || '';
      const labelLc = (this.dynamicLabels[index] || '').toLowerCase();
      // Prefer top-level field when available (e.g., seminars/creative/tor etc.)
      const topLevelVal = (version as any)[key];
      if (topLevelVal !== undefined && topLevelVal !== null && ('' + topLevelVal).trim() !== '') {
        const raw = '' + topLevelVal;
        return (labelLc.includes('date') || key.includes('date')) ? this.formatFriendlyDateDisplay(raw) : raw;
      }
      const raw = (version as any)?.extraData;
      const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
      let val = obj ? obj[key] : undefined;
      // Fallback: If label is a date and specific key is missing, try any extraData key containing 'date'
      if ((val === undefined || ('' + val).trim() === '') && (labelLc.includes('date') || key.includes('date'))) {
        const dateKey = Object.keys(obj || {}).find(k => (k || '').toLowerCase().includes('date') && ('' + obj[k]).trim() !== '');
        if (dateKey) val = obj[dateKey];
      }
      if (!(val && ('' + val).trim())) return '-';
      const out = '' + val;
      return (labelLc.includes('date') || key.includes('date')) ? this.formatFriendlyDateDisplay(out) : out;
    } catch { return '-'; }
  }

  private unslugify(key: string): string {
    if (!key) return '';
    const s = key.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  private inferColumnsFromVersions(versions: DocumentVersion[] | undefined) {
    if (!versions || versions.length === 0) return;
    // Use first submission (not current version) when available
    const first = versions.find(v => !(v as any).isCurrentVersion) || versions[0];
    try {
      const raw = (first as any)?.extraData;
      const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
      let keys = Object.keys(obj || {});

      // If no extraData keys, infer from top-level known fields
      if (keys.length === 0) {
        const candidates: Array<{ key: string; label: string }> = [];
        const addIf = (k: string, l: string) => { if ((first as any)[k] !== undefined) candidates.push({ key: k, label: l }); };
        // Seminars & Trainings
        addIf('hostOrganizer', 'Host/Organizer');
        addIf('eventDates', 'Date/s');
        addIf('venue', 'Venue');
        // TOR
        addIf('torMinorMajor', 'Major/Minor');
        addIf('torSchoolAttended', 'School Attended');
        addIf('torYearGraduated', 'Year Graduated');
        addIf('torAwardsReceived', 'Awards Received');
        addIf('torSpecialOrderNumber', 'Special Order no.');
        // Creative Efforts
        addIf('creDesignation', 'Designation/Role');
        addIf('creInclusiveDates', 'Inclusive Date/s');
        addIf('creVenue', 'Venue');
        // Research
        addIf('resConferenceOrganizer', 'Conference Organizer');
        addIf('resVenueDate', 'Venue/Date');
        // Professional Experience
        addIf('peInstitution', 'Institution');
        addIf('peDates', 'Inclusive Date/s');
        addIf('peYears', 'No. of Years');
        // Other Credentials
        addIf('ocSchoolAttended', 'School Attended');
        addIf('ocYearDate', 'Year/Date');
        // Community Involvement
        addIf('ciOnRole', 'Role');
        addIf('ciOnInclusiveDates', 'Inclusive Date/s');
        addIf('ciOffAgencyOrganization', 'Agency/Organization');
        addIf('ciOffNatureOfActivity', 'Nature of Activity');
        addIf('ciOffInclusiveDates', 'Inclusive Date/s');

        if (candidates.length > 0) {
          this.isDynamic = true;
          const firstTitle = candidates.some(c => c.key === 'hostOrganizer') ? 'Title of Seminar/Training/Workshop' : 'Title';
          this.dynamicLabels = [firstTitle, ...candidates.map(c => c.label)];
          this.dynamicKeys = ['originalName', ...candidates.map(c => c.key)];
          this.dynamicResolved = true;
          this.cdr.detectChanges();
          return;
        }
      }

      if (keys.length > 0) {
        this.isDynamic = true;
        this.dynamicLabels = ['Title', ...keys.map(k => this.unslugify(k))];
        this.dynamicKeys = ['originalName', ...keys];
        this.dynamicResolved = true;
        this.cdr.detectChanges();
      }
    } catch { /* ignore */ }
  }

  private formatFriendlyDateDisplay(raw: string): string {
    const normDash = (v: string) => (v || '').trim().replace(/\u2014/g, '–').replace(/-/g, '–').replace(/\s*–\s*/g, '–');
    const s0 = normDash(raw);
    // Keep common human-entered formats exactly as typed (normalize dash only)
    // 1) "Month D–D, YYYY"
    if (/^[A-Za-z]+\s+\d{1,2}–\d{1,2},\s*\d{4}$/i.test(s0)) { return s0; }
    // 2) "Month D, YYYY – Month D, YYYY" (allow spaces around dash in source)
    if (/^[A-Za-z]+\s+\d{1,2},\s*\d{4}–[A-Za-z]+\s+\d{1,2},\s*\d{4}$/i.test(s0)) {
      // add surrounding spaces for readability
      return s0.replace('–', ' – ');
    }
    const tryParse = (v: any): Date | null => {
      if (!v) return null;
      if (v instanceof Date) return v;
      const s = ('' + v).trim().replace(/\u2013|\u2014/g, '-'); // normalize dashes for Date()
      const d = new Date(s);
      return isNaN(d.getTime()) ? null : d;
    };
    const fmtFull = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const monthName = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
    const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

    // Try to detect range like "YYYY-MM-DD - YYYY-MM-DD" or similar
    const m = s0.split('–');
    if (m.length === 2) {
      const s = tryParse(m[0]);
      const e = tryParse(m[1]);
      if (s && e) {
        if (sameMonth(s, e)) return `${monthName(s)} ${s.getDate()}–${e.getDate()}, ${s.getFullYear()}`;
        if (s.getFullYear() === e.getFullYear()) return `${monthName(s)} ${s.getDate()} – ${monthName(e)} ${e.getDate()}, ${s.getFullYear()}`;
        return `${fmtFull(s)} – ${fmtFull(e)}`;
      }
    }
    // Single date
    const d = tryParse(s0);
    if (d) return fmtFull(d);
    return raw;
  }

  // ===== Certificate Date Filtering =====
  private filterByCertificateDate(versions: DocumentVersion[]): DocumentVersion[] {
    if (!versions || versions.length === 0) return versions;
    const fromY = this.certificateFrom ? new Date(this.certificateFrom).getUTCFullYear() : null;
    const toY = this.certificateTo ? new Date(this.certificateTo).getUTCFullYear() : fromY;
    if (!fromY && !toY) return versions;
    const start = fromY ?? toY!;
    const end = toY ?? fromY!;
    const inRange = (y: number) => y >= start && y <= end;

    const yearsFromString = (s?: string): number[] => {
      if (!s) return [];
      try {
        const text = ('' + s);
        const matches = text.match(/\b(19|20)\d{2}\b/g);
        return matches ? matches.map(v => parseInt(v, 10)) : [];
      } catch { return []; }
    };

    const candidateStrings = (v: DocumentVersion): string[] => {
      const c: string[] = [];
      const add = (x?: any) => { if (x && ('' + x).trim()) c.push('' + x); };
      add((v as any).eventDates);
      add((v as any).creInclusiveDates);
      add((v as any).peDates);
      add((v as any).ocYearDate);
      add((v as any).ciOnInclusiveDates);
      add((v as any).ciOffInclusiveDates);
      add((v as any).resVenueDate);
      try {
        const raw = (v as any).extraData;
        const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        Object.keys(obj || {}).forEach(k => {
          const val = obj[k];
          if (typeof val === 'string') add(val);
        });
      } catch {}
      return c;
    };

    return versions.filter(v => {
      const strs = candidateStrings(v);
      for (const s of strs) {
        const ys = yearsFromString(s);
        if (ys.some(inRange)) return true;
      }
      return false;
    });
  }

  loadDocumentVersions() {
    if (!this.document?.documentId) return;

    this.isLoading = true;
    const token = ++this.singleLoadToken;
    this.sub$.sink = this.commonService.getDocumentVersions(this.document.documentId, true, {
      certificateFrom: this.certificateFrom || undefined,
      certificateTo: this.certificateTo || undefined
    }).subscribe(
      (versions: DocumentVersion[]) => {
        if (token !== this.singleLoadToken) return; // stale load
        this.isLoading = false;
        console.log('All document versions received:', versions);
        // Filter out the parent/current version; optionally filter by allowed creator IDs
        let submitted = versions.filter(v => !v.isCurrentVersion);
        if (this.allowedCreatorUserIds && this.allowedCreatorUserIds.length > 0) {
          const allowed = new Set(this.allowedCreatorUserIds);
          submitted = submitted.filter(v => !!v.createdBy && allowed.has(v.createdBy as string));
        }
        // Apply certificate date filter if provided
        submitted = this.filterByCertificateDate(submitted);
        this.documentVersions = submitted;
        console.log('Filtered document versions (submissions only):', this.documentVersions);
        // Immediately infer columns from versions so UI renders even without category access
        if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
          this.inferColumnsFromVersions(this.documentVersions);
        }
        // Load dynamic field definitions for this category (single document)
        // Prefer categoryId passed from parent; fallback to document details
        const passedCategoryId = (this.document as any)?.categoryId;
        if (passedCategoryId) {
          this.loadDynamicFieldsByCategoryId(passedCategoryId);
        } else {
          this.loadDynamicFieldsByDocumentId(this.document?.documentId);
        }
        // Fallback: if labels are still empty (e.g., role cannot read category fields), infer from first version extraData
        setTimeout(() => {
          if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
            const first = this.documentVersions && this.documentVersions[0];
            if (first) {
              let keys: string[] = [];
              try {
                const raw = (first as any)?.extraData;
                const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
                keys = Object.keys(obj || {});
              } catch { keys = []; }
              this.isDynamic = true;
              this.dynamicLabels = ['Title', ...keys.map(k => this.unslugify(k))];
              this.dynamicKeys = ['originalName', ...keys];
              this.dynamicResolved = true;
            }
          }
        }, 0);
        this.groupDocumentsByUser();
        // Final safety: ensure at least one column (Title) so rows render
        if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
          this.isDynamic = true;
          this.dynamicLabels = ['Title'];
          this.dynamicKeys = ['originalName'];
          this.dynamicResolved = true;
        }
        console.log('Grouped versions:', this.groupedDocumentVersions);
      },
      (error) => {
        if (token !== this.singleLoadToken) return; // stale load
        this.isLoading = false;
        console.error('Error loading document versions:', error);
        this.toastrService.error('Failed to load document submissions');
      }
    );
  }

  loadBulkDocumentVersions() {
    if (!this.documents || this.documents.length === 0) return;

    this.isLoading = true;
    this.allDocumentVersions = [];
    const token = ++this.bulkLoadToken;

    // Limit concurrency to reduce rate-limiting on the API
    const loadWithLimit = async (concurrency = 1) => {
      const docs = [...this.documents!];
      const results: { document: DocumentView; versions: DocumentVersion[] }[] = [];
      let index = 0;

      const worker = async () => {
        while (true) {
          const currentIndex = index++;
          const document = docs[currentIndex];
          if (!document) break;
          try {
            // stronger retry/backoff with jitter for 429s
            let attempts = 0;
            let versions: any = [];
            while (attempts < 5) {
              try {
                versions = await this.commonService.getDocumentVersions(document.documentId, true).toPromise();
                break;
              } catch (err: any) {
                const status = err?.status || err?.statusCode;
                if (status === 429) {
                  const base = 800 * (attempts + 1);
                  const jitter = Math.floor(Math.random() * 400);
                  await new Promise(r => setTimeout(r, base + jitter));
                  attempts++;
                  continue;
                }
                throw err;
              }
            }
            let submittedVersions = (versions || []).filter(v => !v.isCurrentVersion);
            if (this.allowedCreatorUserIds && this.allowedCreatorUserIds.length > 0) {
              const allowed = new Set(this.allowedCreatorUserIds);
              submittedVersions = submittedVersions.filter(v => !!v.createdBy && allowed.has(v.createdBy as string));
            }
            results.push({ document, versions: submittedVersions });
          } catch (error) {
            console.error(`Error loading versions for document ${document.name}:`, error);
            results.push({ document, versions: [] });
          }
          // pacing delay to respect rate limits (with jitter)
          await new Promise(r => setTimeout(r, 350 + Math.floor(Math.random() * 200)));
        }
      };

      const workers = Array.from({ length: Math.min(concurrency, docs.length) }, () => worker());
      await Promise.all(workers);
      return results;
    };

    loadWithLimit(2).then(results => {
      if (token !== this.bulkLoadToken) return; // stale load
      this.isLoading = false;
      // Apply certificate date filter to each document's versions
      const filtered = results.map(item => ({
        document: item.document,
        versions: this.filterByCertificateDate(item.versions)
      }));
      this.allDocumentVersions = filtered.filter(result => result.versions.length > 0);
      // For bulk view, try to load dynamic fields based on the first document's category
      const first = this.documents && this.documents[0];
      // Immediately infer columns from versions before trying to fetch category fields
      if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
        const firstGroup = this.allDocumentVersions && this.allDocumentVersions[0];
        this.inferColumnsFromVersions(firstGroup?.versions);
      }
      const passedCategoryId = first ? (first as any).categoryId : '';
      if (passedCategoryId) {
        this.loadDynamicFieldsByCategoryId(passedCategoryId);
      } else if (first && (first as any).documentId) {
        this.loadDynamicFieldsByDocumentId((first as any).documentId);
      } else {
        const cname = (this.documents && this.documents[0]) ? ((this.documents[0] as any).categoryName || (this.documents[0] as any).category?.name || '') : '';
        this.loadDynamicFieldsForName(cname);
      }
      // Fallback: infer from first version extraData if labels are empty
      setTimeout(() => {
        if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
          const firstGroup = this.allDocumentVersions && this.allDocumentVersions[0];
          const firstVersion = firstGroup && firstGroup.versions && firstGroup.versions[0];
          if (firstVersion) {
            let keys: string[] = [];
            try {
              const raw = (firstVersion as any)?.extraData;
              const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
              keys = Object.keys(obj || {});
            } catch { keys = []; }
            this.isDynamic = true;
            this.dynamicLabels = ['Title', ...keys.map(k => this.unslugify(k))];
            this.dynamicKeys = ['originalName', ...keys];
            this.dynamicResolved = true;
          }
        }
      }, 0);
      this.groupBulkDocumentsByUser();
      // Final safety: ensure at least one column (Title) so rows render
      if (!this.dynamicResolved && (!this.dynamicLabels || this.dynamicLabels.length === 0)) {
        this.isDynamic = true;
        this.dynamicLabels = ['Title'];
        this.dynamicKeys = ['originalName'];
        this.dynamicResolved = true;
      }
      console.log('Bulk document versions loaded:', this.allDocumentVersions);
      console.log('Grouped bulk versions:', this.groupedDocumentVersions);
    });
  }

  // ===== Overlay-based preview behavior (match View Profile) =====
  private hoverOverlayRef: any = null;
  private hoverTimer: any = null;
  private hoverCloseTimer: any = null;
  private hoveredVersionId: string | null = null;
  private overlayEnterHandler = () => this.cancelHoverClose();
  private overlayLeaveHandler = () => this.queueHoverClose();

  onVersionClick(version: DocumentVersion, $event?: MouseEvent) {
    if ($event) { $event.preventDefault(); }
    if (!version?.id) { return; }
    // Close hover overlay if open
    if (this.hoverOverlayRef) {
      try { this.hoverOverlayRef.close(); } catch {}
      this.hoverOverlayRef = null;
    }
    this.overlay.open(BasePreviewComponent, {
      position: 'center',
      origin: 'global',
      data: {
        id: version.id,
        isVersion: true,
        isFromPreview: true,
        documentId: version.id,
        name: this.getDisplayName(version) || 'Preview',
        extension: 'pdf'
      },
      panelClass: ['file-preview-overlay-container', 'white-background']
    });
  }

  onVersionMouseEnter(version: DocumentVersion, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    if (!version?.id) { return; }
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      // If the same version is already open, just reposition
      if (this.hoverOverlayRef && this.hoveredVersionId === version.id) {
        this.onVersionMouseMove(version, $event);
        return;
      }

      // Compute constrained position near cursor
      const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));

      // Close existing hover overlay first
      if (this.hoverOverlayRef) {
        try { this.hoverOverlayRef.close(); } catch {}
        this.hoverOverlayRef = null;
      }

      this.hoverOverlayRef = this.overlay.open(BasePreviewComponent, {
        origin: 'global',
        position: { left: `${x}px`, top: `${y}px` },
        hasBackdrop: false,
        closeOnBackdropClick: false,
        panelClass: ['file-preview-overlay-container', 'hover-preview', 'white-background'],
        width: '360px',
        height: '240px',
        data: {
          id: version.id,
          isVersion: true,
          isFromPreview: true,
          documentId: version.id,
          name: this.getDisplayName(version) || 'Preview',
          extension: 'pdf',
          showFirstPageOnly: true
        }
      });
      this.hoveredVersionId = version.id;

      // Keep hover stable when cursor moves into the overlay
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch { /* ignore */ }
    }, 250);
  }

  onVersionMouseMove(version: DocumentVersion, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    if (!this.hoverOverlayRef) { return; }
    const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
    const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));
    try {
      const el = this.hoverOverlayRef.getPanelEl();
      if (el) {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
    } catch { /* ignore */ }
  }

  onVersionMouseLeave() {
    if (!this.isHoverEnabled) { return; }
    this.queueHoverClose();
  }

  private queueHoverClose() {
    clearTimeout(this.hoverTimer);
    clearTimeout(this.hoverCloseTimer);
    this.hoverCloseTimer = setTimeout(() => this.closeHover(), 200);
  }

  private cancelHoverClose() {
    clearTimeout(this.hoverCloseTimer);
  }

  private closeHover() {
    clearTimeout(this.hoverTimer);
    this.hoverTimer = null;
    clearTimeout(this.hoverCloseTimer);
    this.hoverCloseTimer = null;
    if (this.hoverOverlayRef) {
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.removeEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.removeEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch { /* ignore */ }
      try { this.hoverOverlayRef.close(); } catch {}
      this.hoverOverlayRef = null;
    }
    this.hoveredVersionId = null;
  }

  groupDocumentsByUser() {
    const grouped = this.documentVersions.reduce((groups, version) => {
      const user = version.createdByUser || 'Unknown User';
      if (!groups[user]) {
        groups[user] = [];
      }
      groups[user].push(version);
      return groups;
    }, {} as { [key: string]: DocumentVersion[] });

    this.groupedDocumentVersions = Object.keys(grouped)
      .sort()
      .map(user => ({
        user,
        documents: grouped[user].sort((a, b) =>
          new Date(b.modifiedDate || 0).getTime() - new Date(a.modifiedDate || 0).getTime()
        )
      }));
  }

  groupBulkDocumentsByUser() {
    // Flatten all versions from all documents
    const allVersions = this.allDocumentVersions.flatMap(item => item.versions);

    const grouped = allVersions.reduce((groups, version) => {
      const user = version.createdByUser || 'Unknown User';
      if (!groups[user]) {
        groups[user] = [];
      }
      groups[user].push(version);
      return groups;
    }, {} as { [key: string]: DocumentVersion[] });

    this.groupedDocumentVersions = Object.keys(grouped)
      .sort()
      .map(user => ({
        user,
        documents: grouped[user].sort((a, b) =>
          new Date(b.modifiedDate || 0).getTime() - new Date(a.modifiedDate || 0).getTime()
        )
      }));
  }

  get modalTitle(): string {
    if (this.isBulkMode) {
      const documentCount = this.documents?.length || 0;
      return `${documentCount} Document${documentCount > 1 ? 's' : ''} Submissions`;
    }
    return `${this.document?.name || 'Document'}'s Submissions`;
  }

  getDisplayName(version: DocumentVersion): string {
    if (this.isBulkMode) {
      // In bulk mode, try to find the document name from allDocumentVersions
      const documentItem = this.allDocumentVersions.find(item =>
        item.versions.some(v => v.id === version.id)
      );
      return version?.originalName || documentItem?.document?.name || '';
    }
    return version?.originalName || this.document?.name || '';
  }

  getDocumentNameForVersion(version: DocumentVersion): string {
    if (!this.isBulkMode) return '';

    const documentItem = this.allDocumentVersions.find(item =>
      item.versions.some(v => v.id === version.id)
    );

    return documentItem?.document?.name || '';
  }

  getFormattedDate(dateValue: any): string {
    if (!dateValue) return '-';
    const date = new Date(dateValue);
    return date.toLocaleDateString();
  }

  onVersionHover(version: DocumentVersion) {
    if (version) {
      // Clear any existing timeout
      if (this.hoverTimeout) {
        clearTimeout(this.hoverTimeout);
      }
      
      this.hoveredVersion = version;
      // Add a small delay to prevent rapid hover events
      this.hoverTimeout = setTimeout(() => {
        this.loadPreview(version);
        console.log('Hovered version:', this.hoveredVersion);
      }, 200);
    }
  }

  onVersionLeave() {
    // Add a small delay to prevent flickering
    this.hoverTimeout = setTimeout(() => {
      this.hoveredVersion = null;
      this.previewUrl = null;
      this.isPreviewLoading = false;
      console.log('Hovered version cleared. Preview URL cleared.');
    }, 100);
  }

  loadPreview(version: DocumentVersion) {
    if (!version?.id) return;
    
    console.log('Loading preview for version:', version);
    console.log('Version ID:', version.id);
    console.log('Version URL:', version.url);
    
    this.isPreviewLoading = true;
    this.previewUrl = null;
    
    const downloadObservable = this.documentDownloadService
      .downloadDocument(version.id, true, true); // Use cached version
    
    if (!downloadObservable) {
      console.error('Download service returned undefined observable');
      this.isPreviewLoading = false;
      this.toastrService.error('Failed to initialize download request');
      return;
    }
    
    this.sub$.sink = downloadObservable.subscribe(
      (data) => {
        console.log('Download response:', data);
        if (data.type === HttpEventType.Response) {
          console.log('Response body type:', data.body.type);
          console.log('Response body size:', data.body.size);
          const fileBlob = new Blob([data.body], { type: data.body.type });
          this.previewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
            URL.createObjectURL(fileBlob)
          );
          console.log('Preview URL created:', this.previewUrl);
          this.isPreviewLoading = false;
        }
      },
      (error) => {
        console.error('Error loading preview:', error);
        this.isPreviewLoading = false;
        
        // Show user-friendly error message for rate limiting
        if (error.status === 429) {
          this.toastrService.warning(
            this.translationService.getValue('TOO_MANY_REQUESTS_PLEASE_WAIT') || 
            'Too many requests. Please wait a moment before trying again.'
          );
        } else {
          this.toastrService.error(
            this.translationService.getValue('ERROR_LOADING_PREVIEW') || 
            'Error loading preview. Please try again.'
          );
        }
      }
    );
  }

  getPreviewUrl(version: DocumentVersion): string {
    return this.previewUrl ? this.previewUrl.toString() : '';
  }

  isImageFile(version: DocumentVersion): boolean {
    if (!version?.url) return false;
    const extension = version.url.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(extension || '');
  }

  isPdfFile(version: DocumentVersion): boolean {
    if (!version?.url) return false;
    const extension = version.url.split('.').pop()?.toLowerCase();
    return extension === 'pdf';
  }

  downloadDocument(version: DocumentVersion) {
    // Implement download functionality if needed
    console.log('Downloading:', version?.originalName);
  }
}
