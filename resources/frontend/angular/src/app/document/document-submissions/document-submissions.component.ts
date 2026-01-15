import { Direction } from '@angular/cdk/bidi';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { DocumentView } from '@core/domain-classes/document-view';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentService } from '../document.service';
import { UserService } from 'src/app/user/user.service';
import { Department, User } from '@core/domain-classes/user';
import { CategoryService } from '@core/services/category.service';
import { SecurityService } from '@core/security/security.service';
import { Document as DocxDocument, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, PageOrientation, convertInchesToTwip, ShadingType, ExternalHyperlink } from 'docx';

@Component({
  selector: 'app-document-submissions',
  templateUrl: './document-submissions.component.html',
  styleUrls: ['./document-submissions.component.scss']
})
export class DocumentSubmissionsComponent extends BaseComponent implements OnInit, OnDestroy {
  isLoading = false;
  direction: Direction;

  // For single document mode
  documentView: DocumentView | null = null;

  // For bulk mode
  bulkDocumentViews: DocumentView[] = [];
  bulkCreativeViews: DocumentView[] = [];
  bulkSeminarViews: DocumentView[] = [];
  bulkTorViews: DocumentView[] = [];
  // Additional category buckets
  bulkResearchViews: DocumentView[] = [];
  bulkProfessionalViews: DocumentView[] = [];
  bulkOtherCredentialsViews: DocumentView[] = [];
  bulkCommunityOnViews: DocumentView[] = [];
  bulkCommunityOffViews: DocumentView[] = [];
  // Dynamic categories (grouped by categoryId)
  dynamicCategoryGroupViews: DocumentView[][] = [];
  isBulkMode = false;
  // Optional filters passed via query params
  private filterCategoryId: string | null = null; // kept for backward compat (single)
  private filterCategoryIds: string[] | null = null; // supports multi-select

  // Header and filtering state
  departments: Department[] = [];
  selectedDepartmentId: string | null = null; // single for header
  private selectedDepartmentIds: string[] | null = null; // multi filter support
  allowedCreatorUserIds: string[] | null = null;
  categoryNameForHeader: string | null = null;
  staticYearRange = '(2019-2024)';
  isExporting = false;
  private categoryIdToName: Record<string, string> = {};
  private categoryIdToParentId: Record<string, string> = {};
  private docCategoryCache: Record<string, { id?: string; name?: string }> = {};
  canViewAllSubmissions = false;
  // Optional certificate date filter passed from All Documents
  certificateFrom?: string | null = null;
  certificateTo?: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private documentService: DocumentService,
    private commonService: CommonService,
    private translationService: TranslationService,
    private toastr: ToastrService,
    private userService: UserService,
    private categoryService: CategoryService,
    private securityService: SecurityService,
  ) {
    super();
  }

  private getCategoryIdByName(name?: string | null): string | undefined {
    if (!name) return undefined;
    const target = (name || '').toString().toLowerCase();
    for (const cid of Object.keys(this.categoryIdToName)) {
      const nm = (this.categoryIdToName[cid] || '').toString().toLowerCase();
      if (nm === target) return cid;
    }
    return undefined;
  }

  onBack(): void {
    this.router.navigate(['/documents']);
  }

  ngOnInit(): void {
    // Compute permission once at init
    try { this.canViewAllSubmissions = this.securityService.hasClaim('DOCUMENT_SUBMISSIONS_VIEW_ALL'); } catch { this.canViewAllSubmissions = false; }
    this.sub$.sink = this.translationService.lanDir$.subscribe((c: Direction) => (this.direction = c));

    this.sub$.sink = this.route.queryParamMap.subscribe(async (params) => {
      const id = params.get('id');
      const idsCsv = params.get('ids');
      const categoryId = params.get('categoryId');
      const categoryIdsCsv = params.get('categoryIds');
      const departmentId = params.get('departmentId');
      const departmentIdsCsv = params.get('departmentIds');
      this.certificateFrom = params.get('certificateFrom');
      this.certificateTo = params.get('certificateTo');

      if (!id && !idsCsv) {
        this.toastr.info('No documents selected.');
        return;
      }

      this.isLoading = true;
      try {
        // Preload categories to resolve names as fallback
        try {
          const cats = await this.categoryService.getAllCategoriesForDropDown().toPromise() as any[];
          (cats || []).forEach((c: any) => {
            if (c?.id) {
              this.categoryIdToName[c.id] = c?.name || '';
              if (c?.parentId) this.categoryIdToParentId[c.id] = c.parentId;
            }
          });
        } catch {}

        // Resolve category name for header if provided and store filter (supports multi)
        if (categoryIdsCsv) {
          const idsArr = categoryIdsCsv.split(',').map(s => s.trim()).filter(Boolean);
          this.filterCategoryIds = idsArr.length ? idsArr : null;
          this.filterCategoryId = (idsArr.length === 1 ? idsArr[0] : null);
          if (idsArr.length === 1) {
            try {
              const matchName = this.categoryIdToName[idsArr[0]] || '';
              if (matchName) this.categoryNameForHeader = matchName; else {
                const cats = await this.categoryService.getAllCategoriesForDropDown().toPromise() as any[];
                const match = (cats || []).find((c: any) => c.id === idsArr[0]);
                this.categoryNameForHeader = match?.name || null;
              }
            } catch { this.categoryNameForHeader = null; }
          } else {
            this.categoryNameForHeader = null; // multiple categories -> generic heading
          }
        } else if (categoryId) {
          this.filterCategoryId = categoryId;
          this.filterCategoryIds = [categoryId];
          try {
            const matchName = this.categoryIdToName[categoryId] || '';
            if (matchName) {
              this.categoryNameForHeader = matchName;
            } else {
              const cats = await this.categoryService.getAllCategoriesForDropDown().toPromise() as any[];
              const match = (cats || []).find((c: any) => c.id === categoryId);
              this.categoryNameForHeader = match?.name || null;
            }
          } catch { this.categoryNameForHeader = null; }
        } else {
          this.categoryNameForHeader = null;
        }

        // Load departments for reference (header rendering only)
        this.loadDepartments();

        // If department filter provided (single or multi), resolve allowed user ids upfront; otherwise show all when user has global view claim
        if (departmentIdsCsv) {
          const deptIds = departmentIdsCsv.split(',').map(s => s.trim()).filter(Boolean);
          await this.onDepartmentsChangeMulti(deptIds);
        } else if (departmentId && departmentId !== 'null' && departmentId !== 'undefined') {
          await this.onDepartmentChange(departmentId);
        } else {
          this.selectedDepartmentId = null;
          this.selectedDepartmentIds = null;
          // When user has global view permission, keep filter open (null)
          // Otherwise leave as null as well (shows all submissions the API returns for the user)
          this.allowedCreatorUserIds = null;
        }

        if (id) {
          await this.loadSingle(id);
        } else if (idsCsv) {
          const ids = idsCsv.split(',').map((s) => s.trim()).filter((s) => !!s);
          await this.loadBulk(ids, this.filterCategoryIds || (this.filterCategoryId ? [this.filterCategoryId] : undefined));
        }
      } finally {
        this.isLoading = false;
      }
    });
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
  }

  async loadSingle(id: string) {
    try {
      const doc = await this.documentService.getDocument(id).toPromise() as DocumentInfo;
      const name = doc?.name || 'Document';
      const catName = (doc as any)?.categoryName || (doc?.categoryId ? (this.categoryIdToName[doc.categoryId] || '') : '');
      // Prefetch category fields
      let dynamicLabels: string[] | undefined;
      let dynamicKeys: string[] | undefined;
      try {
        if ((doc as any)?.categoryId) {
          const fields: any = await this.categoryService.getCategoryFields((doc as any).categoryId).toPromise();
          if (Array.isArray(fields) && fields.length > 0) {
            dynamicLabels = fields.map((f: any) => f?.label || '');
            dynamicKeys = fields.map((f: any) => (f?.field_key || f?.key || (f?.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')));
          }
        }
      } catch {}
      this.documentView = {
        documentId: id,
        name: name,
        extension: 'metadata',
        isRestricted: !!doc?.isAllowDownload,
        isVersion: false,
        id: id,
        isFromPreview: true,
        categoryName: catName,
        // pass categoryId for dynamic fields
        categoryId: (doc as any)?.categoryId,
        dynamicLabels,
        dynamicKeys
      };
      this.isBulkMode = false;
      this.addReadAudit([id]);
    } catch (_) {
      // If fetch fails, still build a minimal view so the page renders
        this.documentView = {
        documentId: id,
        name: 'Document',
        extension: 'metadata',
        isRestricted: false,
        isVersion: false,
        id: id,
        isFromPreview: true,
          categoryName: ''
      };
      this.isBulkMode = false;
      this.addReadAudit([id]);
    }
  }

  async loadBulk(ids: string[], onlyCategoryIds?: string[]) {
    const views: DocumentView[] = [];
    for (const id of ids) {
      try {
        const doc = await this.documentService.getDocument(id).toPromise() as DocumentInfo;
        let catName = (doc as any)?.categoryName || (doc?.categoryId ? (this.categoryIdToName[doc.categoryId] || '') : '');
        let cid = ((doc as any)?.categoryId) || this.getCategoryIdByName(catName) || '';

        // If category name is missing or appears generic (e.g., parent only), try resolving via list endpoint (which includes denormalized names)
        if (!catName || !cid || (catName && catName.toLowerCase() === 'category')) {
          const cached = this.docCategoryCache[id];
          if (cached) {
            catName = cached.name || catName;
            cid = cached.id || cid;
          } else {
            try {
              const resource: any = { fields: '', orderBy: 'createdDate desc', createDate: null, pageSize: 1, skip: 0, searchQuery: '', name: '', metaTags: '', id, location: '', categoryId: '', departmentId: '' };
              const resp: any = await this.documentService.getDocuments(resource).toPromise();
              const body: any[] = (resp && resp.body) ? resp.body : [];
              if (Array.isArray(body) && body.length > 0) {
                const d = body[0] || {};
                catName = d.categoryName || catName;
                cid = d.categoryId || cid;
                this.docCategoryCache[id] = { id: cid, name: catName };
              }
            } catch {}
            // Pace to avoid 429 when many selections
            await new Promise(r => setTimeout(r, 80));
          }
        }

        views.push({
          documentId: id,
          name: doc?.name || 'Document',
          extension: 'metadata',
          isRestricted: !!doc?.isAllowDownload,
          isVersion: false,
          id: id,
          isFromPreview: true,
          categoryName: catName,
          categoryId: cid
        });
      } catch (_) {
        // If document fetch fails but a category filter was specified, trust the filter
        // so we don't drop the selected items from preview.
        const fallbackCategoryId = (onlyCategoryIds && onlyCategoryIds.length) ? onlyCategoryIds[0] : undefined;
        const fallbackCategoryName = fallbackCategoryId ? (this.categoryIdToName[fallbackCategoryId] || '') : '';
        views.push({
          documentId: id,
          name: 'Document',
          extension: 'metadata',
          isRestricted: false,
          isVersion: false,
          id: id,
          isFromPreview: true,
          categoryName: fallbackCategoryName,
          categoryId: fallbackCategoryId as any
        });
      }
    }
    // Apply category filter (if provided)
    const isInCategoryTree = (cid?: string | null, targetId?: string | null): boolean => {
      if (!cid || !targetId) return false;
      if (cid === targetId) return true;
      let current: string | undefined = cid as string;
      const guard = new Set<string>();
      while (current && !guard.has(current)) {
        guard.add(current);
        const parent = this.categoryIdToParentId[current];
        if (!parent) break;
        if (parent === targetId) return true;
        current = parent;
      }
      return false;
    };
    let filteredViews = (onlyCategoryIds && onlyCategoryIds.length
      ? views.filter((v: any) => (onlyCategoryIds as string[]).some(tid => isInCategoryTree((v as any)?.categoryId, tid)))
      : views);
    // Safety: if filter produced no items but we have selected docs, fall back to unfiltered
    if (views.length > 0 && filteredViews.length === 0) {
      filteredViews = views;
    }
    this.bulkDocumentViews = filteredViews;
    this.isBulkMode = true;
    this.addReadAudit(ids);
    // Fetch dynamic fields once per unique category and assign to views (reduces API calls)
    const uniqueCategoryIds = Array.from(new Set(filteredViews.map((v: any) => v?.categoryId).filter(Boolean))) as string[];
    const catFieldsMap: Record<string, { labels: string[]; keys: string[] }> = {};
    for (const cid of uniqueCategoryIds) {
      try {
        const fields: any = await this.categoryService.getCategoryFields(cid).toPromise();
        if (Array.isArray(fields) && fields.length > 0) {
          catFieldsMap[cid] = {
            labels: fields.map((f: any) => f?.label || ''),
            keys: fields.map((f: any) => (f?.field_key || f?.key || (f?.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')))
          };
        }
      } catch {}
      // small pacing to respect rate limits
      await new Promise(r => setTimeout(r, 120));
    }
    filteredViews.forEach((v: any) => {
      const defs = v?.categoryId ? catFieldsMap[v.categoryId] : undefined;
      if (defs) { v.dynamicLabels = defs.labels; v.dynamicKeys = defs.keys; }
    });
    // Build per-category arrays for UI grouping
    const nameLc = (d: any) => ((d?.categoryName || '').toString().toLowerCase());
    const isTor = (n?: string) => (n || '').includes('tor');
    const isCreative = (n?: string) => (n || '').includes('creative');
    const isResearch = (n?: string) => (n || '').includes('research') || (n || '').includes('paper');
    const isProfessional = (n?: string) => (n || '').includes('professional experience');
    const isOtherCred = (n?: string) => (n || '').includes('other credentials') || (n || '').includes('other qualifications');
    const isCommunityOn = (n?: string) => (n || '').includes('on campus');
    const isCommunityOff = (n?: string) => (n || '').includes('off campus');

    // Group by categoryId ALWAYS (so each category shows a section even if field defs are not accessible)
    const groupsByCategory: { [cid: string]: DocumentView[] } = {};
    filteredViews.forEach((v: any) => {
      const cid = v?.categoryId || 'uncategorized';
      if (!groupsByCategory[cid]) groupsByCategory[cid] = [] as DocumentView[];
      groupsByCategory[cid].push(v);
    });
    this.dynamicCategoryGroupViews = Object.values(groupsByCategory);

    // Legacy/static buckets (kept for export logic but no longer rendered in template)
    this.bulkTorViews = filteredViews.filter(v => isTor(nameLc(v)));
    this.bulkCreativeViews = filteredViews.filter(v => isCreative(nameLc(v)));
    this.bulkResearchViews = filteredViews.filter(v => isResearch(nameLc(v)));
    this.bulkProfessionalViews = filteredViews.filter(v => isProfessional(nameLc(v)));
    this.bulkOtherCredentialsViews = filteredViews.filter(v => isOtherCred(nameLc(v)));
    this.bulkCommunityOnViews = filteredViews.filter(v => isCommunityOn(nameLc(v)));
    this.bulkCommunityOffViews = filteredViews.filter(v => isCommunityOff(nameLc(v)));
    this.bulkSeminarViews = filteredViews.filter(v => !(
      isTor(nameLc(v)) || isCreative(nameLc(v)) || isResearch(nameLc(v)) ||
      isProfessional(nameLc(v)) || isOtherCred(nameLc(v)) ||
      isCommunityOn(nameLc(v)) || isCommunityOff(nameLc(v))
    ));

    // Fallback: ensure at least one group renders
    if ((this.dynamicCategoryGroupViews?.length || 0) === 0 && filteredViews.length > 0) {
      this.dynamicCategoryGroupViews = [filteredViews];
    }
  }

  private addReadAudit(ids: string[]) {
    // Log a read audit per selected document with throttling to avoid 429s
    ids.forEach((docId) => {
      this.sub$.sink = this.commonService
        .addDocumentReadAuditThrottled(docId)
        .subscribe(() => {}, () => {});
    });
  }

  // Departments and filtering
  private loadDepartments() {
    this.sub$.sink = this.userService.getDepartments().subscribe((deps: Department[] | any) => {
      if (Array.isArray(deps)) {
        this.departments = deps.filter((d) => d.isActive !== false);
      }
    });
  }

  async onDepartmentChange(deptId: string | null) {
    this.selectedDepartmentId = deptId || null;
    this.selectedDepartmentIds = this.selectedDepartmentId ? [this.selectedDepartmentId] : null;
    if (!this.selectedDepartmentId) {
      this.allowedCreatorUserIds = null;
    } else {
      try {
        const users = await this.userService.getUsersByDepartment(this.selectedDepartmentId).toPromise() as User[];
        this.allowedCreatorUserIds = (users || []).map(u => u.id).filter(Boolean) as string[];
      } catch {
        this.allowedCreatorUserIds = [];
      }
    }
    // Trigger refresh of versions in the modal via inputs change
    // No-op here; inputs bound in template will update
  }

  private async onDepartmentsChangeMulti(deptIds: string[]) {
    this.selectedDepartmentIds = (deptIds || []).filter(Boolean);
    // For header, show FACULTY when multiple
    this.selectedDepartmentId = (this.selectedDepartmentIds.length === 1 ? this.selectedDepartmentIds[0] : null);
    if (!this.selectedDepartmentIds || this.selectedDepartmentIds.length === 0) {
      this.allowedCreatorUserIds = null;
      return;
    }
    try {
      const results = await Promise.all(this.selectedDepartmentIds.map(id => this.userService.getUsersByDepartment(id).toPromise()));
      const allUsers: User[] = ([] as User[]).concat(...(results as any[]).map(r => Array.isArray(r) ? r : []));
      const uniq = Array.from(new Set((allUsers || []).map(u => u.id).filter(Boolean))) as string[];
      this.allowedCreatorUserIds = uniq;
    } catch {
      this.allowedCreatorUserIds = [];
    }
  }

  async exportDocuments() {
    try {
      this.isExporting = true;

      // Determine export table layout based on selected document categories (Seminars default)
      const isAllTor = this.isBulkMode
        ? this.bulkDocumentViews.every((d: any) => ((d?.categoryName || '').toLowerCase().includes('tor')))
        : ((this.documentView as any)?.categoryName || '').toLowerCase().includes('tor');
      const isAllCreative = !isAllTor && (this.isBulkMode
        ? this.bulkDocumentViews.every((d: any) => ((d?.categoryName || '').toLowerCase().includes('creative')))
        : ((this.documentView as any)?.categoryName || '').toLowerCase().includes('creative'));

      // Collect versions fresh, and include category-specific fields when present
      type Row = {
        title: string; user?: string; versionId?: string;
        host?: string; date?: string; venue?: string;
        torMinorMajor?: string; torSchoolAttended?: string; torYearGraduated?: string; torAwardsReceived?: string; torSpecialOrderNumber?: string;
        creDesignation?: string; creInclusiveDates?: string; creVenue?: string;
        // Research
        resConferenceOrganizer?: string; resVenueDate?: string;
        // Professional Experience
        peInstitution?: string; peDates?: string; peYears?: string;
        // Other Credentials / Qualifications
        ocSchoolAttended?: string; ocYearDate?: string;
        // Community - On Campus
        ciOnRole?: string; ciOnInclusiveDates?: string;
        // Community - Off Campus
        ciOffAgencyOrganization?: string; ciOffNatureOfActivity?: string; ciOffInclusiveDates?: string;
        cat?: 'tor' | 'creative' | 'seminars' | 'research' | 'professional' | 'othercred' | 'com_on' | 'com_off';
        // Dynamic support
        extraDataRaw?: string;
        categoryId?: string;
        categoryName?: string;
      };
      const rows: Row[] = [];

      if (this.isBulkMode) {
        // For each document, get versions then filter by allowed creators if set
        for (const view of this.bulkDocumentViews) {
          try {
            const versions = await this.commonService.getDocumentVersions(view.documentId).toPromise();
            (versions || [])
              .filter(v => !v.isCurrentVersion)
              .filter(v => !this.allowedCreatorUserIds || this.allowedCreatorUserIds.includes(v.createdBy as any))
              .forEach(v => rows.push({
                title: v.originalName || view.name,
                host: v.hostOrganizer || '',
                date: (v as any).eventDates || (v.modifiedDate as any) || '',
                venue: v.venue || '',
                user: (v as any).createdByUser || '',
                versionId: (v as any).id as any,
                extraDataRaw: (v as any).extraData || '',
                categoryId: (view as any)?.categoryId,
                categoryName: (view as any)?.categoryName,
                torMinorMajor: (v as any).torMinorMajor || '',
                torSchoolAttended: (v as any).torSchoolAttended || '',
                torYearGraduated: (v as any).torYearGraduated || '',
                torAwardsReceived: (v as any).torAwardsReceived || '',
                torSpecialOrderNumber: (v as any).torSpecialOrderNumber || '',
                creDesignation: (v as any).creDesignation || '',
                creInclusiveDates: (v as any).creInclusiveDates || '',
                creVenue: (v as any).creVenue || '',
                resConferenceOrganizer: (v as any).resConferenceOrganizer || '',
                resVenueDate: (v as any).resVenueDate || '',
                peInstitution: (v as any).peInstitution || '',
                peDates: (v as any).peDates || '',
                peYears: (v as any).peYears || '',
                ocSchoolAttended: (v as any).ocSchoolAttended || '',
                ocYearDate: (v as any).ocYearDate || '',
                ciOnRole: (v as any).ciOnRole || '',
                ciOnInclusiveDates: (v as any).ciOnInclusiveDates || '',
                ciOffAgencyOrganization: (v as any).ciOffAgencyOrganization || '',
                ciOffNatureOfActivity: (v as any).ciOffNatureOfActivity || '',
                ciOffInclusiveDates: (v as any).ciOffInclusiveDates || '',
                cat: (() => {
                  const lc = (((view as any)?.categoryName || '') as string).toLowerCase();
                  if (lc.includes('tor')) return 'tor';
                  if (lc.includes('creative')) return 'creative';
                  if (lc.includes('research') || lc.includes('paper')) return 'research';
                  if (lc.includes('professional experience')) return 'professional';
                  if (lc.includes('other credentials') || lc.includes('other qualifications')) return 'othercred';
                  if (lc.includes('on campus')) return 'com_on';
                  if (lc.includes('off campus')) return 'com_off';
                  return 'seminars';
                })()
              }));
          } catch {}
        }
      } else if (this.documentView) {
        try {
          const versions = await this.commonService.getDocumentVersions(this.documentView.documentId).toPromise();
          (versions || [])
            .filter(v => !v.isCurrentVersion)
            .filter(v => !this.allowedCreatorUserIds || this.allowedCreatorUserIds.includes(v.createdBy as any))
            .forEach(v => rows.push({
              title: v.originalName || this.documentView.name,
              host: v.hostOrganizer || '',
              date: (v as any).eventDates || (v.modifiedDate as any) || '',
              venue: v.venue || '',
              user: (v as any).createdByUser || '',
              versionId: (v as any).id as any,
              extraDataRaw: (v as any).extraData || '',
              categoryId: (this.documentView as any)?.categoryId,
              categoryName: (this.documentView as any)?.categoryName,
              torMinorMajor: (v as any).torMinorMajor || '',
              torSchoolAttended: (v as any).torSchoolAttended || '',
              torYearGraduated: (v as any).torYearGraduated || '',
              torAwardsReceived: (v as any).torAwardsReceived || '',
              torSpecialOrderNumber: (v as any).torSpecialOrderNumber || '',
              creDesignation: (v as any).creDesignation || '',
              creInclusiveDates: (v as any).creInclusiveDates || '',
              creVenue: (v as any).creVenue || '',
              resConferenceOrganizer: (v as any).resConferenceOrganizer || '',
              resVenueDate: (v as any).resVenueDate || '',
              peInstitution: (v as any).peInstitution || '',
              peDates: (v as any).peDates || '',
              peYears: (v as any).peYears || '',
              ocSchoolAttended: (v as any).ocSchoolAttended || '',
              ocYearDate: (v as any).ocYearDate || '',
              ciOnRole: (v as any).ciOnRole || '',
              ciOnInclusiveDates: (v as any).ciOnInclusiveDates || '',
              ciOffAgencyOrganization: (v as any).ciOffAgencyOrganization || '',
              ciOffNatureOfActivity: (v as any).ciOffNatureOfActivity || '',
              ciOffInclusiveDates: (v as any).ciOffInclusiveDates || '',
              cat: (() => {
                const lc = (((this.documentView as any)?.categoryName || '') as string).toLowerCase();
                if (lc.includes('tor')) return 'tor';
                if (lc.includes('creative')) return 'creative';
                if (lc.includes('research') || lc.includes('paper')) return 'research';
                if (lc.includes('professional experience')) return 'professional';
                if (lc.includes('other credentials') || lc.includes('other qualifications')) return 'othercred';
                if (lc.includes('on campus')) return 'com_on';
                if (lc.includes('off campus')) return 'com_off';
                return 'seminars';
              })()
            }));
        } catch {}
      }

      // Build header as separate centered paragraphs (Word ignores \n in TextRun)
      const deptName = this.selectedDepartmentId
        ? (this.departments.find(d => d.id === this.selectedDepartmentId)?.name || 'FACULTY')
        : 'FACULTY';
      const listTitleText = this.categoryNameForHeader
        ? `LIST OF ${this.categoryNameForHeader.toUpperCase()} ATTENDED BY THE FACULTY`
        : 'LIST OF DOCUMENTS UPLOADED BY THE FACULTIES';

      const headerParas: Paragraph[] = [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276 }, children: [ new TextRun({ text: 'Father Saturnino Urios University', bold: false, font: 'Arial' }) ]}),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276 }, children: [ new TextRun({ text: deptName, bold: true, font: 'Arial' }) ]}),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276 }, children: [ new TextRun({ text: 'Butuan City', bold: false, font: 'Arial' }) ]}),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276 }, children: [ new TextRun({ text: listTitleText, bold: true, font: 'Arial' }) ]}),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276 }, children: [ new TextRun({ text: this.staticYearRange, bold: true, font: 'Arial' }) ]}),
      ];

      const headerParagraph = (text: string) => new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 120, line: 240 }, // 6pt before/after, single line
        children: [new TextRun({ text, bold: true, font: 'Arial' })],
      });

      const bodyParagraph = (text: string) => new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 120, after: 120, line: 240 },
        indent: { left: convertInchesToTwip(0.1) },
        children: [new TextRun({ text, font: 'Arial' })],
      });

      // Dynamic field definitions per category (from pre-fetched views)
      const dynamicByCategory: Record<string, { labels: string[]; keys: string[]; name?: string }> = {};
      if (this.isBulkMode) {
        (this.bulkDocumentViews || []).forEach((v: any) => {
          if (Array.isArray(v?.dynamicLabels) && v.dynamicLabels.length > 0) {
            dynamicByCategory[v.categoryId || ''] = { labels: v.dynamicLabels, keys: (v.dynamicKeys || v.dynamicLabels.map((l: string) => (l || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))), name: v.categoryName };
          }
        });
      } else if (this.documentView) {
        const dv: any = this.documentView;
        if (Array.isArray(dv?.dynamicLabels) && dv.dynamicLabels.length > 0) {
          dynamicByCategory[dv.categoryId || ''] = { labels: dv.dynamicLabels, keys: (dv.dynamicKeys || dv.dynamicLabels.map((l: string) => (l || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))), name: dv.categoryName };
        }
      }

      const headerRow = isAllTor ? new TableRow({
        children: [
          new TableCell({ children: [headerParagraph('Degree')], width: { size: 28, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Major/Minor')], width: { size: 18, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('School Attended')], width: { size: 22, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Year Graduated')], width: { size: 12, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Awards Received')], width: { size: 10, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Special Order no.')], width: { size: 10, type: WidthType.PERCENTAGE } }),
        ],
      }) : (isAllCreative ? new TableRow({
        children: [
          new TableCell({ children: [headerParagraph('Title/Topic/Activity')], width: { size: 40, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Designation/Role')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Inclusive Date/s')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Venue')], width: { size: 20, type: WidthType.PERCENTAGE } }),
        ],
      }) : new TableRow({
        children: [
          new TableCell({ children: [headerParagraph('Title of Seminar/Training/Workshop')], width: { size: 40, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Host/Organizer')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Date/s')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Venue')], width: { size: 20, type: WidthType.PERCENTAGE } }),
        ],
      }));

      // Build token map for version hyperlinks
      const versionIds = Array.from(new Set(rows.map(r => r.versionId).filter(Boolean) as string[]));
      const tokenMap: Record<string, string> = {};
      if (versionIds.length > 0) {
        try {
          const tokenResults = await Promise.all(versionIds.map(id => this.commonService.getDocumentToken(id).toPromise()));
          versionIds.forEach((id, idx) => {
            const token = (tokenResults[idx] as any)?.result;
            if (token) tokenMap[id] = token;
          });
        } catch {}
      }

      // Group by user
      const grouped: Record<string, Row[]> = {};
      rows.forEach(r => {
        const key = r.user || 'Unknown User';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(r);
      });

      const tableRows: TableRow[] = [headerRow];

      Object.keys(grouped).forEach(userName => {
        // User header row spanning all columns with blue shading
        tableRows.push(new TableRow({
          children: [new TableCell({
            columnSpan: (isAllTor ? 6 : 4),
            children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [new TextRun({ text: userName, bold: true, font: 'Arial' })] })],
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'e3f2fd' },
          })],
        }));

        grouped[userName].forEach(r => {
          const linkParagraph = (() => {
            const vid = (r as any).versionId as string | undefined;
            if (vid && tokenMap[vid]) {
              const host = (typeof window !== 'undefined' && window.location) ? `${window.location.protocol}//${window.location.host}/` : '/';
              const url = `${host}api/document/${vid}/officeviewer?isVersion=true&token=${tokenMap[vid]}`;
              return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [
                new ExternalHyperlink({ link: url, children: [ new TextRun({ text: r.title || '', underline: {}, color: '0563C1', font: 'Arial' }) ] })
              ]});
            }
            return bodyParagraph(r.title || '');
          })();

          tableRows.push(new TableRow({
            children: [
              new TableCell({ children: [
                linkParagraph
              ] }),
              ...(isAllTor ? [
                new TableCell({ children: [bodyParagraph(r.torMinorMajor || '')] }),
                new TableCell({ children: [bodyParagraph(r.torSchoolAttended || '')] }),
                new TableCell({ children: [bodyParagraph(r.torYearGraduated || '')] }),
                new TableCell({ children: [bodyParagraph(r.torAwardsReceived || '')] }),
                new TableCell({ children: [bodyParagraph(r.torSpecialOrderNumber || '')] }),
              ] : (isAllCreative ? [
                new TableCell({ children: [bodyParagraph(r.creDesignation || '')] }),
                new TableCell({ children: [bodyParagraph(r.creInclusiveDates || '')] }),
                new TableCell({ children: [bodyParagraph(r.creVenue || '')] }),
              ] : [
                new TableCell({ children: [bodyParagraph(r.host || '')] }),
                new TableCell({ children: [bodyParagraph(r.date || '')] }),
                new TableCell({ children: [bodyParagraph(r.venue || '')] }),
              ]))
            ],
          }));
        });
      });

      const table = new Table({ rows: tableRows, width: { size: 100, type: WidthType.PERCENTAGE } });

      // If mixed categories, build separate tables for each detected category
      const creativeRowsAll = rows.filter(r => r.cat === 'creative');
      const seminarRowsAll = rows.filter(r => r.cat === 'seminars');
      const torRowsAll = rows.filter(r => r.cat === 'tor');
      const researchRowsAll = rows.filter(r => r.cat === 'research');
      const professionalRowsAll = rows.filter(r => r.cat === 'professional');
      const otherCredRowsAll = rows.filter(r => r.cat === 'othercred');
      const communityOnRowsAll = rows.filter(r => r.cat === 'com_on');
      const communityOffRowsAll = rows.filter(r => r.cat === 'com_off');

      // Exclude rows that belong to dynamic categories so they don't appear twice
      const isDynamicRow = (r: Row) => !!(r.categoryId && dynamicByCategory[r.categoryId || '']);
      const creativeRows = creativeRowsAll.filter(r => !isDynamicRow(r));
      const seminarRows = seminarRowsAll.filter(r => !isDynamicRow(r));
      const torRows = torRowsAll.filter(r => !isDynamicRow(r));
      const researchRows = researchRowsAll.filter(r => !isDynamicRow(r));
      const professionalRows = professionalRowsAll.filter(r => !isDynamicRow(r));
      const otherCredRows = otherCredRowsAll.filter(r => !isDynamicRow(r));
      const communityOnRows = communityOnRowsAll.filter(r => !isDynamicRow(r));
      const communityOffRows = communityOffRowsAll.filter(r => !isDynamicRow(r));

      type Mode = 'creative' | 'seminars' | 'tor' | 'research' | 'professional' | 'othercred' | 'com_on' | 'com_off';

      // Build a dynamic-table section for categories that define dynamic fields
      const buildDynamicSection = (sectionRows: Row[], labels: string[], keys: string[]): Table => {
        const firstLabel = labels && labels.length ? labels[0] : 'Title';
        const restLabels = (labels || []).slice(1);
        const restKeys = (keys || []).slice(1);
        const hRow = new TableRow({ children: [
          new TableCell({ children: [headerParagraph(firstLabel)], width: { size: 20, type: WidthType.PERCENTAGE } }),
          ...restLabels.map((lbl) => new TableCell({ children: [headerParagraph(lbl)], width: { size: Math.max(80 / Math.max(restLabels.length, 1), 10), type: WidthType.PERCENTAGE } }))
        ]});

        const group: Record<string, Row[]> = {};
        sectionRows.forEach(r => {
          const key = r.user || 'Unknown User';
          if (!group[key]) group[key] = [];
          group[key].push(r);
        });

        const rowsOut: TableRow[] = [hRow];
        Object.keys(group).forEach(userName => {
          rowsOut.push(new TableRow({
            children: [new TableCell({
              columnSpan: (1 + labels.length),
              children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [new TextRun({ text: userName, bold: true, font: 'Arial' })] })],
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'e3f2fd' },
            })],
          }));
          group[userName].forEach(r => {
            const linkParagraph = (() => {
              const vid = (r as any).versionId as string | undefined;
              if (vid && tokenMap[vid]) {
                const host = (typeof window !== 'undefined' && window.location) ? `${window.location.protocol}//${window.location.host}/` : '/';
                const url = `${host}api/document/${vid}/officeviewer?isVersion=true&token=${tokenMap[vid]}`;
              return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [
                new ExternalHyperlink({ link: url, children: [ new TextRun({ text: r.title || '', underline: {}, color: '0563C1', font: 'Arial' }) ] })
              ]});
              }
              return bodyParagraph(r.title || '');
            })();

            // Parse extraData
            let extra: any = {};
            try { extra = JSON.parse((r.extraDataRaw || '{}') as any); } catch { extra = {}; }
            const valueCells = restKeys.map((k, idx) => {
              const lbl = restLabels[idx] || '';
              const raw = extra && extra[k] ? String(extra[k]) : '';
              const out = (lbl.toLowerCase().includes('date') || k.includes('date')) ? this.__formatFriendlyDate(raw) : raw;
              return new TableCell({ children: [bodyParagraph(out)] });
            });

            rowsOut.push(new TableRow({
              children: [ new TableCell({ children: [linkParagraph] }), ...valueCells ],
            }));
          });
        });
        return new Table({ rows: rowsOut, width: { size: 100, type: WidthType.PERCENTAGE } });
      };
      const buildSection = (sectionRows: Row[], mode: Mode): Table => {
        let hRow: TableRow;
        if (mode === 'tor') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Degree')], width: { size: 28, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Major/Minor')], width: { size: 18, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('School Attended')], width: { size: 22, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Year Graduated')], width: { size: 12, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Awards Received')], width: { size: 10, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Special Order no.')], width: { size: 10, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'creative') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Title/Topic/Activity')], width: { size: 40, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Designation/Role')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Inclusive Date/s')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Venue')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'research') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Title of Paper')], width: { size: 40, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Conference Organizer')], width: { size: 30, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Venue/Date')], width: { size: 30, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'professional') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Rank/Position')], width: { size: 28, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Institution')], width: { size: 28, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Inclusive Date/s')], width: { size: 22, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('No. of Years')], width: { size: 22, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'othercred') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('School Attended')], width: { size: 50, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Year/Date')], width: { size: 50, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'com_on') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Name of Activity')], width: { size: 40, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Role')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Inclusive Date/s')], width: { size: 40, type: WidthType.PERCENTAGE } }),
          ]});
        } else if (mode === 'com_off') {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Name of Activity')], width: { size: 30, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Agency/Organization')], width: { size: 25, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Nature of Activity')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Role')], width: { size: 10, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Inclusive Date/s')], width: { size: 15, type: WidthType.PERCENTAGE } }),
          ]});
        } else {
          hRow = new TableRow({ children: [
            new TableCell({ children: [headerParagraph('Title of Seminar/Training/Workshop')], width: { size: 40, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Host/Organizer')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Date/s')], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [headerParagraph('Venue')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          ]});
        }

        const group: Record<string, Row[]> = {};
        sectionRows.forEach(r => {
          const key = r.user || 'Unknown User';
          if (!group[key]) group[key] = [];
          group[key].push(r);
        });

        const rowsOut: TableRow[] = [hRow];
        Object.keys(group).forEach(userName => {
          rowsOut.push(new TableRow({
            children: [new TableCell({
              columnSpan: mode === 'tor' ? 6 : 4,
              children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [new TextRun({ text: userName, bold: true, font: 'Arial' })] })],
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'e3f2fd' },
            })],
          }));
          group[userName].forEach(r => {
            const linkParagraph = (() => {
              const vid = (r as any).versionId as string | undefined;
              if (vid && tokenMap[vid]) {
                const host = (typeof window !== 'undefined' && window.location) ? `${window.location.protocol}//${window.location.host}/` : '/';
                const url = `${host}api/document/${vid}/officeviewer?isVersion=true&token=${tokenMap[vid]}`;
              return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [
                new ExternalHyperlink({ link: url, children: [ new TextRun({ text: r.title || '', underline: {}, color: '0563C1', font: 'Arial' }) ] })
              ]});
              }
              return bodyParagraph(r.title || '');
            })();

            rowsOut.push(new TableRow({
              children: [
                new TableCell({ children: [linkParagraph] }),
                ...(mode === 'tor' ? [
                  new TableCell({ children: [bodyParagraph(r.torMinorMajor || '')] }),
                  new TableCell({ children: [bodyParagraph(r.torSchoolAttended || '')] }),
                  new TableCell({ children: [bodyParagraph(r.torYearGraduated || '')] }),
                  new TableCell({ children: [bodyParagraph(r.torAwardsReceived || '')] }),
                  new TableCell({ children: [bodyParagraph(r.torSpecialOrderNumber || '')] }),
                ] : (mode === 'creative' ? [
                  new TableCell({ children: [bodyParagraph(r.creDesignation || '')] }),
                  new TableCell({ children: [bodyParagraph(r.creInclusiveDates || '')] }),
                  new TableCell({ children: [bodyParagraph(r.creVenue || '')] }),
                ] : (mode === 'research' ? [
                  new TableCell({ children: [bodyParagraph(r.resConferenceOrganizer || '')] }),
                  new TableCell({ children: [bodyParagraph(r.resVenueDate || '')] }),
                ] : (mode === 'professional' ? [
                  new TableCell({ children: [bodyParagraph(r.peInstitution || '')] }),
                  new TableCell({ children: [bodyParagraph(r.peDates || '')] }),
                  new TableCell({ children: [bodyParagraph(r.peYears || '')] }),
                ] : (mode === 'othercred' ? [
                  new TableCell({ children: [bodyParagraph(r.ocSchoolAttended || '')] }),
                  new TableCell({ children: [bodyParagraph(r.ocYearDate || '')] }),
                ] : (mode === 'com_on' ? [
                  new TableCell({ children: [bodyParagraph(r.ciOnRole || '')] }),
                  new TableCell({ children: [bodyParagraph(r.ciOnInclusiveDates || '')] }),
                ] : (mode === 'com_off' ? [
                  new TableCell({ children: [bodyParagraph(r.ciOffAgencyOrganization || '')] }),
                  new TableCell({ children: [bodyParagraph(r.ciOffNatureOfActivity || '')] }),
                  new TableCell({ children: [bodyParagraph((r as any).ciOffRole || '')] }),
                  new TableCell({ children: [bodyParagraph(r.ciOffInclusiveDates || '')] }),
                ] : [
                  new TableCell({ children: [bodyParagraph(r.host || '')] }),
                  new TableCell({ children: [bodyParagraph(r.date || '')] }),
                  new TableCell({ children: [bodyParagraph(r.venue || '')] }),
                ]))))))
            )],
            }));
          });
        });
        return new Table({ rows: rowsOut, width: { size: 100, type: WidthType.PERCENTAGE } });
      };

      const docChildren: any[] = [...headerParas, new Paragraph({ text: '' })];
      // Add dynamic sections first (one per category with definitions and rows)
      const dynamicCategoryIdsOrder = Object.keys(dynamicByCategory).filter(cid => rows.some(r => r.categoryId === cid));
      dynamicCategoryIdsOrder.forEach(cid => {
        const defs = dynamicByCategory[cid];
        const sectRows = rows.filter(r => r.categoryId === cid);
        if (!defs || !defs.labels?.length || sectRows.length === 0) return;
        const heading = (defs.name || 'CATEGORY').toUpperCase();
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: heading, bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildDynamicSection(sectRows, defs.labels, defs.keys));
      });
      if (creativeRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'CREATIVE EFFORTS', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(creativeRows, 'creative'));
      }
      if (seminarRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'SEMINARS AND TRAININGS', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(seminarRows, 'seminars'));
      }
      if (torRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'TOR', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(torRows, 'tor'));
      }
      if (researchRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'RESEARCH', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(researchRows, 'research'));
      }
      if (professionalRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'PROFESSIONAL EXPERIENCE (OTHER THAN TEACHING)', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(professionalRows, 'professional'));
      }
      if (otherCredRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'OTHER CREDENTIALS / OTHER QUALIFICATIONS', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(otherCredRows, 'othercred'));
      }
      if (communityOnRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'COMMUNITY INVOLVEMENT (ON CAMPUS)', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(communityOnRows, 'com_on'));
      }
      if (communityOffRows.length) {
        docChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ new TextRun({ text: 'COMMUNITY INVOLVEMENT (OFF CAMPUS)', bold: true }) ], spacing: { before: 200, after: 200 } }));
        docChildren.push(buildSection(communityOffRows, 'com_off'));
      }

      const doc = new DocxDocument({
        styles: {
          default: {
            document: {
              run: { font: 'Arial' },
            },
          },
        },
        sections: [{
          properties: {
            page: {
              size: {
                orientation: PageOrientation.LANDSCAPE,
                // Some Word versions expect portrait dims with landscape flag
                width: convertInchesToTwip(8.5),
                height: convertInchesToTwip(11),
              },
              margin: {
                top: convertInchesToTwip(1),
                right: convertInchesToTwip(1),
                bottom: convertInchesToTwip(1),
                left: convertInchesToTwip(1),
              },
            },
          },
          children: docChildren,
        }],
      });

      const blob = await Packer.toBlob(doc);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      // Build file name: <DEPTCODE>-LIST-OF-<CATEGORY>.DOCX
      const deptObj = this.departments.find(d => d.id === this.selectedDepartmentId);
      const deptCode = (deptObj?.code || 'FACULTY').toUpperCase().replace(/[^A-Z0-9]+/g, '');
      const categoryPart = (this.categoryNameForHeader || 'DOCUMENTS').toUpperCase().replace(/[^A-Z0-9]+/g, '-');
      const fileName = `${deptCode}-LIST-OF-${categoryPart}.DOCX`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      this.toastr.error('Failed to export documents');
    } finally {
      this.isExporting = false;
    }
  }

  private __formatFriendlyDate(raw: string): string {
    const normDash = (v: string) => (v || '').trim().replace(/\u2014/g, '–').replace(/-/g, '–').replace(/\s*–\s*/g, '–');
    const s0 = normDash(raw);
    if (/^[A-Za-z]+\s+\d{1,2}–\d{1,2},\s*\d{4}$/i.test(s0)) { return s0; }
    if (/^[A-Za-z]+\s+\d{1,2},\s*\d{4}–[A-Za-z]+\s+\d{1,2},\s*\d{4}$/i.test(s0)) { return s0.replace('–', ' – '); }
    const parse = (v: string): Date | null => {
      if (!v) return null;
      const d = new Date(v.replace(/\u2013|\u2014/g, '-'));
      return isNaN(d.getTime()) ? null : d;
    };
    const fmtFull = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
    const monthName = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
    const parts = s0.split('–');
    if (parts.length === 2) {
      const sd = parse(parts[0]);
      const ed = parse(parts[1]);
      if (sd && ed) {
        if (sameMonth(sd, ed)) return `${monthName(sd)} ${sd.getDate()}–${ed.getDate()}, ${sd.getFullYear()}`;
        if (sd.getFullYear() === ed.getFullYear()) return `${monthName(sd)} ${sd.getDate()} – ${monthName(ed)} ${ed.getDate()}, ${sd.getFullYear()}`;
        return `${fmtFull(sd)} – ${fmtFull(ed)}`;
      }
    }
    const d = parse(s0);
    return d ? fmtFull(d) : raw;
  }
}


