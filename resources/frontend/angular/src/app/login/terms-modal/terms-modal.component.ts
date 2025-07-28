import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TermsAndConditionsService } from '../../terms-and-conditions/terms-and-conditions.service';

@Component({
  selector: 'app-terms-modal',
  templateUrl: './terms-modal.component.html',
  styleUrls: ['./terms-modal.component.scss']
})
export class TermsModalComponent implements OnInit {
  termsContent: string = '';
  isLoading = true;

  constructor(
    public dialogRef: MatDialogRef<TermsModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private termsService: TermsAndConditionsService
  ) {}

  ngOnInit(): void {
    this.loadTermsContent();
  }

  loadTermsContent(): void {
    this.termsService.getTerms().subscribe(
      (terms) => {
        if (terms && terms.content) {
          this.termsContent = terms.content;
        } else {
          // Fallback to default content if no terms are set
          this.termsContent = this.getDefaultTermsContent();
        }
        this.isLoading = false;
      },
      () => {
        // Fallback to default content if API fails
        this.termsContent = this.getDefaultTermsContent();
        this.isLoading = false;
      }
    );
  }

  getDefaultTermsContent(): string {
    return `
      <h3>1. Acceptance of Terms</h3>
      <p>By creating an account and using the Documentation Control System, you agree to be bound by these Terms and Conditions. If you do not agree to these terms, please do not use our system.</p>
      
      <h3>2. System Access and User Accounts</h3>
      <p>You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You agree to:</p>
      <ul>
        <li>Provide accurate and complete information during registration</li>
        <li>Keep your login credentials secure and confidential</li>
        <li>Use the system only for authorized document management purposes</li>
        <li>Comply with all institutional policies and procedures</li>
      </ul>
    `;
  }

  onAccept(): void {
    this.dialogRef.close(true);
  }

  onDecline(): void {
    this.dialogRef.close(false);
  }

  onClose(): void {
    this.dialogRef.close(false);
  }
} 