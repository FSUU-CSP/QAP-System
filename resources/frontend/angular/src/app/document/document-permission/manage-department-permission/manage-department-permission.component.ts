import { Component, Inject, OnInit } from '@angular/core';
import { UntypedFormBuilder, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { MatCheckboxChange } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { DocumentDepartmentPermission } from '@core/domain-classes/document-department-permission';
import { Department } from '@core/domain-classes/user';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentPermissionService } from '../document-permission.service';
import { SecurityService } from '@core/security/security.service';

@Component({
  selector: 'app-manage-department-permission',
  templateUrl: './manage-department-permission.component.html',
  styleUrls: ['./manage-department-permission.component.scss'],
})
export class ManageDepartmentPermissionComponent extends BaseComponent implements OnInit {
  minDate: Date;
  permissionForm: UntypedFormGroup;

  constructor(
    private documentPermissionService: DocumentPermissionService,
    private toastrService: ToastrService,
    @Inject(MAT_DIALOG_DATA) public data: { departments: Department[]; documentId: string },
    private dialogRef: MatDialogRef<ManageDepartmentPermissionComponent>,
    private fb: UntypedFormBuilder,
    private translationService: TranslationService,
    private securityService: SecurityService
  ) {
    super();
    this.minDate = new Date();
  }

  ngOnInit(): void {
    this.createForm();
    // Restrict available departments to user's own department if assigned
    try {
      const auth = this.securityService.getUserDetail();
      const deptId = auth?.user?.departmentId || null;
      if (deptId) {
        this.data.departments = (this.data.departments || []).filter(d => d.id === deptId);
      }
    } catch {}
  }

  closeDialog() { this.dialogRef.close(); }

  createForm() {
    this.permissionForm = this.fb.group({
      isTimeBound: new UntypedFormControl(false),
      startDate: [''],
      endDate: [''],
      isAllowDownload: new UntypedFormControl(false),
      selectedDepartments: [],
    });
  }

  timeBoundChange(event: MatCheckboxChange) {
    if (event.checked) {
      this.permissionForm.get('startDate').setValidators([Validators.required]);
      this.permissionForm.get('endDate').setValidators([Validators.required]);
    } else {
      this.permissionForm.get('startDate').clearValidators();
      this.permissionForm.get('startDate').updateValueAndValidity();
      this.permissionForm.get('endDate').clearValidators();
      this.permissionForm.get('endDate').updateValueAndValidity();
    }
  }

  save() {
    if (!this.permissionForm.valid) {
      this.permissionForm.markAllAsTouched();
      return;
    }
    const selected: Department[] = this.permissionForm.get('selectedDepartments').value ?? [];
    if (!selected.length) {
      this.toastrService.error(this.translationService.getValue('PLEASE_SELECT_ATLEAST_ONE_DEPARTMENT') || 'Please select at least one department');
      return;
    }
    const payload: DocumentDepartmentPermission[] = selected.map(dep => Object.assign({}, {
      id: '',
      documentId: this.data.documentId,
      departmentId: dep.id,
    }, this.permissionForm.value));

    this.sub$.sink = this.documentPermissionService
      .addDocumentDepartmentPermission(payload)
      .subscribe(() => {
        this.toastrService.success(this.translationService.getValue('PERMISSION_ADDED_SUCCESSFULLY'));
        this.dialogRef.close(true);
      });
  }

  onDepartmentSelectionChange() {
    const ctrl = this.permissionForm.get('selectedDepartments');
    const val: any[] = ctrl?.value || [];
    if (!Array.isArray(val) || val.length === 0) { return; }
    const hasSelectAll = val.some(v => v === '__ALL__');
    if (hasSelectAll) {
      ctrl.setValue([...(this.data.departments || [])]);
    }
  }
}


