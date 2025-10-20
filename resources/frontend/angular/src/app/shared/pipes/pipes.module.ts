import { NgModule, Pipe, PipeTransform } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TruncatePipe } from './truncate.pipe';
import { ReminderFrequencyPipe } from './reminder-frequency.pipe';
import { UTCToLocalTime } from './utc-to-localtime.pipe';
import { Department } from '@core/domain-classes/user';

@Pipe({ name: 'deptName' })
export class DeptNamePipe implements PipeTransform {
  transform(departments: Department[] | any[], id: string | null): string {
    if (!departments || !Array.isArray(departments) || !id) return '';
    const match = departments.find((d: any) => d && d.id === id);
    return (match && match.name) ? match.name : '';
  }
}

@NgModule({
  declarations: [TruncatePipe, ReminderFrequencyPipe, UTCToLocalTime, DeptNamePipe],
  imports: [CommonModule],
  exports: [TruncatePipe, ReminderFrequencyPipe, UTCToLocalTime, DeptNamePipe],
})
export class PipesModule {}
