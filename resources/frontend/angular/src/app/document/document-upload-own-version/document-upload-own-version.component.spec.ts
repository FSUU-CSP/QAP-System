import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DocumentUploadOwnVersionComponent } from './document-upload-own-version.component';

describe('DocumentUploadOwnVersionComponent', () => {
  let component: DocumentUploadOwnVersionComponent;
  let fixture: ComponentFixture<DocumentUploadOwnVersionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ DocumentUploadOwnVersionComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(DocumentUploadOwnVersionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
