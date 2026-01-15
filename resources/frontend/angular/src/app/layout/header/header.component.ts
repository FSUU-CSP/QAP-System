import { DOCUMENT } from '@angular/common';
import {
  Component,
  Inject,
  ElementRef,
  OnInit,
  OnDestroy,
  Renderer2,
  HostListener,
  ChangeDetectorRef,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, first } from 'rxjs/operators';
import { LanguageService } from '@core/services/language.service';
import { WINDOW } from '@core/services/window.service';
import { SecurityService } from '@core/security/security.service';
import { LanguageFlag } from '@core/domain-classes/language-flag';
import { TranslationService } from '@core/services/translation.service';
import { UserAuth } from '@core/domain-classes/user-auth';
import { NotificationService } from 'src/app/notification/notification.service';
import { UserNotification } from '@core/domain-classes/notification';
import { Direction } from '@angular/cdk/bidi';
import { GuidedTourService } from 'src/app/guided-tour/guided-tour.service';
import { ToastrService } from 'ngx-toastr';
import { MatDialog } from '@angular/material/dialog';
import { DocumentService } from 'src/app/document/document.service';
import { DocumentVersionHistoryComponent } from 'src/app/document/document-version-history/document-version-history.component';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
})
export class HeaderComponent implements OnInit, OnDestroy {
  isNavbarCollapsed = true;
  isNavbarShow = true;
  countryName: string | string[] = [];
  defaultFlag?: string;
  isOpenSidebar?: boolean;
  docElement: HTMLElement | undefined;
  isFullScreen = false;
  appUserAuth: UserAuth = null;
  language: LanguageFlag;
  newNotificationCount = 0;
  notifications: UserNotification[] = [];
  // Refresh notifications occasionally; avoid frequent reload flicker
  notificationRefreshIntervalMs = 300000; // 5 minutes
  logoImage = '';
  isUnReadNotification = false;
  languages: LanguageFlag[] = [];
  direction: Direction;
  private notifTimer: any;
  private lastNotifiedCount: number = -1;
  breadcrumbSegments: Array<{ label: string; url: string }> = [];
  private knownNotificationIds: Set<string> = new Set<string>();
  private didInitNotification = false;

  constructor(
    @Inject(DOCUMENT) private document: Document,
    @Inject(WINDOW) private window: Window,
    private renderer: Renderer2,
    public elementRef: ElementRef,
    private router: Router,
    public languageService: LanguageService,
    private securityService: SecurityService,
    private translationService: TranslationService,
    private cd: ChangeDetectorRef,
    private notificationService: NotificationService,
    private guidedTour: GuidedTourService,
    private toastr: ToastrService,
    private dialog: MatDialog,
    private documentService: DocumentService
  ) {}

  @HostListener('window:scroll', [])
  onWindowScroll() {
    this.window.pageYOffset ||
      this.document.documentElement.scrollTop ||
      this.document.body.scrollTop ||
      0;
    // if (offset > 50) {
    //   this.isNavbarShow = true;
    // } else {
    //   this.isNavbarShow = false;
    // }
  }
  @HostListener('window:focus', [])
  onWindowFocus() {
    // Refresh notifications when the window/tab regains focus
    this.getNotification();
  }
  ngOnInit() {
    this.setTopLogAndName();
    this.getNotification();
    this.setDefaultLanguage();
    this.companyProfileSubscription();
    this.getLangDir();
    // Build breadcrumb on navigation changes
    this.router.events.subscribe((evt) => {
      // Only update on successful navigation end
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((evt as any)?.urlAfterRedirects !== undefined) {
        const url = (evt as any).urlAfterRedirects || this.router.url || '/';
        this.buildBreadcrumb(url);
      }
    });
    // Initial breadcrumb
    this.buildBreadcrumb(this.router.url || '/');
    // Live update for bell count when unread comments are marked read in other views
    window.addEventListener('notif-decrement', (e: any) => {
      const dec = e?.detail?.decrement || 1;
      this.newNotificationCount = Math.max(0, (this.newNotificationCount || 0) - dec);
      this.isUnReadNotification = this.newNotificationCount > 0;
      this.cd.detectChanges();
    });
  }

  ngOnDestroy() {
    if (this.notifTimer) {
      clearTimeout(this.notifTimer);
    }
  }

  getLangDir() {
    this.translationService.lanDir$.subscribe((c: Direction) => {
      this.direction = c;
    });
  }

  companyProfileSubscription() {
    this.securityService.companyProfile.subscribe((profile) => {
      if (profile) {
        this.logoImage = profile.logoUrl;
        this.languages = profile.languages;
        this.setDefaultLanguage();
      }
    });
  }

  setDefaultLanguage() {
    const lang = this.translationService.getSelectedLanguage();
    if (lang) {
      this.setLanguageWithRefresh(lang);
    }
  }

  setLanguageWithRefresh(lang: string) {
    const selecedLanguage = this.languages.find((c) => c.code == lang);
    this.languages.forEach((language: LanguageFlag) => {
      if (language.code === lang) {
        language.active = true;
      } else {
        language.active = false;
      }
    });
    this.translationService.setLanguage(selecedLanguage);
    this.defaultFlag = this.languages.find((c) => c.code == lang)?.imageUrl;
  }

  setNewLanguageRefresh(lang: LanguageFlag) {
    this.translationService.setLanguage(lang).subscribe((response) => {
      this.setLanguageWithRefresh(response['LANGUAGE']);
      window.location.reload();
    });
  }

  setTopLogAndName() {
    this.securityService.SecurityObject.subscribe((c) => {
      if (c) {
        this.appUserAuth = c;
      }
    });
  }

  getNotification() {
    if (!this.securityService.isUserAuthenticate()) {
      return;
    }

    // Clear any pending refresh before issuing a new one
    if (this.notifTimer) {
      clearTimeout(this.notifTimer);
      this.notifTimer = null;
    }

    this.notificationService
      .getNotification()
      .subscribe({
        next: (notifications: UserNotification[]) => {
          this.newNotificationCount = notifications.filter((c) => !c.isRead).length;
          this.notifications = notifications;
          this.isUnReadNotification = this.notifications.some((n) => !n.isRead);
          this.cd.detectChanges();
          // Toast for newly arrived unread notifications (skip on first load)
          const newUnread = notifications.filter(
            (n) => !n.isRead && !!n.id && !this.knownNotificationIds.has(n.id)
          );
          if (this.didInitNotification && newUnread.length > 0) {
            const maxToasts = Math.min(3, newUnread.length);
            for (let i = 0; i < maxToasts; i++) {
              const n = newUnread[i];
              const htmlMessage = this.formatNotificationMessage(n?.message || '');
              this.toastr.info(
                htmlMessage || 'You have a new notification.',
                'New notification',
                {
                  timeOut: 5000,
                  positionClass: 'toast-bottom-right',
                  enableHtml: true
                }
              );
            }
            if (newUnread.length > maxToasts) {
              this.toastr.info(
                `You have ${newUnread.length - maxToasts} more new notifications.`,
                'New notifications',
                { timeOut: 4000, positionClass: 'toast-bottom-right' }
              );
            }
          }
          // Update known ids after showing toasts
          this.knownNotificationIds = new Set(
            notifications.filter((n) => !!n?.id).map((n) => n.id)
          );
          this.didInitNotification = true;
          // Notify lists only when the unread count actually changes
          if (this.lastNotifiedCount !== this.newNotificationCount) {
            this.lastNotifiedCount = this.newNotificationCount;
            try { window.dispatchEvent(new CustomEvent('notif-refresh')); } catch {}
          }
          // Schedule the next refresh
          this.notifTimer = setTimeout(
            () => this.getNotification(),
            this.notificationRefreshIntervalMs
          );
        },
        error: (err) => {
          // No periodic backoff; rely on focus/manual refresh/events
          // still schedule a refresh to recover gracefully
          this.notifTimer = setTimeout(
            () => this.getNotification(),
            this.notificationRefreshIntervalMs
          );
        }
      });
  }

  /**
   * Strip internal tokens like " v:{uuid}" that are used for deep-linking,
   * while keeping any server-provided HTML formatting like <b>name</b>.
   */
  private formatNotificationMessage(message: string): string {
    if (!message) {
      return '';
    }
    // Remove trailing deep-link tokens:
    // - version: " v:63586dac-3a6e-463d-82f1-3029867eed27"
    // - reminder: " r:63586dac-3a6e-463d-82f1-3029867eed27"
    return message
      .replace(/\s*v:[0-9a-f-]{36}\b/gi, '')
      .replace(/\s*r:[0-9a-f-]{36}\b/gi, '');
  }
  getDisplayMessage(n: UserNotification): string {
    return this.formatNotificationMessage(n?.message || '');
  }

  markAllAsReadNotification() {
    this.notificationService.markAllAsRead().subscribe(() => {
      this.getNotification();
    });
  }

  mobileMenuSidebarOpen(event: Event, className: string) {
    const hasClass = (event.target as HTMLInputElement).classList.contains(
      className
    );
    if (hasClass) {
      this.renderer.removeClass(this.document.body, className);
    } else {
      this.renderer.addClass(this.document.body, className);
    }
  }

  callSidemenuCollapse() {
    const hasClass = this.document.body.classList.contains('side-closed');
    if (hasClass) {
      this.renderer.removeClass(this.document.body, 'side-closed');
      this.renderer.removeClass(this.document.body, 'submenu-closed');
    } else {
      this.renderer.addClass(this.document.body, 'side-closed');
      this.renderer.addClass(this.document.body, 'submenu-closed');
    }
  }

  viewNotification(notification: UserNotification) {
    if (!notification.isRead) {
      this.markAsReadNotification(notification.id);
    }

    const msg = (notification?.message || '').toLowerCase();
    const isComment = msg.indexOf('commented') > -1 || msg.indexOf('comment') > -1;
    const isReminder = msg.indexOf('reminder') > -1;
    const hasDoc = !!notification?.documentId;

    if (isReminder) {
      // Navigate to dashboard (calendar view) and open specific reminder if provided
      const rMatch = (notification?.message || '').match(/r:([0-9a-f-]{36})/i);
      const reminderId = rMatch ? rMatch[1] : null;
      if (reminderId) {
        this.router.navigate(['/dashboard'], { queryParams: { reminderId } });
    } else {
        this.router.navigate(['/dashboard']);
      }
      return;
    }

    if (hasDoc) {
      if (isComment) {
        // Open View Submissions (version history) for the document
        this.documentService.getDocument(notification.documentId as any).subscribe((doc: any) => {
          try {
            const verMatch = (notification?.message || '').match(/v:([0-9a-f-]{36})/i);
            const openCommentForVersionId = verMatch ? verMatch[1] : null;
            const baseData = { id: notification.documentId, ...(doc || {}) };
            this.dialog.open(DocumentVersionHistoryComponent, {
              width: '80vw',
              height: '80vh',
              data: openCommentForVersionId
                ? { ...baseData, openCommentForVersionId }
                : { ...baseData, openCommentOnFirst: true }
            });
          } catch {}
        }, () => {
          // Fallback: navigate to documents page if fetch fails
          this.router.navigate(['/documents']);
        });
        return;
      }
      // Default for other document-related notifications: open View Submissions as well
      this.documentService.getDocument(notification.documentId as any).subscribe((doc: any) => {
        try {
          this.dialog.open(DocumentVersionHistoryComponent, {
            width: '80vw',
            height: '80vh',
            data: doc
          });
        } catch {}
      }, () => this.router.navigate(['/documents']));
      return;
    }

    // Non-document notifications
    this.router.navigate(['reminders']);
  }

  markAsReadNotification(id) {
    this.notificationService.markAsRead(id).subscribe(() => {
      this.getNotification();
    });
  }

  onProfileClick() {
    this.router.navigate(['account-profile']);
  }

  logout() {
    this.securityService.logout();
  }

  startGlobalDemo() {
    const targetRoute = '/assigned-documents';
    const current = (this.router.url || '/').split('?')[0].split('#')[0];

    this.guidedTour.end();

    const startTour = () => {
      setTimeout(() => this.guidedTour.startTourForRoute('assigned-documents'), 200);
    };

    if (current === targetRoute) {
      startTour();
    } else {
      this.router.navigateByUrl(targetRoute).then(() => startTour());
    }
  }

  private buildBreadcrumb(url: string) {
    const segments = (url || '/')
      .split('?')[0]
      .split('#')[0]
      .split('/')
      .filter(Boolean);
    const crumbs: Array<{ label: string; url: string }> = [];
    let path = '';
    segments.forEach((seg, idx) => {
      path += '/' + seg;
      const label = this.formatSegment(seg);
      crumbs.push({ label, url: path });
    });
    this.breadcrumbSegments = crumbs;
    this.cd.detectChanges();
  }

  private formatSegment(seg: string): string {
    return (seg || '')
      .replace(/-/g, ' ')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^\w/, (c) => c.toUpperCase());
  }
}
