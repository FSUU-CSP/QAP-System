import { Component, OnInit } from '@angular/core';
import { ElementRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { User } from '@core/domain-classes/user';
import { UserProfile } from '@core/domain-classes/user-profile';
import { CommonError } from '@core/error-handler/common-error';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { UserService } from '../user.service';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { HttpClient } from '@angular/common/http';
import { CommonService } from '@core/services/common.service';
import { environment } from '@environments/environment';
import { forkJoin, of, firstValueFrom } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';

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

@Component({
  selector: 'app-view-profile',
  templateUrl: './view-profile.component.html',
  styleUrls: ['./view-profile.component.scss'],
})
export class ViewProfileComponent extends BaseComponent implements OnInit {
  user: User;
  userProfile: UserProfile;
  isLoading = false;
  isGeneratingProfile = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService,
    private toastrService: ToastrService,
    private translationService: TranslationService,
    private commonDialogService: CommonDialogService,
    private http: HttpClient,
    private commonService: CommonService,
    private overlay: OverlayPanel
  ) {
    super();
  }

  // Hover preview helpers (reuse seminars behavior)
  private hoverOverlayRef: any = null;
  onVersionMouseEnter(version: any, event: MouseEvent) {
    if (!version?.id) { return; }
    this.lastMouseEvent = event;
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      const x = Math.max(10, Math.min(window.innerWidth - 360, (this.lastMouseEvent?.clientX || event.clientX) + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, (this.lastMouseEvent?.clientY || event.clientY) + 16));

      // If already open for the same version, just reposition
      if (this.hoverOverlayRef && this.hoveredVersionId === version.id) {
        try {
          const el = this.hoverOverlayRef.getPanelEl();
          if (el) {
            el.style.left = x + 'px';
            el.style.top = y + 'px';
          }
        } catch {}
        return;
      }

      // Close any existing hover overlay first
      if (this.hoverOverlayRef) {
        try { this.hoverOverlayRef.close(); } catch {}
        this.hoverOverlayRef = null;
      }

      this.hoverOverlayRef = this.overlay.open(BasePreviewComponent, {
        origin: 'global',
        position: { left: x + 'px', top: y + 'px' },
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
          name: version.originalName || 'Preview',
          extension: 'pdf',
          showFirstPageOnly: true
        }
      });
      this.hoveredVersionId = version.id;

      // Keep hover stable when cursor moves into the overlay (same as seminars)
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch { /* ignore */ }
    }, 200);
  }

  // Scroll helpers
  scrollToTop(): void {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { window.scrollTo(0, 0); }
  }
  scrollToBottom(): void {
    try {
      const h = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
      window.scrollTo({ top: h, behavior: 'smooth' });
    } catch { window.scrollTo(0, document.body.scrollHeight || 0); }
  }
  onVersionMouseMove(_: any, event: MouseEvent) {
    this.lastMouseEvent = event;
    if (!this.hoverOverlayRef) { return; }
    const x = Math.max(10, Math.min(window.innerWidth - 360, event.clientX + 16));
    const y = Math.max(10, Math.min(window.innerHeight - 260, event.clientY + 16));
    try {
      const el = this.hoverOverlayRef.getPanelEl();
      el.style.left = x + 'px';
      el.style.top = y + 'px';
    } catch {}
  }

  ngOnInit(): void {
    // Detect hover capability (avoid emulated hover on touch devices)
    try { this.isHoverEnabled = this.detectHoverCapability(); } catch { this.isHoverEnabled = false; }
    this.route.params.subscribe(params => {
      const userId = params['id'];
      if (userId) {
        this.loadUserProfile(userId);
      }
    });
  }

  loadUserProfile(userId: string): void {
    this.isLoading = true;
    console.log('Loading user profile for ID:', userId);

    // First get the user basic info
    this.sub$.sink = this.userService.getUser(userId).subscribe(
      (userData: User | CommonError) => {
        if (userData instanceof Object && 'id' in userData) {
          this.user = userData as User;
          console.log('User data loaded:', this.user);

          // Then get the profile data
          this.http.get<any>(`user/${userId}/profile`).subscribe({
            next: (res) => {
              console.log('Profile response received:', res);
              this.isLoading = false;

              // Handle both response formats: user_profile (expected) and userProfile (actual)
              let profileData = null;
              if (res.user_profile) {
                profileData = res.user_profile;
                console.log('Using user_profile format');
              } else if (res.userProfile) {
                profileData = res.userProfile;
                console.log('Using userProfile format');
              } else if (res) {
                // If the response is directly the profile data
                profileData = res;
                console.log('Using direct profile data format');
              }

              if (profileData) {
                console.log('User profile data:', profileData);

                // Map camelCase fields from backend to snake_case expected by interface
                const mappedProfileData = {
                  id: profileData.id,
                  user_id: profileData.userId,
                  name: profileData.name,
                  email: profileData.email,
                  phone_number: profileData.phoneNumber || profileData.phone_number,
                  rank: profileData.rank,
                  position: profileData.position,
                  program_office: profileData.programOffice || profileData.program_office,
                  place_of_birth: profileData.placeOfBirth || profileData.place_of_birth,
                  date_of_birth: profileData.dateOfBirth || profileData.date_of_birth,
                  home_address: profileData.homeAddress || profileData.home_address,
                  telephone: profileData.telephone,
                  civil_status: profileData.civilStatus || profileData.civil_status,
                  profile_picture: profileData.profilePicture || profileData.profile_picture,
                  // Academic degrees
                  undergraduate_degree: profileData.undergraduateDegree || profileData.undergraduate_degree,
                  undergraduate_major_minor: profileData.undergraduateMajorMinor || profileData.undergraduate_major_minor,
                  undergraduate_school: profileData.undergraduateSchool || profileData.undergraduate_school,
                  undergraduate_year_graduated: profileData.undergraduateYearGraduated || profileData.undergraduate_year_graduated,
                  undergraduate_awards: profileData.undergraduateAwards || profileData.undergraduate_awards,
                  undergraduate_special_order: profileData.undergraduateSpecialOrder || profileData.undergraduate_special_order,
                  graduate_degree: profileData.graduateDegree || profileData.graduate_degree,
                  graduate_major_minor: profileData.graduateMajorMinor || profileData.graduate_major_minor,
                  graduate_school: profileData.graduateSchool || profileData.graduate_school,
                  graduate_year_graduated: profileData.graduateYearGraduated || profileData.graduate_year_graduated,
                  graduate_awards: profileData.graduateAwards || profileData.graduate_awards,
                  graduate_special_order: profileData.graduateSpecialOrder || profileData.graduate_special_order,
                  post_graduate_degree: profileData.postGraduateDegree || profileData.post_graduate_degree,
                  post_graduate_major_minor: profileData.postGraduateMajorMinor || profileData.post_graduate_major_minor,
                  post_graduate_school: profileData.postGraduateSchool || profileData.post_graduate_school,
                  post_graduate_year_graduated: profileData.postGraduateYearGraduated || profileData.post_graduate_year_graduated,
                  post_graduate_awards: profileData.postGraduateAwards || profileData.post_graduate_awards,
                  post_graduate_special_order: profileData.postGraduateSpecialOrder || profileData.post_graduate_special_order,
                  additional_notes: profileData.additionalNotes || profileData.additional_notes,
                  // Arrays
                  qualifications: profileData.qualifications || [],
                  teaching_fsuu: profileData.teachingFsuu || profileData.teaching_fsuu || [],
                  teaching_outside: profileData.teachingOutside || profileData.teaching_outside || [],
                  professional_experience: profileData.professionalExperience || profileData.professional_experience || [],
                  examinations_passed: profileData.examinationsPassed || profileData.examinations_passed || [],
                  productive_scholarships: profileData.productiveScholarships || profileData.productive_scholarships || [],
                  seminars_training: profileData.seminarsTraining || profileData.seminars_training || [],
                  honors_awards: profileData.honorsAwards || profileData.honors_awards || [],
                  professional_organizations: profileData.professionalOrganizations || profileData.professional_organizations || [],
                  scholarship_activities: profileData.scholarshipActivities || profileData.scholarship_activities || [],
                  paper_presentations: profileData.paperPresentations || profileData.paper_presentations || [],
                  publications: profileData.publications || [],
                  community_on_campus: profileData.communityOnCampus || profileData.community_on_campus || [],
                  community_off_campus: profileData.communityOffCampus || profileData.community_off_campus || [],
                  subjects_taught: profileData.subjectsTaught || profileData.subjects_taught || [],
                  short_courses: profileData.shortCourses || profileData.short_courses || [],
                  // Semester and School Year
                  semester: profileData.semester,
                  school_year: profileData.schoolYear || profileData.school_year,
                  // Hyperlinks
                  undergraduate_degree_hyperlink: profileData.undergraduateDegreeHyperlink || profileData.undergraduate_degree_hyperlink,
                  graduate_degree_hyperlink: profileData.graduateDegreeHyperlink || profileData.graduate_degree_hyperlink,
                  post_graduate_degree_hyperlink: profileData.postGraduateDegreeHyperlink || profileData.post_graduate_degree_hyperlink,
                  // Linked version ids for degree preview links
                  undergraduate_linkedVersionId: profileData.undergraduate_linkedVersionId || profileData.undergraduateLinkedVersionId || profileData.undergraduate_linked_version_id,
                  graduate_linkedVersionId: profileData.graduate_linkedVersionId || profileData.graduateLinkedVersionId || profileData.graduate_linked_version_id,
                  post_graduate_linkedVersionId: profileData.post_graduate_linkedVersionId || profileData.postGraduateLinkedVersionId || profileData.post_graduate_linked_version_id,
                  created_at: profileData.createdAt || profileData.created_at,
                  updated_at: profileData.updatedAt || profileData.updated_at,
                };

                console.log('Mapped profile data:', mappedProfileData);
                this.userProfile = mappedProfileData as UserProfile;

                // Normalize legacy rows so hover and click preview work after reload
                if (Array.isArray((this.userProfile as any).seminars_training)) {
                  (this.userProfile as any).seminars_training = (this.userProfile as any).seminars_training.map((row: any) => {
                    const raw = row?.linkedVersionId ?? row?.linked_version_id ?? '';
                    const normalized = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
                    return { ...row, linkedVersionId: normalized };
                  });
                }
              } else {
                console.warn('No profile data found in response');
                this.userProfile = {} as UserProfile;
              }
            },
            error: (error) => {
              console.error('Error loading profile:', error);
        this.isLoading = false;
              this.toastrService.error('Error loading user profile');
            }
          });
        } else {
          this.isLoading = false;
          this.toastrService.error('User not found');
          this.router.navigate(['/users']);
        }
      },
      (err: CommonError) => {
        this.isLoading = false;
        if (err.messages && err.messages.length > 0) {
          err.messages.forEach((msg) => {
            this.toastrService.error(msg);
          });
        } else {
          this.toastrService.error('Error loading user data');
        }
        this.router.navigate(['/users']);
      }
    );
  }

  async exportToWord() {
    try {
    if (!this.user || !this.userProfile) {
        this.toastrService.error('No user profile data to export.');
      return;
    }

    const name = `${this.user.firstName || ''} ${this.user.lastName || ''}`.trim();
      const title = 'Export Profile';
      const message = `Are you sure you want to export ${name ? name + "'s" : 'this'} profile?`;
      this.commonDialogService.confirmDialog(title, message, 'Export', 'Cancel').subscribe(async result => {
      if (result === true) {
        this.isGeneratingProfile = true;

          try {
            // Create header with logo
            const header = await this.createHeaderWithLogo();

            // Create document sections using userProfile data
            const personalDataTable = await this.createPersonalDataTable(this.userProfile);
            // Prepare dynamic hyperlinks for TOR degrees (from linkedVersionId)
            const profileWithLinks: any = { ...(this.userProfile as any) };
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
              const underUrl = await buildTokenUrl((this.userProfile as any)?.undergraduate_linkedVersionId);
              if (underUrl) profileWithLinks.undergraduate_degree_hyperlink = underUrl;
            } catch {}
            try {
              const gradUrl = await buildTokenUrl((this.userProfile as any)?.graduate_linkedVersionId);
              if (gradUrl) profileWithLinks.graduate_degree_hyperlink = gradUrl;
            } catch {}
            try {
              const postUrl = await buildTokenUrl((this.userProfile as any)?.post_graduate_linkedVersionId);
              if (postUrl) profileWithLinks.post_graduate_degree_hyperlink = postUrl;
            } catch {}

            const academicDegreesSection = this.createAcademicDegreesSection(profileWithLinks);
            // Build token maps for all sections that support linkedVersionId
            const trainingTokenMap = await this.buildVersionTokenMap([...(this.userProfile?.teaching_fsuu || []), ...(this.userProfile?.teaching_outside || []), ...(this.userProfile?.professional_experience || [])]);
            const examinationsTokenMap = await this.buildVersionTokenMap(this.userProfile?.examinations_passed || []);
            const seminarsTokenMap = await this.buildVersionTokenMap(this.userProfile?.seminars_training || []);
            const productiveTokenMap = await this.buildVersionTokenMap(this.userProfile?.productive_scholarships || []);
            const shortCoursesTokenMap = await this.buildVersionTokenMap(this.userProfile?.short_courses || []);
            const honorsTokenMap = await this.buildVersionTokenMap(this.userProfile?.honors_awards || []);
            const organizationsTokenMap = await this.buildVersionTokenMap(this.userProfile?.professional_organizations || []);
            const creativeTokenMap = await this.buildVersionTokenMap((this.userProfile as any)?.scholarship_activities || []);
            const presentationsTokenMap = await this.buildVersionTokenMap(this.userProfile?.paper_presentations || []);
            const publicationsTokenMap = await this.buildVersionTokenMap(this.userProfile?.publications || []);
            const communityTokenMap = await this.buildVersionTokenMap([...(this.userProfile?.community_on_campus || []), ...(this.userProfile?.community_off_campus || [])]);

            const trainingSection = this.createTrainingSection(this.userProfile, trainingTokenMap);
            const examinationsSection = this.createExaminationsSection(this.userProfile, examinationsTokenMap);
            const scholarshipsSection = this.createScholarshipsSection(this.userProfile, seminarsTokenMap, productiveTokenMap);
            const shortCoursesSection = this.createShortCoursesSection(this.userProfile, shortCoursesTokenMap);
            const honorsSection = this.createHonorsSection(this.userProfile, honorsTokenMap);
            const organizationsSection = this.createOrganizationsSection(this.userProfile, organizationsTokenMap);
            const activitiesSection = this.createActivitiesSection(this.userProfile, creativeTokenMap);
            const presentationsSection = this.createPresentationsSection(this.userProfile, presentationsTokenMap);
            const publicationsSection = this.createPublicationsSection(this.userProfile, publicationsTokenMap);
            const communitySection = this.createCommunitySection(this.userProfile, communityTokenMap);
            const subjectsSection = this.createSubjectsSection(this.userProfile);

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
                    // Personal Data Section
                    new Paragraph({
                      numbering: { reference: 'alphaTop', level: 0 },
                      style: 'Normal',
                      children: [
                        new TextRun({ text: 'PERSONAL DATA', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                      ],
                      spacing: { before: 400, after: 400 },
                    }),
                    personalDataTable,

                    // Academic Degrees Section
                    new Paragraph({
                      text: '',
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
                    ...academicDegreesSection,

                    // Educational and Professional Training Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      numbering: { reference: 'alphaTop', level: 0 },
                      style: 'Normal',
                      children: [
                        new TextRun({ text: 'EDUCATIONAL AND PROFESSIONAL TRAINING', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                      ],
                      spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
                    }),
                    ...trainingSection,

                    // Examinations Passed Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      numbering: { reference: 'alphaTop', level: 0 },
                      style: 'Normal',
                      children: [
                        new TextRun({ text: 'EXAMINATION/S PASSED', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                      ],
                      spacing: { before: 0, after: 0 },
                    }),
                    ...examinationsSection,

                    // Productive Scholarships Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      numbering: { reference: 'alphaTop', level: 0 },
                      style: 'Normal',
                      children: [
                        new TextRun({ text: 'PRODUCTIVE SCHOLARSHIPS', bold: true, font: 'Calibri', size: 22, color: '000000' }),
                      ],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...scholarshipsSection,

                    // Short Courses Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tSHORT COURSES (2019 - 2023)', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...shortCoursesSection,

                    // Honors and Awards Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tHONORS AND AWARDS', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...honorsSection,

                    // Professional Organizations Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tMEMBERSHIP IN PROFESSIONAL ORGANIZATIONS', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...organizationsSection,

                    // Scholarship Activities Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tSCHOLARSHIP ACTIVITIES AND CREATIVE EFFORTS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...activitiesSection,

                    // Paper Presentations Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tPAPER PRESENTATIONS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...presentationsSection,

                    // Publications Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\t\tLIST OF PUBLICATIONS (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...publicationsSection,

                    // Community Involvement Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [new TextRun({ text: '\tF. INVOLVEMENT IN COMMUNITY, BUSINESS AND INDUSTRY (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
                      spacing: { before: 0, after: 0 },
                    }),

                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 200 },
                    }),

                    ...communitySection,

                    // Subjects Taught Section
                    new Paragraph({
                      text: '',
                      spacing: { before: 0, after: 0 },
                    }),
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: 'SUBJECTS/ UNITS TAUGHT: Semester ',
                          font: 'Calibri',
                          size: 22,
                          bold: true
                        }),
                        new TextRun({
                          text: this.userProfile?.semester ? `_____${this.userProfile.semester}_____` : '_____________',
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
                          text: this.userProfile?.school_year ? `_____${this.userProfile.school_year}_____` : '_____________',
                          font: 'Calibri',
                          size: 22,
                          italics: true
                        })
                      ],
                      spacing: { after: 200 },
                      alignment: AlignmentType.LEFT,
                    }),
                    ...subjectsSection,
                  ],
                },
              ],
            });

            const blob = await Packer.toBlob(doc);
            const displayName = this.getDisplayName(this.userProfile.name || `${this.user.firstName} ${this.user.lastName}`);
            const currentDate = new Date();
            const monthYear = this.formatMonthYear(currentDate);
            this.downloadBlob(blob, `Profile_${displayName}_${monthYear}.docx`);
            this.toastrService.success('FSUU Personnel Profile exported successfully');
          } catch (error) {
            console.error('Word export error:', error);
            this.toastrService.error('Error exporting Word document');
          } finally {
          this.isGeneratingProfile = false;
          }
        }
      });
    } catch (error) {
      this.isGeneratingProfile = false;
      this.toastrService.error('Error preparing export');
    }
  }

  generateProfile(): void {
    this.exportToWord();
  }

  goBack(): void {
    this.router.navigate(['/users']);
  }

  hasProductiveScholarshipsData(): boolean {
    if (!this.userProfile.productive_scholarships || this.userProfile.productive_scholarships.length === 0) {
      return false;
    }

    return this.userProfile.productive_scholarships.some(scholarship =>
      scholarship.title ||
      scholarship.activityEvent || scholarship.activity_event ||
      scholarship.sponsor ||
      scholarship.venueDate || scholarship.venue_date
    );
  }

  // Helper method to check if array has any non-empty data
  hasArrayData(array: any[] | null | undefined): boolean {
    if (!array || !Array.isArray(array) || array.length === 0) {
      return false;
    }

    return array.some(item => {
      if (!item || typeof item !== 'object') return false;

      return Object.values(item).some(value =>
        value !== null &&
        value !== undefined &&
        value !== '' &&
        value !== 0 &&
        value !== false
      );
    });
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

  // Create personal data form using clean table structure with tabs and underlines
  private async createPersonalDataTable(profileData: any): Promise<Table> {
    // Attempt to resolve a 2x2in (192x192px) profile picture
    const photoParagraphs: Paragraph[] = [];
    try {
      let blob: Blob | null = null;
      if (profileData.profile_picture) {
        const response = await fetch(profileData.profile_picture, { cache: 'no-cache' });
        if (response.ok) {
          blob = await response.blob();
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
    // If value is empty, draw two underline placeholders; otherwise, no underline
    const homeAddressParagraphs: Paragraph[] = [];
    {
      const rawAddress: string = ((profileData.home_address || '') + '').toString().trim();
      if (rawAddress.length === 0) {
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
        const chunkSize = 27;
        const chunks: string[] = [];
        for (let i = 0; i < rawAddress.length; i += chunkSize) {
          chunks.push(rawAddress.substring(i, Math.min(rawAddress.length, i + chunkSize)));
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
                    text: profileData.name || "________________________________",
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
                      text: profileData.rank || "________________________________",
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
                      text: profileData.position || "________________________________",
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
                      text: profileData.program_office || "________________________________",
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
                      text: profileData.place_of_birth || "________________________________",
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
                      text: this.formatDateForWord(profileData.date_of_birth) || "________________________________",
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
                      text: profileData.telephone || "_____________________",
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
                      text: profileData.phone_number || "_____________________",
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
                      text: profileData.email || "_____________________",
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
                      text: profileData.civil_status || "_____________________",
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

  // Create academic degrees section
  private createAcademicDegreesSection(profileData: any) {
    const sections = [];

    // Undergraduate section
    sections.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'a. Undergraduate',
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
          profileData.undergraduate_degree_hyperlink
            ? new ExternalHyperlink({
                children: [
                  new TextRun({
                    text: profileData.undergraduate_degree || '_____________________________',
                    font: 'Calibri',
                    size: 22, // 11pt
                    bold: true,
                    color: '0563C1',
                    underline: {},
                  }),
                ],
                link: profileData.undergraduate_degree_hyperlink,
              })
            : new TextRun({
                text: profileData.undergraduate_degree || '_____________________________',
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
          new TextRun({ text: 'ii. Major/minor: ', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ text: profileData.undergraduate_major_minor || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iii. School Attended: ', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.undergraduate_school || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iv. Year Graduated: ', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.undergraduate_year_graduated || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    );

    // Add spacing after undergraduate section
    sections.push(
      new Paragraph({
        text: '',
        spacing: { before: 200, after: 0 },
      }),
    );

    // Graduate section
    sections.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'b. Graduate Studies',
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
          profileData.graduate_degree_hyperlink
            ? new ExternalHyperlink({
                children: [
                  new TextRun({
                    text: profileData.graduate_degree || '_____________________________',
                    font: 'Calibri',
                    size: 22,
                    bold: true,
                    color: '0563C1',
                    underline: {},
                  }),
                ],
                link: profileData.graduate_degree_hyperlink,
              })
            : new TextRun({
                text: profileData.graduate_degree || '_____________________________',
                font: 'Calibri',
                size: 22,
                bold: true,
              })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'ii. Major/minor:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ text: profileData.graduate_major_minor || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iii. School Attended:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.graduate_school || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iv. Year Graduated:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.graduate_year_graduated || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360 },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    );

    // Add spacing after graduate section
    sections.push(
      new Paragraph({
        text: '',
        spacing: { before: 200, after: 0 },
      }),
    );

    // Post Graduate section
    sections.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'c. Post Graduate Studies',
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
          new TextRun({ text: 'i. Degree:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t\t" }),
          profileData.post_graduate_degree_hyperlink
            ? new ExternalHyperlink({
                children: [
                  new TextRun({
                    text: profileData.post_graduate_degree || '_____________________________',
                    font: 'Calibri',
                    size: 22,
                    bold: true,
                    color: '0563C1',
                    underline: {},
                  }),
                ],
                link: profileData.post_graduate_degree_hyperlink,
              })
            : new TextRun({
                text: profileData.post_graduate_degree || '_____________________________',
                font: 'Calibri',
                size: 22,
                bold: true,
              })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'ii. Major/minor:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t\t" }),
          new TextRun({ text: profileData.post_graduate_major_minor || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iii. School Attended:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.post_graduate_school || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'iv. Year Graduated:', bold: false, font: 'Calibri', size: 22 }),
          new TextRun({ text: "\t\t" }),
          new TextRun({ text: profileData.post_graduate_year_graduated || '_____________________________', font: 'Calibri', size: 22, bold: true })
        ],
        spacing: { before: 0, after: 0, line: 360, lineRule: 'auto' },
        alignment: AlignmentType.JUSTIFIED,
        indent: { start: convertInchesToTwip(0.9) },
      }),
    );

    return sections;
  }

  // Create training section (teaching experience)
  private createTrainingSection(profileData: any, tokenMap?: Record<string,string>) {
    const sections = [];

    // Teaching FSUU
    if (this.hasArrayData(profileData.teaching_fsuu)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\t1. TEACHING EXPERIENCE (FSUU)', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
          profileData.teaching_fsuu.map((t: any) => {
            const raw = t?.linkedVersionId ?? t?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: t.rankPosition || t.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, t.institution || '', t.dates || '', t.years || ''];
            }
            return [t.rankPosition || t.rank_position || '', t.institution || '', t.dates || '', t.years || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    // Teaching Outside FSUU
    if (this.hasArrayData(profileData.teaching_outside)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\t2. TEACHING EXPERIENCE (OUTSIDE FSUU)', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
          profileData.teaching_outside.map((t: any) => {
            const raw = t?.linkedVersionId ?? t?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: t.rankPosition || t.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, t.institution || '', t.dates || '', t.years || ''];
            }
            return [t.rankPosition || t.rank_position || '', t.institution || '', t.dates || '', t.years || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    // Professional Experience
    if (this.hasArrayData(profileData.professional_experience)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\t3. PROFESSIONAL EXPERIENCE (OTHER THAN TEACHING)', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Rank/Position', 'Institution', 'Date/s', 'No. of Years'],
          profileData.professional_experience.map((exp: any) => {
            const raw = exp?.linkedVersionId ?? exp?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: exp.rankPosition || exp.rank_position || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, exp.institution || '', exp.dates || '', exp.years || ''];
            }
            return [exp.rankPosition || exp.rank_position || '', exp.institution || '', exp.dates || '', exp.years || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    return sections;
  }

  // Create examinations section
  private createExaminationsSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.examinations_passed)) {
      return [];
    }

    return [
      new Paragraph({
        text: '',
        spacing: { before: 0, after: 200 },
      }),
      this.createTableFromArray(
        ['Title', 'Rating', 'Year/Date', 'License No.', 'Validity'],
        profileData.examinations_passed.map((exam: any) => {
          const raw = exam?.linkedVersionId ?? exam?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: exam.title || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, exam.rating || '', exam.yearDate || exam.year_date || '', exam.licenseNo || exam.license_no || '', exam.validity || ''];
          }
          return [exam.title || '', exam.rating || '', exam.yearDate || exam.year_date || '', exam.licenseNo || exam.license_no || '', exam.validity || ''];
        }),
        0.5
      ),
    ];
  }

  // Create scholarships section (includes both productive scholarships and seminars)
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
      // ignore failures; links will fallback to placeholder
    }
    return map;
  }

  private createScholarshipsSection(profileData: any, seminarsTokenMap?: Record<string,string>, productiveTokenMap?: Record<string,string>) {
    const sections = [];

    // Productive Scholarships
    if (this.hasArrayData(profileData.productive_scholarships)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\tPRODUCTIVE SCHOLARSHIPS', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
          profileData.productive_scholarships.map((scholarship: any) => {
            const raw = scholarship?.linkedVersionId ?? scholarship?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (productiveTokenMap && productiveTokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: scholarship.title || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, scholarship.activityEvent || scholarship.activity_event || '', scholarship.sponsor || '', scholarship.venueDate || scholarship.venue_date || ''];
            }
            return [scholarship.title || '', scholarship.activityEvent || scholarship.activity_event || '', scholarship.sponsor || '', scholarship.venueDate || scholarship.venue_date || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    // Seminars and Training
    if (this.hasArrayData(profileData.seminars_training)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\tSEMINARS AND TRAINING ATTENDED (2019 - 2026)', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
          profileData.seminars_training.map((seminar: any) => {
            const raw = seminar?.linkedVersionId ?? seminar?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (seminarsTokenMap && seminarsTokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({
                children: [new TextRun({ text: seminar.title || '', style: undefined, color: '0563C1', underline: {} })],
                link: url,
              });
              return [hyperlink as any, seminar.activityEvent || seminar.activity_event || '', seminar.sponsor || '', seminar.venueDate || seminar.venue_date || ''];
            }
            return [seminar.title || '', seminar.activityEvent || seminar.activity_event || '', seminar.sponsor || '', seminar.venueDate || seminar.venue_date || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    return sections;
  }

  // Create short courses section
  private createShortCoursesSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.short_courses)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Course Title', 'Institution', 'Date Finished', 'Venue/Platform'],
        profileData.short_courses.map((course: any) => {
          const raw = course?.linkedVersionId ?? course?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: course.courseTitle || course.course_title || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, course.institution || '', course.dateFinished || course.date_finished || '', course.venuePlatform || course.venue_platform || ''];
          }
          return [course.courseTitle || course.course_title || '', course.institution || '', course.dateFinished || course.date_finished || '', course.venuePlatform || course.venue_platform || ''];
        }),
        0.5
      ),
    ];
  }

  // Create honors section
  private createHonorsSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.honors_awards)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Title', 'Activity/Event', 'Sponsor', 'Venue and Date'],
        profileData.honors_awards.map((honor: any) => {
          const raw = honor?.linkedVersionId ?? honor?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: honor.title || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, honor.activityEvent || honor.activity_event || '', honor.sponsor || '', honor.venueDate || honor.venue_date || ''];
          }
          return [honor.title || '', honor.activityEvent || honor.activity_event || '', honor.sponsor || '', honor.venueDate || honor.venue_date || ''];
        }),
        0.5
      ),
    ];
  }

  // Create organizations section
  private createOrganizationsSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.professional_organizations)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Organization', 'Designation', 'Inclusive Dates'],
        profileData.professional_organizations.map((org: any) => {
          const raw = org?.linkedVersionId ?? org?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: org.organization || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, org.designation || '', org.inclusiveDates || org.inclusive_dates || ''];
          }
          return [org.organization || '', org.designation || '', org.inclusiveDates || org.inclusive_dates || ''];
        }),
        0.5
      ),
    ];
  }

  // Create activities section
  private createActivitiesSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.scholarship_activities)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Title/Topic/Activity', 'Designation/Role', 'Inclusive Date/s', 'Venue'],
        profileData.scholarship_activities.map((activity: any) => {
          const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ link: url, children: [ new TextRun({ text: activity.titleTopicActivity || activity.title_topic_activity || '', color: '0563C1', underline: {} }) ] });
            return [hyperlink as any, activity.designationRole || activity.designation_role || '', activity.inclusiveDates || activity.inclusive_dates || '', activity.venue || ''];
          }
          return [activity.titleTopicActivity || activity.title_topic_activity || '', activity.designationRole || activity.designation_role || '', activity.inclusiveDates || activity.inclusive_dates || '', activity.venue || ''];
        }),
        0.5
      ),
    ];
  }

  // Create presentations section
  private createPresentationsSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.paper_presentations)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Title of Paper', 'Conference/Organizer', 'Venue and Date'],
        profileData.paper_presentations.map((paper: any) => {
          const raw = paper?.linkedVersionId ?? paper?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: paper.titleOfPaper || paper.title_of_paper || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, paper.conferenceOrganizer || paper.conference_organizer || '', paper.venueDate || paper.venue_date || ''];
          }
          return [paper.titleOfPaper || paper.title_of_paper || '', paper.conferenceOrganizer || paper.conference_organizer || '', paper.venueDate || paper.venue_date || ''];
        }),
        0.5
      ),
    ];
  }

  // Create publications section
  private createPublicationsSection(profileData: any, tokenMap?: Record<string,string>) {
    if (!this.hasArrayData(profileData.publications)) {
      return [];
    }

    return [
      this.createTableFromArray(
        ['Author/s', 'Title', 'Publication', 'Year Published'],
        profileData.publications.map((publication: any) => {
          const raw = publication?.linkedVersionId ?? publication?.linked_version_id ?? '';
          const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
          if (versionId) {
            const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
            const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
            const base = '/';
            const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
            const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
            const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: publication.authors || '', color: '0563C1', underline: {} }) ], link: url });
            return [hyperlink as any, publication.title || '', publication.publication || '', publication.yearPublished || publication.year_published || ''];
          }
          return [publication.authors || '', publication.title || '', publication.publication || '', publication.yearPublished || publication.year_published || ''];
        }),
        0.5
      ),
    ];
  }

  // Create community section
  private createCommunitySection(profileData: any, tokenMap?: Record<string,string>) {
    const sections = [];

    // On Campus
    if (this.hasArrayData(profileData.community_on_campus)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\t1. ON CAMPUS', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Name of Activity', 'Role', 'Inclusive Date/s'],
          profileData.community_on_campus.map((activity: any) => {
            const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: activity.nameOfActivity || activity.name_of_activity || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, activity.role || '', activity.inclusiveDates || activity.inclusive_dates || ''];
            }
            return [activity.nameOfActivity || activity.name_of_activity || '', activity.role || '', activity.inclusiveDates || activity.inclusive_dates || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    // Off Campus
    if (this.hasArrayData(profileData.community_off_campus)) {
      sections.push(
        new Paragraph({
          children: [new TextRun({ text: '\t\t2. OFF CAMPUS', font: 'Calibri', size: 22, bold: true })],
          spacing: { before: 0, after: 0 },
        }),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
        this.createTableFromArray(
          ['Name of Activity', 'Name of Agency/Organization/Institution', 'Nature of Activity', 'Role', 'Inclusive Dates'],
          profileData.community_off_campus.map((activity: any) => {
            const raw = activity?.linkedVersionId ?? activity?.linked_version_id ?? '';
            const versionId = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
            if (versionId) {
              const host = (typeof window !== 'undefined' && window.location && window.location.host) ? window.location.host : '';
              const protocol = (typeof window !== 'undefined' && window.location) ? window.location.protocol : 'http:';
              const base = '/';
              const token = (tokenMap && tokenMap[versionId]) || 'PUBLIC_TOKEN';
              const url = `${protocol}//${host}${base}api/document/${versionId}/officeviewer?isVersion=true&token=${token}`;
              const hyperlink = new ExternalHyperlink({ children: [ new TextRun({ text: activity.nameOfActivity || activity.name_of_activity || '', color: '0563C1', underline: {} }) ], link: url });
              return [hyperlink as any, activity.agencyOrganization || activity.agency_organization || '', activity.natureOfActivity || activity.nature_of_activity || '', activity.role || '', activity.inclusiveDates || activity.inclusive_dates || ''];
            }
            return [activity.nameOfActivity || activity.name_of_activity || '', activity.agencyOrganization || activity.agency_organization || '', activity.natureOfActivity || activity.nature_of_activity || '', activity.role || '', activity.inclusiveDates || activity.inclusive_dates || ''];
          }),
          0.5
        ),
        new Paragraph({
          text: '',
          spacing: { before: 0, after: 200 },
        }),
      );
    }

    return sections;
  }

  // Create subjects section
  private createSubjectsSection(profileData: any) {
    if (!this.hasArrayData(profileData.subjects_taught)) {
      return [];
    }

    return [
      this.createSubjectsTable(profileData),
    ];
  }

  // Create table from array data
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
    const subjectsData = formValue?.subjects_taught || [];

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

    const dataRow = new TableRow({
      children: [
        new TableCell({
          children: [new Paragraph({
            children: [new TextRun({
              text: subjectsData[0]?.generalEducationSubjects || subjectsData[0]?.general_education_subjects || '',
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
              text: subjectsData[0]?.generalUnits || subjectsData[0]?.general_units || '',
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
              text: subjectsData[0]?.professionalSubjects1 || subjectsData[0]?.professional_subjects_1 || '',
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
              text: subjectsData[0]?.professionalUnits1 || subjectsData[0]?.professional_units_1 || '',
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
              text: subjectsData[0]?.professionalSubjects2 || subjectsData[0]?.professional_subjects_2 || '',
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
              text: subjectsData[0]?.professionalUnits2 || subjectsData[0]?.professional_units_2 || '',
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

  // Helper function to format date for Word document (MM/DD/YYYY → Month Day, Year)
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
  openVersionPreview(versionId: string) {
    if (!versionId) { return; }
    // Close hover preview if open
    if (this.hoverOverlayRef) {
      try { this.hoverOverlayRef.close(); } catch {}
      this.hoverOverlayRef = null;
    }
    this.overlay.open(BasePreviewComponent, {
      position: 'center',
      origin: 'global',
      data: {
        id: versionId,
        isVersion: true,
        isFromPreview: true,
        documentId: versionId,
        name: 'Preview',
        extension: 'pdf'
      },
      panelClass: ['file-preview-overlay-container', 'white-background']
    });
  }

  // Hover preview (small first-page box near cursor)
  private hoverTimer: any = null;
  private lastMouseEvent: MouseEvent | null = null;
  private hoveredVersionId: string | null = null;
  private hoverCloseTimer: any = null;
  private overlayEnterHandler = () => this.cancelHoverClose();
  private overlayLeaveHandler = () => this.queueHoverClose();
  // Disable hover previews on touch devices; allow only on true hover-capable pointers
  isHoverEnabled = false;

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

  onTitleMouseEnter(seminar: any, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    const raw = seminar?.linkedVersionId ?? seminar?.linked_version_id;
    const versionId = Array.isArray(raw) ? (raw[0] || '') : raw;
    if (!versionId) { return; }
    this.lastMouseEvent = $event;
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      // If the same version is already open, just reposition
      if (this.hoverOverlayRef && this.hoveredVersionId === versionId) {
        this.onTitleMouseMove(seminar, $event);
        return;
      }

      // Build a tiny preview anchored globally near cursor
      const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));

      // Close any existing hover overlay first
      if (this.hoverOverlayRef) {
        this.hoverOverlayRef.close();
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
          id: versionId,
          isVersion: true,
          isFromPreview: true,
          documentId: versionId,
          name: seminar.title || 'Preview',
          extension: 'pdf',
          showFirstPageOnly: true
        }
      });
      this.hoveredVersionId = versionId;

      // Keep hover stable when cursor moves into the overlay
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch { /* ignore */ }
    }, 300);
  }

  onTitleMouseMove(seminar: any, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    if (!this.hoverOverlayRef) { return; }
    this.lastMouseEvent = $event;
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

  onTitleMouseLeave($event?: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    // Delay close; cancel if user moves into hover overlay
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
      this.hoverOverlayRef.close();
      this.hoverOverlayRef = null;
    }
    this.hoveredVersionId = null;
  }
} 