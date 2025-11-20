import { Component, OnInit } from '@angular/core';
import {
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
  UntypedFormArray,
} from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { User } from '@core/domain-classes/user';
import { UserAuth } from '@core/domain-classes/user-auth';
import { SecurityService } from '@core/security/security.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { ChangePasswordComponent } from '../change-password/change-password.component';
import { UserService } from '../user.service';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { HyperlinkModalComponent } from '../../shared/hyperlink-modal/hyperlink-modal.component';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { DocumentLibraryService } from '../../document-library/document-library.service';
import { DocumentResource } from '@core/domain-classes/document-resource';
import { forkJoin, of, firstValueFrom } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { VersionPickerComponent, VersionPickerItem } from '../version-picker/version-picker.component';
import { DocumentInfo } from '@core/domain-classes/document-info';

// Import export libraries
import {
  Document as DocxDocument,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  VerticalAlign,
  TabStopType,
  Media,
  BorderStyle,
  Header,
  ImageRun,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  TextWrappingType,
  convertInchesToTwip,
  Numbering,
  LevelFormat,
  LevelSuffix,
  Tab,
  PageBreak,
  ExternalHyperlink,
} from 'docx';
// (duplicates removed)

@Component({
  selector: 'app-my-profile',
  templateUrl: './my-profile.component.html',
  styleUrls: ['./my-profile.component.css'],
})
export class MyProfileComponent extends BaseComponent implements OnInit {
  userForm: UntypedFormGroup;
  extendedUserForm: UntypedFormGroup;
  user: UserAuth;
  isSuperAdmin: boolean = false;
  profilePictureUrl: SafeUrl | string = '';
  selectedProfilePicture: File = null;
  isLoading: boolean = false;
  isLoadingScholarshipOptions: boolean = false;
  lastSavedHyperlinks = {
    undergraduate_degree_hyperlink: '',
    graduate_degree_hyperlink: '',
    post_graduate_degree_hyperlink: ''
  };

  // Dropdown options for "E. Productive Scholarships" header
  scholarshipDocOptions: Array<{
    id: string;
    label: string;
    categoryName: string;
    documentId: string;
    url: string;
    modifiedDate?: string | Date;
    hostOrganizer?: string;
    eventDates?: string;
    venue?: string;
  }> = [];
  scholarshipDocDisplayOptions: Array<{
    isHeader: boolean;
    id?: string;
    label?: string;
    categoryName?: string;
    documentId?: string;
    url?: string;
    modifiedDate?: string | Date;
    hostOrganizer?: string;
    eventDates?: string;
    venue?: string;
  }> = [];

  private scholarshipDocMetaById: { [id: string]: { originalName: string; hostOrganizer?: string; eventDates?: string; venue?: string; extra?: any; categoryId?: string } } = {};
  private processedScholarshipDocIds: Set<string> = new Set<string>();
  selectedScholarshipDocId: string | null = null;
  private idToLabel: { [id: string]: string } = {};

  constructor(
    private router: Router,
    private fb: UntypedFormBuilder,
    private userService: UserService,
    private toastrService: ToastrService,
    private commonDialogService: CommonDialogService,
    private dialog: MatDialog,
    private securityService: SecurityService,
    private translationService: TranslationService,
    private http: HttpClient,
    private sanitizer: DomSanitizer,
    private documentLibraryService: DocumentLibraryService,
    private commonService: CommonService
  ) {
    super();
  }

  ngOnInit(): void {
    this.createExtendedUserForm();
    this.checkUserRole();
    
    // Add a small delay to ensure form is fully initialized before loading data
    setTimeout(() => {
      this.loadExtendedProfile();
    }, 100);

    // Load options for the Productive Scholarships dropdown
    this.loadScholarshipDocOptions();
    this.loadAcademicDocOptions();
    this.loadCreativeDocOptions();
  }

  checkUserRole() {
    this.user = this.securityService.getUserDetail();
    // For now, assume non-admin users should see the extended profile
    // You can add proper role checking logic here later
    this.isSuperAdmin = false;
  }

  createExtendedUserForm() {
    this.extendedUserForm = this.fb.group({
      name: [''],
      email: [''],
      phone_number: [''],
      rank: [''],
      position: [''],
      program_office: [''],
      place_of_birth: [''],
      date_of_birth: [''],
      home_address: [''],
      telephone: [''],
      civil_status: [''],
      profile_picture: [''],
      // Undergraduate fields
      undergraduate_degree: [''],
      undergraduate_major_minor: [''],
      undergraduate_school: [''],
      undergraduate_year_graduated: [''],
      undergraduate_awards: [''],
      undergraduate_special_order: [''],
      undergraduate_linkedVersionId: [''],
      // Graduate fields
      graduate_degree: [''],
      graduate_major_minor: [''],
      graduate_school: [''],
      graduate_year_graduated: [''],
      graduate_awards: [''],
      graduate_special_order: [''],
      graduate_linkedVersionId: [''],
      // Post Graduate fields
      post_graduate_degree: [''],
      post_graduate_major_minor: [''],
      post_graduate_school: [''],
      post_graduate_year_graduated: [''],
      post_graduate_awards: [''],
      post_graduate_special_order: [''],
      post_graduate_linkedVersionId: [''],
      // Hyperlink settings
      undergraduate_degree_hyperlink: [''],
      graduate_degree_hyperlink: [''],
      post_graduate_degree_hyperlink: [''],
      // Dynamic arrays for qualifications and teaching experience
      qualifications: this.fb.array([]),
      teaching_fsuu: this.fb.array([]),
      teaching_outside: this.fb.array([]),
      // Professional Experience
      professional_experience: this.fb.array([]),
      // Examinations
      examinations_passed: this.fb.array([]),
      // Productive Scholarships
      productive_scholarships: this.fb.array([]),
      // Seminars and Training
      seminars_training: this.fb.array([]),
      // Honors and Awards
      honors_awards: this.fb.array([]),
      // Professional Organizations
      professional_organizations: this.fb.array([]),
      // Scholarship Activities
      scholarship_activities: this.fb.array([]),
      // Paper Presentations
      paper_presentations: this.fb.array([]),
      // Publications
      publications: this.fb.array([]),
      // Community Involvement
      community_on_campus: this.fb.array([]),
      community_off_campus: this.fb.array([]),
      // Subjects Taught
      subjects_taught: this.fb.array([]),
      // Semester and School Year
      semester: [''],
      school_year: [''],
      // Short Courses
      short_courses: this.fb.array([]),
      // Selected scholarship-related document versions (dropdown)
      selectedScholarshipDocs: [[]],
      selectedUndergradDocs: [[]],
      selectedGraduateDocs: [[]],
      selectedPostGradDocs: [[]],
      selectedCreativeDocs: [[]],
      // New generic linkers per section
      selectedTeachingFsuuDocs: [[]],
      selectedTeachingOutsideDocs: [[]],
      selectedProfessionalOtherDocs: [[]],
      selectedExamDocs: [[]],
      selectedShortCourseDocs: [[]],
      selectedHonorsDocs: [[]],
      selectedMembershipDocs: [[]],
      selectedPaperDocs: [[]],
      selectedPublicationDocs: [[]],
      selectedCommunityOnDocs: [[]],
      selectedCommunityOffDocs: [[]],
    });

    // Initialize with default rows
    this.addQualificationRow();
    this.addTeachingFsuuRow();
    this.addTeachingOutsideRow();

    // Initialize new form arrays with default rows
    this.addProfessionalExperienceRow();
    this.addExaminationPassedRow();
    this.addProductiveScholarshipRow();
    this.addSeminarTrainingRow();
    this.addHonorAwardRow();
    this.addProfessionalOrganizationRow();
    this.addScholarshipActivityRow();
    this.addPaperPresentationRow();
    this.addPublicationRow();
    this.addCommunityOnCampusRow();
    this.addCommunityOffCampusRow();
    this.addSubjectsTaughtRow();
    this.addShortCourseRow();
  }

  // Form array getters
  get qualificationsArray() {
    return this.extendedUserForm.get('qualifications') as UntypedFormArray;
  }

  get teachingFsuuArray() {
    return this.extendedUserForm.get('teaching_fsuu') as UntypedFormArray;
  }

  get teachingOutsideArray() {
    return this.extendedUserForm.get('teaching_outside') as UntypedFormArray;
  }

  // Professional Experience
  get professionalExperienceArray() {
    return this.extendedUserForm.get('professional_experience') as UntypedFormArray;
  }

  // Examinations Passed
  get examinationsPassedArray() {
    return this.extendedUserForm.get('examinations_passed') as UntypedFormArray;
  }

  // Productive Scholarships
  get productiveScholarshipsArray() {
    return this.extendedUserForm.get('productive_scholarships') as UntypedFormArray;
  }

  // Seminars and Training
  get seminarsTrainingArray() {
    return this.extendedUserForm.get('seminars_training') as UntypedFormArray;
  }

  // Honors and Awards
  get honorsAwardsArray() {
    return this.extendedUserForm.get('honors_awards') as UntypedFormArray;
  }

  // Professional Organizations
  get professionalOrganizationsArray() {
    return this.extendedUserForm.get('professional_organizations') as UntypedFormArray;
  }

  // Scholarship Activities
  get scholarshipActivitiesArray() {
    return this.extendedUserForm.get('scholarship_activities') as UntypedFormArray;
  }

  // Paper Presentations
  get paperPresentationsArray() {
    return this.extendedUserForm.get('paper_presentations') as UntypedFormArray;
  }

  // Publications
  get publicationsArray() {
    return this.extendedUserForm.get('publications') as UntypedFormArray;
  }

  // Community Involvement
  get communityOnCampusArray() {
    return this.extendedUserForm.get('community_on_campus') as UntypedFormArray;
  }

  get communityOffCampusArray() {
    return this.extendedUserForm.get('community_off_campus') as UntypedFormArray;
  }

  // Subjects Taught
  get subjectsTaughtArray() {
    return this.extendedUserForm.get('subjects_taught') as UntypedFormArray;
  }

  // Short Courses
  get shortCoursesArray() {
    return this.extendedUserForm.get('short_courses') as UntypedFormArray;
  }

  // Hyperlink getters for template
  hasUndergraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('undergraduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  hasGraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('graduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  hasPostGraduateHyperlink(): boolean {
    const value = this.extendedUserForm.get('post_graduate_degree_hyperlink')?.value;
    return !!(value && value.trim());
  }

  getUndergraduateHyperlink(): string {
    return this.extendedUserForm.get('undergraduate_degree_hyperlink')?.value || '';
  }

  getGraduateHyperlink(): string {
    return this.extendedUserForm.get('graduate_degree_hyperlink')?.value || '';
  }

  getPostGraduateHyperlink(): string {
    return this.extendedUserForm.get('post_graduate_degree_hyperlink')?.value || '';
  }

  // Generic delete confirmation helper for form-array rows
  private confirmDeleteRow(
    formArray: UntypedFormArray,
    index: number,
    sectionLabel: string
  ): void {
    this.commonDialogService
      .confirmDialog(
        'Delete row?',
        `Are you sure you want to delete this ${sectionLabel} entry? This action cannot be undone.`,
        'Delete',
        'Cancel'
      )
      .subscribe((result: boolean) => {
        if (result === true && formArray.length > 1) {
          formArray.removeAt(index);
        }
      });
  }

  // Build dropdown with user's uploaded document versions grouped by category name
  private loadScholarshipDocOptions(): void {
    const currentUser = this.securityService.getUserDetail();
    const currentUserId = currentUser?.user?.id;
    if (!currentUserId) {
      return;
    }

    this.isLoadingScholarshipOptions = true;
    const resource = new DocumentResource();
    resource.pageSize = 1000; // fetch as many as reasonable
    resource.skip = 0;

    this.documentLibraryService.getDocuments(resource).subscribe({
      next: (resp) => {
        let documents: DocumentInfo[] = [];
        const maybeHttp = resp as HttpResponse<DocumentInfo[]>;
        if (maybeHttp && (maybeHttp as any).body) {
          documents = maybeHttp.body || [];
        }

        const versionRequests = documents.map((doc) =>
          this.commonService
            .getDocumentVersions(doc.id)
            .pipe(catchError(() => of([] as DocumentVersion[])))
        );

        if (versionRequests.length === 0) {
          this.scholarshipDocOptions = [];
          this.isLoadingScholarshipOptions = false;
          return;
        }

        forkJoin(versionRequests).subscribe({
          next: (versionsPerDoc) => {
            const items: Array<{
              id: string;
              label: string;
              categoryName: string;
              documentId: string;
              url: string;
              modifiedDate?: string | Date;
              hostOrganizer?: string;
              eventDates?: string;
              venue?: string;
              torDegree?: string;
              torMinorMajor?: string;
              torSchoolAttended?: string;
              torYearGraduated?: string;
              torAwardsReceived?: string;
              torSpecialOrderNumber?: string;
              creTitle?: string;
              creDesignation?: string;
              creInclusiveDates?: string;
              creVenue?: string;
              peInstitution?: string; peDates?: string; peYears?: string;
              ocSchoolAttended?: string; ocYearDate?: string;
              ciOnRole?: string; ciOnInclusiveDates?: string;
              ciOffAgencyOrganization?: string; ciOffNatureOfActivity?: string; ciOffInclusiveDates?: string;
              resConferenceOrganizer?: string; resVenueDate?: string;
            }> = [];

            documents.forEach((doc, idx) => {
              const versions = (versionsPerDoc[idx] || []) as DocumentVersion[];
              const mine = versions.filter((v) => (v as any).createdBy === currentUserId);
              mine.forEach((v) => {
                items.push({
                  id: v.id,
                  label: v.originalName || v.url || 'File',
                  categoryName: doc.categoryName || 'Uncategorized',
                  documentId: doc.id,
                  url: v.url,
                  modifiedDate: v.modifiedDate as any,
                  hostOrganizer: v.hostOrganizer || '',
                  eventDates: v.eventDates || '',
                  venue: v.venue || '',
                  torDegree: (v as any).torDegree || '',
                  torMinorMajor: (v as any).torMinorMajor || '',
                  torSchoolAttended: (v as any).torSchoolAttended || '',
                  torYearGraduated: (v as any).torYearGraduated || '',
                  torAwardsReceived: (v as any).torAwardsReceived || '',
                  torSpecialOrderNumber: (v as any).torSpecialOrderNumber || '',
                  creTitle: (v as any).creTitle || '',
                  creDesignation: (v as any).creDesignation || '',
                  creInclusiveDates: (v as any).creInclusiveDates || '',
                  creVenue: (v as any).creVenue || '',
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
                  resConferenceOrganizer: (v as any).resConferenceOrganizer || '',
                  resVenueDate: (v as any).resVenueDate || '',
                });
                // Parse dynamic extraData if present
                let extraObj: any = {};
                try { extraObj = (v as any).extraData ? (typeof (v as any).extraData === 'string' ? JSON.parse((v as any).extraData) : (v as any).extraData) : {}; } catch { extraObj = {}; }

                this.scholarshipDocMetaById[v.id] = {
                  originalName: v.originalName || v.url || 'File',
                  hostOrganizer: v.hostOrganizer || '',
                  eventDates: v.eventDates || '',
                  venue: v.venue || '',
                  torDegree: (v as any).torDegree || '',
                  torMinorMajor: (v as any).torMinorMajor || '',
                  torSchoolAttended: (v as any).torSchoolAttended || '',
                  torYearGraduated: (v as any).torYearGraduated || '',
                  torAwardsReceived: (v as any).torAwardsReceived || '',
                  torSpecialOrderNumber: (v as any).torSpecialOrderNumber || '',
                  creTitle: (v as any).creTitle || '',
                  creDesignation: (v as any).creDesignation || '',
                  creInclusiveDates: (v as any).creInclusiveDates || '',
                  creVenue: (v as any).creVenue || '',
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
                  resConferenceOrganizer: (v as any).resConferenceOrganizer || '',
                  resVenueDate: (v as any).resVenueDate || '',
                  extra: extraObj,
                  categoryId: (doc as any)?.categoryId || undefined,
                  id: v.id,
                } as any;
              });
            });

            // Sort by category then by label
            this.scholarshipDocOptions = items.sort((a, b) => {
              const c = (a.categoryName || '').localeCompare(b.categoryName || '');
              if (c !== 0) return c;
              return (a.label || '').localeCompare(b.label || '');
            });

            // Build display list with bold category headers followed by indented items
            const groups = this.scholarshipDocOptions.reduce((acc, cur) => {
              const key = cur.categoryName || 'Uncategorized';
              if (!acc[key]) acc[key] = [] as Array<{
                id: string;
                label: string;
                categoryName: string;
                documentId: string;
                url: string;
                modifiedDate?: string | Date;
                hostOrganizer?: string;
                eventDates?: string;
                venue?: string;
              }>;
              acc[key].push(cur);
              return acc;
            }, {} as { [category: string]: Array<{
              id: string;
              label: string;
              categoryName: string;
              documentId: string;
              url: string;
              modifiedDate?: string | Date;
              hostOrganizer?: string;
              eventDates?: string;
              venue?: string;
            }> });

            const display: Array<{
              isHeader: boolean;
              id?: string;
              label?: string;
              categoryName?: string;
              documentId?: string;
              url?: string;
              modifiedDate?: string | Date;
            }> = [];
            Object.keys(groups)
              .sort((a, b) => a.localeCompare(b))
              .forEach((category) => {
                display.push({ isHeader: true, categoryName: category });
                groups[category]
                  .sort((a, b) => (a.label || '').localeCompare(b.label || ''))
                  .forEach((it) => display.push({ ...it, isHeader: false }));
              });
            this.scholarshipDocDisplayOptions = display;
            // Also populate Academic and Creative dropdowns
            this.academicDocDisplayOptions = display;
            this.creativeDocDisplayOptions = display;
            // Build quick lookup for chips
            display.filter(d => !d.isHeader && d.id)
              .forEach(d => { if (d.id) this.idToLabel[d.id] = d.label || d.id; });
            this.isLoadingScholarshipOptions = false;
            this.isLoadingAcademicOptions = false;
            this.isLoadingCreativeOptions = false;
          },
          error: () => {
            this.isLoadingScholarshipOptions = false;
          },
        });
      },
      error: () => (this.isLoadingScholarshipOptions = false),
    });
  }

  onScholarshipDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedScholarshipDocs')?.value || [];
    // Add newly selected items as table rows
    selected
      .filter((id) => !!id && !this.processedScholarshipDocIds.has(id))
      .forEach((id) => {
        const meta = this.scholarshipDocMetaById[id];
        if (meta) {
          this.addSeminarTrainingFromMeta(meta);
        }
        this.processedScholarshipDocIds.add(id);
      });
  }

  private addSeminarTrainingFromMeta(meta: { originalName: string; hostOrganizer?: string; eventDates?: string; venue?: string }) {
    // Try to fill the first empty row if available; otherwise add a new row
    const emptyRowIndex = this.seminarsTrainingArray.controls.findIndex((ctrl) => {
      const g = ctrl as UntypedFormGroup;
      return (
        (g.get('title')?.value || '').trim() === '' &&
        (g.get('activity_event')?.value || '').trim() === '' &&
        (g.get('sponsor')?.value || '').trim() === '' &&
        (g.get('venue_date')?.value || '').trim() === '' &&
        (g.get('linkedVersionId')?.value || '').trim() === ''
      );
    });

    // Prefer dynamic extraData when available
    const [host, dates, venue] = this.getExtraValues(meta, ['host|organizer', 'date|inclusive', 'venue|place']);
    const values = {
      title: meta.originalName || '',
      activity_event: host || meta.hostOrganizer || '',
      sponsor: dates || meta.eventDates || '',
      venue_date: venue || meta.venue || '',
    } as any;

    if (emptyRowIndex >= 0) {
      (this.seminarsTrainingArray.at(emptyRowIndex) as UntypedFormGroup).patchValue({
        ...values,
        linkedVersionId: this.findVersionIdByMeta(meta),
      });
    } else {
      const seminarGroup = this.fb.group({
        title: [values.title],
        activity_event: [values.activity_event],
        sponsor: [values.sponsor],
        venue_date: [values.venue_date],
        linkedVersionId: this.findVersionIdByMeta(meta),
      });
      this.seminarsTrainingArray.push(seminarGroup);
    }
  }

  // Academic & Creative dropdown plumbing
  isLoadingAcademicOptions = false;
  academicDocDisplayOptions: any[] = [];
  private processedUndergradDocIds = new Set<string>();
  private processedGraduateDocIds = new Set<string>();
  private processedPostGradDocIds = new Set<string>();
  private loadAcademicDocOptions(): void {
    this.academicDocDisplayOptions = this.scholarshipDocDisplayOptions || [];
  }
  onUndergradDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedUndergradDocs')?.value || [];
    const pending = selected.filter((id) => !!id && !this.processedUndergradDocIds.has(id));
    if (pending.length === 0) return;
    const id = pending[0];
    const meta: any = this.scholarshipDocMetaById[id];
    if (!meta) return;
    // Fill ONLY undergraduate section and set its linkedVersionId
    const [degree, major, school, year, awards, so] = this.getExtraValues(meta,
      ['degree|course|program|title', 'major|minor|special', 'school|university|college', 'year|graduated|grad', 'award|honor', 'special|order|so']
    );
    this.extendedUserForm.patchValue({
      undergraduate_degree: degree || meta.torDegree || meta.originalName || '',
      undergraduate_major_minor: major || meta.torMinorMajor || '',
      undergraduate_school: school || meta.torSchoolAttended || '',
      undergraduate_year_graduated: year || meta.torYearGraduated || '',
      undergraduate_awards: awards || meta.torAwardsReceived || '',
      undergraduate_special_order: so || meta.torSpecialOrderNumber || '',
      undergraduate_linkedVersionId: this.findVersionIdByMeta(meta),
    });
    this.processedUndergradDocIds.add(id);
  }

  onGraduateDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedGraduateDocs')?.value || [];
    const pending = selected.filter((id) => !!id && !this.processedGraduateDocIds.has(id));
    if (pending.length === 0) return;
    const id = pending[0];
    const meta: any = this.scholarshipDocMetaById[id];
    if (!meta) return;
    // Fill ONLY graduate section and set its linkedVersionId
    const [degree, major, school, year, awards, so] = this.getExtraValues(meta,
      ['degree|course|program|title', 'major|minor|special', 'school|university|college', 'year|graduated|grad', 'award|honor', 'special|order|so']
    );
    this.extendedUserForm.patchValue({
      graduate_degree: degree || meta.torDegree || meta.originalName || '',
      graduate_major_minor: major || meta.torMinorMajor || '',
      graduate_school: school || meta.torSchoolAttended || '',
      graduate_year_graduated: year || meta.torYearGraduated || '',
      graduate_awards: awards || meta.torAwardsReceived || '',
      graduate_special_order: so || meta.torSpecialOrderNumber || '',
      graduate_linkedVersionId: this.findVersionIdByMeta(meta),
    });
    this.processedGraduateDocIds.add(id);
  }

  onPostGradDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedPostGradDocs')?.value || [];
    const pending = selected.filter((id) => !!id && !this.processedPostGradDocIds.has(id));
    if (pending.length === 0) return;
    const id = pending[0];
    const meta: any = this.scholarshipDocMetaById[id];
    if (!meta) return;
    // Fill ONLY post-graduate section and set its linkedVersionId
    const [degree, major, school, year, awards, so] = this.getExtraValues(meta,
      ['degree|course|program|title', 'major|minor|special', 'school|university|college', 'year|graduated|grad', 'award|honor', 'special|order|so']
    );
    this.extendedUserForm.patchValue({
      post_graduate_degree: degree || meta.torDegree || meta.originalName || '',
      post_graduate_major_minor: major || meta.torMinorMajor || '',
      post_graduate_school: school || meta.torSchoolAttended || '',
      post_graduate_year_graduated: year || meta.torYearGraduated || '',
      post_graduate_awards: awards || meta.torAwardsReceived || '',
      post_graduate_special_order: so || meta.torSpecialOrderNumber || '',
      post_graduate_linkedVersionId: this.findVersionIdByMeta(meta),
    });
    this.processedPostGradDocIds.add(id);
  }

  // Modal picker integration
  async openVersionPicker(controlName: string, source: 'academic' | 'scholarship' | 'creative') {
    const base = source === 'academic' ? this.academicDocDisplayOptions
                : source === 'creative' ? this.creativeDocDisplayOptions
                : this.scholarshipDocDisplayOptions;
    const items: VersionPickerItem[] = (base || [])
      .filter((it: any) => !it.isHeader)
      .map((it: any) => ({ id: it.id, label: it.label, categoryName: it.categoryName, modifiedDate: it.modifiedDate }));

    const pre = this.extendedUserForm.get(controlName)?.value || [];
    const ref = this.dialog.open(VersionPickerComponent, {
      width: '900px',
      maxHeight: '80vh',
      data: { title: 'Select uploaded document versions to link', items, preselected: pre, multi: true }
    });
    const selected: string[] = await ref.afterClosed().toPromise();
    if (Array.isArray(selected)) {
      this.extendedUserForm.get(controlName)?.setValue(selected);
      // trigger existing logic for first-selected mapping per section
      switch (controlName) {
        case 'selectedUndergradDocs': this.onUndergradDocChange(null); break;
        case 'selectedGraduateDocs': this.onGraduateDocChange(null); break;
        case 'selectedPostGradDocs': this.onPostGradDocChange(null); break;
        case 'selectedScholarshipDocs': this.onScholarshipDocChange(null); break;
        case 'selectedTeachingFsuuDocs': this.onTeachingFsuuDocChange(null); break;
        case 'selectedTeachingOutsideDocs': this.onTeachingOutsideDocChange(null); break;
        case 'selectedProfessionalOtherDocs': this.onProfessionalOtherDocChange(null); break;
        case 'selectedExamDocs': this.onExamDocChange(null); break;
        case 'selectedShortCourseDocs': this.onShortCourseDocChange(null); break;
        case 'selectedHonorsDocs': this.onHonorsDocChange(null); break;
        case 'selectedMembershipDocs': this.onMembershipDocChange(null); break;
        case 'selectedCreativeDocs': this.onCreativeDocChange(null); break;
        case 'selectedPaperDocs': this.onPaperDocChange(null); break;
        case 'selectedPublicationDocs': this.onPublicationDocChange(null); break;
        case 'selectedCommunityOnDocs': this.onCommunityOnDocChange(null); break;
        case 'selectedCommunityOffDocs': this.onCommunityOffDocChange(null); break;
        default: break;
      }
    }
  }

  getVersionLabel(id: string): string {
    return this.idToLabel[id] || id;
  }

  // Scroll helpers
  scrollToTop(): void {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { window.scrollTo(0, 0); }
  }
  scrollToBottom(): void {
    try {
      const h = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
      window.scrollTo({ top: h, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, document.body.scrollHeight || 0);
    }
  }

  isLoadingCreativeOptions = false;
  creativeDocDisplayOptions: any[] = [];
  private processedCreativeDocIds = new Set<string>();
  private processedTeachingFsuuDocIds = new Set<string>();
  private processedTeachingOutsideDocIds = new Set<string>();
  private processedProfessionalOtherDocIds = new Set<string>();
  private processedExamDocIds = new Set<string>();
  private processedShortCourseDocIds = new Set<string>();
  private processedHonorsDocIds = new Set<string>();
  private processedMembershipDocIds = new Set<string>();
  private processedPaperDocIds = new Set<string>();
  private processedPublicationDocIds = new Set<string>();
  private processedCommunityOnDocIds = new Set<string>();
  private processedCommunityOffDocIds = new Set<string>();
  private loadCreativeDocOptions(): void {
    this.creativeDocDisplayOptions = this.scholarshipDocDisplayOptions || [];
  }
  onCreativeDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedCreativeDocs')?.value || [];
    selected
      .filter((id) => !!id && !this.processedCreativeDocIds.has(id))
      .forEach((id) => {
        const meta: any = this.scholarshipDocMetaById[id];
        if (meta) {
          this.addCreativeActivityFromMeta(meta);
        }
        this.processedCreativeDocIds.add(id);
      });
  }
  private addCreativeActivityFromMeta(meta: any) {
    const emptyRowIndex = this.scholarshipActivitiesArray.controls.findIndex((ctrl) => {
      const g = ctrl as UntypedFormGroup;
      return (
        (g.get('title_topic_activity')?.value || '').trim() === '' &&
        (g.get('designation_role')?.value || '').trim() === '' &&
        (g.get('inclusive_dates')?.value || '').trim() === '' &&
        (g.get('venue')?.value || '').trim() === ''
      );
    });
    // Try dynamic mapping from extra fields first
    const [designation, dates, venue] = this.getExtraValues(meta, ['designation|role', 'date|inclusive', 'venue']);
    const values = {
      title_topic_activity: meta.creTitle || meta.originalName || '',
      designation_role: designation || meta.creDesignation || '',
      inclusive_dates: dates || meta.creInclusiveDates || meta.eventDates || '',
      venue: venue || meta.creVenue || meta.venue || '',
      linkedVersionId: this.findVersionIdByMeta(meta),
    } as any;
    if (emptyRowIndex >= 0) {
      (this.scholarshipActivitiesArray.at(emptyRowIndex) as UntypedFormGroup).patchValue(values);
    } else {
      this.scholarshipActivitiesArray.push(this.fb.group(values));
    }
  }

  private findVersionIdByMeta(meta: { originalName: string; hostOrganizer?: string; eventDates?: string; venue?: string }): string {
    const match = Object.entries(this.scholarshipDocMetaById).find(([_id, m]) => m.originalName === meta.originalName);
    return match ? match[0] : '';
  }

  // Map dynamic extraData entries into desired fields by fuzzy token matching
  private getExtraValues(meta: any, desiredTokens: string[]): string[] {
    const result: string[] = [];
    const extra = (meta && meta.extra) ? meta.extra : {};
    const norm = (s: string) => (s || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
    const entries = Object.entries(extra).map(([k, v]) => ({ key: norm(k), rawKey: k, value: (v as any) ?? '' }));
    const used: boolean[] = entries.map(() => false);

    desiredTokens.forEach((tokStr) => {
      const tokens = tokStr.split('|').map(t => norm(t));
      let got = '';
      for (let i = 0; i < entries.length; i++) {
        if (used[i]) continue;
        const k = entries[i].key;
        const hit = tokens.some(t => k.includes(t));
        if (hit) { got = String(entries[i].value || ''); used[i] = true; break; }
      }
      result.push(got);
    });
    return result;
  }

  // New dropdown handlers to auto-add and populate rows
  onTeachingFsuuDocChange(_: any) { this.addProfessionalRowFromSelection('teaching_fsuu', this.processedTeachingFsuuDocIds, 'selectedTeachingFsuuDocs'); }
  onTeachingOutsideDocChange(_: any) { this.addProfessionalRowFromSelection('teaching_outside', this.processedTeachingOutsideDocIds, 'selectedTeachingOutsideDocs'); }
  onProfessionalOtherDocChange(_: any) { this.addProfessionalRowFromSelection('professional_experience', this.processedProfessionalOtherDocIds, 'selectedProfessionalOtherDocs'); }
  private addProfessionalRowFromSelection(
    target: 'teaching_fsuu' | 'teaching_outside' | 'professional_experience',
    processedSet: Set<string>,
    ctrlName: string
  ) {
    const selected: string[] = this.extendedUserForm.get(ctrlName)?.value || [];
    selected.filter(id => !!id && !processedSet.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id];
      if (!meta) return;
      // Try to map rank/position in addition to institution/dates/years
      const [rank, institution, dates, years] = this.getExtraValues(
        meta,
        ['rank|position|role|title', 'institution|agency|organization|company|employer|office', 'date|inclusive', 'year']
      );
      const values = {
        // Prefer explicit rank; fallback to originalName or other role-like fields
        rank_position: rank || meta.originalName || meta.creDesignation || meta.ciOnRole || '',
        institution: institution || meta.peInstitution || meta.hostOrganizer || '',
        dates: dates || meta.peDates || meta.eventDates || meta.creInclusiveDates || '',
        years: years || meta.peYears || '',
        linkedVersionId: this.findVersionIdByMeta(meta),
      } as any;
      const arr = this.extendedUserForm.get(target) as UntypedFormArray;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => {
        const g = c as UntypedFormGroup;
        return !(g.get('rank_position')?.value || g.get('institution')?.value || g.get('dates')?.value || g.get('years')?.value);
      });
      if (emptyIdx >= 0) {
        (arr.at(emptyIdx) as UntypedFormGroup).patchValue(values);
      } else {
        arr.push(this.fb.group(values));
      }
      processedSet.add(id);
    });
  }

  onExamDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedExamDocs')?.value || [];
    const arr = this.examinationsPassedArray;
    selected.filter(id => !!id && !this.processedExamDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id];
      if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('title')?.value));
      const values = { title: meta.originalName || '', rating: '', year_date: '', license_no: '', validity: '', linkedVersionId: id } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedExamDocIds.add(id);
    });
  }

  onShortCourseDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedShortCourseDocs')?.value || [];
    const arr = this.shortCoursesArray;
    selected.filter(id => !!id && !this.processedShortCourseDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id];
      if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('course_title')?.value || c.get('institution')?.value || c.get('date_finished')?.value || c.get('venue_platform')?.value));
      const [institution, dateFinished, venuePlat] = this.getExtraValues(meta, ['institution|host|organizer', 'date|inclusive|finished', 'venue|platform']);
      const values = {
        course_title: meta.originalName || '',
        institution: institution || meta.hostOrganizer || meta.peInstitution || '',
        date_finished: dateFinished || meta.eventDates || meta.peDates || '',
        venue_platform: venuePlat || meta.venue || meta.resVenueDate || '',
        linkedVersionId: id,
      } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedShortCourseDocIds.add(id);
    });
  }

  onHonorsDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedHonorsDocs')?.value || [];
    selected.filter(id => !!id && !this.processedHonorsDocIds.has(id)).forEach(id => {
      this.addHonorAwardFromMeta(this.scholarshipDocMetaById[id] as any, id);
      this.processedHonorsDocIds.add(id);
    });
  }
  private addHonorAwardFromMeta(meta: any, id: string) {
    if (!meta) return;
    const arr = this.honorsAwardsArray;
    const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('title')?.value || c.get('activity_event')?.value || c.get('sponsor')?.value || c.get('venue_date')?.value));
    const [activity, sponsor, venueDate] = this.getExtraValues(meta, ['activity|event|host|organizer', 'sponsor|date', 'venue|date']);
    const values = {
      title: meta.originalName || '',
      activity_event: activity || meta.hostOrganizer || meta.resConferenceOrganizer || '',
      sponsor: sponsor || meta.eventDates || '',
      venue_date: venueDate || meta.venue || meta.resVenueDate || '',
      linkedVersionId: id,
    } as any;
    if (emptyIdx >= 0) {
      const g = (arr.at(emptyIdx) as UntypedFormGroup);
      g.patchValue(values);
      if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
    } else {
      arr.push(this.fb.group(values));
    }
  }

  onMembershipDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedMembershipDocs')?.value || [];
    const arr = this.professionalOrganizationsArray;
    selected.filter(id => !!id && !this.processedMembershipDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id]; if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('organization')?.value || c.get('designation')?.value || c.get('inclusive_dates')?.value));
      const [organization, designation, dates] = this.getExtraValues(meta, ['organization|agency|institution|company', 'designation|role|position', 'date|inclusive']);
      const values = { organization: organization || meta.originalName || '', designation: designation || meta.creDesignation || '', inclusive_dates: dates || (meta.creInclusiveDates || meta.peDates || meta.eventDates || ''), linkedVersionId: id } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedMembershipDocIds.add(id);
    });
  }

  onPaperDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedPaperDocs')?.value || [];
    const arr = this.paperPresentationsArray;
    selected.filter(id => !!id && !this.processedPaperDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id]; if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('title_of_paper')?.value || c.get('conference_organizer')?.value || c.get('venue_date')?.value));
      const [organizer, venueDate] = this.getExtraValues(meta, ['conference|organizer|host', 'venue|date']);
      const values = { title_of_paper: meta.originalName || '', conference_organizer: organizer || meta.resConferenceOrganizer || meta.hostOrganizer || '', venue_date: venueDate || meta.resVenueDate || meta.venue || '', linkedVersionId: id } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedPaperDocIds.add(id);
    });
  }

  onPublicationDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedPublicationDocs')?.value || [];
    const arr = this.publicationsArray;
    selected.filter(id => !!id && !this.processedPublicationDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id]; if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('title')?.value));
      const [authors, pub, year] = this.getExtraValues(meta, ['author|authors|writer', 'publication|journal|publisher', 'year|published']);
      const values = { authors: authors || meta.originalName || '', title: '', publication: pub || '', year_published: year || '', linkedVersionId: id } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedPublicationDocIds.add(id);
    });
  }

  onCommunityOnDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedCommunityOnDocs')?.value || [];
    const arr = this.communityOnCampusArray;
    selected.filter(id => !!id && !this.processedCommunityOnDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id]; if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('name_of_activity')?.value || c.get('role')?.value || c.get('inclusive_dates')?.value));
      // Prefer dynamic extra values; fallback to known meta properties
      const [roleTok, datesTok] = this.getExtraValues(meta, ['role|designation|position', 'date|inclusive']);
      const values = {
        name_of_activity: meta.originalName || '',
        role: roleTok || meta.ciOnRole || meta.creDesignation || '',
        inclusive_dates: datesTok || meta.ciOnInclusiveDates || meta.eventDates || '',
        linkedVersionId: id
      } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedCommunityOnDocIds.add(id);
    });
  }

  onCommunityOffDocChange(_: any) {
    const selected: string[] = this.extendedUserForm.get('selectedCommunityOffDocs')?.value || [];
    const arr = this.communityOffCampusArray;
    selected.filter(id => !!id && !this.processedCommunityOffDocIds.has(id)).forEach(id => {
      const meta: any = this.scholarshipDocMetaById[id]; if (!meta) return;
      const emptyIdx = arr.controls.findIndex((c: UntypedFormGroup) => !(c.get('name_of_activity')?.value || c.get('agency_organization')?.value || c.get('nature_of_activity')?.value || c.get('role')?.value || c.get('inclusive_dates')?.value));
      // Prefer dynamic extra values to support varied labels
      const [orgTok, natureTok, roleTok, datesTok] = this.getExtraValues(
        meta,
        ['organization|agency|institution|company|host', 'nature|activity|type', 'role|designation|position', 'date|inclusive']
      );
      const values = {
        name_of_activity: meta.originalName || '',
        agency_organization: orgTok || meta.ciOffAgencyOrganization || meta.hostOrganizer || '',
        nature_of_activity: natureTok || meta.ciOffNatureOfActivity || '',
        role: roleTok || meta.creDesignation || meta.ciOnRole || '',
        inclusive_dates: datesTok || meta.ciOffInclusiveDates || meta.eventDates || '',
        linkedVersionId: id,
      } as any;
      if (emptyIdx >= 0) {
        const g = (arr.at(emptyIdx) as UntypedFormGroup);
        g.patchValue(values);
        if (!g.get('linkedVersionId')) { g.setControl('linkedVersionId', this.fb.control(id)); }
      } else {
        arr.push(this.fb.group(values));
      }
      this.processedCommunityOffDocIds.add(id);
    });
  }

  // Add/remove qualification rows
  addQualificationRow() {
    const qualificationGroup = this.fb.group({
      title: [''],
      school: [''],
      yearOrDate: [''],
    });
    this.qualificationsArray.push(qualificationGroup);
  }

  removeQualificationRow(index: number) {
    this.confirmDeleteRow(this.qualificationsArray, index, 'qualification');
  }

  // Add/remove teaching FSUU rows
  addTeachingFsuuRow() {
    const teachingGroup = this.fb.group({
      rank_position: [''],
      institution: [''],
      dates: [''],
      years: [''],
    });
    this.teachingFsuuArray.push(teachingGroup);
  }

  removeTeachingFsuuRow(index: number) {
    this.confirmDeleteRow(this.teachingFsuuArray, index, 'FSUU teaching experience');
  }

  // Add/remove teaching outside rows
  addTeachingOutsideRow() {
    const teachingGroup = this.fb.group({
      rank_position: [''],
      institution: [''],
      dates: [''],
      years: [''],
    });
    this.teachingOutsideArray.push(teachingGroup);
  }

  removeTeachingOutsideRow(index: number) {
    this.confirmDeleteRow(this.teachingOutsideArray, index, 'outside FSUU teaching experience');
  }

  // Add/remove professional experience rows
  addProfessionalExperienceRow() {
    const professionalExpGroup = this.fb.group({
      rank_position: [''],
      institution: [''],
      dates: [''],
      years: [''],
    });
    this.professionalExperienceArray.push(professionalExpGroup);
  }

  removeProfessionalExperienceRow(index: number) {
    this.confirmDeleteRow(this.professionalExperienceArray, index, 'professional experience');
  }

  // Add/remove examination passed rows
  addExaminationPassedRow() {
    const examinationGroup = this.fb.group({
      title: [''],
      rating: [''],
      year_date: [''],
      license_no: [''],
      validity: [''],
    });
    this.examinationsPassedArray.push(examinationGroup);
  }

  removeExaminationPassedRow(index: number) {
    this.confirmDeleteRow(this.examinationsPassedArray, index, 'examination');
  }

  // Add/remove productive scholarship rows
  addProductiveScholarshipRow() {
    const scholarshipGroup = this.fb.group({
      title: [''],
      activity_event: [''],
      sponsor: [''],
      venue_date: [''],
    });
    this.productiveScholarshipsArray.push(scholarshipGroup);
  }

  removeProductiveScholarshipRow(index: number) {
    this.confirmDeleteRow(this.productiveScholarshipsArray, index, 'productive scholarship');
  }

  // Add/remove seminar training rows
  addSeminarTrainingRow() {
    const seminarGroup = this.fb.group({
      title: [''],
      activity_event: [''],
      sponsor: [''],
      venue_date: [''],
      linkedVersionId: '',
    });
    this.seminarsTrainingArray.push(seminarGroup);
  }

  removeSeminarTrainingRow(index: number) {
    this.confirmDeleteRow(this.seminarsTrainingArray, index, 'seminar/training');
  }

  // Add/remove honor award rows
  addHonorAwardRow() {
    const honorGroup = this.fb.group({
      title: [''],
      activity_event: [''],
      sponsor: [''],
      venue_date: [''],
    });
    this.honorsAwardsArray.push(honorGroup);
  }

  removeHonorAwardRow(index: number) {
    this.confirmDeleteRow(this.honorsAwardsArray, index, 'honor/award');
  }

  // Add/remove professional organization rows
  addProfessionalOrganizationRow() {
    const orgGroup = this.fb.group({
      organization: [''],
      designation: [''],
      inclusive_dates: [''],
    });
    this.professionalOrganizationsArray.push(orgGroup);
  }

  removeProfessionalOrganizationRow(index: number) {
    this.confirmDeleteRow(this.professionalOrganizationsArray, index, 'professional organization');
  }

  // Add/remove scholarship activity rows
  addScholarshipActivityRow() {
    const activityGroup = this.fb.group({
      title_topic_activity: [''],
      designation_role: [''],
      inclusive_dates: [''],
      venue: [''],
    });
    this.scholarshipActivitiesArray.push(activityGroup);
  }

  removeScholarshipActivityRow(index: number) {
    this.confirmDeleteRow(this.scholarshipActivitiesArray, index, 'scholarship activity');
  }

  // Add/remove paper presentation rows
  addPaperPresentationRow() {
    const paperGroup = this.fb.group({
      title_of_paper: [''],
      conference_organizer: [''],
      venue_date: [''],
    });
    this.paperPresentationsArray.push(paperGroup);
  }

  removePaperPresentationRow(index: number) {
    this.confirmDeleteRow(this.paperPresentationsArray, index, 'paper presentation');
  }

  // Add/remove publication rows
  addPublicationRow() {
    const publicationGroup = this.fb.group({
      authors: [''],
      title: [''],
      publication: [''],
      year_published: [''],
    });
    this.publicationsArray.push(publicationGroup);
  }

  removePublicationRow(index: number) {
    this.confirmDeleteRow(this.publicationsArray, index, 'publication');
  }

  // Add/remove community on campus rows
  addCommunityOnCampusRow() {
    const activityGroup = this.fb.group({
      name_of_activity: [''],
      role: [''],
      inclusive_dates: [''],
    });
    this.communityOnCampusArray.push(activityGroup);
  }

  removeCommunityOnCampusRow(index: number) {
    this.confirmDeleteRow(this.communityOnCampusArray, index, 'on campus community involvement');
  }

  // Add/remove community off campus rows
  addCommunityOffCampusRow() {
    const activityGroup = this.fb.group({
      name_of_activity: [''],
      agency_organization: [''],
      nature_of_activity: [''],
      role: [''],
      inclusive_dates: [''],
    });
    this.communityOffCampusArray.push(activityGroup);
  }

  removeCommunityOffCampusRow(index: number) {
    this.confirmDeleteRow(this.communityOffCampusArray, index, 'off campus community involvement');
  }

  // Add/remove subjects taught rows
  addSubjectsTaughtRow() {
    const subjectGroup = this.fb.group({
      general_education_subjects: [''],
      general_units: [''],
      professional_subjects_1: [''],
      professional_units_1: [''],
      professional_subjects_2: [''],
      professional_units_2: [''],
    });
    this.subjectsTaughtArray.push(subjectGroup);
  }

  removeSubjectsTaughtRow(index: number) {
    this.confirmDeleteRow(this.subjectsTaughtArray, index, 'subject taught');
  }

  // Add/remove short course rows
  addShortCourseRow() {
    const shortCourseGroup = this.fb.group({
      course_title: [''],
      institution: [''],
      date_finished: [''],
      venue_platform: [''],
    });
    this.shortCoursesArray.push(shortCourseGroup);
  }

  removeShortCourseRow(index: number) {
    this.confirmDeleteRow(this.shortCoursesArray, index, 'short course');
  }

  loadExtendedProfile() {
    this.isLoading = true;
    console.log('Loading extended profile...');
    this.http.get<any>('user/profile').subscribe({
      next: (res) => {
        console.log('Profile response received:', res);
        
        // Handle both response formats: user_profile (expected) and userProfile (actual)
        let profileData = null;
        if (res.user_profile) {
          profileData = res.user_profile;
          console.log('Using user_profile format');
        } else if (res.userProfile) {
          profileData = res.userProfile;
          console.log('Using userProfile format');
        }
        
        if (profileData) {
          console.log('User profile data:', profileData);
          // Set basic form values
          this.extendedUserForm.patchValue({
            name: profileData.name || '',
            email: profileData.email || '',
            phone_number: profileData.phone_number || profileData.phoneNumber || '',
            rank: profileData.rank || profileData.rank_position || '',
            position: profileData.position || '',
            program_office: profileData.program_office || profileData.programOffice || '',
            place_of_birth: profileData.place_of_birth || profileData.placeOfBirth || '',
            date_of_birth: profileData.date_of_birth || profileData.dateOfBirth || '',
            home_address: profileData.home_address || profileData.homeAddress || '',
            telephone: profileData.telephone || '',
            civil_status: profileData.civil_status || profileData.civilStatus || '',
            // Undergraduate fields
            undergraduate_degree: profileData.undergraduate_degree || profileData.undergraduateDegree || '',
            undergraduate_major_minor: profileData.undergraduate_major_minor || profileData.undergraduateMajorMinor || '',
            undergraduate_school: profileData.undergraduate_school || profileData.undergraduateSchool || '',
            undergraduate_year_graduated: profileData.undergraduate_year_graduated || profileData.undergraduateYearGraduated || '',
            undergraduate_awards: profileData.undergraduate_awards || profileData.undergraduateAwards || '',
            undergraduate_special_order: profileData.undergraduate_special_order || profileData.undergraduateSpecialOrder || '',
            undergraduate_linkedVersionId: Array.isArray(profileData.undergraduate_linkedVersionId ?? profileData.undergraduateLinkedVersionId ?? profileData.undergraduate_linked_version_id)
              ? ((profileData.undergraduate_linkedVersionId ?? profileData.undergraduateLinkedVersionId ?? profileData.undergraduate_linked_version_id)[0] || '')
              : ((profileData.undergraduate_linkedVersionId ?? profileData.undergraduateLinkedVersionId ?? profileData.undergraduate_linked_version_id) || ''),
            // Graduate fields
            graduate_degree: profileData.graduate_degree || profileData.graduateDegree || '',
            graduate_major_minor: profileData.graduate_major_minor || profileData.graduateMajorMinor || '',
            graduate_school: profileData.graduate_school || profileData.graduateSchool || '',
            graduate_year_graduated: profileData.graduate_year_graduated || profileData.graduateYearGraduated || '',
            graduate_awards: profileData.graduate_awards || profileData.graduateAwards || '',
            graduate_special_order: profileData.graduate_special_order || profileData.graduateSpecialOrder || '',
            graduate_linkedVersionId: Array.isArray(profileData.graduate_linkedVersionId ?? profileData.graduateLinkedVersionId ?? profileData.graduate_linked_version_id)
              ? ((profileData.graduate_linkedVersionId ?? profileData.graduateLinkedVersionId ?? profileData.graduate_linked_version_id)[0] || '')
              : ((profileData.graduate_linkedVersionId ?? profileData.graduateLinkedVersionId ?? profileData.graduate_linked_version_id) || ''),
            // Post Graduate fields
            post_graduate_degree: profileData.post_graduate_degree || profileData.postGraduateDegree || '',
            post_graduate_major_minor: profileData.post_graduate_major_minor || profileData.postGraduateMajorMinor || '',
            post_graduate_school: profileData.post_graduate_school || profileData.postGraduateSchool || '',
            post_graduate_year_graduated: profileData.post_graduate_year_graduated || profileData.postGraduateYearGraduated || '',
            post_graduate_awards: profileData.post_graduate_awards || profileData.postGraduateAwards || '',
            post_graduate_special_order: profileData.post_graduate_special_order || profileData.postGraduateSpecialOrder || '',
            post_graduate_linkedVersionId: Array.isArray(profileData.post_graduate_linkedVersionId ?? profileData.postGraduateLinkedVersionId ?? profileData.post_graduate_linked_version_id)
              ? ((profileData.post_graduate_linkedVersionId ?? profileData.postGraduateLinkedVersionId ?? profileData.post_graduate_linked_version_id)[0] || '')
              : ((profileData.post_graduate_linkedVersionId ?? profileData.postGraduateLinkedVersionId ?? profileData.post_graduate_linked_version_id) || ''),
            // Hyperlink settings - backend uses camelCase
            undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || '',
            // Subjects Taught fields
            semester: profileData.semester || '',
            school_year: profileData.school_year || profileData.schoolYear || '',
          });

          console.log('Form values after patchValue:', this.extendedUserForm.value);

          // Force change detection for hyperlink fields
          setTimeout(() => {
            this.extendedUserForm.updateValueAndValidity();
          }, 0);

          // Handle form arrays separately
          // Clear existing arrays first
          this.qualificationsArray.clear();
          this.teachingFsuuArray.clear();
          this.teachingOutsideArray.clear();
          this.professionalExperienceArray.clear();
          this.examinationsPassedArray.clear();
          this.productiveScholarshipsArray.clear();
          this.seminarsTrainingArray.clear();
          this.honorsAwardsArray.clear();
          this.professionalOrganizationsArray.clear();
          this.scholarshipActivitiesArray.clear();
          this.paperPresentationsArray.clear();
          this.publicationsArray.clear();
          this.communityOnCampusArray.clear();
          this.communityOffCampusArray.clear();
          this.subjectsTaughtArray.clear();
          this.shortCoursesArray.clear();

          // Load qualifications if they exist
          const qualifications = profileData.qualifications || [];
          if (qualifications.length > 0) {
            console.log('Loading qualifications:', qualifications);
            qualifications.forEach((qual: any) => {
              const qualificationGroup = this.fb.group({
                title: [qual.title || ''],
                school: [qual.school || ''],
                yearOrDate: [qual.yearOrDate || ''],
              });
              this.qualificationsArray.push(qualificationGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addQualificationRow();
          }

          // Load teaching experience if they exist
          const teachingFsuu = profileData.teaching_fsuu || profileData.teachingFsuu || [];
          if (teachingFsuu.length > 0) {
            console.log('Loading teaching_fsuu:', teachingFsuu);
            teachingFsuu.forEach((teaching: any) => {
              const rawLinked = teaching.linkedVersionId ?? teaching.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const teachingGroup = this.fb.group({
                rank_position: [teaching.rank_position || teaching.rankPosition || ''],
                institution: [teaching.institution || ''],
                dates: [teaching.dates || ''],
                years: [teaching.years || ''],
                linkedVersionId: normalizedLinked,
              });
              this.teachingFsuuArray.push(teachingGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addTeachingFsuuRow();
          }

          const teachingOutside = profileData.teaching_outside || profileData.teachingOutside || [];
          if (teachingOutside.length > 0) {
            console.log('Loading teaching_outside:', teachingOutside);
            teachingOutside.forEach((teaching: any) => {
              const rawLinked = teaching.linkedVersionId ?? teaching.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const teachingGroup = this.fb.group({
                rank_position: [teaching.rank_position || teaching.rankPosition || ''],
                institution: [teaching.institution || ''],
                dates: [teaching.dates || ''],
                years: [teaching.years || ''],
                linkedVersionId: normalizedLinked,
              });
              this.teachingOutsideArray.push(teachingGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addTeachingOutsideRow();
          }

          // Load professional experience if they exist
          const professionalExperience = profileData.professional_experience || profileData.professionalExperience || [];
          if (professionalExperience.length > 0) {
            console.log('Loading professional_experience:', professionalExperience);
            professionalExperience.forEach((exp: any) => {
              const rawLinked = exp.linkedVersionId ?? exp.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const expGroup = this.fb.group({
                rank_position: [exp.rank_position || exp.rankPosition || ''],
                institution: [exp.institution || ''],
                dates: [exp.dates || ''],
                years: [exp.years || ''],
                linkedVersionId: normalizedLinked,
              });
              this.professionalExperienceArray.push(expGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addProfessionalExperienceRow();
          }

          // Load examinations passed if they exist
          const examinationsPassed = profileData.examinations_passed || profileData.examinationsPassed || [];
          if (examinationsPassed.length > 0) {
            console.log('Loading examinations_passed:', examinationsPassed);
            examinationsPassed.forEach((exam: any) => {
              const rawLinked = exam.linkedVersionId ?? exam.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const examGroup = this.fb.group({
                title: [exam.title || ''],
                rating: [exam.rating || ''],
                year_date: [exam.year_date || exam.yearDate || ''],
                license_no: [exam.license_no || exam.licenseNo || ''],
                validity: [exam.validity || ''],
                linkedVersionId: normalizedLinked,
              });
              this.examinationsPassedArray.push(examGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addExaminationPassedRow();
          }

          // Load productive scholarships if they exist
          const productiveScholarships = profileData.productive_scholarships || profileData.productiveScholarships || [];
          if (productiveScholarships.length > 0) {
            console.log('Loading productive_scholarships:', productiveScholarships);
            productiveScholarships.forEach((scholarship: any) => {
              const rawLinked = scholarship.linkedVersionId ?? scholarship.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const scholarshipGroup = this.fb.group({
                title: [scholarship.title || ''],
                activity_event: [scholarship.activity_event || scholarship.activityEvent || ''],
                sponsor: [scholarship.sponsor || ''],
                venue_date: [scholarship.venue_date || scholarship.venueDate || ''],
                linkedVersionId: normalizedLinked,
              });
              this.productiveScholarshipsArray.push(scholarshipGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addProductiveScholarshipRow();
          }

          // Load seminars and training if they exist
          const seminarsTraining = profileData.seminars_training || profileData.seminarsTraining || [];
          if (seminarsTraining.length > 0) {
            console.log('Loading seminars_training:', seminarsTraining);
            seminarsTraining.forEach((seminar: any) => {
              const rawLinked = seminar.linkedVersionId ?? seminar.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const seminarGroup = this.fb.group({
                title: [seminar.title || ''],
                activity_event: [seminar.activity_event || seminar.activityEvent || ''],
                sponsor: [seminar.sponsor || ''],
                venue_date: [seminar.venue_date || seminar.venueDate || ''],
                linkedVersionId: normalizedLinked,
              });
              this.seminarsTrainingArray.push(seminarGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addSeminarTrainingRow();
          }

          // Load honors and awards if they exist
          const honorsAwards = profileData.honors_awards || profileData.honorsAwards || [];
          if (honorsAwards.length > 0) {
            console.log('Loading honors_awards:', honorsAwards);
            honorsAwards.forEach((honor: any) => {
              const rawLinked = honor.linkedVersionId ?? honor.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const honorGroup = this.fb.group({
                title: [honor.title || ''],
                activity_event: [honor.activity_event || honor.activityEvent || ''],
                sponsor: [honor.sponsor || ''],
                venue_date: [honor.venue_date || honor.venueDate || ''],
                linkedVersionId: normalizedLinked,
              });
              this.honorsAwardsArray.push(honorGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addHonorAwardRow();
          }

          // Load professional organizations if they exist
          const professionalOrganizations = profileData.professional_organizations || profileData.professionalOrganizations || [];
          if (professionalOrganizations.length > 0) {
            console.log('Loading professional_organizations:', professionalOrganizations);
            professionalOrganizations.forEach((org: any) => {
              const rawLinked = org.linkedVersionId ?? org.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const orgGroup = this.fb.group({
                organization: [org.organization || ''],
                designation: [org.designation || ''],
                inclusive_dates: [org.inclusive_dates || org.inclusiveDates || ''],
                linkedVersionId: normalizedLinked,
              });
              this.professionalOrganizationsArray.push(orgGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addProfessionalOrganizationRow();
          }

          // Load scholarship activities if they exist
          const scholarshipActivities = profileData.scholarship_activities || profileData.scholarshipActivities || [];
          if (scholarshipActivities.length > 0) {
            console.log('Loading scholarship_activities:', scholarshipActivities);
            scholarshipActivities.forEach((activity: any) => {
              const rawLinked = activity.linkedVersionId ?? activity.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const activityGroup = this.fb.group({
                title_topic_activity: [activity.title_topic_activity || activity.titleTopicActivity || ''],
                designation_role: [activity.designation_role || activity.designationRole || ''],
                inclusive_dates: [activity.inclusive_dates || activity.inclusiveDates || ''],
                venue: [activity.venue || ''],
                linkedVersionId: normalizedLinked,
              });
              this.scholarshipActivitiesArray.push(activityGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addScholarshipActivityRow();
          }

          // Load paper presentations if they exist
          const paperPresentations = profileData.paper_presentations || profileData.paperPresentations || [];
          if (paperPresentations.length > 0) {
            console.log('Loading paper_presentations:', paperPresentations);
            paperPresentations.forEach((paper: any) => {
              const rawLinked = paper.linkedVersionId ?? paper.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const paperGroup = this.fb.group({
                title_of_paper: [paper.title_of_paper || paper.titleOfPaper || ''],
                conference_organizer: [paper.conference_organizer || paper.conferenceOrganizer || ''],
                venue_date: [paper.venue_date || paper.venueDate || ''],
                linkedVersionId: normalizedLinked,
              });
              this.paperPresentationsArray.push(paperGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addPaperPresentationRow();
          }

          // Load publications if they exist
          const publications = profileData.publications || [];
          if (publications.length > 0) {
            console.log('Loading publications:', publications);
            publications.forEach((publication: any) => {
              const rawLinked = publication.linkedVersionId ?? publication.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const publicationGroup = this.fb.group({
                authors: [publication.authors || ''],
                title: [publication.title || ''],
                publication: [publication.publication || ''],
                year_published: [publication.year_published || publication.yearPublished || ''],
                linkedVersionId: normalizedLinked,
              });
              this.publicationsArray.push(publicationGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addPublicationRow();
          }

          // Load community involvement if they exist
          const communityOnCampus = profileData.community_on_campus || profileData.communityOnCampus || [];
          if (communityOnCampus.length > 0) {
            console.log('Loading community_on_campus:', communityOnCampus);
            communityOnCampus.forEach((activity: any) => {
              const rawLinked = activity.linkedVersionId ?? activity.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const activityGroup = this.fb.group({
                name_of_activity: [activity.name_of_activity || activity.nameOfActivity || ''],
                role: [activity.role || ''],
                inclusive_dates: [activity.inclusive_dates || activity.inclusiveDates || ''],
                linkedVersionId: normalizedLinked,
              });
              this.communityOnCampusArray.push(activityGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addCommunityOnCampusRow();
          }

          const communityOffCampus = profileData.community_off_campus || profileData.communityOffCampus || [];
          if (communityOffCampus.length > 0) {
            console.log('Loading community_off_campus:', communityOffCampus);
            communityOffCampus.forEach((activity: any) => {
              const rawLinked = activity.linkedVersionId ?? activity.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const activityGroup = this.fb.group({
                name_of_activity: [activity.name_of_activity || activity.nameOfActivity || ''],
                agency_organization: [activity.agency_organization || activity.agencyOrganization || ''],
                nature_of_activity: [activity.nature_of_activity || activity.natureOfActivity || ''],
                role: [activity.role || ''],
                inclusive_dates: [activity.inclusive_dates || activity.inclusiveDates || ''],
                linkedVersionId: normalizedLinked,
              });
              this.communityOffCampusArray.push(activityGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addCommunityOffCampusRow();
          }

          // Load subjects taught if they exist
          const subjectsTaught = profileData.subjects_taught || profileData.subjectsTaught || [];
          if (subjectsTaught.length > 0) {
            console.log('Loading subjects_taught:', subjectsTaught);
            subjectsTaught.forEach((subject: any) => {
              const subjectGroup = this.fb.group({
                general_education_subjects: [subject.general_education_subjects || subject.generalEducationSubjects || ''],
                general_units: [subject.general_units || subject.generalUnits || ''],
                professional_subjects_1: [subject.professional_subjects_1 || subject.professionalSubjects1 || ''],
                professional_units_1: [subject.professional_units_1 || subject.professionalUnits1 || ''],
                professional_subjects_2: [subject.professional_subjects_2 || subject.professionalSubjects2 || ''],
                professional_units_2: [subject.professional_units_2 || subject.professionalUnits2 || ''],
              });
              this.subjectsTaughtArray.push(subjectGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addSubjectsTaughtRow();
          }

          // Load short courses if they exist
          const shortCourses = profileData.short_courses || profileData.shortCourses || [];
          if (shortCourses.length > 0) {
            console.log('Loading short_courses:', shortCourses);
            shortCourses.forEach((course: any) => {
              const rawLinked = course.linkedVersionId ?? course.linked_version_id ?? '';
              const normalizedLinked = Array.isArray(rawLinked) ? (rawLinked[0] || '') : (rawLinked || '');
              const courseGroup = this.fb.group({
                course_title: [course.course_title || course.courseTitle || ''],
                institution: [course.institution || ''],
                date_finished: [course.date_finished || course.dateFinished || ''],
                venue_platform: [course.venue_platform || course.venuePlatform || ''],
                linkedVersionId: normalizedLinked,
              });
              this.shortCoursesArray.push(courseGroup);
            });
          } else {
            // Ensure at least one row exists
            this.addShortCourseRow();
          }

          if (profileData.profile_picture || profileData.profilePicture) {
            this.profilePictureUrl = profileData.profile_picture || profileData.profilePicture;
          }

          // Store the loaded hyperlink values for comparison
          this.lastSavedHyperlinks = {
            undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || ''
          };
        } else {
          // If no profile exists, ensure form arrays have at least one row each
          this.qualificationsArray.clear();
          this.teachingFsuuArray.clear();
          this.teachingOutsideArray.clear();
          this.professionalExperienceArray.clear();
          this.examinationsPassedArray.clear();
          this.productiveScholarshipsArray.clear();
          this.seminarsTrainingArray.clear();
          this.honorsAwardsArray.clear();
          this.professionalOrganizationsArray.clear();
          this.scholarshipActivitiesArray.clear();
          this.paperPresentationsArray.clear();
          this.publicationsArray.clear();
          this.communityOnCampusArray.clear();
          this.communityOffCampusArray.clear();
          this.subjectsTaughtArray.clear();
          this.shortCoursesArray.clear();

          this.addQualificationRow();
          this.addTeachingFsuuRow();
          this.addTeachingOutsideRow();
          this.addProfessionalExperienceRow();
          this.addExaminationPassedRow();
          this.addProductiveScholarshipRow();
          this.addSeminarTrainingRow();
          this.addHonorAwardRow();
          this.addProfessionalOrganizationRow();
          this.addScholarshipActivityRow();
          this.addPaperPresentationRow();
          this.addPublicationRow();
          this.addCommunityOnCampusRow();
          this.addCommunityOffCampusRow();
          this.addSubjectsTaughtRow();
          this.addShortCourseRow();
        }
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        // Ensure form arrays have at least one row each even on error
        this.qualificationsArray.clear();
        this.teachingFsuuArray.clear();
        this.teachingOutsideArray.clear();
        this.professionalExperienceArray.clear();
        this.examinationsPassedArray.clear();
        this.productiveScholarshipsArray.clear();
        this.seminarsTrainingArray.clear();
        this.honorsAwardsArray.clear();
        this.professionalOrganizationsArray.clear();
        this.scholarshipActivitiesArray.clear();
        this.paperPresentationsArray.clear();
        this.publicationsArray.clear();
        this.communityOnCampusArray.clear();
        this.communityOffCampusArray.clear();
        this.subjectsTaughtArray.clear();
        this.shortCoursesArray.clear();

        this.addQualificationRow();
        this.addTeachingFsuuRow();
        this.addTeachingOutsideRow();
        this.addProfessionalExperienceRow();
        this.addExaminationPassedRow();
        this.addProductiveScholarshipRow();
        this.addSeminarTrainingRow();
        this.addHonorAwardRow();
        this.addProfessionalOrganizationRow();
        this.addScholarshipActivityRow();
        this.addPaperPresentationRow();
        this.addPublicationRow();
        this.addCommunityOnCampusRow();
        this.addCommunityOffCampusRow();
        this.addSubjectsTaughtRow();
        this.addShortCourseRow();
      }
    });
  }

  onProfilePictureChange(event: any) {
    if (event.target.files && event.target.files[0]) {
      this.selectedProfilePicture = event.target.files[0];
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.profilePictureUrl = this.sanitizer.bypassSecurityTrustUrl(e.target.result);
      };
      reader.readAsDataURL(this.selectedProfilePicture);
    }
  }

  updateProfile() {
    // Allow saving partial data - no validation required
    const formData = new FormData();
    const formValue = this.extendedUserForm.value;
    
    console.log('Submitting form with values:', formValue);
    
    // Personal data
    formData.append('name', formValue.name || '');
    formData.append('email', formValue.email || '');
    formData.append('phone_number', formValue.phone_number || '');
    formData.append('rank', formValue.rank || '');
    formData.append('position', formValue.position || '');
    formData.append('program_office', formValue.program_office || '');
    formData.append('place_of_birth', formValue.place_of_birth || '');
    formData.append('date_of_birth', formValue.date_of_birth || '');
    formData.append('home_address', formValue.home_address || '');
    formData.append('telephone', formValue.telephone || '');
    formData.append('civil_status', formValue.civil_status || '');
    
    // Academic degrees
    formData.append('undergraduate_degree', formValue.undergraduate_degree || '');
    formData.append('undergraduate_major_minor', formValue.undergraduate_major_minor || '');
    formData.append('undergraduate_school', formValue.undergraduate_school || '');
    formData.append('undergraduate_year_graduated', formValue.undergraduate_year_graduated || '');
    formData.append('undergraduate_awards', formValue.undergraduate_awards || '');
    formData.append('undergraduate_special_order', formValue.undergraduate_special_order || '');
    
    formData.append('graduate_degree', formValue.graduate_degree || '');
    formData.append('graduate_major_minor', formValue.graduate_major_minor || '');
    formData.append('graduate_school', formValue.graduate_school || '');
    formData.append('graduate_year_graduated', formValue.graduate_year_graduated || '');
    formData.append('graduate_awards', formValue.graduate_awards || '');
    formData.append('graduate_special_order', formValue.graduate_special_order || '');
    
    formData.append('post_graduate_degree', formValue.post_graduate_degree || '');
    formData.append('post_graduate_major_minor', formValue.post_graduate_major_minor || '');
    formData.append('post_graduate_school', formValue.post_graduate_school || '');
    formData.append('post_graduate_year_graduated', formValue.post_graduate_year_graduated || '');
    formData.append('post_graduate_awards', formValue.post_graduate_awards || '');
    formData.append('post_graduate_special_order', formValue.post_graduate_special_order || '');

    // Hyperlink settings - backend expects snake_case
    formData.append('undergraduate_degree_hyperlink', formValue.undergraduate_degree_hyperlink || '');
    formData.append('graduate_degree_hyperlink', formValue.graduate_degree_hyperlink || '');
    formData.append('post_graduate_degree_hyperlink', formValue.post_graduate_degree_hyperlink || '');

    // Linked version ids to support preview links in View Profile
    // IMPORTANT: Only send when present to avoid clearing existing links server-side
    const ugLinked = (formValue.undergraduate_linkedVersionId || '').toString().trim();
    const gradLinked = (formValue.graduate_linkedVersionId || '').toString().trim();
    const postLinked = (formValue.post_graduate_linkedVersionId || '').toString().trim();
    if (ugLinked) formData.append('undergraduate_linked_version_id', ugLinked);
    if (gradLinked) formData.append('graduate_linked_version_id', gradLinked);
    if (postLinked) formData.append('post_graduate_linked_version_id', postLinked);

    // Qualifications and teaching experience
    formData.append('qualifications', JSON.stringify(formValue.qualifications || []));
    formData.append('teaching_fsuu', JSON.stringify(formValue.teaching_fsuu || []));
    formData.append('teaching_outside', JSON.stringify(formValue.teaching_outside || []));

    // New sections
    formData.append('professional_experience', JSON.stringify(formValue.professional_experience || []));
    formData.append('examinations_passed', JSON.stringify(formValue.examinations_passed || []));
    formData.append('productive_scholarships', JSON.stringify(formValue.productive_scholarships || []));
    formData.append('seminars_training', JSON.stringify(formValue.seminars_training || []));
    formData.append('honors_awards', JSON.stringify(formValue.honors_awards || []));
    formData.append('professional_organizations', JSON.stringify(formValue.professional_organizations || []));
    formData.append('scholarship_activities', JSON.stringify(formValue.scholarship_activities || []));
    formData.append('paper_presentations', JSON.stringify(formValue.paper_presentations || []));
    formData.append('publications', JSON.stringify(formValue.publications || []));
    formData.append('community_on_campus', JSON.stringify(formValue.community_on_campus || []));
    formData.append('community_off_campus', JSON.stringify(formValue.community_off_campus || []));
    formData.append('subjects_taught', JSON.stringify(formValue.subjects_taught || []));
    formData.append('semester', formValue.semester || '');
    formData.append('school_year', formValue.school_year || '');
    formData.append('short_courses', JSON.stringify(formValue.short_courses || []));
    
    if (this.selectedProfilePicture) {
      formData.append('profile_picture', this.selectedProfilePicture);
    }
    
    console.log('FormData prepared with form values:', formValue);
    console.log('Hyperlink values being sent:', {
      undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink,
      graduate_degree_hyperlink: formValue.graduate_degree_hyperlink,
      post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink,
    });

    this.isLoading = true;
    this.http.post<any>('user/profile', formData).subscribe({
      next: (response) => {
        console.log('Profile update response:', response);
        this.toastrService.success('Profile updated successfully');
        this.isLoading = false;

        // Update the last saved hyperlinks with current form values
        const formValue = this.extendedUserForm.value;
        this.lastSavedHyperlinks = {
          undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink || '',
          graduate_degree_hyperlink: formValue.graduate_degree_hyperlink || '',
          post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink || ''
        };

        // Also update with backend response values for consistency
        if (response.userProfile) {
          this.lastSavedHyperlinks = {
            undergraduate_degree_hyperlink: response.userProfile.undergraduateDegreeHyperlink || '',
            graduate_degree_hyperlink: response.userProfile.graduateDegreeHyperlink || '',
            post_graduate_degree_hyperlink: response.userProfile.postGraduateDegreeHyperlink || ''
          };
        }

        // Form values are already updated via patchValue above

        // Reload the profile data to ensure form is populated
        console.log('Reloading profile data...');
        this.loadExtendedProfile();
      },
      error: (error) => {
        console.error('Profile update error:', error);
        this.isLoading = false;
        this.toastrService.error('Error updating profile');
      }
    });
  }

  // Auto-save before export if hyperlinks have been modified
  private async saveBeforeExportIfNeeded(): Promise<void> {
    const formValue = this.extendedUserForm.value;
    const currentHyperlinks = {
      undergraduate_degree_hyperlink: formValue.undergraduate_degree_hyperlink || '',
      graduate_degree_hyperlink: formValue.graduate_degree_hyperlink || '',
      post_graduate_degree_hyperlink: formValue.post_graduate_degree_hyperlink || ''
    };

    // Check if any hyperlinks have been modified
    const hasUnsavedChanges =
      currentHyperlinks.undergraduate_degree_hyperlink !== this.lastSavedHyperlinks.undergraduate_degree_hyperlink ||
      currentHyperlinks.graduate_degree_hyperlink !== this.lastSavedHyperlinks.graduate_degree_hyperlink ||
      currentHyperlinks.post_graduate_degree_hyperlink !== this.lastSavedHyperlinks.post_graduate_degree_hyperlink;

    if (hasUnsavedChanges) {
      console.log('Unsaved hyperlink changes detected, saving before export...');
      return new Promise((resolve, reject) => {
        // Create FormData for saving
        const formData = new FormData();
        const saveFormValue = this.extendedUserForm.value;

        // Personal data
        formData.append('name', saveFormValue.name || '');
        formData.append('email', saveFormValue.email || '');
        formData.append('phone_number', saveFormValue.phone_number || '');
        formData.append('rank', saveFormValue.rank || '');
        formData.append('position', saveFormValue.position || '');
        formData.append('program_office', saveFormValue.program_office || '');
        formData.append('place_of_birth', saveFormValue.place_of_birth || '');
        formData.append('date_of_birth', saveFormValue.date_of_birth || '');
        formData.append('home_address', saveFormValue.home_address || '');
        formData.append('telephone', saveFormValue.telephone || '');
        formData.append('civil_status', saveFormValue.civil_status || '');

        // Academic degrees (including hyperlinks)
        formData.append('undergraduate_degree', saveFormValue.undergraduate_degree || '');
        formData.append('undergraduate_major_minor', saveFormValue.undergraduate_major_minor || '');
        formData.append('undergraduate_school', saveFormValue.undergraduate_school || '');
        formData.append('undergraduate_year_graduated', saveFormValue.undergraduate_year_graduated || '');
        formData.append('undergraduate_awards', saveFormValue.undergraduate_awards || '');
        formData.append('undergraduate_special_order', saveFormValue.undergraduate_special_order || '');
        formData.append('undergraduate_degree_hyperlink', currentHyperlinks.undergraduate_degree_hyperlink);

        formData.append('graduate_degree', saveFormValue.graduate_degree || '');
        formData.append('graduate_major_minor', saveFormValue.graduate_major_minor || '');
        formData.append('graduate_school', saveFormValue.graduate_school || '');
        formData.append('graduate_year_graduated', saveFormValue.graduate_year_graduated || '');
        formData.append('graduate_awards', saveFormValue.graduate_awards || '');
        formData.append('graduate_special_order', saveFormValue.graduate_special_order || '');
        formData.append('graduate_degree_hyperlink', currentHyperlinks.graduate_degree_hyperlink);

        formData.append('post_graduate_degree', saveFormValue.post_graduate_degree || '');
        formData.append('post_graduate_major_minor', saveFormValue.post_graduate_major_minor || '');
        formData.append('post_graduate_school', saveFormValue.post_graduate_school || '');
        formData.append('post_graduate_year_graduated', saveFormValue.post_graduate_year_graduated || '');
        formData.append('post_graduate_awards', saveFormValue.post_graduate_awards || '');
        formData.append('post_graduate_special_order', saveFormValue.post_graduate_special_order || '');
        formData.append('post_graduate_degree_hyperlink', currentHyperlinks.post_graduate_degree_hyperlink);

        // Qualifications and teaching experience
        formData.append('qualifications', JSON.stringify(saveFormValue.qualifications || []));
        formData.append('teaching_fsuu', JSON.stringify(saveFormValue.teaching_fsuu || []));
        formData.append('teaching_outside', JSON.stringify(saveFormValue.teaching_outside || []));

        // New sections
        formData.append('professional_experience', JSON.stringify(saveFormValue.professional_experience || []));
        formData.append('examinations_passed', JSON.stringify(saveFormValue.examinations_passed || []));
        formData.append('productive_scholarships', JSON.stringify(saveFormValue.productive_scholarships || []));
        formData.append('seminars_training', JSON.stringify(saveFormValue.seminars_training || []));
        formData.append('honors_awards', JSON.stringify(saveFormValue.honors_awards || []));
        formData.append('professional_organizations', JSON.stringify(saveFormValue.professional_organizations || []));
        formData.append('scholarship_activities', JSON.stringify(saveFormValue.scholarship_activities || []));
        formData.append('paper_presentations', JSON.stringify(saveFormValue.paper_presentations || []));
        formData.append('publications', JSON.stringify(saveFormValue.publications || []));
        formData.append('community_on_campus', JSON.stringify(saveFormValue.community_on_campus || []));
        formData.append('community_off_campus', JSON.stringify(saveFormValue.community_off_campus || []));
        formData.append('subjects_taught', JSON.stringify(saveFormValue.subjects_taught || []));
        formData.append('semester', saveFormValue.semester || '');
        formData.append('school_year', saveFormValue.school_year || '');
        formData.append('short_courses', JSON.stringify(saveFormValue.short_courses || []));

        if (this.selectedProfilePicture) {
          formData.append('profile_picture', this.selectedProfilePicture);
        }

        this.http.post<any>('user/profile', formData).subscribe({
          next: (response) => {
            console.log('Auto-saved hyperlinks before export');
            // Update the last saved hyperlinks
            this.lastSavedHyperlinks = { ...currentHyperlinks };
            resolve();
          },
          error: (error) => {
            console.error('Error auto-saving before export:', error);
            this.toastrService.error('Error saving hyperlinks before export');
            reject(error);
          }
        });
      });
    } else {
      // No unsaved changes, resolve immediately
      return Promise.resolve();
    }
  }


  // Create header with logo and university branding
  private async createHeaderWithLogo(): Promise<Header> {
    try {
      // Try different asset paths for the built Angular app
      const candidates = [
        '/assets/angular/assets/images/headerlogo.png',
        '/assets/images/headerlogo.png', 
        'assets/images/headerlogo.png'
      ];
      let blob: Blob | null = null;
      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (res.ok) { blob = await res.blob(); break; }
        } catch (_) { /* try next */ }
      }
      if (!blob) throw new Error('Logo not found via asset paths');

      const arrayBuffer = await blob.arrayBuffer();
      const imageData = new Uint8Array(arrayBuffer);
      
      // Create image using ImageRun
      const image = new ImageRun({
        data: imageData,
        transformation: { width: Math.round(0.7 * 96), height: Math.round(0.75 * 96) },
        type: 'png',
        floating: {
          horizontalPosition: {
            relative: HorizontalPositionRelativeFrom.COLUMN,
            offset: Math.round(1.33 * 914400),
          },
          verticalPosition: {
            relative: VerticalPositionRelativeFrom.PARAGRAPH,
            offset: Math.round(-0.1 * 914400),
          },
          wrap: { type: TextWrappingType.NONE },
          behindDocument: true,
          allowOverlap: true,
        },
      });

      return new Header({
        children: [
          // Logo and university name side by side
          new Paragraph({
            children: [
              image,
              new TextRun({
                text: '    Father Saturnino Urios University',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // University city
          new Paragraph({
            children: [
              new TextRun({
                text: 'Butuan City',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),

          // Extra blank line
          new Paragraph({
            text: '',
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),

          // Blank line (double space) before accreditation
          new Paragraph({
            text: '',
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // Accreditation line
          new Paragraph({
            children: [
              new TextRun({
                text: 'Accreditation: Philippine Accrediting Association of Schools, Colleges and Universities (PAASCU)',
                font: 'Calibri',
                size: 20, // 10pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          
          // Separator line
          new Paragraph({
            children: [new TextRun({ text: ' ' })],
            border: {
              bottom: {
                color: '000000',
                style: BorderStyle.SINGLE,
                size: 8, // 1pt
                space: 1,
              },
            },
            indent: { start: 0, end: 0 },
            spacing: { before: 0, after: 0 },
          }),
        ],
      });
    } catch (error) {
      console.error('Error loading logo:', error);
      // Fallback to text-based header if image loading fails
      return new Header({
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: 'Father Saturnino Urios University',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Butuan City',
                font: 'Calibri',
                size: 22, // 11pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Accreditation: Philippine Accrediting Association of Schools, Colleges and Universities (PAASCU)',
                font: 'Calibri',
                size: 20, // 10pt
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: '________________________________________________________________________________',
                size: 48,
                bold: true,
              })
            ],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          }),
        ],
      });
    }
  }

  async exportToWord() {
    try {
      // Auto-save before export to ensure hyperlinks are persisted
      await this.saveBeforeExportIfNeeded();

      const formValue = this.extendedUserForm.value;
      
      // Create header with logo
      const header = await this.createHeaderWithLogo();
      
      // Prebuild async blocks
      const personalDataTable = await this.createPersonalDataTable(formValue);

      // Pre-fetch tokens for all linked versions to make public links work from DOCX
      const trainingTokenMap = await this.buildVersionTokenMap([...(formValue.teaching_fsuu || []), ...(formValue.teaching_outside || []), ...(formValue.professional_experience || [])]);
      const examinationsTokenMap = await this.buildVersionTokenMap(formValue.examinations_passed || []);
      const seminarsTokenMap = await this.buildVersionTokenMap(formValue.seminars_training || []);
      const productiveTokenMap = await this.buildVersionTokenMap(formValue.productive_scholarships || []);
      const shortCoursesTokenMap = await this.buildVersionTokenMap(formValue.short_courses || []);
      const honorsTokenMap = await this.buildVersionTokenMap(formValue.honors_awards || []);
      const organizationsTokenMap = await this.buildVersionTokenMap(formValue.professional_organizations || []);
      const creativeTokenMap = await this.buildVersionTokenMap(formValue.scholarship_activities || []);
      const presentationsTokenMap = await this.buildVersionTokenMap(formValue.paper_presentations || []);
      const publicationsTokenMap = await this.buildVersionTokenMap(formValue.publications || []);
      const communityTokenMap = await this.buildVersionTokenMap([...(formValue.community_on_campus || []), ...(formValue.community_off_campus || [])]);
      
      // Build hyperlink URLs for academic degrees (same approach as view-profile)
      const buildTokenUrl = async (versionId?: string): Promise<string> => {
        if (!versionId) return '';
        try {
          const tokenResp = await firstValueFrom(this.commonService.getDocumentToken(versionId));
          const token = (tokenResp as any)?.result || '';
          if (!token) return '';
          const host = (typeof window !== 'undefined' && window.location) ? `${window.location.protocol}//${window.location.host}/` : '/';
          return `${host}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
        } catch { return ''; }
      };

      try {
        const underUrl = await buildTokenUrl(formValue.undergraduate_linkedVersionId || formValue.undergraduate_linked_version_id);
        if (underUrl) formValue.undergraduate_degree_hyperlink = underUrl;
      } catch {}
      try {
        const gradUrl = await buildTokenUrl(formValue.graduate_linkedVersionId || formValue.graduate_linked_version_id);
        if (gradUrl) formValue.graduate_degree_hyperlink = gradUrl;
      } catch {}
      try {
        const postUrl = await buildTokenUrl(formValue.post_graduate_linkedVersionId || formValue.post_graduate_linked_version_id);
        if (postUrl) formValue.post_graduate_degree_hyperlink = postUrl;
      } catch {}

      // Create document with logo in header
      const doc = new DocxDocument({
        styles: {
          default: {
            document: {
              run: {
                font: 'Calibri',
                size: 22, // 11pt
                color: '000000',
              },
              paragraph: {
                border: undefined,
              },
            },
          },
        },
        defaultTabStop: convertInchesToTwip(0.25),
        numbering: {
          config: [
            {
              reference: 'alphaTop',
              levels: [
                {
                  level: 0,
                  format: LevelFormat.UPPER_LETTER,
                  text: '%1.',
                  start: 1,
                  alignment: AlignmentType.LEFT,
                  style: {
                    run: { bold: true, font: 'Calibri', size: 22, color: '000000' },
                    paragraph: { indent: { start: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } },
                  },
                  suffix: LevelSuffix.SPACE,
                },
              ],
            },
          ],
        },
        sections: [
          {
            properties: {
              page: {
                size: {
                  width: 12240, // 8.5 inches in twips
                  height: 20160, // 14 inches in twips
                },
                margin: {
                  top: 1440, // 1 inch
                  right: 1152, // 0.8 inch
                  bottom: 2160, // 1.5 inch
                  left: 1152, // 0.8 inch
                  header: convertInchesToTwip(0.5),
                  footer: convertInchesToTwip(0.5),
                },
              },
            },
            headers: {
              default: header,
            },
            children: [

              // Blank line (double space) before Personal Data
              new Paragraph({
               text: '',
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
              }),

              // Personal Data Section (numbered, normal style)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'PERSONAL DATA', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 400 },
              }),
              personalDataTable,
              
              // Academic Degrees Section (numbered)
              new Paragraph({
                text: '',
                 alignment: AlignmentType.CENTER,
                 spacing: { before: 0, after: 0 },
               }),
               
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'ACADEMIC DEGREES', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
                alignment: AlignmentType.JUSTIFIED,
              }),
              ...this.createDegreeSection('a. Undergraduate', {
                degree: formValue.undergraduate_degree,
                majorMinor: formValue.undergraduate_major_minor,
                school: formValue.undergraduate_school,
                yearGraduated: formValue.undergraduate_year_graduated,
                awards: formValue.undergraduate_awards,
                specialOrder: formValue.undergraduate_special_order,
                hyperlink: formValue.undergraduate_degree_hyperlink || null,
              }),
              // Add spacing after undergraduate section
              new Paragraph({
                text: '',
                spacing: { before: 200, after: 0 },
              }),
              ...this.createDegreeSection('b. Graduate Studies', {
                degree: formValue.graduate_degree,
                majorMinor: formValue.graduate_major_minor,
                school: formValue.graduate_school,
                yearGraduated: formValue.graduate_year_graduated,
                awards: formValue.graduate_awards,
                specialOrder: formValue.graduate_special_order,
                hyperlink: formValue.graduate_degree_hyperlink || null,
              }),
              // Add spacing after graduate studies section
              new Paragraph({
                text: '',
                spacing: { before: 200, after: 0 },
              }),
              // Post Graduate Studies (short - 4 lines)
              ...this.createPostGraduateSection('c. Post Graduate Studies', {
                degree: formValue.post_graduate_degree,
                majorMinor: formValue.post_graduate_major_minor,
                school: formValue.post_graduate_school,
                yearGraduated: formValue.post_graduate_year_graduated,
                hyperlink: formValue.post_graduate_degree_hyperlink || null,
              }),

              // Add spacing before Other Qualifications
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 400 },
              }),

              // Other Qualifications Section (re-lettered back to 'd.')
              new Paragraph({
                children: [new TextRun({ text: 'd. Other Qualifications (Proficiency, Vocational, Technical, etc.)', font: 'Calibri', size: 22 })],
                spacing: { before: 0, after: 400, line: 360, lineRule: 'auto' },
                alignment: AlignmentType.JUSTIFIED,
                indent: { start: convertInchesToTwip(0.5) },
              }),
              this.createTableFromArray(
                ['Title', 'School Attended', 'Year/Date'],
                (formValue.qualifications || []).map((q: any) => [q.title || '', q.school || '', q.yearOrDate || '']),
                0.5
              ),

             

              // Add spacing after Other Qualifications table
              new Paragraph({
                text: '',
                spacing: { before: 100, after: 0 },
              }),

              // Educational and Professional Training Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'EDUCATIONAL AND PROFESSIONAL TRAINING', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
              }),
              
              // Teaching Experience FSUU
              new Paragraph({
                children: [new TextRun({ text: '\t\t1. TEACHING EXPERIENCE (FSUU)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                (formValue.teaching_fsuu || []).map((t: any) => {
                  const raw = t?.linkedVersionId ?? t?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (trainingTokenMap && trainingTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: t.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, t.institution || '', t.dates || '', t.years || ''];
                  }
                  return [t.rank_position || '', t.institution || '', t.dates || '', t.years || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),
              
              // Teaching Experience Outside FSUU
              new Paragraph({ 
                children: [new TextRun({ text: '\t\t2. TEACHING EXPERIENCE (OUTSIDE FSUU)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                (formValue.teaching_outside || []).map((t: any) => {
                  const raw = t?.linkedVersionId ?? t?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (trainingTokenMap && trainingTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: t.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, t.institution || '', t.dates || '', t.years || ''];
                  }
                  return [t.rank_position || '', t.institution || '', t.dates || '', t.years || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Professional Experience Section
              new Paragraph({ 
                children: [new TextRun({ text: '\t\t3. PROFESSIONAL EXPERIENCE (OTHER THAN TEACHING)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),


              this.createTableFromArray(
                ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
                (formValue.professional_experience || []).map((exp: any) => {
                  const raw = exp?.linkedVersionId ?? exp?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (trainingTokenMap && trainingTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: exp.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, exp.institution || '', exp.dates || '', exp.years || ''];
                  }
                  return [exp.rank_position || '', exp.institution || '', exp.dates || '', exp.years || ''];
                }),
                0.5
              ),


              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Examinations Passed Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'EXAMINATION/S PASSED', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),


              this.createTableFromArray(
                ['Title', 'Rating', 'Year/Date', 'License No.', 'Validity'],
                (formValue.examinations_passed || []).map((exam: any) => {
                  const raw = exam?.linkedVersionId ?? exam?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (examinationsTokenMap && examinationsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: exam.title || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, exam.rating || '', exam.year_date || '', exam.license_no || '', exam.validity || ''];
                  }
                  return [exam.title || '', exam.rating || '', exam.year_date || '', exam.license_no || '', exam.validity || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Productive Scholarships Section (numbered)
              new Paragraph({
                numbering: { reference: 'alphaTop', level: 0 },
                style: 'Normal',
                children: [
                  new TextRun({ text: 'PRODUCTIVE SCHOLARSHIPS', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                ],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Seminars and Training
              new Paragraph({
                children: [new TextRun({ text: '\t\tSEMINARS AND TRAINING ATTENDED (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),


              this.createTableFromArray(
                ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
                (formValue.seminars_training || []).map((seminar: any) => {
                  const raw = seminar?.linkedVersionId ?? seminar?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (seminarsTokenMap && seminarsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({
                      children: [new TextRun({ text: seminar.title || '', color: '0563C1', underline: {} })],
                      link: url,
                    });
                    return [hyperlink as any, seminar.activity_event || '', seminar.sponsor || '', seminar.venue_date || ''];
                  }
                  return [seminar.title || '', seminar.activity_event || '', seminar.sponsor || '', seminar.venue_date || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Short Courses
              new Paragraph({
                children: [new TextRun({ text: '\t\tSHORT COURSES (2019 - 2023)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Course Title', 'Institution', 'Date Finished', 'Venue/Platform'],
                (formValue.short_courses || []).map((course: any) => {
                  const raw = course?.linkedVersionId ?? course?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (shortCoursesTokenMap && shortCoursesTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: course.course_title || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, course.institution || '', course.date_finished || '', course.venue_platform || ''];
                  }
                  return [course.course_title || '', course.institution || '', course.date_finished || '', course.venue_platform || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Honors and Awards
              new Paragraph({
                children: [new TextRun({ text: '\t\tHONORS AND AWARDS', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
                (formValue.honors_awards || []).map((honor: any) => {
                  const raw = honor?.linkedVersionId ?? honor?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (honorsTokenMap && honorsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: honor.title || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, honor.activity_event || '', honor.sponsor || '', honor.venue_date || ''];
                  }
                  return [honor.title || '', honor.activity_event || '', honor.sponsor || '', honor.venue_date || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Professional Organizations
              new Paragraph({
                children: [new TextRun({ text: '\t\tMEMBERSHIP IN PROFESSIONAL ORGANIZATIONS', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Organization', 'Designation', 'Inclusive Dates'],
                (formValue.professional_organizations || []).map((org: any) => {
                  const raw = org?.linkedVersionId ?? org?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (organizationsTokenMap && organizationsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: org.organization || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, org.designation || '', org.inclusive_dates || ''];
                  }
                  return [org.organization || '', org.designation || '', org.inclusive_dates || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Scholarship Activities
              new Paragraph({
                children: [new TextRun({ text: '\t\tSCHOLARSHIP ACTIVITIES AND CREATIVE EFFORTS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Title/Topic/Activity', 'Designation/Role', 'Inclusive Date/s', 'Venue'],
                (formValue.scholarship_activities || []).map((activity: any) => {
                  const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (creativeTokenMap && creativeTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: activity.title_topic_activity || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, activity.designation_role || '', activity.inclusive_dates || '', activity.venue || ''];
                  }
                  return [activity.title_topic_activity || '', activity.designation_role || '', activity.inclusive_dates || '', activity.venue || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Paper Presentations
              new Paragraph({
                children: [new TextRun({ text: '\t\tPAPER PRESENTATIONS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Title of Paper', 'Conference/Organizer', 'Venue and Date'],
                (formValue.paper_presentations || []).map((paper: any) => {
                  const raw = paper?.linkedVersionId ?? paper?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (presentationsTokenMap && presentationsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: paper.title_of_paper || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, paper.conference_organizer || '', paper.venue_date || ''];
                  }
                  return [paper.title_of_paper || '', paper.conference_organizer || '', paper.venue_date || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Publications
              new Paragraph({
                children: [new TextRun({ text: '\t\tLIST OF PUBLICATIONS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Author/s', 'Title', 'Publication', 'Year Published'],
                (formValue.publications || []).map((publication: any) => {
                  const raw = publication?.linkedVersionId ?? publication?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (publicationsTokenMap && publicationsTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: publication.authors || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, publication.title || '', publication.publication || '', publication.year_published || ''];
                  }
                  return [publication.authors || '', publication.title || '', publication.publication || '', publication.year_published || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Community Involvement Section (numbered)
              new Paragraph({
                children: [new TextRun({ text: '\tF. INVOLVEMENT IN COMMUNITY, BUSINESS AND INDUSTRY (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // On Campus
              new Paragraph({
                children: [new TextRun({ text: '\t\t1. ON CAMPUS', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),


              this.createTableFromArray(
                ['Name of Activity', 'Role', 'Inclusive Date/s'],
                (formValue.community_on_campus || []).map((activity: any) => {
                  const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (communityTokenMap && communityTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: activity.name_of_activity || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, activity.role || '', activity.inclusive_dates || ''];
                  }
                  return [activity.name_of_activity || '', activity.role || '', activity.inclusive_dates || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Off Campus
              new Paragraph({
                children: [new TextRun({ text: '\t\t2. OFF CAMPUS', font: 'Calibri', size: 22, bold: true })],
                spacing: { before: 0, after: 0 },
              }),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              this.createTableFromArray(
                ['Name of Activity', 'Name of Agency/Organization/Institution', 'Nature of Activity', 'Role', 'Inclusive Dates'],
                (formValue.community_off_campus || []).map((activity: any) => {
                  const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
                  const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                  if (versionId) {
                    const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
                    const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
                    const base = '/';
                    const token = (communityTokenMap && communityTokenMap[versionId]) || 'PUBLIC_TOKEN';
                    const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
                    const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: activity.name_of_activity || '', color: '0563C1', underline: {} }) ], link: url });
                    return [hyperlink as any, activity.agency_organization || '', activity.nature_of_activity || '', activity.role || '', activity.inclusive_dates || ''];
                  }
                  return [activity.name_of_activity || '', activity.agency_organization || '', activity.nature_of_activity || '', activity.role || '', activity.inclusive_dates || ''];
                }),
                0.5
              ),

              // Add spacing before the table
              new Paragraph({
                text: '',
                spacing: { before: 0, after: 200 },
              }),

              // Subjects Taught Section
              new Paragraph({
                children: [
                  new TextRun({
                    text: '\t\tSUBJECTS/ UNITS TAUGHT: Semester ',
                    font: 'Calibri',
                    size: 22,
                    bold: true
                  }),
                  new TextRun({
                    text: formValue?.semester ? `_____${formValue.semester}_____` : '_____________',
                    font: 'Calibri',
                    size: 22,
                    italics: true
                  }),
                  new TextRun({
                    text: ' School Year ',
                    font: 'Calibri',
                    size: 22,
                    bold: true
                  }),
                  new TextRun({
                    text: formValue?.school_year ? `_____${formValue.school_year}_____` : '_____________',
                    font: 'Calibri',
                    size: 22,
                    italics: true
                  })
                ],
                spacing: { after: 200 },
                alignment: AlignmentType.LEFT,
              }),

             
              this.createSubjectsTable(formValue),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const displayName = this.getDisplayName(formValue.name);
      const currentDate = new Date();
      const monthYear = this.formatMonthYear(currentDate);
      this.downloadBlob(blob, `Profile_${displayName}_${monthYear}.docx`);
      this.toastrService.success('FSUU Personnel Profile exported successfully');
    } catch (error) {
      console.error('Word export error:', error);
      this.toastrService.error('Error exporting Word document');
    }
  }




  private getSafeFileName(name: string): string {
    const safeName = (name || 'personnel-profile').trim().replace(/[^\w\-]+/g, '_');
    return safeName;
  }

  private downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  changePassword(): void {
    this.dialog.open(ChangePasswordComponent, {
      width: '350px',
      data: Object.assign({}, this.user.user),
    });
  }

  openHyperlinkModal(degreeType: string): void {
    // Ensure form is loaded before accessing values
    if (!this.extendedUserForm) {
      console.error('Form not initialized yet');
      return;
    }

    // Map degree type to form control name
    let formControlName = '';
    if (degreeType === 'undergraduate_degree') {
      formControlName = 'undergraduate_degree_hyperlink';
    } else if (degreeType === 'graduate_degree') {
      formControlName = 'graduate_degree_hyperlink';
    } else if (degreeType === 'post_graduate_degree') {
      formControlName = 'post_graduate_degree_hyperlink';
    }

    const formControl = this.extendedUserForm.get(formControlName);
    if (!formControl) {
      console.error(`Form control ${formControlName} not found`);
      return;
    }

    const currentUrl = formControl.value || '';
    console.log(`Opening hyperlink modal for ${degreeType}`);
    console.log(`Form control value:`, currentUrl);
    console.log(`Form control object:`, formControl);
    console.log(`All form values:`, this.extendedUserForm.value);

    const dialogRef = this.dialog.open(HyperlinkModalComponent, {
      width: '500px',
      maxWidth: '90vw',
      data: {
        title: this.formatDegreeTypeTitle(degreeType),
        currentUrl: currentUrl
      },
      panelClass: 'hyperlink-modal-panel'
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result !== null && result.trim()) {
        // Update the hyperlink URL for this specific degree type
        this.extendedUserForm.patchValue({
          [formControlName]: result.trim()
        });
        console.log(`Updated ${formControlName} with:`, result.trim());
      } else if (result === null) {
        // User cancelled, do nothing
      } else {
        // Empty result, clear the hyperlink
        this.extendedUserForm.patchValue({
          [formControlName]: null
        });
      }
    });
  }



  // Helper function to format date for Word document (MM/DD/YYYY â†’ Month Day, Year)
  private formatDateForWord(dateString: string): string {
    if (!dateString) return "";

    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString; // Return original if invalid date

      const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];

      const month = months[date.getMonth()];
      const day = date.getDate();
      const year = date.getFullYear();

      return `${month} ${day}, ${year}`;
    } catch (error) {
      return dateString; // Return original if formatting fails
    }
  }

  // Create personal data form using clean table structure with tabs and underlines
  private async createPersonalDataTable(formValue: any): Promise<Table> {
    // Attempt to resolve a 2x2in (192x192px) profile picture
    const photoParagraphs: Paragraph[] = [];
    try {
      let blob: Blob | null = null;
      if (this.selectedProfilePicture) {
        blob = this.selectedProfilePicture;
      } else {
        const urlCandidate = (typeof this.profilePictureUrl === 'string' && this.profilePictureUrl)
          ? this.profilePictureUrl as string
          : (formValue.profile_picture || '');
        if (urlCandidate) {
          const response = await fetch(urlCandidate, { cache: 'no-cache' });
          if (response.ok) {
            blob = await response.blob();
          }
        }
      }

      if (blob) {
        const buffer = await blob.arrayBuffer();
        const mime = (blob as any).type || '';
        const imgType: 'jpg' | 'png' | 'gif' | 'bmp' | 'svg' =
          mime.includes('png') ? 'png' :
          (mime.includes('jpeg') || mime.includes('jpg')) ? 'jpg' :
          mime.includes('gif') ? 'gif' :
          mime.includes('bmp') ? 'bmp' : 'png';
        const imageRun = new ImageRun({
          data: new Uint8Array(buffer),
          transformation: { width: 192, height: 192 },
          type: imgType,
        });
        photoParagraphs.push(new Paragraph({
          children: [imageRun],
          alignment: AlignmentType.CENTER,
        }));
      }
    } catch (_) {
      // Fallback to placeholder if loading fails
    }

    if (photoParagraphs.length === 0) {
      photoParagraphs.push(
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Photo", size: 22 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '2" x 2"', size: 22 })] })
      );
    }

    // Build Home Address paragraphs with fixed-width wrapping (27 chars per line)
    // If there is no value, fall back to the original two underline placeholders
    const homeAddressParagraphs: Paragraph[] = [];
    {
      const rawAddress: string = ((formValue.home_address || '') + '').toString();
      const trimmed = rawAddress.trim();
      if (trimmed.length === 0) {
        // Original behavior: show two underline placeholders when empty
        homeAddressParagraphs.push(
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({ text: "Home Address:", size: 22 }),
              new TextRun({ text: "\t\t" }),
              new TextRun({ text: "________________________________", bold: true }),
            ],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({ text: "", size: 22 }),
              new TextRun({ text: "\t\t\t\t\t" }),
              new TextRun({ text: "________________________________", bold: true }),
            ],
          }),
        );
      } else {
        // Value provided: wrap into 27-char lines and DO NOT draw extra underlines
        const chunkSize = 27;
        const chunks: string[] = [];
        for (let i = 0; i < trimmed.length; i += chunkSize) {
          chunks.push(trimmed.substring(i, Math.min(trimmed.length, i + chunkSize)));
        }
        for (let i = 0; i < chunks.length; i++) {
          const children: any[] = [];
          if (i === 0) {
            children.push(new TextRun({ text: "Home Address:", size: 22 }));
            children.push(new TextRun({ text: "\t\t" }));
          } else {
            children.push(new TextRun({ text: "", size: 22 }));
            children.push(new TextRun({ text: "\t\t\t\t\t" }));
          }
          children.push(new TextRun({ text: chunks[i], bold: true }));
          homeAddressParagraphs.push(new Paragraph({
            spacing: { after: i === chunks.length - 1 ? 200 : 100 },
            children,
          }));
        }
      }
    }

    return new Table({
      width: {
        size: 100,
        type: WidthType.PERCENTAGE,
      },
      margins: { left: 360 }, // Indent to align with "A. " from numbering
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      },
      rows: [
        // Name row
        new TableRow({
          children: [
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Name:", size: 22 }),
                    new TextRun({ text: "\t\t\t\t" }),
                    new TextRun({
                    text: formValue.name || "________________________________",
                    bold: true,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 30, type: WidthType.PERCENTAGE },
              rowSpan: 7,
              children: photoParagraphs,
              borders: photoParagraphs.length === 1 ? {
                top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              } : {
                top: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                left: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
                right: { style: BorderStyle.SINGLE, size: 4, color: "000000" },
              },
            }),
          ],
        }),

        // Rank row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Rank:", size: 22 }),
                    new TextRun({ text: "\t\t\t\t" }),
                    new TextRun({
                      text: formValue.rank || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Position row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Position:", size: 22 }),
                    new TextRun({ text: "\t\t\t" }),
                    new TextRun({
                      text: formValue.position || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Program/Office row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Program/Office:", size: 22 }),
                    new TextRun({ text: "\t" }),
                    new TextRun({
                      text: formValue.program_office || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Place of Birth row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Place of Birth:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.place_of_birth || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Date of Birth row
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Date of Birth:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: this.formatDateForWord(formValue.date_of_birth) || "________________________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

         // Home Address row (single cell with multiple lines)
        new TableRow({
          children: [
            new TableCell({
              children: homeAddressParagraphs,
            }),
          ],
        }),
        

        // Telephone row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Telephone #:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.telephone || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Cellphone row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Cellphone #:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.phone_number || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Email Address row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Email Address:", size: 22 }),
                    new TextRun({ text: "\t\t" }),
                    new TextRun({
                      text: formValue.email || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),

        // Civil Status row
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 4,
              children: [
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({ text: "Civil Status:", size: 22 }),
                    new TextRun({ text: "\t\t\t" }),
                    new TextRun({
                      text: formValue.civil_status || "_____________________",
                      bold: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  // Create degree section with Roman numerals and blank lines
  private createDegreeSection(title: string, degree: any) {
    const hyperlink = degree.hyperlink;
    return [
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: title, 
            font: 'Calibri',
            size: 22, // 11pt
            bold: false,
          }),
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.5) },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: 'i. Degree: ',
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t\t\t" }),
          ...(hyperlink && degree.degree ?
            [new ExternalHyperlink({
              children: [new TextRun({
                text: degree.degree,
                font: 'Calibri',
                size: 22, // 11pt
                bold: true,
                color: '0000FF', // Blue color
              })],
              link: hyperlink,
            })] :
            [new TextRun({
              text: degree.degree || '_____________________________',
              font: 'Calibri',
              size: 22, // 11pt
              bold: true,
            })]
          )
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'ii. Major/minor: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ 
            text: degree.majorMinor || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'iii. School Attended: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.school || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'iv. Year Graduated: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.yearGraduated || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'v. Awards Received: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.awards || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: 'vi. Special Order no: ', 
            bold: false,
            font: 'Calibri',
            size: 22, // 11pt
          }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ 
            text: degree.specialOrder || '_____________________________',
            font: 'Calibri',
            size: 22, // 11pt
            bold: true,
          })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    ];
  }

  // Create short post graduate section (degree, major/minor, school, year only)
  private createPostGraduateSection(title: string, degree: any) {
    const hyperlink = degree.hyperlink;
    return [
      new Paragraph({ 
        children: [
          new TextRun({ 
            text: title, 
            font: 'Calibri',
            size: 22, // 11pt
            bold: false,
          }),
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.5) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'i. Degree :', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t\t" }),
          ...(hyperlink && degree.degree ?
            [new ExternalHyperlink({
              children: [new TextRun({
                text: degree.degree,
                font: 'Calibri',
                size: 22,
                bold: true,
                color: '0000FF', // Blue color
              })],
              link: hyperlink,
            })] :
            [new TextRun({
              text: degree.degree || '_____________________________',
              font: 'Calibri',
              size: 22,
              bold: true,
            })]
          )
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'ii. Major/minor:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ text: degree.majorMinor || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'iii. School Attended:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: degree.school || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({ 
        children: [
          new TextRun({ text: 'iv. Year Graduated:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: degree.yearGraduated || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360 },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    ];
  }

  // Create table with proper headers and support hyperlinks in cell content
  private createTableFromArray(headers: string[], rows: (string | ExternalHyperlink)[][], indent?: number) {
    const headerRow = new TableRow({
      children: headers.map(h => new TableCell({
        width: { size: 100 / headers.length, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ 
          children: [new TextRun({ 
            text: h, 
            bold: true,
            font: 'Calibri',
            size: 22, // 11pt
          })],
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
        })],
        margins: { top: 100, bottom: 100, left: 100, right: 100 },
      })),
    });

    // Create 3 empty rows for data entry (matching the template)
    const emptyRows = Array(3).fill(null).map(() =>
      new TableRow({
        children: headers.map(() => new TableCell({ 
          children: [new Paragraph({
            children: [new TextRun({
              text: '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        })),
      })
    );

    // If we have actual data, replace empty rows
    const bodyRows = rows.length > 0 
      ? rows.map(r =>
          new TableRow({
            children: r.map(cell =>
              new TableCell({
                children: [new Paragraph({
                  children: [
                    typeof cell === 'string'
                      ? new TextRun({ text: cell || '', font: 'Calibri', size: 22 })
                      : (cell as ExternalHyperlink),
                  ],
                  spacing: { before: 0, after: 0 },
                })],
                margins: { top: 100, bottom: 100, left: 100, right: 100 },
              })
            ),
          })
        )
      : emptyRows;

    return new Table({
      width: { size: 93, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
      indent: {
        size: indent ? convertInchesToTwip(indent) : 0,
        type: WidthType.DXA
      },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
      },
    });
  }

  // Create subjects taught table with complex header
  private createSubjectsTable(formValue?: any) {

    const headerRow = new TableRow({
      children: [
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'General Education Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Professional Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Professional Subjects', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          width: { size: 12.5, type: WidthType.PERCENTAGE },
          children: [new Paragraph({ 
            children: [new TextRun({ 
              text: 'Unit(s)', 
              bold: true,
              font: 'Calibri',
              size: 22, // 11pt
            })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
      ],
    });

    // Get subjects taught data
    const subjectsData = formValue?.subjects_taught || [];

    const dataRow = new TableRow({
      children: [
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.general_education_subjects || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.general_units || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.professional_subjects_1 || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.professional_units_1 || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.professional_subjects_2 || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.professional_units_2 || '',
              font: 'Calibri',
              size: 22, // 11pt
            })],
            spacing: { before: 0, after: 0 },
          })],
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
        }),
      ],
    });

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, dataRow],
      margins: { top: 200, bottom: 400 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
      },
    });
  }

  private formatDegreeTypeTitle(degreeType: string): string {
    const degreeTypeMap: { [key: string]: string } = {
      'undergraduate_degree': 'Undergraduate Degree',
      'graduate_degree': 'Graduate Degree',
      'post_graduate_degree': 'Post Graduate Degree'
    };

    return `Add Hyperlink for ${degreeTypeMap[degreeType] || degreeType.replace('_', ' ').toLowerCase()}`;
  }

  private formatMonthYear(date: Date): string {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    const month = months[date.getMonth()];
    const year = date.getFullYear();

    return `${month} ${year}`;
  }

  private getDisplayName(name: string): string {
    if (!name) return 'Unknown';

    // Remove only invalid filename characters, keep spaces and normal punctuation
    const sanitized = name
      .trim()
      .replace(/[<>:"/\\|?*]/g, '') // Remove invalid filename characters
      .replace(/\s+/g, ' '); // Normalize multiple spaces to single spaces

    return sanitized || 'Unknown';
  }

  private async buildVersionTokenMap(seminars: any[]): Promise<Record<string,string>> {
    const map: Record<string, string> = {};
    const versionIds = (seminars || [])
      .map(s => s?.linkedVersionId ?? s?.linked_version_id)
      .map(v => Array.isArray(v) ? (v[0] || '') : (v || ''))
      .filter(v => !!v);
    const unique = Array.from(new Set(versionIds));
    if (unique.length === 0) return map;

    try {
      const tasks = unique.map(id => this.commonService.getDocumentToken(id).pipe(catchError(() => of({ result: '' } as any))));
      const results = await firstValueFrom(forkJoin(tasks));
      unique.forEach((id, idx) => {
        const token = (results[idx] && (results[idx] as any)['result']) || '';
        if (token) map[id] = token;
      });
    } catch {
      // ignore
    }
    return map;
  }
}