import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';
import { catchError } from 'rxjs/operators';

@Injectable({
  providedIn: 'root',
})
export class TermsAndConditionsService {
  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService
  ) {}

  getTerms(): Observable<any> {
    const url = 'terms-and-conditions';
    return this.httpClient.get<any>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getTermsForAdmin(): Observable<any> {
    const url = 'terms-and-conditions/admin';
    return this.httpClient.get<any>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateTerms(termsData: any): Observable<any> {
    const url = 'terms-and-conditions';
    return this.httpClient.put<any>(url, termsData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }
} 