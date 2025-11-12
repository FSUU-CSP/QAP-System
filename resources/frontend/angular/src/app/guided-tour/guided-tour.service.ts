import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { SecurityService } from '@core/security/security.service';
import {
  GUIDED_TOUR_REGISTRY,
  GuidedTourStep,
  TourKey
} from './guided-tour.constants';

@Injectable({ providedIn: 'root' })
export class GuidedTourService {
  private steps: GuidedTourStep[] = [];
  private tourKey: TourKey | null = null;

  // Public observables for the component
  public readonly isRunning$ = new BehaviorSubject<boolean>(false);
  public readonly currentStepIndex$ = new BehaviorSubject<number>(-1);
  public readonly steps$ = new BehaviorSubject<GuidedTourStep[]>([]);

  constructor(private securityService: SecurityService) {}

  startTourForRoute(routeKey: TourKey, attempt = 0): void {
    const MAX_ATTEMPTS = 20;

    this.tourKey = routeKey;
    const rawSteps = GUIDED_TOUR_REGISTRY[routeKey] || [];
    // Claim-aware filtering
    const filtered = rawSteps.filter((s) =>
      this.isStepAllowedByClaim(s)
    );
    // Include all claim-allowed steps; allow the component to wait for elements as they render
    const existing = filtered;

    if (existing.length === 0) {
      if (attempt < MAX_ATTEMPTS) {
        setTimeout(() => this.startTourForRoute(routeKey, attempt + 1), 200);
      } else {
        this.end();
      }
      return;
    }

    this.steps = existing;
    this.steps$.next(this.steps);
    this.isRunning$.next(true);
    this.currentStepIndex$.next(0);
  }

  goTo(index: number) {
    if (!this.isRunning$.value) return;
    if (index < 0 || index >= this.steps.length) return;
    this.currentStepIndex$.next(index);
  }

  next() {
    if (!this.isRunning$.value) return;
    const idx = this.currentStepIndex$.value + 1;
    if (idx >= this.steps.length) {
      this.end();
    } else {
      this.currentStepIndex$.next(idx);
    }
  }

  previous() {
    if (!this.isRunning$.value) return;
    const idx = this.currentStepIndex$.value - 1;
    if (idx < 0) {
      // Already at first step, do nothing or wrap to last
      return;
    }
    this.currentStepIndex$.next(idx);
  }

  end() {
    this.isRunning$.next(false);
    this.currentStepIndex$.next(-1);
    this.steps = [];
    this.steps$.next([]);
  }

  getCurrentStep(): GuidedTourStep | null {
    const idx = this.currentStepIndex$.value;
    if (idx < 0 || idx >= this.steps.length) return null;
    return this.steps[idx];
  }

  private isStepAllowedByClaim(step: GuidedTourStep): boolean {
    if (!step.requiredClaims) return true;
    return this.securityService.hasClaim(step.requiredClaims);
  }
}


