import { HttpClient, HttpParams, HttpResponse, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentResource } from '@core/domain-classes/document-resource';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonError } from '@core/error-handler/common-error';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Injectable({
  providedIn: 'root',
})
export class DocumentService {
  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService
  ) {}

  updateDocument(
    document: DocumentInfo
  ): Observable<DocumentInfo | CommonError> {
    document.documentMetaDatas = document.documentMetaDatas?.filter(
      (c) => c.metatag
    );

    const url = `document/${document.id}`;
    const headers = new HttpHeaders({ 'X-Show-Loader': '1' });
    return this.httpClient
      .put<DocumentInfo>(url, document, { headers })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  addDocument(document: DocumentInfo): Observable<DocumentInfo | CommonError> {
    document.documentMetaDatas = document.documentMetaDatas?.filter(
      (c) => c.metatag
    );
    const url = `document`;
    const formData = new FormData();
    formData.append('uploadFile', document.fileData);
    formData.append('name', document.name);
    formData.append('categoryId', document.categoryId);
    formData.append('categoryName', document.categoryName);
    formData.append('description', document.description);
    formData.append('location', document.location ?? 'local');
    // formData.append('isAllowDownload', document.isAllowDownload.toString());
    formData.append(
      'documentMetaDatas',
      JSON.stringify(document.documentMetaDatas)
    );
    formData.append(
      'documentRolePermissions',
      JSON.stringify(document.documentRolePermissions ?? [])
    );

    formData.append(
      'documentUserPermissions',
      JSON.stringify(document.documentUserPermissions ?? [])
    );

    formData.append(
      'documentDepartmentPermissions',
      JSON.stringify(document.documentDepartmentPermissions ?? [])
    );

    // Avoid global page loader during uploads; show fine-grained progress in the dialog instead
    return this.httpClient
      .post<DocumentInfo>(url, formData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  deleteDocument(id: string): Observable<void | CommonError> {
    const url = `document/${id}`;
    return this.httpClient
      .delete<void>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  archiveDocument(id: string): Observable<void | CommonError> {
    const url = `document/${id}/archive`;
    return this.httpClient
      .delete<void>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  archiveVersion(versionId: string): Observable<void | CommonError> {
    const url = `documentversion/${versionId}/archive`;
    return this.httpClient
      .delete<void>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getDocument(id: string): Observable<DocumentInfo | CommonError> {
    const url = `document/${id}`;
    return this.httpClient
      .get<DocumentInfo>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getDocuments(
    resource: DocumentResource
  ): Observable<HttpResponse<DocumentInfo[]> | CommonError> {
    const url = `documents`;
    const customParams = new HttpParams()
      .set('fields', resource.fields)
      .set('orderBy', resource.orderBy)
      .set(
        'createDateString',
        resource.createDate ? resource.createDate.toString() : ''
      )
      .set('certificateFrom', resource.certificateFrom || '')
      .set('certificateTo', resource.certificateTo || '')
      .set('pageSize', resource.pageSize.toString())
      .set('skip', resource.skip.toString())
      .set('searchQuery', resource.searchQuery)
      .set('name', resource.name)
      .set('metaTags', resource.metaTags)
      .set('id', resource.id.toString())
      .set('location', resource.location)
      .set('categoryId', resource.categoryId || '')
      .set('departmentId', resource.departmentId || '');

    return this.httpClient
      .get<DocumentInfo[]>(url, {
        params: customParams,
        observe: 'response',
      })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  saveNewVersionDocument(document): Observable<DocumentInfo | CommonError> {
    const url = `documentversion`;
    const formData = new FormData();
    formData.append('uploadFile', document.fileData);
    formData.append('documentId', document.documentId);
    formData.append('location', document.location);
    if (document.hostOrganizer) formData.append('hostOrganizer', document.hostOrganizer);
    if (document.eventDates) formData.append('eventDates', document.eventDates);
    if (document.venue) formData.append('venue', document.venue);
    if (document.originalName) formData.append('originalName', document.originalName);
    // Professional Experience
    formData.append('peInstitution', document.peInstitution ?? '');
    formData.append('peDates', document.peDates ?? '');
    formData.append('peYears', document.peYears ?? '');
    // Other Credentials / Qualifications
    formData.append('ocSchoolAttended', document.ocSchoolAttended ?? '');
    formData.append('ocYearDate', document.ocYearDate ?? '');
    // Community Involvement - On Campus
    formData.append('ciOnRole', document.ciOnRole ?? '');
    formData.append('ciOnInclusiveDates', document.ciOnInclusiveDates ?? '');
    // Community Involvement - Off Campus
    formData.append('ciOffAgencyOrganization', document.ciOffAgencyOrganization ?? '');
    formData.append('ciOffNatureOfActivity', document.ciOffNatureOfActivity ?? '');
    formData.append('ciOffInclusiveDates', document.ciOffInclusiveDates ?? '');
    // Research
    formData.append('resConferenceOrganizer', document.resConferenceOrganizer ?? '');
    formData.append('resVenueDate', document.resVenueDate ?? '');
    // Avoid global page loader during uploads; show fine-grained progress in the dialog instead
    return this.httpClient
      .post<DocumentInfo>(url, formData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  saveOwnVersionDocument(document): Observable<DocumentInfo | CommonError> {
    const url = `documentversion/own`;
    const formData = new FormData();
    formData.append('uploadFile', document.fileData);
    formData.append('documentId', document.documentId);
    formData.append('location', document.location);
    if (document.hostOrganizer) formData.append('hostOrganizer', document.hostOrganizer);
    if (document.eventDates) formData.append('eventDates', document.eventDates);
    if (document.venue) formData.append('venue', document.venue);
    if (document.originalName) formData.append('originalName', document.originalName);
    // TOR fields
    if (document.torDegree) formData.append('torDegree', document.torDegree);
    if (document.torMinorMajor) formData.append('torMinorMajor', document.torMinorMajor);
    if (document.torSchoolAttended) formData.append('torSchoolAttended', document.torSchoolAttended);
    if (document.torYearGraduated) formData.append('torYearGraduated', document.torYearGraduated);
    if (document.torAwardsReceived) formData.append('torAwardsReceived', document.torAwardsReceived);
    if (document.torSpecialOrderNumber) formData.append('torSpecialOrderNumber', document.torSpecialOrderNumber);
    // Creative Efforts fields
    if (document.creTitle) formData.append('creTitle', document.creTitle);
    if (document.creDesignation) formData.append('creDesignation', document.creDesignation);
    if (document.creInclusiveDates) formData.append('creInclusiveDates', document.creInclusiveDates);
    if (document.creVenue) formData.append('creVenue', document.creVenue);
    // Avoid global page loader during uploads; show fine-grained progress in the dialog instead
    return this.httpClient
      .post<DocumentInfo>(url, formData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateVersionFields(versionId: string, fields: any) {
    const url = `documentversion/${versionId}/fields`;
    // Keep UI responsive while persisting extra fields; no global loader
    return this.httpClient
      .post(url, fields)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  replaceVersionFile(versionId: string, payload: { fileData: File, originalName?: string, location?: string, extraData?: any }) {
    const url = `documentversion/${versionId}/replace`;
    const formData = new FormData();
    formData.append('uploadFile', payload.fileData);
    if (payload.originalName) formData.append('originalName', payload.originalName);
    formData.append('location', payload.location || 'local');
    if (payload.extraData) {
      const val = typeof payload.extraData === 'string' ? payload.extraData : JSON.stringify(payload.extraData);
      formData.append('extraData', val);
    }
    return this.httpClient
      .post(url, formData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getDocumentVersion(id: string) {
    const url = `documentversion/${id}`;
    return this.httpClient
      .get<DocumentVersion[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }


  restoreDocumentVersion(id: string, versionId: string) {
    const url = `documentversion/${id}/restore/${versionId}`;
    return this.httpClient
      .post<boolean>(url, {})
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getdocumentMetadataById(id: string) {
    const url = `document/${id}/getMetatag`;
    return this.httpClient
      .get(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }
}
