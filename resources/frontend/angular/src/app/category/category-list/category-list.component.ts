import { Component, OnInit } from '@angular/core';
import { Category } from '@core/domain-classes/category';
import { BehaviorSubject, combineLatest, map } from 'rxjs';
import { CategoryService } from '@core/services/category.service';
import { TranslationService } from '@core/services/translation.service';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { BaseComponent } from 'src/app/base.component';

@Component({
  selector: 'app-category-list',
  templateUrl: './category-list.component.html',
  styleUrls: ['./category-list.component.scss'],
})
export class CategoryListComponent extends BaseComponent implements OnInit {
  categories$: Observable<Category[]>;
  filtered$: Observable<Category[]>;
  search$ = new BehaviorSubject<string>('');
  sort$ = new BehaviorSubject<'name-asc'|'name-desc'|'created-asc'|'created-desc'>('name-asc');
  constructor(
    private categoryService: CategoryService,
    private toastrService: ToastrService,
    private translationService: TranslationService
  ) {
    super();
  }
  ngOnInit(): void {
    this.getCategories();
  }

  getCategories(): void {
    this.categories$ = this.categoryService.getAllCategories();
    this.filtered$ = combineLatest([this.categories$, this.search$, this.sort$]).pipe(
      map(([cats, search, sort]) => {
        let items = cats || [];
        const term = (search || '').toLowerCase().trim();
        if (term) {
          items = items.filter(c => (c.name||'').toLowerCase().includes(term) || (c.description||'').toLowerCase().includes(term));
        }
        const [key, dir] = sort.split('-') as any;
        const sign = dir === 'desc' ? -1 : 1; // desc => newest first
        items = [...items].sort((a, b) => {
          if (key === 'created') {
            const at = a.createdDate ? Date.parse(a.createdDate as any) : 0;
            const bt = b.createdDate ? Date.parse(b.createdDate as any) : 0;
            const cmp = (at || 0) - (bt || 0); // ascending -> oldest first
            return cmp * sign;
          }
          const an = (a.name || '').toLowerCase();
          const bn = (b.name || '').toLowerCase();
          const cmp = an > bn ? 1 : an < bn ? -1 : 0;
          return cmp * sign;
        });
        return items;
      })
    );
  }

  deleteCategory(id: string): void {
    this.categoryService.delete(id).subscribe((d) => {
      this.toastrService.success(
        this.translationService.getValue(`CATEGORY_DELETED_SUCCESSFULLY`)
      );
      this.getCategories();
    });
  }

  manageCategory(): void {
    this.getCategories();
  }
}
