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
          this.termsContent = this.formatContent(terms.content);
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

  formatContent(content: string): string {
    if (!content) return '';

    // Convert markdown-style formatting to HTML
    let formattedContent = content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
      .replace(/\*(.*?)\*/g, '<em>$1</em>') // Italic
      .replace(/__(.*?)__/g, '<u>$1</u>') // Underline
      .replace(/^# (.*$)/gm, '<h1>$1</h1>') // H1
      .replace(/^## (.*$)/gm, '<h2>$1</h2>') // H2
      .replace(/^### (.*$)/gm, '<h3>$1</h3>') // H3
      .replace(/\n/g, '<br>'); // Line breaks

    // Handle lists properly
    const lines = formattedContent.split('<br>');
    let inOrderedList = false;
    let inUnorderedList = false;
    let listItems = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Check for numbered list items (1. 2. 3. etc.)
      if (/^\d+\.\s/.test(line)) {
        if (!inOrderedList) {
          if (inUnorderedList) {
            formattedContent = formattedContent.replace(listItems.join('<br>'), `<ul>${listItems.join('')}</ul>`);
            listItems = [];
            inUnorderedList = false;
          }
          inOrderedList = true;
        }
        const listItem = line.replace(/^\d+\.\s/, '');
        listItems.push(`<li>${listItem}</li>`);
      }
      // Check for bullet list items
      else if (/^•\s/.test(line)) {
        if (!inUnorderedList) {
          if (inOrderedList) {
            formattedContent = formattedContent.replace(listItems.join('<br>'), `<ol>${listItems.join('')}</ol>`);
            listItems = [];
            inOrderedList = false;
          }
          inUnorderedList = true;
        }
        const listItem = line.replace(/^•\s/, '');
        listItems.push(`<li>${listItem}</li>`);
      }
      // Regular text line
      else {
        if (inOrderedList) {
          formattedContent = formattedContent.replace(listItems.join('<br>'), `<ol>${listItems.join('')}</ol>`);
          listItems = [];
          inOrderedList = false;
        } else if (inUnorderedList) {
          formattedContent = formattedContent.replace(listItems.join('<br>'), `<ul>${listItems.join('')}</ul>`);
          listItems = [];
          inUnorderedList = false;
        }
      }
    }

    // Handle any remaining list items
    if (listItems.length > 0) {
      if (inOrderedList) {
        formattedContent = formattedContent.replace(listItems.join('<br>'), `<ol>${listItems.join('')}</ol>`);
      } else if (inUnorderedList) {
        formattedContent = formattedContent.replace(listItems.join('<br>'), `<ul>${listItems.join('')}</ul>`);
      }
    }

    return formattedContent;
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