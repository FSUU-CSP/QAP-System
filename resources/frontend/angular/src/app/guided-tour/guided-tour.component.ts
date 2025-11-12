import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { GuidedTourService } from './guided-tour.service';
import { GUIDED_TOUR_BUTTON_LABELS, GUIDED_TOUR_OVERLAY_ID } from './guided-tour.constants';

@Component({
  selector: 'app-guided-tour',
  templateUrl: './guided-tour.component.html',
  styleUrls: ['./guided-tour.component.scss']
})
export class GuidedTourComponent implements OnInit, OnDestroy {
  constants = {
    OverlayId: GUIDED_TOUR_OVERLAY_ID,
    ButtonLabels: GUIDED_TOUR_BUTTON_LABELS
  };

  showBackdrop = false;
  steps: any[] = [];
  currentStep: any = {
    stepCount: -1,
    selector: null,
    title: '',
    content: '',
    right: 'unset',
    top: 'unset'
  };
  totalStepCount = 0;
  arrowPosition: string | null = null;

  private $isRunning: Subscription;
  private $currentStepIndex: Subscription;
  private $steps: Subscription;
  private resizeHandler = () => this.scheduleReposition();
  private scrollHandler = () => this.scheduleReposition();
  private repositionTimer: any = null;

  constructor(private tourService: GuidedTourService, private router: Router) {}

  ngOnInit() {
    this.$steps = this.tourService.steps$.subscribe((steps) => {
      this.steps = steps?.map((s, i) => ({ ...s, stepCount: i })) || [];
      this.totalStepCount = this.steps.length;
    });

    this.$isRunning = this.tourService.isRunning$.subscribe((running) => {
      this.showBackdrop = running;
      if (!running) {
        this.guidedTourHighlightElement(false);
        this.cleanupAllHighlights(); // Ensure all highlights are removed
        this.currentStep = { stepCount: -1 };
        this.arrowPosition = null;
        // Hide beacon when tour stops
        const beacon = document.getElementById('sl-demoplayer-hotspot-click-area');
        if (beacon) {
          beacon.style.display = 'none';
        }
        this.detachOverlay();
        
        // Close any open modal when tour ends
        this.closeOpenModal();
      }
    });

    this.$currentStepIndex = this.tourService.currentStepIndex$.subscribe((idx) => {
      if (idx < 0) return;
      const step = this.steps[idx];
      if (!step) return;
      this.currentStep = step;
      this.guidedTourStep();
    });

    // Reposition on viewport changes and scrolling
    try {
      window.addEventListener('resize', this.resizeHandler);
      window.addEventListener('orientationchange', this.resizeHandler);
      // Use capture to catch scrolls in overlay containers too
      window.addEventListener('scroll', this.scrollHandler, true);
    } catch {}
  }

  initializeSteps() {
    // No-op (handled via service)
  }

  private detachOverlay() {
    try {
      const overlay = document.getElementById(this.constants.OverlayId);
      if (overlay) {
        // Just hide it, don't remove from DOM (Angular will manage it)
        overlay.style.display = 'none';
        overlay.style.visibility = 'hidden';
      }
      // Hide beacon
      const beacon = document.getElementById('sl-demoplayer-hotspot-click-area');
      if (beacon) {
        beacon.style.display = 'none';
      }
      
      // Clean up any duplicate overlays that might have been created
      const allOverlays = document.querySelectorAll(`#${this.constants.OverlayId}`);
      if (allOverlays.length > 1) {
        // Keep the first one, remove duplicates
        for (let i = 1; i < allOverlays.length; i++) {
          allOverlays[i].remove();
        }
      }
    } catch {}
  }

  private scheduleReposition() {
    if (!this.showBackdrop || this.currentStep?.stepCount === -1) return;
    if (this.repositionTimer) {
      clearTimeout(this.repositionTimer);
    }
    this.repositionTimer = setTimeout(() => {
      this.repositionTimer = null;
      this.repositionCurrentStep();
    }, 50);
  }

  private repositionCurrentStep() {
    const step: any = this.currentStep || {};
    if (!step || step.stepCount === -1) return;

    let target: HTMLElement | null = null;
    if (step.requiresModalOpen) {
      const modal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (modal) {
        target = (modal.querySelector(`#${step.selector}`) as HTMLElement) || null;
      }
    } else if (step.requiresMenuOpen && !step.clickMenuItem) {
      const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
      if (menuPanel) {
        target = menuPanel.querySelector(`#${step.selector}`) as HTMLElement;
      }
    }
    if (!target) {
      target = document.getElementById(step.selector);
    }
    if (target) {
      this.positionOverlayForTarget(target);
    }
  }

  guidedTourStep() {
    // First, check for and remove any duplicate overlays
    const allOverlays = document.querySelectorAll(`#${this.constants.OverlayId}`);
    if (allOverlays.length > 1) {
      // Keep the first one (should be the one from our template), remove others
      for (let i = 1; i < allOverlays.length; i++) {
        allOverlays[i].remove();
      }
    }
    
    const overlay = document.getElementById(this.constants.OverlayId);
    if (!overlay) { return; }

    // IMPORTANT: Close any open modals if this step doesn't require a modal to be open
    // This prevents modals from staying open when we move to steps that don't need them
    if (!(this.currentStep as any).requiresModalOpen && !(this.currentStep as any).closeModalAfter) {
      const openModal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (openModal) {
        // Find and click the close button
        const closeButton = openModal.querySelector('button[mat-icon-button].close-button, button[aria-label*="close" i], button[aria-label*="Cancel" i]');
        if (closeButton) {
          (closeButton as HTMLElement).click();
          // Wait for modal to close before proceeding
          setTimeout(() => {
            this.guidedTourStep();
          }, 300);
          return;
        }
      }
    }

    // Handle special step: open menu
    if ((this.currentStep as any).openMenu) {
      const menuButton = document.getElementById(this.currentStep.selector);
      if (menuButton) {
        try {
          menuButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
          // Wait a bit then click to open menu
          setTimeout(() => {
            (menuButton as HTMLElement).click();
            // After menu opens, wait a bit then proceed with positioning
            setTimeout(() => {
              // Verify menu is open before positioning
              const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
              if (menuPanel) {
                this.positionOverlayForTarget(menuButton);
              } else {
                // Menu didn't open, retry
                (menuButton as HTMLElement).click();
                setTimeout(() => {
                  this.positionOverlayForTarget(menuButton);
                }, 300);
              }
            }, 400);
          }, 500);
          return;
        } catch {}
      }
    }

    // Handle steps that need to click a menu item to open a modal
    // ONLY do this if the step explicitly has clickMenuItem AND requiresModalOpen
    // This ensures we only click when we're actually on the modal step, not when highlighting menu items
    if ((this.currentStep as any).clickMenuItem && (this.currentStep as any).requiresModalOpen) {
      // If the modal is already open, don't open the menu again; let the requiresModalOpen logic handle positioning
      const existingModal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (!existingModal) {
        const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
        if (menuPanel) {
          const menuItem = menuPanel.querySelector(`#${(this.currentStep as any).clickMenuItem}`);
          if (menuItem) {
            // Click the menu item to open the modal
            (menuItem as HTMLElement).click();
            // Wait for modal to open, then find and position overlay on the target element
            const maxAttempts = 10;
            let attempts = 0;
            const checkModal = () => {
              attempts++;
              const modal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
              if (modal) {
                const target = modal.querySelector(`#${this.currentStep.selector}`) as HTMLElement;
                if (target) {
                  this.positionOverlayForTarget(target);
                } else {
                  if (attempts < maxAttempts) {
                    setTimeout(checkModal, 200);
                  } else {
                    console.warn(`Guided tour: Element ${this.currentStep.selector} not found in modal, skipping step`);
                    this.goToNext();
                  }
                }
              } else if (attempts < maxAttempts) {
                setTimeout(checkModal, 200);
              } else {
                console.warn('Guided tour: Modal did not open, skipping step');
                this.goToNext();
              }
            };
            setTimeout(checkModal, 600);
            return;
          }
        } else {
          // Menu not open, open it first
          const menuButton = document.getElementById('adl-action-menu-button-guided');
          if (menuButton) {
            (menuButton as HTMLElement).click();
            setTimeout(() => {
              this.guidedTourStep();
            }, 400);
            return;
          }
        }
      }
      // If modal exists, fall through to the requiresModalOpen handling below
    }

    // Now check for target (after handling modal opening)
    const target = document.getElementById(this.currentStep.selector);
    if (!target && !(this.currentStep as any).requiresModalOpen && !(this.currentStep as any).closeModalAfter) {
      // Element may render asynchronously; retry a few times before skipping
      let attempts = 0;
      const maxAttempts = 15;
      const selector = this.currentStep.selector;
      const tryFind = () => {
        // If step changed while waiting, abort
        if (selector !== this.currentStep.selector) return;
        attempts++;
        const recheck = document.getElementById(selector);
        if (recheck) {
          this.positionOverlayForTarget(recheck as HTMLElement);
        } else if (attempts < maxAttempts) {
          setTimeout(tryFind, 200);
        } else {
          this.goToNext();
        }
      };
      setTimeout(tryFind, 200);
      return;
    }

    // Handle closing modal and returning to menu
    if ((this.currentStep as any).closeModalAfter) {
      this.closeOpenModal();
      // Wait for modal to close, then reopen menu if needed
      setTimeout(() => {
        if ((this.currentStep as any).returnToMenu) {
          const menuButton = document.getElementById('adl-action-menu-button-guided');
          if (menuButton) {
            (menuButton as HTMLElement).click();
            setTimeout(() => {
              this.positionOverlayForTarget(menuButton);
            }, 300);
            return;
          }
        }
        this.goToNext();
      }, 300);
      return;
    }

    // Handle menu items that require menu to be open
    if ((this.currentStep as any).requiresMenuOpen) {
      // Check if menu is open (Material menu creates an overlay)
      const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
      if (!menuPanel) {
        // Menu not open yet, try to open it first
        const menuButton = document.getElementById('adl-action-menu-button-guided');
        if (menuButton) {
          (menuButton as HTMLElement).click();
          // Wait for menu to appear, then retry
          setTimeout(() => {
            this.guidedTourStep();
          }, 400);
          return;
        }
      }
    }

    // Handle modal elements that require modal to be open
    if ((this.currentStep as any).requiresModalOpen) {
      const modal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (!modal) {
        // Modal not open yet, wait a bit and retry
        setTimeout(() => {
          this.guidedTourStep();
        }, 300);
        return;
      }
      // Find target in modal
      const modalTarget = modal.querySelector(`#${this.currentStep.selector}`) as HTMLElement;
      if (modalTarget) {
        this.positionOverlayForTarget(modalTarget);
        return;
      } else {
        // Target not found in modal, wait a bit and retry (element might still be rendering)
        setTimeout(() => {
          const retryTarget = modal.querySelector(`#${this.currentStep.selector}`) as HTMLElement;
          if (retryTarget) {
            this.positionOverlayForTarget(retryTarget);
          } else {
            // Still not found, skip to next step
            console.warn(`Guided tour: Element ${this.currentStep.selector} not found in modal, skipping step`);
            this.goToNext();
          }
        }, 500);
        return;
      }
    }

    // Ensure target is visible (only if target exists)
    if (target) {
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
    }
    
    // For menu items, the target might be in the overlay, so we need to find it there
    // IMPORTANT: Only highlight menu items, don't click them unless this step explicitly requires clicking
    if ((this.currentStep as any).requiresMenuOpen && !(this.currentStep as any).clickMenuItem) {
      const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
      if (menuPanel) {
        const menuItem = menuPanel.querySelector(`#${this.currentStep.selector}`) as HTMLElement;
        if (menuItem) {
          // Use the menu item from the overlay instead
          // Make sure we're just highlighting, not clicking
          // Temporarily disable pointer events on all menu items to prevent accidental clicks
          const allMenuItems = menuPanel.querySelectorAll('button[mat-menu-item]');
          allMenuItems.forEach((item: HTMLElement) => {
            if (item !== menuItem) {
              item.style.pointerEvents = 'none';
            }
          });
          // Re-enable after a short delay (menu items should be clickable after tour moves on)
          setTimeout(() => {
            allMenuItems.forEach((item: HTMLElement) => {
              item.style.pointerEvents = '';
            });
          }, 100);
          
          this.positionOverlayForTarget(menuItem);
          return;
        }
      }
    }
    
    // Only position overlay if target exists
    if (target) {
      this.positionOverlayForTarget(target);
    } else {
      // Target doesn't exist, skip to next step
      console.warn(`Guided tour: Element ${this.currentStep.selector} not found, skipping step`);
      this.goToNext();
    }
  }

  private waitForModalAndPosition(modalType: string) {
    const maxAttempts = 10;
    let attempts = 0;
    const checkModal = () => {
      attempts++;
      const modal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (modal) {
        // Find the modal title or first element
        let target: HTMLElement | null = null;
        if (modalType === 'upload-own-version') {
          target = modal.querySelector('h2[mat-dialog-title]') as HTMLElement;
          if (target && !target.id) {
            target.id = 'upload-own-version-modal-title';
          }
        } else if (modalType === 'view-submissions') {
          // Version history modal title
          target = modal.querySelector('h2[mat-dialog-title]') as HTMLElement;
          if (target && !target.id) {
            target.id = 'view-submissions-modal-title';
          }
        } else if (modalType === 'send-email') {
          target = modal.querySelector('h2[mat-dialog-title], .mat-mdc-dialog-title') as HTMLElement;
          if (target && !target.id) {
            target.id = 'send-email-modal-title';
          }
        }
        if (target) {
          this.positionOverlayForTarget(target);
        } else {
          // Fallback: use modal container
          this.positionOverlayForTarget(modal as HTMLElement);
        }
      } else if (attempts < maxAttempts) {
        setTimeout(checkModal, 200);
      } else {
        // Modal didn't open, skip to next step
        this.goToNext();
      }
    };
    checkModal();
  }

  private positionOverlayForTarget(target: HTMLElement) {
    // Check if target exists
    if (!target) {
      console.warn('Guided tour: Target element is null, skipping positioning');
      this.goToNext();
      return;
    }

    const overlay = document.getElementById(this.constants.OverlayId);
    if (!overlay) { return; }

    // Ensure overlay is in the DOM (should already be there from template, but check)
    // Only move to body if it's not already there and not already a child of body
    try {
      if (!overlay.parentElement) {
        // Element was removed, re-append to body
        document.body.appendChild(overlay);
      } else if (overlay.parentElement !== document.body && overlay.parentElement !== document.documentElement) {
        // Element is in wrong parent, move to body
        overlay.parentElement.removeChild(overlay);
        document.body.appendChild(overlay);
      }
    } catch {}

    // Ensure overlay has proper positioning
    overlay.style.position = 'fixed';
    overlay.style.visibility = 'hidden';
    overlay.style.display = 'block';
    overlay.style.left = '0px';
    overlay.style.top = '0px';
    overlay.style.right = 'unset';
    overlay.style.bottom = 'unset';
    overlay.style.margin = '0';

    // Wait for next frame to ensure accurate measurements
    requestAnimationFrame(() => {
      // Double-check target still exists (it might have been removed)
      if (!target || !document.contains(target)) {
        console.warn('Guided tour: Target element no longer exists, skipping positioning');
        this.goToNext();
        return;
      }

      const targetRect = target.getBoundingClientRect();
      const overlayRect = overlay.getBoundingClientRect();
      const margin = 12;

      // Focus area tuning: for native file inputs, the actionable "Choose File" button
      // is usually on the left side of the control. Use a narrower virtual rect that
      // covers that button area so the arrow points precisely there on large screens.
      const isFileInput = (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'file') || target.id === 'upload-modal-document-upload-guided';
      const rect = (() => {
        if (!isFileInput) return targetRect;
        const buttonWidth = Math.min(220, Math.max(110, targetRect.width * 0.35));
        return {
          left: targetRect.left,
          top: targetRect.top,
          right: targetRect.left + buttonWidth,
          bottom: targetRect.bottom,
          width: buttonWidth,
          height: targetRect.height
        } as any;
      })();

      // Determine initial best placement (right, left, bottom, top)
      const canPlaceRight = rect.right + margin + overlayRect.width <= window.innerWidth - 10;
      const canPlaceLeft = rect.left - margin - overlayRect.width >= 10;
      const canPlaceBottom = rect.bottom + margin + overlayRect.height <= window.innerHeight - 10;
      const canPlaceTop = rect.top - margin - overlayRect.height >= 10;

      let left = 0;
      let top = 0;
      let arrow: 'lt' | 'rt' | 'top' | 'bottom' | null = null;
      let usedPreferredPlacement = false;
      const pref: 'right' | 'left' | 'top' | 'bottom' | undefined = (this.currentStep as any)?.preferredPlacement;
      const tryPlace = (side: 'right' | 'left' | 'top' | 'bottom'): boolean => {
        if (side === 'right' && canPlaceRight) {
          left = rect.right + margin;
          top = rect.top + (rect.height - overlayRect.height) / 2;
          arrow = 'lt';
          return true;
        }
        if (side === 'left' && canPlaceLeft) {
          left = rect.left - margin - overlayRect.width;
          top = rect.top + (rect.height - overlayRect.height) / 2;
          arrow = 'rt';
          return true;
        }
        if (side === 'bottom' && canPlaceBottom) {
          left = rect.left + (rect.width - overlayRect.width) / 2;
          top = rect.bottom + margin;
          arrow = 'top';
          return true;
        }
        if (side === 'top' && canPlaceTop) {
          left = rect.left + (rect.width - overlayRect.width) / 2;
          top = rect.top - margin - overlayRect.height;
          arrow = 'bottom';
          return true;
        }
        return false;
      };

      // Prefer configured side if available
      if (pref && tryPlace(pref)) {
        usedPreferredPlacement = true;
      } else if (canPlaceRight) {
        left = rect.right + margin;
        top = rect.top + (rect.height - overlayRect.height) / 2;
        arrow = 'lt';
      } else if (canPlaceLeft) {
        left = rect.left - margin - overlayRect.width;
        top = rect.top + (rect.height - overlayRect.height) / 2;
        arrow = 'rt';
      } else if (canPlaceBottom) {
        left = rect.left + (rect.width - overlayRect.width) / 2;
        top = rect.bottom + margin;
        arrow = 'top';
      } else if (canPlaceTop) {
        left = rect.left + (rect.width - overlayRect.width) / 2;
        top = rect.top - margin - overlayRect.height;
        arrow = 'bottom';
      } else {
        // Fallback: center in viewport
        left = (window.innerWidth - overlayRect.width) / 2;
        top = (window.innerHeight - overlayRect.height) / 2;
        arrow = null;
      }

      // Store initial arrow direction if using preferred placement
      const initialArrow = arrow;

      // Clamp to viewport
      left = Math.max(10, Math.min(window.innerWidth - overlayRect.width - 10, left));
      top = Math.max(10, Math.min(window.innerHeight - overlayRect.height - 10, top));

      // Re-evaluate arrow after clamping, but preserve preferred placement if it was used
      const finalOverlay = { left, top, right: left + overlayRect.width, bottom: top + overlayRect.height };
      
      // If we used preferred placement, keep the arrow direction consistent
      // Only recalculate if preferred placement wasn't used or if the target is very far
      if (!usedPreferredPlacement || !initialArrow) {
        // Compute centers for robust direction selection
        const overlayCenterX = finalOverlay.left + overlayRect.width / 2;
        const overlayCenterY = finalOverlay.top + overlayRect.height / 2;
        const targetCenterX = rect.left + rect.width / 2;
        const targetCenterY = rect.top + rect.height / 2;
        const dx = targetCenterX - overlayCenterX;
        const dy = targetCenterY - overlayCenterY;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);
        if (absDx < 4 && absDy < 4) {
          arrow = null; // essentially centered, no arrow
        } else if (absDx >= absDy) {
          // Horizontal relationship dominates
          arrow = dx > 0 ? 'rt' : 'lt';
        } else {
          // Vertical relationship dominates
          arrow = dy > 0 ? 'top' : 'bottom';
        }
      } else {
        // Keep the preferred arrow direction
        arrow = initialArrow;
      }
      
      // Verify the arrow still makes sense (target should be on the correct side)
      if (arrow) {
        const distanceToSide = (() => {
          if (arrow === 'rt') return Math.abs(finalOverlay.right - rect.left);
          if (arrow === 'lt') return Math.abs(finalOverlay.left - rect.right);
          if (arrow === 'top') return Math.abs(finalOverlay.top - rect.bottom);
          if (arrow === 'bottom') return Math.abs(finalOverlay.bottom - rect.top);
          return Infinity;
        })();
        // If the distance is too large (over 100px), the arrow might be pointing wrong way
        if (distanceToSide > 100) {
          // Recalculate based on actual positions
          const overlayCenterX = finalOverlay.left + overlayRect.width / 2;
          const overlayCenterY = finalOverlay.top + overlayRect.height / 2;
          const targetCenterX = rect.left + rect.width / 2;
          const targetCenterY = rect.top + rect.height / 2;
          const dx = targetCenterX - overlayCenterX;
          const dy = targetCenterY - overlayCenterY;
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);
          if (absDx >= absDy) {
            arrow = dx > 0 ? 'rt' : 'lt';
          } else {
            arrow = dy > 0 ? 'top' : 'bottom';
          }
        }
      }

      overlay.style.left = `${left}px`;
      overlay.style.top = `${top}px`;
      overlay.style.visibility = 'visible';
      this.arrowPosition = arrow;

      // Position hotspot beacon over target element
      // IMPORTANT: For menu items, we don't want the beacon to be clickable
      // because it might trigger the menu item's click handler
      const beacon = document.getElementById('sl-demoplayer-hotspot-click-area');
      if (beacon) {
        beacon.style.position = 'fixed';
        beacon.style.left = `${rect.left}px`;
        beacon.style.top = `${rect.top}px`;
        beacon.style.width = `${rect.width}px`;
        beacon.style.height = `${rect.height}px`;
        beacon.style.display = 'block';
        
        // If this is a menu item step that doesn't require clicking, disable pointer events
        // to prevent accidentally triggering the menu item's click handler
        if ((this.currentStep as any).requiresMenuOpen && !(this.currentStep as any).clickMenuItem) {
          beacon.style.pointerEvents = 'none';
        } else {
          beacon.style.pointerEvents = 'auto';
        }
      }

      this.guidedTourHighlightElement(true);
    });
  }

  guidedTourHighlightElement(highlight: boolean) {
    const element = document.getElementById(this.currentStep.selector);
    if (!element) return;
    if (highlight) {
      element.classList.add('highlight-element');
    } else {
      element.classList.remove('highlight-element');
    }
  }

  private cleanupAllHighlights() {
    // Remove highlight from all elements that might have been highlighted
    const allHighlighted = document.querySelectorAll('.highlight-element');
    allHighlighted.forEach(el => el.classList.remove('highlight-element'));
  }

  private closeOpenModal(attempt = 0) {
    // Close any open modal (e.g. upload modal)
    try {
      const modal = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
      if (!modal) {
        return;
      }

      const closeButton = modal.querySelector('button[mat-icon-button].close-button, button[aria-label*="close" i], button[aria-label*="Cancel" i]');
      if (closeButton) {
        (closeButton as HTMLElement).click();
      } else {
        // Fallback: press Escape on the modal if no close button is found
        const dialog = modal.querySelector('[role="dialog"]') as HTMLElement;
        if (dialog) {
          dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        }
      }

      // If modal still exists after a short delay, retry (up to a few times)
      if (attempt < 5) {
        setTimeout(() => {
          const stillOpen = document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
          if (stillOpen) {
            this.closeOpenModal(attempt + 1);
          }
        }, 150);
      }
    } catch {}
  }

  endTour() {
    this.guidedTourHighlightElement(false);
    this.cleanupAllHighlights(); // Ensure all highlights are removed

    // Close any open modal before ending the tour
    this.closeOpenModal();

    this.tourService.end();
    this.showBackdrop = false;
  }

  goToStep(number: number) {
    this.guidedTourHighlightElement(false);
    this.tourService.goTo(number);
  }

  goToNext() {
    this.guidedTourHighlightElement(false);
    const previousStep = this.currentStep as any;

    const proceed = () => {
      this.tourService.next();
    };

    // Cross-route navigation on Next (e.g., to My Profile)
    if (previousStep && previousStep.navigateToOnNext) {
      // Close modal and menu if open for a clean transition
      this.closeOpenModal();
      const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
      if (menuPanel) {
        const backdrop = document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null;
        if (backdrop) { backdrop.click(); }
      }

      const route = previousStep.navigateToOnNext;
      const nextKey = previousStep.startTourKeyOnNext || 'my-profile';

      // End current tour before navigating
      this.tourService.end();

      this.router.navigateByUrl(route).then(() => {
        // Give the route time to render DOM; start the next tour
        setTimeout(() => this.tourService.startTourForRoute(nextKey), 300);
      });
      return;
    }

    // If this is the last step (post-filtered) and a fallback navigation is provided, use it
    if (previousStep && previousStep.navigateToOnNextIfLast && this.currentStep.stepCount === (this.totalStepCount - 1)) {
      this.closeOpenModal();
      const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
      if (menuPanel) {
        const backdrop = document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null;
        if (backdrop) { backdrop.click(); }
      }

      const route = previousStep.navigateToOnNextIfLast;
      const nextKey = previousStep.startTourKeyOnNextIfLast || previousStep.startTourKeyOnNext || 'my-profile';

      this.tourService.end();
      this.router.navigateByUrl(route).then(() => {
        setTimeout(() => this.tourService.startTourForRoute(nextKey), 300);
      });
      return;
    }

    if (previousStep && previousStep.closeModalOnNext) {
      this.closeOpenModal();

      const afterClose = () => {
        if (previousStep.openMenuAfterNext) {
          const triggerSelector = previousStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
          const trigger = document.getElementById(triggerSelector);
          if (trigger) {
            (trigger as HTMLElement).click();
          }
          setTimeout(proceed, 250);
        } else if (previousStep.openModalOnNext && previousStep.openModalMenuItemId) {
          const triggerSelector = previousStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
          const trigger = document.getElementById(triggerSelector);
          if (!document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel') && trigger) {
            (trigger as HTMLElement).click();
          }
          const attemptOpenModal = (attempt = 0) => {
            const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
            const menuItem = menuPanel?.querySelector(`#${previousStep.openModalMenuItemId}`) as HTMLElement;
            if (menuItem) {
              menuItem.click();
              setTimeout(proceed, 350);
            } else if (attempt < 5) {
              setTimeout(() => attemptOpenModal(attempt + 1), 150);
            } else {
              proceed();
            }
          };
          setTimeout(() => attemptOpenModal(), 150);
        } else {
          proceed();
        }
      };

      setTimeout(afterClose, 250);
      return;
    }

    if (previousStep && previousStep.openMenuAfterNext) {
      const triggerSelector = previousStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
      const trigger = document.getElementById(triggerSelector);
      if (trigger) {
        (trigger as HTMLElement).click();
      }
      setTimeout(proceed, 250);
      return;
    }

    if (previousStep && previousStep.openModalOnNext && previousStep.openModalMenuItemId) {
      const triggerSelector = previousStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
      const trigger = document.getElementById(triggerSelector);
      if (!document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel') && trigger) {
        (trigger as HTMLElement).click();
      }

      const attemptOpenModal = (attempt = 0) => {
        const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
        const menuItem = menuPanel?.querySelector(`#${previousStep.openModalMenuItemId}`) as HTMLElement;
        if (menuItem) {
          menuItem.click();
          setTimeout(proceed, 350);
        } else if (attempt < 5) {
          setTimeout(() => attemptOpenModal(attempt + 1), 150);
        } else {
          proceed();
        }
      };

      setTimeout(() => attemptOpenModal(), 150);
      return;
    }

    proceed();
  }

  goToPrevious() {
    this.guidedTourHighlightElement(false);
 
     const prevIndex = this.currentStep?.stepCount !== undefined ? this.currentStep.stepCount - 1 : -1;
     if (prevIndex >= 0) {
       const prevStep = this.steps[prevIndex] as any;
 
       // Case 1: We are currently inside a modal step, and the previous step is a menu highlight step.
       // Smoothly close the modal, open the action menu, then go to previous.
       if ((this.currentStep as any)?.requiresModalOpen && prevStep?.requiresMenuOpen) {
         this.closeOpenModal();
         const triggerId = prevStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
         const trigger = document.getElementById(triggerId) as HTMLElement | null;
 
         const openMenuThenPrev = (attempt = 0) => {
           const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
           if (!menuPanel) {
             if (trigger) { (trigger as HTMLElement).click(); }
             if (attempt < 6) { setTimeout(() => openMenuThenPrev(attempt + 1), 180); return; }
           }
           this.tourService.previous();
         };
 
         setTimeout(() => openMenuThenPrev(), 220);
         return;
       }
 
       // Case 2: The previous step requires a modal. If it's not open, open menu and click the item to reopen it.
       if (prevStep && prevStep.requiresModalOpen) {
         const isModalOpen = !!document.querySelector('.cdk-overlay-pane .mat-mdc-dialog-container');
         if (!isModalOpen && prevStep.reopenModalMenuItem) {
           const trigger = document.getElementById(prevStep.openMenuTriggerSelector || 'adl-action-menu-button-guided') as HTMLElement | null;
 
           const openModalFromMenu = (attempt = 0) => {
             const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
             if (!menuPanel) {
               if (trigger) { (trigger as HTMLElement).click(); }
               if (attempt < 6) { setTimeout(() => openModalFromMenu(attempt + 1), 200); return; }
               this.tourService.previous();
               return;
             }
             const menuItem = (menuPanel as HTMLElement).querySelector(`#${prevStep.reopenModalMenuItem}`) as HTMLElement | null;
             if (menuItem) { menuItem.click(); setTimeout(() => this.tourService.previous(), 300); return; }
             if (attempt < 6) { setTimeout(() => openModalFromMenu(attempt + 1), 150); } else { this.tourService.previous(); }
           };
 
           openModalFromMenu();
           return;
         }
       }
 
       // Case 3: Previous step does not require the menu to be open. Ensure any open menu is closed first.
       if (prevStep && !prevStep.requiresMenuOpen) {
         const menuPanel = document.querySelector('.cdk-overlay-pane .mat-mdc-menu-panel');
         if (menuPanel) {
           const backdrop = document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null;
           if (backdrop) {
             backdrop.click();
           } else {
             const triggerId = prevStep.openMenuTriggerSelector || 'adl-action-menu-button-guided';
             const trigger = document.getElementById(triggerId) as HTMLElement | null;
             if (trigger) { trigger.click(); }
           }
           setTimeout(() => this.tourService.previous(), 180);
           return;
         }
       }
     }
 
     this.tourService.previous();
   }

  ngOnDestroy(): void {
    if (this.$isRunning) this.$isRunning.unsubscribe();
    if (this.$currentStepIndex) this.$currentStepIndex.unsubscribe();
    if (this.$steps) this.$steps.unsubscribe();
    try {
      window.removeEventListener('resize', this.resizeHandler);
      window.removeEventListener('orientationchange', this.resizeHandler);
      window.removeEventListener('scroll', this.scrollHandler, true);
    } catch {}
  }
}


