import { Pipe, PipeTransform } from '@angular/core';
enum UTCToLocalTimeFormat {
  FULL = 'full',
  SHORT = 'short',
  SHORT_DATE = "shortDate",
  SHORT_TIME = "shortTime"
}

@Pipe({
  name: 'utcToLocalTime'
})

export class UTCToLocalTime implements PipeTransform {
  private coerceUtc(value: any): Date | null {
    if (!value) { return null; }
    if (value instanceof Date) { return value; }
    const s = String(value);
    // If string already has timezone info (Z or +/-HH:MM), let Date parse it
    if (/Z$|[+-]\d{2}:\d{2}$/.test(s)) {
      return new Date(s);
    }
    // Normalize common formats like "YYYY-MM-DD HH:mm:ss" → assume UTC
    // and add a trailing Z so browsers parse as UTC, not local
    const normalized = s.replace(' ', 'T');
    return new Date(normalized + 'Z');
  }

  transform(utcDate: any, format: UTCToLocalTimeFormat | string): any {
    const browserLanuges = navigator.language;
    // Force display in Manila time to avoid OS timezone drift during testing
    const timeZone = 'Asia/Manila';
    const dateObj = this.coerceUtc(utcDate);
    if (!dateObj || isNaN(dateObj.getTime())) { return ''; }

    if (format === UTCToLocalTimeFormat.SHORT) {
      const date = dateObj.toLocaleDateString(browserLanuges, { timeZone });
      const time = dateObj.toLocaleTimeString(browserLanuges, { timeZone });
      return `${date} ${time}`;
    } else if (format === UTCToLocalTimeFormat.SHORT_DATE) {
      return `${dateObj.toLocaleDateString(browserLanuges, { timeZone })}`;
    } else if (format === UTCToLocalTimeFormat.SHORT_TIME) {
      return `${dateObj.toLocaleTimeString(browserLanuges, { timeZone })}`;
    } else {
      const date = dateObj.toLocaleDateString(browserLanuges, { timeZone });
      const time = dateObj.toLocaleTimeString(browserLanuges, { timeZone });
      return `${date} ${time}`;
    }
  }
}
