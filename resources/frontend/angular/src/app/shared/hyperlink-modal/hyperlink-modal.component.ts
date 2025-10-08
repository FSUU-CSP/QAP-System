import { Component, Inject } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { FormsModule } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

export interface HyperlinkModalData {
  title: string;
  currentUrl: string;
}

@Component({
  selector: 'app-hyperlink-modal',
  templateUrl: './hyperlink-modal.component.html',
  styleUrls: ['./hyperlink-modal.component.scss'],
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule]
})
export class HyperlinkModalComponent {
  url: string;

  constructor(
    public dialogRef: MatDialogRef<HyperlinkModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: HyperlinkModalData
  ) {
    this.url = data.currentUrl || '';
  }

  onCancel(): void {
    this.dialogRef.close(null);
  }

  onOk(): void {
    this.dialogRef.close(this.url.trim());
  }
}
