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
  isBulkMode = false;

  // Header and filtering state
  departments: Department[] = [];
  selectedDepartmentId: string | null = null;
  allowedCreatorUserIds: string[] | null = null;
  categoryNameForHeader: string | null = null;
  staticYearRange = '(2019-2024)';
  isExporting = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private documentService: DocumentService,
    private commonService: CommonService,
    private translationService: TranslationService,
    private toastr: ToastrService,
    private userService: UserService,
    private categoryService: CategoryService,
  ) {
    super();
  }

  ngOnInit(): void {
    this.sub$.sink = this.translationService.lanDir$.subscribe((c: Direction) => (this.direction = c));

    this.sub$.sink = this.route.queryParamMap.subscribe(async (params) => {
      const id = params.get('id');
      const idsCsv = params.get('ids');
      const categoryId = params.get('categoryId');
      const departmentId = params.get('departmentId');

      if (!id && !idsCsv) {
        this.toastr.info('No documents selected.');
        return;
      }

      this.isLoading = true;
      try {
        // Resolve category name for header if provided
        if (categoryId) {
          try {
            const cats = await this.categoryService.getAllCategoriesForDropDown().toPromise() as any[];
            const match = (cats || []).find((c: any) => c.id === categoryId);
            this.categoryNameForHeader = match?.name || null;
          } catch { this.categoryNameForHeader = null; }
        } else {
          this.categoryNameForHeader = null;
        }

        // Load departments for reference (header rendering only)
        this.loadDepartments();

        // If departmentId provided, resolve allowed user ids upfront
        if (departmentId && departmentId !== 'null' && departmentId !== 'undefined') {
          await this.onDepartmentChange(departmentId);
        } else {
          this.selectedDepartmentId = null;
          this.allowedCreatorUserIds = null;
        }

        if (id) {
          await this.loadSingle(id);
        } else if (idsCsv) {
          const ids = idsCsv.split(',').map((s) => s.trim()).filter((s) => !!s);
          await this.loadBulk(ids);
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
      this.documentView = {
        documentId: id,
        name: name,
        extension: 'metadata',
        isRestricted: !!doc?.isAllowDownload,
        isVersion: false,
        id: id,
        isFromPreview: true,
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
      };
      this.isBulkMode = false;
      this.addReadAudit([id]);
    }
  }

  async loadBulk(ids: string[]) {
    const views: DocumentView[] = [];
    for (const id of ids) {
      try {
        const doc = await this.documentService.getDocument(id).toPromise() as DocumentInfo;
        views.push({
          documentId: id,
          name: doc?.name || 'Document',
          extension: 'metadata',
          isRestricted: !!doc?.isAllowDownload,
          isVersion: false,
          id: id,
          isFromPreview: true,
        });
      } catch (_) {
        views.push({
          documentId: id,
          name: 'Document',
          extension: 'metadata',
          isRestricted: false,
          isVersion: false,
          id: id,
          isFromPreview: true,
        });
      }
    }
    this.bulkDocumentViews = views;
    this.isBulkMode = true;
    this.addReadAudit(ids);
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

  async exportDocuments() {
    try {
      this.isExporting = true;

      // Collect versions based on current view (bulk or single) from groupedDocumentVersions in the child
      // Simpler: rebuild from current filters by fetching versions for each displayed documentView
      const rows: Array<{ title: string; host?: string; date?: string; venue?: string; user?: string; versionId?: string }>= [];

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
                date: v.eventDates || (v.modifiedDate as any) || '',
                venue: v.venue || '',
                user: (v as any).createdByUser || '',
                versionId: (v as any).id as any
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
              date: v.eventDates || (v.modifiedDate as any) || '',
              venue: v.venue || '',
              user: (v as any).createdByUser || '',
              versionId: (v as any).id as any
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

      const headerRow = new TableRow({
        children: [
          new TableCell({ children: [headerParagraph('Title of Seminar/Training/Workshop')], width: { size: 40, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Host/Organizer')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Date/s')], width: { size: 20, type: WidthType.PERCENTAGE } }),
          new TableCell({ children: [headerParagraph('Venue')], width: { size: 20, type: WidthType.PERCENTAGE } }),
        ],
      });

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
      const grouped: Record<string, { title: string; host?: string; date?: string; venue?: string; user?: string }[]> = {};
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
            columnSpan: 4,
            children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [new TextRun({ text: userName, bold: true, font: 'Arial' })] })],
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'e3f2fd' },
          })],
        }));

        grouped[userName].forEach(r => {
          tableRows.push(new TableRow({
            children: [
              new TableCell({ children: [
                // Title with hyperlink if token available
                (() => {
                  const vid = (r as any).versionId as string | undefined;
                  if (vid && tokenMap[vid]) {
                    const host = (typeof window !== 'undefined' && window.location) ? `${window.location.protocol}//${window.location.host}/` : '/';
                    const url = `${host}api/document/${vid}/officeviewer?isVersion=true&token=${tokenMap[vid]}`;
                    return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 120, after: 120, line: 240 }, indent: { left: convertInchesToTwip(0.1) }, children: [
                      new ExternalHyperlink({ link: url, children: [ new TextRun({ text: r.title || '', underline: {}, color: '000000', font: 'Arial' }) ] })
                    ]});
                  }
                  return bodyParagraph(r.title || '');
                })()
              ] }),
              new TableCell({ children: [bodyParagraph(r.host || '')] }),
              new TableCell({ children: [bodyParagraph(r.date || '')] }),
              new TableCell({ children: [bodyParagraph(r.venue || '')] }),
            ],
          }));
        });
      });

      const table = new Table({ rows: tableRows, width: { size: 100, type: WidthType.PERCENTAGE } });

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
          children: [...headerParas, new Paragraph({ text: '' }), table],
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
}


