import { SecurityService } from '@core/security/security.service';

export interface GuidedTourStep {
  selector: string;              // DOM id to attach the popover to
  title: string;
  content: string;
  right?: string;                // manual position tuning (relative to target)
  top?: string;                  // manual position tuning (relative to target)
  requiredClaims?: string | string[]; // step shown only if user has these claims
  openMenu?: boolean;            // if true, click the element to open a menu
  requiresMenuOpen?: boolean;    // if true, wait for menu to be open before showing step
  openModal?: string;            // 'upload-own-version' | 'view-submissions' | 'send-email' - opens modal
  requiresModalOpen?: boolean;   // if true, wait for modal to be open before showing step
  closeModalAfter?: boolean;     // if true, close modal after this step
  returnToMenu?: boolean;        // if true, reopen menu after closing modal
  clickMenuItem?: string;        // ID of menu item to click before showing this step (for opening modals)
  openMenuAfterNext?: boolean;   // if true, clicking Next on this step will open the menu again
  openMenuTriggerSelector?: string; // optional selector to trigger menu when openMenuAfterNext is true
  reopenModalMenuItem?: string;  // ID of menu item to click when navigating back to reopen the modal
  openModalOnNext?: string;      // if true, clicking Next on this step will open the modal
  openModalMenuItemId?: string;  // ID of menu item to click when opening the modal
  closeModalOnNext?: boolean;    // if true, clicking Next on this step will close the modal first
  navigateToOnNext?: string;     // route to navigate to when clicking Next on this step
  startTourKeyOnNext?: TourKey;  // tour key to start after navigating
  navigateToOnNextIfLast?: string;    // if this is the last step, navigate to this route on Next
  startTourKeyOnNextIfLast?: TourKey; // tour key to start after navigating when last
  preferredPlacement?: 'right' | 'left' | 'top' | 'bottom'; // try this popover side first if space permits
}

export type TourKey = 'dashboard' | 'assigned-documents' | 'my-profile' | string;

export interface GuidedTourRegistry {
  [routeKey: string]: GuidedTourStep[];
}

// Minimal starter registry. Add more steps or pages as needed.
export const GUIDED_TOUR_REGISTRY: GuidedTourRegistry = {
  'assigned-documents': [
    {
      selector: 'adl-search-name-guided',
      title: 'Search documents',
      content: 'Search by name or description to quickly find your assigned documents.',
      right: 'unset',
      top: '7vh'
    },
    {
      selector: 'adl-category-select-guided',
      title: 'Filter by category',
      content: 'Use the category filter to narrow down your results.',
      right: '-23vw',
      top: 'unset'
    },
    {
      selector: 'adl-first-document-guided',
      title: 'Template',
      content: 'This is your assigned document. Click on the document name to view it, or use the action menu for more options.',
      right: '-23vw',
      top: 'unset'
    },
    {
      selector: 'adl-action-menu-button-guided',
      title: 'Action menu',
      content: 'Click the three dots icon to open the action menu and see all available actions for a document.',
      right: 'unset',
      top: '7vh',
      openMenuAfterNext: true,
      openMenuTriggerSelector: 'adl-action-menu-button-guided'
    },
    
    {
      selector: 'adl-menu-view-guided',
      title: 'View document',
      content: 'Click View to open and preview the document in a new window.',
      right: 'unset',
      top: '7vh',
      
      requiresMenuOpen: true
    },
    {
      selector: 'adl-menu-download-guided',
      title: 'Download document',
      content: 'Download the document to your computer. This option is available if you have download permissions.',
      right: 'unset',
      top: '7vh',
      requiredClaims: 'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
      requiresMenuOpen: true
    },
    {
      selector: 'adl-menu-upload-own-version-guided',
      title: 'Upload your version',
      content: 'Click this option to upload your own version of the document.',
      right: 'unset',
      top: '7vh',
      requiresMenuOpen: true
    },
    {
      selector: 'upload-modal-document-upload-guided',
      title: 'Document upload',
      content: 'Click "Choose File" to select and upload your document. Non-PDF files will be converted to PDF automatically.',
      requiresModalOpen: true,
      openModal: 'upload-own-version',
      clickMenuItem: 'adl-menu-upload-own-version-guided',
      preferredPlacement: 'right'
    },
    {
      selector: 'upload-modal-original-name-guided',
      title: 'Original name',
      content: 'Enter the title or name for your document in this field.',
      requiresModalOpen: true,
      openModal: 'upload-own-version',
      preferredPlacement: 'right'
    },
    {
      selector: 'upload-modal-field-1-guided',
      title: 'Additional field',
      content: 'Fill in any additional required fields based on your document category.',
      requiresModalOpen: true,
      openModal: 'upload-own-version'
    },
    {
      selector: 'upload-modal-save-button-guided',
      title: 'Save upload',
      content: 'Click Save to upload your version. After saving, we\'ll continue exploring other menu options.',
      requiresModalOpen: true,
      openModal: 'upload-own-version',
      reopenModalMenuItem: 'adl-menu-upload-own-version-guided'
    },
    {
      selector: 'adl-action-menu-button-guided',
      title: 'Back to menu',
      content: 'Let\'s continue exploring other menu options.',
      right: 'unset',
      top: '7vh',
      closeModalAfter: true,
      returnToMenu: true,
      openMenuAfterNext: true,
      openMenuTriggerSelector: 'adl-action-menu-button-guided'
    },
    {
      selector: 'adl-menu-version-history-guided',
      title: 'View submissions',
      content: 'Click this to view all submissions and versions of this document.',
      right: 'unset',
      top: '7vh',
      requiresMenuOpen: true,
      openModalOnNext: 'view-submissions',
      openModalMenuItemId: 'adl-menu-version-history-guided',
      openMenuTriggerSelector: 'adl-action-menu-button-guided'
    },
    {
      selector: 'view-submissions-modal-version-name-guided',
      title: 'Version details',
      content: 'This shows the title of the submitted version. Click it to preview the document.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided'
    },
    {
      selector: 'view-submissions-modal-eye-icon-guided',
      title: 'Preview version',
      content: 'Use the eye icon to preview this document version in a new window.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided'
    },
    {
      selector: 'view-submissions-modal-download-icon-guided',
      title: 'Download version',
      content: 'Click the download icon to save this version to your device.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided'
    },
    {
      selector: 'view-submissions-modal-comment-icon-guided',
      title: 'Review comments',
      content: 'The comment icon lets you view or add feedback for this version.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided'
    },
    {
      selector: 'view-submissions-modal-archive-icon-guided',
      title: 'Archive version',
      content: 'Archive this submission if you no longer need it visible in the list.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided',
      requiredClaims: 'DOCUMENT_SUBMISSIONS_ARCHIVE'
    },
    {
      selector: 'view-submissions-modal-close-button-guided',
      title: 'Close submissions',
      content: 'Use the close button to exit the submissions view when you are done.',
      requiresModalOpen: true,
      openModal: 'view-submissions',
      reopenModalMenuItem: 'adl-menu-version-history-guided',
      closeModalOnNext: true,
      // If the next step (e.g., Send email) is filtered out by claims, continue to My Profile
      navigateToOnNextIfLast: '/my-profile',
      startTourKeyOnNextIfLast: 'my-profile',
      returnToMenu: true,
      openMenuAfterNext: true,
      openMenuTriggerSelector: 'adl-action-menu-button-guided'
    },
    {
      selector: 'adl-menu-send-email-guided',
      title: 'Send via email',
      content: 'Click this to send the message via email to others.',
      right: 'unset',
      top: '7vh',
      requiresMenuOpen: true,
      requiredClaims: 'ASSIGNED_DOCUMENTS_SEND_EMAIL',
      navigateToOnNext: '/my-profile',
      startTourKeyOnNext: 'my-profile'
    },
  ],
  'dashboard': [
    {
      selector: 'search-guided-tour-selector',
      title: 'Search feature',
      content: 'Click here to search for a specific feature or page.',
      right: 'unset',
      top: '7vh'
    }
  ],
  'my-profile': [
    {
      selector: 'profile-personal-data-title-guided',
      title: 'A. Personal Data',
      content: 'Update your personal information here such as name, rank, and contact details.',
      right: '-23vw',
      top: 'unset'
    },
    {
      selector: 'profile-academic-degrees-title-guided',
      title: 'B. Academic Degrees',
      content: 'Manage your academic degrees in this section.',
      right: '-23vw',
      top: 'unset'
    },
    {
      selector: 'profile-undergrad-link-versions-guided',
      title: 'Link uploaded versions',
      content: 'Click this button to link your uploaded undergraduate documents and the system will automatically fill in your details using the data from your uploaded files.',
      right: 'unset',
      top: '7vh'
    },
    {
      selector: 'profile-undergrad-degree-input-guided',
      title: 'Degree',
      content: 'Enter or review your undergraduate degree here. This field is automatically filled in using the data from your uploaded files. You can still manually input your details if you prefer.',
      right: 'unset',
      top: '7vh'
    },
    {
      selector: 'profile-scroll-down-guided',
      title: 'Scroll to bottom',
      content: 'Use this down arrow to quickly jump to the bottom of the page.',
      right: 'unset',
      top: '7vh'
    },
    {
      selector: 'profile-save-button-guided',
      title: 'Save changes',
      content: 'Review your edits and click Save when ready.',
      right: 'unset',
      top: '7vh'
    },
    {
      selector: 'profile-export-fsuu-guided',
      title: 'Export FSUU Profile',
      content: 'Export your profile to a Word document with one click.',
      right: 'unset',
      top: '7vh'
    }
  ]
};

export const GUIDED_TOUR_OVERLAY_ID = 'tourOverlay';

export const GUIDED_TOUR_BUTTON_LABELS = {
  Skip: 'Skip',
  End: 'End',
  Next: 'Next'
};


