import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

export interface VersionPickerItem {
  id: string;
  label: string;
  categoryName?: string;
  modifiedDate?: string | Date;
}

export interface VersionPickerData {
  title?: string;
  items: VersionPickerItem[];
  preselected?: string[];
  multi?: boolean;
}

@Component({
  selector: 'app-version-picker',
  templateUrl: './version-picker.component.html',
  styleUrls: ['./version-picker.component.scss']
})
export class VersionPickerComponent {
  filterText = '';
  selected = new Set<string>();
  categories: string[] = [];
  selectedCategory = 'All';
  // pagination
  pageIndex = 0; // zero-based
  pageSize = 10; // default rows per page

  constructor(
    private dialogRef: MatDialogRef<VersionPickerComponent>,
    @Inject(MAT_DIALOG_DATA) public data: VersionPickerData
  ) {
    (data.preselected || []).forEach(id => this.selected.add(id));
    const set = new Set<string>();
    (data.items || []).forEach(it => { const n = (it.categoryName || '').trim(); if (n) set.add(n); });
    this.categories = ['All', ...Array.from(set).sort((a,b)=>a.localeCompare(b))];
  }

  get filteredItems(): VersionPickerItem[] {
    const q = (this.filterText || '').toLowerCase();
    const inCat = (it: VersionPickerItem) => this.selectedCategory === 'All' || (it.categoryName || '') === this.selectedCategory;
    const matches = (it: VersionPickerItem) =>
      (it.label || '').toLowerCase().includes(q) || (it.categoryName || '').toLowerCase().includes(q);
    const items = (this.data.items || []).filter(inCat);
    if (!q) { return items; }
    return items.filter(matches);
  }

  get selectedCount(): number { return this.selected.size; }

  // Derived pagination values
  get totalCount(): number { return this.filteredItems.length; }
  get totalPages(): number { return Math.max(1, Math.ceil(this.totalCount / this.pageSize)); }
  get pageStart(): number { return this.pageIndex * this.pageSize; }
  get pageEnd(): number { return Math.min(this.pageStart + this.pageSize, this.totalCount); }
  get pagedItems(): VersionPickerItem[] {
    const slice = this.filteredItems.slice(this.pageStart, this.pageEnd);
    return slice;
  }

  setCategory(cat: string): void { this.selectedCategory = cat; this.pageIndex = 0; }
  onFilterChange(): void { this.pageIndex = 0; }
  setPageSize(size: number): void { this.pageSize = Number(size) || 10; this.pageIndex = 0; }
  goToPage(i: number): void {
    if (i >= 0 && i < this.totalPages) { this.pageIndex = i; }
  }
  prevPage(): void { if (this.pageIndex > 0) { this.pageIndex--; } }
  nextPage(): void { if (this.pageIndex < this.totalPages - 1) { this.pageIndex++; } }

  isChecked(id: string): boolean { return this.selected.has(id); }

  toggle(id: string): void {
    if (this.data.multi !== false) {
      if (this.selected.has(id)) this.selected.delete(id); else this.selected.add(id);
    } else {
      this.selected.clear();
      this.selected.add(id);
    }
  }

  selectAllVisible(): void { this.filteredItems.forEach(it => this.selected.add(it.id)); }
  clearSelection(): void { this.selected.clear(); }

  confirm(): void { this.dialogRef.close(Array.from(this.selected)); }
  cancel(): void { this.dialogRef.close(null); }
}



