import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Folder } from '@core/domain-classes/folder';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class FolderService {
  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService
  ) {}

  getAllFolders(): Observable<Folder[]> {
    const url = `folder`;
    return this.httpClient.get<Folder[]>(url);
  }

  getRootFolders(): Observable<Folder[]> {
    const url = `folder`;
    return this.httpClient.get<Folder[]>(url);
  }

  getFolderTree(parentId?: string): Observable<Folder[]> {
    const url = parentId ? `folder/tree?parentId=${parentId}` : `folder/tree`;
    return this.httpClient.get<Folder[]>(url);
  }

  getFolderContents(folderId: string): Observable<any> {
    const url = `folder/${folderId}/contents`;
    return this.httpClient.get<any>(url);
  }

  delete(id: string) {
    const url = `folder/${id}`;
    return this.httpClient.delete<void>(url);
  }

  update(folder: Folder) {
    const url = `folder/${folder.id}`;
    return this.httpClient.put<Folder>(url, folder);
  }

  add(folder: Folder) {
    const url = 'folder';
    return this.httpClient
      .post<Folder>(url, folder)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  moveFolder(folderId: string, newParentId?: string) {
    const url = `folder/${folderId}/move`;
    return this.httpClient.post<void>(url, { newParentId });
  }

  searchFolders(query: string) {
    const url = `folder/search?q=${encodeURIComponent(query)}`;
    return this.httpClient.get<Folder[]>(url);
  }

  getAllFoldersForDropDown() {
    const url = `folder/dropdown`;
    return this.httpClient.get<Folder[]>(url);
  }
}
