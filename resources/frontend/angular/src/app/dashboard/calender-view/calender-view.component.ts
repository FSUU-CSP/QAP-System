import { Component, OnInit } from '@angular/core';
import { CalenderReminderDto } from '@core/domain-classes/calender-reminder';
import { CalendarEvent, CalendarView } from 'angular-calendar';
import { isSameDay, isSameMonth, parseISO } from 'date-fns';
import { DashboradService } from '../dashboard.service';
import { MatDialog } from '@angular/material/dialog';
import { ReminderDetailComponent } from '@shared/reminder-detail/reminder-detail.component';
import { ActivatedRoute } from '@angular/router';
import { CommonService } from '@core/services/common.service';

@Component({
  selector: 'app-calender-view',
  templateUrl: './calender-view.component.html',
  styleUrls: ['./calender-view.component.css'],
})
export class CalenderViewComponent implements OnInit {
  view: CalendarView = CalendarView.Month;
  viewDate: Date = new Date();
  activeDayIsOpen = false;
  CalendarView = CalendarView;
  events: CalendarEvent[] = [];
  isProcessing = false;
  constructor(
    private dashboardService: DashboradService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private commonService: CommonService
  ) {}

  ngOnInit(): void {
    const currentDate = new Date();
    this.gerReminders(currentDate.getMonth() + 1, currentDate.getFullYear());
    // Listen for reminderId query param to deep-link from bell notification
    this.route.queryParamMap.subscribe((params) => {
      const reminderId = params.get('reminderId');
      if (reminderId) {
        // Optionally set the calendar view to the reminder start date for context
        this.commonService.getMyReminder(reminderId).subscribe((rem: any) => {
          try {
            if (rem?.startDate) {
              const d = new Date(rem.startDate);
              if (!isNaN(d.getTime())) {
                this.viewDate = d;
              }
            }
          } catch {}
          this.openReminderDialog(reminderId);
        }, () => this.openReminderDialog(reminderId));
      }
    });
  }

  viewDateChange(event: Date) {
    this.activeDayIsOpen = false;
    this.gerReminders(event.getMonth() + 1, event.getFullYear());
  }

  dayClicked({ date, events }: { date: Date; events: CalendarEvent[] }): void {
    if (isSameMonth(date, this.viewDate)) {
      if (
        (isSameDay(this.viewDate, date) && this.activeDayIsOpen === true) ||
        events.length === 0
      ) {
        this.activeDayIsOpen = false;
      } else {
        this.activeDayIsOpen = true;
      }
      this.viewDate = date;
    }
  }

  handleEvent(action: string, event: CalendarEvent): void {
    this.openReminderDialog(String(event.id));
  }

  gerReminders(month: number, year: number) {
    this.isProcessing = true;
    this.events = [];
    this.dashboardService.getReminders(month, year).subscribe(
      (results: CalenderReminderDto[]) => {
        this.isProcessing = false;
        this.addEvent(results);
      },
      () => (this.isProcessing = false)
    );
  }

  addEvent(calenterReminder: CalenderReminderDto[]) {
    const event = calenterReminder.map((c) => {
      c.start = parseISO(c.start.toString());
      c.end = parseISO(c.end.toString());
      return c;
    });
    this.events = this.events.concat(event);
  }

  private openReminderDialog(reminderId: string) {
    try {
      this.dialog.open(ReminderDetailComponent, {
        data: reminderId,
        width: '80vw',
      });
    } catch {}
  }
}
