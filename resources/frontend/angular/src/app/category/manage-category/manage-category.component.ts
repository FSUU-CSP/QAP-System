import { Component, Inject, OnChanges, OnInit, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Category } from '@core/domain-classes/category';
import { CategoryService } from '@core/services/category.service';
import { BaseComponent } from 'src/app/base.component';

@Component({
  selector: 'app-manage-category',
  templateUrl: './manage-category.component.html',
  styleUrls: ['./manage-category.component.scss'],
})
export class ManageCategoryComponent
  extends BaseComponent
  implements OnChanges, OnInit {
  isEdit = false;
  fields: Array<{ label: string; field_key: string; input_type: string; required: boolean; placeholder?: string }>=[];
  constructor(
    public dialogRef: MatDialogRef<ManageCategoryComponent>,
    @Inject(MAT_DIALOG_DATA) public data: Category,
    private categoryService: CategoryService,
    private cd: ChangeDetectorRef
  ) {
    super();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['data']) {
      if (this.data.id) {
        this.isEdit = true;
        // Load own fields for editing
        this.categoryService.getOwnCategoryFields(this.data.id).subscribe((fs: any[]) => {
          this.fields = (fs || []).map(f => ({
            label: f.label,
            field_key: (f.field_key ?? f.fieldKey ?? '') as string,
            input_type: this.normalizeType((f.input_type ?? f.inputType ?? '') as string),
            required: !!(f.required ?? false),
            placeholder: (f.placeholder ?? '') as string
          }));
          this.cd.detectChanges();
        });
      }
    }
  }

  ngOnInit(): void {
    // When opened via MatDialog with MAT_DIALOG_DATA, ngOnChanges may not fire.
    if (this.data && this.data.id) {
      this.isEdit = true;
      this.categoryService.getOwnCategoryFields(this.data.id).subscribe((fs: any[]) => {
        this.fields = (fs || []).map(f => ({
          label: f.label,
          field_key: (f.field_key ?? f.fieldKey ?? '') as string,
          input_type: this.normalizeType((f.input_type ?? f.inputType ?? '') as string),
          required: !!(f.required ?? false),
          placeholder: (f.placeholder ?? '') as string
        }));
        this.cd.detectChanges();
      });
    }
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  saveCategory(): void {
    if (this.data.id) {
      this.categoryService.update(this.data).subscribe((c) => {
        // Save fields if present
        this.saveFieldsIfAny(this.data.id, () => this.dialogRef.close(c));
      });
    } else {
      this.categoryService.add(this.data).subscribe((c) => {
        // When adding new category, c.id will be returned; persist fields
        const newId = (c as any)?.id || this.data.id;
        this.saveFieldsIfAny(newId, () => this.dialogRef.close(c));
      });
    }
  }

  addField() {
    this.fields.push({ label: '', field_key: '', input_type: 'text', required: false, placeholder: '' });
  }

  removeField(idx: number) {
    this.fields.splice(idx, 1);
  }

  trackByIndex(index: number, _item: any): number {
    return index;
  }

  private saveFieldsIfAny(categoryId: string, done: () => void) {
    // Auto-generate keys from labels when missing
    const fieldsToSave = (this.fields || []).filter(f => (f.label || '').trim().length > 0).map((f, i) => ({
      label: f.label,
      field_key: this.slugify(f.field_key || f.label || ''),
      input_type: this.normalizeType(f.input_type),
      required: !!f.required,
      placeholder: f.placeholder || '',
      sort_order: i
    }));
    if (categoryId && fieldsToSave.length > 0) {
      this.categoryService.saveCategoryFields(categoryId, fieldsToSave).subscribe(() => done());
    } else {
      done();
    }
  }

  onLabelChange(field: { label: string; field_key: string }, idx: number) {
    if (!field) return;
    // If user hasn't typed an explicit key or it's currently bound to previous label, keep it in sync
    if (!field.field_key || field.field_key.trim() === '' || field.field_key === this.slugify(field.field_key)) {
      field.field_key = this.slugify(field.label || '');
    }
  }

  private slugify(v: string): string {
    return (v || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  private normalizeType(t: string): string {
    const v = ((t as any) || '').toString().trim().toLowerCase();
    return ['text', 'number', 'date', 'textarea'].includes(v) ? v : 'text';
  }
}
