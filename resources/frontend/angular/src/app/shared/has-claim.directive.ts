import { Directive, Input, OnDestroy, OnInit, TemplateRef, ViewContainerRef } from '@angular/core';
import { SecurityService } from '../core/security/security.service';
import { Subscription } from 'rxjs';

@Directive({
  // tslint:disable-next-line: directive-selector
  selector: '[hasClaim]'
})
export class HasClaimDirective implements OnInit, OnDestroy {
  private claim: any;
  private sub: Subscription;
  @Input() set hasClaim(claimType: any) {
    this.claim = claimType;
    this.updateView();
  }

  constructor(
    private templateRef: TemplateRef<any>,
    private viewContainer: ViewContainerRef,
    private securityService: SecurityService) { }

  ngOnInit(): void {
    // React to auth changes (e.g., token refresh after permission updates)
    this.sub = this.securityService.SecurityObject.subscribe(() => {
      this.updateView();
    });
  }

  ngOnDestroy(): void {
    if (this.sub) this.sub.unsubscribe();
  }

  private updateView(): void {
    if (this.securityService.hasClaim(this.claim)) {
      this.viewContainer.clear();
      this.viewContainer.createEmbeddedView(this.templateRef);
    } else {
      this.viewContainer.clear();
    }
  }
}
