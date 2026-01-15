import { Direction } from '@angular/cdk/bidi';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import {
  UntypedFormGroup,
  FormArray,
  UntypedFormBuilder,
  Validators,
  FormGroup,
  UntypedFormControl,
} from '@angular/forms';
import { MatCheckboxChange } from '@angular/material/checkbox';
import { Router } from '@angular/router';
import { Category } from '@core/domain-classes/category';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { DocumentMetaData } from '@core/domain-classes/documentMetaData';
import { FileInfo } from '@core/domain-classes/file-info';
import { Role } from '@core/domain-classes/role';
import { User, Department } from '@core/domain-classes/user';
import { SecurityService } from '@core/security/security.service';
import { CategoryService } from '@core/services/category.service';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentService } from 'src/app/document/document.service';
import { UserService } from 'src/app/user/user.service';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-add-document',
  templateUrl: './add-document.component.html',
  styleUrls: ['./add-document.component.css'],
})
export class AddDocumentComponent extends BaseComponent implements OnInit {
  document: DocumentInfo;
  documentForm: UntypedFormGroup;
  extension = '';
  categories: Category[] = [];
  allCategories: Category[] = [];
  documentSource: string;
  progress = 0;
  message = '';
  fileInfo: FileInfo;
  isFileUpload = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fileData: any;
  users: User[];
  departments: Department[] = [];
  roles: Role[];
  minDate: Date;
  isS3Supported = false;
  direction: Direction;
  isSaving = false;
  get documentMetaTagsArray(): FormArray {
    return <FormArray>this.documentForm.get('documentMetaTags');
  }

  constructor(
    private fb: UntypedFormBuilder,
    private cd: ChangeDetectorRef,
    private categoryService: CategoryService,
    private commonService: CommonService,
    private documentService: DocumentService,
    private router: Router,
    private translationService: TranslationService,
    private toastrService: ToastrService,
    private securityService: SecurityService,
    private userService: UserService
  ) {
    super();
    this.minDate = new Date();
  }

  ngOnInit(): void {
    this.createDocumentForm();
    this.getCategories();
    this.documentMetaTagsArray.push(this.buildDocumentMetaTag());
    this.getUsers();
    this.getRoles();
    this.getDepartments();
    this.getCompanyProfile();
    this.getLangDir();
  }

  getLangDir() {
    this.sub$.sink = this.translationService.lanDir$.subscribe(
      (c: Direction) => (this.direction = c)
    );
  }

  getCompanyProfile() {
    this.securityService.companyProfile.subscribe((profile) => {
      if (profile) {
        this.isS3Supported = profile.location == 's3';
      }
    });
  }

  getUsers() {
    this.sub$.sink = this.commonService
      .getUsersForDropdown()
      .subscribe((users: User[]) => {
        try {
          const auth = this.securityService.getUserDetail();
          const deptId = auth?.user?.departmentId || null;
          this.users = deptId ? (users || []).filter(u => (u as any)?.departmentId === deptId) : users;
        } catch {
          this.users = users;
        }
      });
  }

  getRoles() {
    this.sub$.sink = this.commonService
      .getRolesForDropdown()
      .subscribe((roles: Role[]) => (this.roles = roles));
  }

  getDepartments() {
    this.sub$.sink = this.userService
      .getDepartments()
      .subscribe((deps: Department[] | any) => {
        if (Array.isArray(deps)) {
          const active = deps.filter((d: Department) => d.isActive !== false);
          try {
            const auth = this.securityService.getUserDetail();
            const deptId = auth?.user?.departmentId || null;
            this.departments = deptId ? active.filter(d => d.id === deptId) : active;
          } catch {
            this.departments = active;
          }
        }
      });
  }

  getCategories() {
    this.categoryService.getAllCategoriesForDropDown().subscribe((c) => {
      this.categories = c;
      this.setDeafLevel();
    });
  }

  setDeafLevel(parent?: Category, parentId?: string) {
    const children = this.categories.filter((c) => c.parentId == parentId);
    if (children.length > 0) {
      children.map((c, index) => {
        c.deafLevel = parent ? parent.deafLevel + 1 : 0;
        c.index =
          (parent ? parent.index : 0) + index * Math.pow(0.1, c.deafLevel);
        this.allCategories.push(c);
        this.setDeafLevel(c, c.id);
      });
    }
    return parent;
  }

  fileUploadValidation(fileName: string) {
    this.documentForm.patchValue({
      url: fileName,
    });
    this.documentForm.get('url').markAsTouched();
    this.documentForm.updateValueAndValidity();
  }

  createDocumentForm() {
    this.documentForm = this.fb.group({
      name: ['', [Validators.required]],
      description: [''],
      categoryId: ['', [Validators.required]],
      url: ['', [Validators.required]],
      extension: [''],
      documentMetaTags: this.fb.array([]),
      selectedRoles: [],
      selectedUsers: [],
      selectedDepartments: [],
      location: [],
      rolePermissionForm: this.fb.group({
        isTimeBound: new UntypedFormControl(false),
        startDate: [''],
        endDate: [''],
        isAllowDownload: new UntypedFormControl(false),
      }),
      userPermissionForm: this.fb.group({
        isTimeBound: new UntypedFormControl(false),
        startDate: [''],
        endDate: [''],
        isAllowDownload: new UntypedFormControl(false),
      }),
      departmentPermissionForm: this.fb.group({
        isTimeBound: new UntypedFormControl(false),
        startDate: [''],
        endDate: [''],
        isAllowDownload: new UntypedFormControl(false),
      }),
    });
    this.companyProfileSubscription();
  }

  companyProfileSubscription() {
    this.securityService.companyProfile.subscribe((profile) => {
      if (profile) {
        this.documentForm.get('location').setValue(profile.location ?? 'local');
      }
    });
  }

  buildDocumentMetaTag(): FormGroup {
    return this.fb.group({
      id: [''],
      documentId: [''],
      metatag: [''],
    });
  }

  get rolePermissionFormGroup() {
    return this.documentForm.get('rolePermissionForm') as FormGroup;
  }

  get userPermissionFormGroup() {
    return this.documentForm.get('userPermissionForm') as FormGroup;
  }

  get departmentPermissionFormGroup() {
    return this.documentForm.get('departmentPermissionForm') as FormGroup;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMetatagChange(event: any, index: number) {
    const email = this.documentMetaTagsArray.at(index).get('metatag').value;
    if (!email) {
      return;
    }
    const emailControl = this.documentMetaTagsArray.at(index).get('metatag');
    emailControl.setValidators([Validators.required]);
    emailControl.updateValueAndValidity();
  }

  editDocmentMetaData(documentMetatag: DocumentMetaData): FormGroup {
    return this.fb.group({
      id: [documentMetatag.id],
      documentId: [documentMetatag.documentId],
      metatag: [documentMetatag.metatag],
    });
  }

  SaveDocument() {
    if (this.documentForm.valid) {
      this.isSaving = true;
      const selectedDepartments: Department[] =
        this.documentForm.get('selectedDepartments').value ?? [];

      if (selectedDepartments.length > 0) {
        const requests = selectedDepartments.map((d) =>
          this.userService.getUsersByDepartment(d.id)
        );
        this.sub$.sink = forkJoin(requests).subscribe((results: User[][]) => {
          const deptUsers = results.flat();
          const doc = this.buildDocumentObject(deptUsers);
          this.documentService.addDocument(doc).subscribe({
            next: (documentInfo) => {
              this.addDocumentTrail(documentInfo);
              this.toastrService.success(
                this.translationService.getValue('DOCUMENT_SAVE_SUCCESSFULLY')
              );
              this.isSaving = false;
            },
            error: () => { this.isSaving = false; }
          });
        });
      } else {
        const doc = this.buildDocumentObject();
        this.documentService.addDocument(doc).subscribe({
          next: (documentInfo) => {
            this.addDocumentTrail(documentInfo);
            this.toastrService.success(
              this.translationService.getValue('DOCUMENT_SAVE_SUCCESSFULLY')
            );
            this.isSaving = false;
          },
          error: () => { this.isSaving = false; }
        });
      }
      this;
    } else {
      this.documentForm.markAllAsTouched();
    }
  }

  addDocumentTrail(id) {
    const objDocumentAuditTrail: DocumentAuditTrail = {
      documentId: id,
      operationName: DocumentOperation.Created.toString(),
    };
    this.sub$.sink = this.commonService
      .addDocumentAuditTrail(objDocumentAuditTrail)
      .subscribe(() => {
        this.router.navigate(['/']);
      });
  }

  buildDocumentObject(deptUsers: User[] = []): DocumentInfo {
    const documentMetaTags = this.documentMetaTagsArray.getRawValue();
    const document: DocumentInfo = {
      categoryId: this.documentForm.get('categoryId').value,
      description: this.documentForm.get('description').value,
      name: this.documentForm.get('name').value,
      url: this.fileData.fileName,
      documentMetaDatas: [...documentMetaTags],
      fileData: this.fileData,
      extension: this.extension,
      location: this.documentForm.get('location').value,
    };
    const selectedRoles: Role[] =
      this.documentForm.get('selectedRoles').value ?? [];
    if (selectedRoles?.length > 0) {
      const roleFormGroup = this.rolePermissionFormGroup;
      document.documentRolePermissions = selectedRoles.map((role) => {
        return {
          id: '',
          documentId: '',
          roleId: role.id,
          isTimeBound: roleFormGroup.get('isTimeBound').value,
          startDate: roleFormGroup.get('startDate').value,
          endDate: roleFormGroup.get('endDate').value,
          isAllowDownload: roleFormGroup.get('isAllowDownload').value,
        };
      });
    }

    const selectedUsers: User[] = this.documentForm.get('selectedUsers').value ?? [];
    const userPermissions: any[] = [];
    // Explicit user selections use user permission time bounds
    if (selectedUsers.length > 0) {
      const userFormGroup = this.userPermissionFormGroup;
      selectedUsers.forEach((user) => {
        userPermissions.push({
          id: '',
          documentId: '',
          userId: user.id,
          isTimeBound: userFormGroup.get('isTimeBound').value,
          startDate: userFormGroup.get('startDate').value,
          endDate: userFormGroup.get('endDate').value,
          isAllowDownload: userFormGroup.get('isAllowDownload').value,
        });
      });
    }
    // Users coming from selected departments inherit department time bounds
    if (deptUsers.length > 0) {
      const deptFormGroup = this.departmentPermissionFormGroup;
      deptUsers.forEach((user) => {
        userPermissions.push({
          id: '',
          documentId: '',
          userId: user.id,
          isTimeBound: deptFormGroup.get('isTimeBound').value,
          startDate: deptFormGroup.get('startDate').value,
          endDate: deptFormGroup.get('endDate').value,
          isAllowDownload: deptFormGroup.get('isAllowDownload').value,
        });
      });
    }
    if (userPermissions.length > 0) {
      document.documentUserPermissions = userPermissions;
    }

    // Map department selections to department permissions
    const selectedDepartments: Department[] =
      this.documentForm.get('selectedDepartments').value ?? [];
    if (selectedDepartments.length > 0) {
      const deptFormGroup = this.departmentPermissionFormGroup;
      document.documentDepartmentPermissions = selectedDepartments.map((dep) => {
        return {
          id: '',
          documentId: '',
          departmentId: dep.id,
          isTimeBound: deptFormGroup.get('isTimeBound').value,
          startDate: deptFormGroup.get('startDate').value,
          endDate: deptFormGroup.get('endDate').value,
          isAllowDownload: deptFormGroup.get('isAllowDownload').value,
        };
      });
    }
    return document;
  }


  onAddAnotherMetaTag() {
    const documentMetaTag: DocumentMetaData = {
      id: '',
      documentId: this.document && this.document.id ? this.document.id : '',
      metatag: '',
    };
    this.documentMetaTagsArray.insert(
      0,
      this.editDocmentMetaData(documentMetaTag)
    );
  }

  onDeleteMetaTag(index: number) {
    this.documentMetaTagsArray.removeAt(index);
  }

  upload(files) {
    if (files.length === 0) return;
    this.extension = files[0].name.split('.').pop();
    this.cd.markForCheck();

    this.fileData = files[0];
    this.documentForm.get('url').setValue(files[0].name);
    this.documentForm.get('name').setValue(files[0].name);
  }

  roleTimeBoundChange(event: MatCheckboxChange) {
    if (event.checked) {
      this.rolePermissionFormGroup
        .get('startDate')
        .setValidators([Validators.required]);
      this.rolePermissionFormGroup
        .get('endDate')
        .setValidators([Validators.required]);
    } else {
      this.rolePermissionFormGroup.get('startDate').clearValidators();
      this.rolePermissionFormGroup.get('startDate').updateValueAndValidity();
      this.rolePermissionFormGroup.get('endDate').clearValidators();
      this.rolePermissionFormGroup.get('endDate').updateValueAndValidity();
      // Clear the date values when unchecked
      this.rolePermissionFormGroup.patchValue({
        startDate: null,
        endDate: null
      });
    }
  }

  userTimeBoundChange(event: MatCheckboxChange) {
    if (event.checked) {
      this.userPermissionFormGroup
        .get('startDate')
        .setValidators([Validators.required]);
      this.userPermissionFormGroup
        .get('endDate')
        .setValidators([Validators.required]);
    } else {
      this.userPermissionFormGroup.get('startDate').clearValidators();
      this.userPermissionFormGroup.get('startDate').updateValueAndValidity();
      this.userPermissionFormGroup.get('endDate').clearValidators();
      this.userPermissionFormGroup.get('endDate').updateValueAndValidity();
      // Clear the date values when unchecked
      this.userPermissionFormGroup.patchValue({
        startDate: null,
        endDate: null
      });
    }
  }

  departmentTimeBoundChange(event: MatCheckboxChange) {
    if (event.checked) {
      this.departmentPermissionFormGroup
        .get('startDate')
        .setValidators([Validators.required]);
      this.departmentPermissionFormGroup
        .get('endDate')
        .setValidators([Validators.required]);
    } else {
      this.departmentPermissionFormGroup.get('startDate').clearValidators();
      this.departmentPermissionFormGroup.get('startDate').updateValueAndValidity();
      this.departmentPermissionFormGroup.get('endDate').clearValidators();
      this.departmentPermissionFormGroup.get('endDate').updateValueAndValidity();
      // Clear the date values when unchecked
      this.departmentPermissionFormGroup.patchValue({
        startDate: null,
        endDate: null
      });
    }
  }

  onDepartmentSelectionChange() {
    const ctrl = this.documentForm.get('selectedDepartments');
    const val: any[] = ctrl?.value || [];
    if (!Array.isArray(val) || val.length === 0) { return; }
    const hasSelectAll = val.some(v => v === '__ALL__');
    if (hasSelectAll) {
      // Replace with full department list (objects), removing the special token
      ctrl.setValue([...(this.departments || [])]);
    }
  }
}
