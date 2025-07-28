import { Component, OnInit } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { BaseComponent } from '../base.component';
import { TermsAndConditionsService } from './terms-and-conditions.service';
import { ToastrService } from 'ngx-toastr';
import { TranslationService } from '@core/services/translation.service';

@Component({
  selector: 'app-terms-and-conditions',
  templateUrl: './terms-and-conditions.component.html',
  styleUrls: ['./terms-and-conditions.component.scss'],
})
export class TermsAndConditionsComponent extends BaseComponent implements OnInit {
  termsForm: UntypedFormGroup;
  isLoading = false;
  terms: any = null;
  
  // Text formatting methods using markdown-style syntax
  formatText(format: string): void {
    const textarea = document.querySelector('.text-input-area') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = textarea.value.substring(start, end);
    const beforeText = textarea.value.substring(0, start);
    const afterText = textarea.value.substring(end);

    let formattedText = '';
    let newCursorPos = start;

    switch (format) {
      case 'bold':
        formattedText = `**${selectedText}**`;
        newCursorPos = start + 2;
        break;
      case 'italic':
        formattedText = `*${selectedText}*`;
        newCursorPos = start + 1;
        break;
      case 'underline':
        formattedText = `__${selectedText}__`;
        newCursorPos = start + 2;
        break;
      case 'heading1':
        formattedText = `# ${selectedText}`;
        newCursorPos = start + 2;
        break;
      case 'heading2':
        formattedText = `## ${selectedText}`;
        newCursorPos = start + 3;
        break;
      case 'heading3':
        formattedText = `### ${selectedText}`;
        newCursorPos = start + 4;
        break;
      case 'bulletList':
        formattedText = `• ${selectedText}`;
        newCursorPos = start + 2;
        break;
      case 'numberedList':
        formattedText = `1. ${selectedText}`;
        newCursorPos = start + 3;
        break;
    }

    const newValue = beforeText + formattedText + afterText;
    this.termsForm.patchValue({ content: newValue });

    // Set cursor position after formatting
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newCursorPos, newCursorPos + selectedText.length);
    }, 0);
  }

  onTextInput(event: any): void {
    // Text input is handled by form control
  }

  getFormattedPreview(): string {
    const content = this.termsForm.get('content').value;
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

  constructor(
    private fb: UntypedFormBuilder,
    private termsService: TermsAndConditionsService,
    private toastrService: ToastrService,
    public translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.createForm();
    this.loadTerms();
  }

  createForm(): void {
    this.termsForm = this.fb.group({
      content: ['', [Validators.required]],
    });
  }

  loadTerms(): void {
    this.isLoading = true;
    this.sub$.sink = this.termsService.getTermsForAdmin().subscribe(
      (terms) => {
        this.terms = terms;
        if (terms) {
          this.termsForm.patchValue({
            content: terms.content,
          });
        }
        this.isLoading = false;
      },
      () => {
        this.isLoading = false;
      }
    );
  }

  saveTerms(): void {
    if (this.termsForm.valid) {
      this.isLoading = true;
      const termsData = {
        content: this.termsForm.get('content').value,
      };

      this.sub$.sink = this.termsService.updateTerms(termsData).subscribe(
        () => {
          this.isLoading = false;
          this.toastrService.success(
            this.translationService.getValue('TERMS_AND_CONDITIONS_UPDATED_SUCCESSFULLY')
          );
          this.loadTerms();
        },
        (error) => {
          this.isLoading = false;
          this.toastrService.error(
            error.error?.message || 'Failed to update Terms and Conditions'
          );
        }
      );
    } else {
      this.termsForm.markAllAsTouched();
    }
  }
} 