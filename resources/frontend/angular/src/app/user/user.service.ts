import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';
import { User, Department } from '@core/domain-classes/user';
import { Observable } from 'rxjs';
import { CommonError } from '@core/error-handler/common-error';
import { catchError } from 'rxjs/operators';
import { UserClaim } from '@core/domain-classes/user-claim';

@Injectable({ providedIn: 'root' })
export class UserService {

  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService) { }

  updateUser(user: User): Observable<User | CommonError> {
    const url = `user/${user.id}`;
    return this.httpClient.put<User>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  addUser(user: User): Observable<User | CommonError> {
    const url = `user`;
    return this.httpClient.post<User>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  register(user: any): Observable<any | CommonError> {
    const url = `auth/register`;
    return this.httpClient.post<any>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  sendVerification(user: any): Observable<any | CommonError> {
    const url = `auth/send-verification`;
    return this.httpClient.post<any>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  verifyEmail(userId: string, verificationCode: string): Observable<any | CommonError> {
    const url = `auth/verify-email`;
    return this.httpClient.post<any>(url, { userId, verificationCode })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  resendVerification(email: string): Observable<any | CommonError> {
    const url = `auth/resend-verification`;
    return this.httpClient.post<any>(url, { email })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  deleteUser(id: string): Observable<void | CommonError> {
    const url = `user/${id}`;
    return this.httpClient.delete<void>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getUser(id: string): Observable<User | CommonError> {
    const url = `user/${id}`;
    return this.httpClient.get<User>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getUserPermissions(id: string): Observable<User | CommonError> {
    const url = `user/${id}/permissions`;
    return this.httpClient.get<User>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateUserClaim(userClaims: UserClaim[], userId: string): Observable<User | CommonError> {
    const url = `userClaim/${userId}`;
    return this.httpClient.put<User>(url, { userClaims })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  resetPassword(user: User): Observable<User | CommonError> {
    const url = `user/resetpassword`;
    return this.httpClient.post<User>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  changePassword(user: User): Observable<User | CommonError> {
    const url = `user/changepassword`;
    return this.httpClient.post<User>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateUserProfile(user: User): Observable<User | CommonError> {
    const url = `users/profile`;
    return this.httpClient.put<User>(url, user)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getCurrentUserProfile(): Observable<any | CommonError> {
    const url = `user/profile`;
    return this.httpClient.get<any>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  // Lightweight dropdown for profiles list
  getUserDropdown(): Observable<User[] | CommonError> {
    const url = `user-dropdown`;
    return this.httpClient.get<User[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  // Queryable dropdown for mentions/autocomplete
  getUserDropdownWithQuery(q: string, verifiedOnly: boolean = false): Observable<User[] | CommonError> {
    const params: any = { q };
    if (verifiedOnly) params.verifiedOnly = 'true';
    const query = new URLSearchParams(params).toString();
    const url = `user-dropdown?${query}`;
    return this.httpClient.get<User[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  // Faculty & Staff Profiles summaries (department-scoped server-side) with pagination
  getProfiles(
    filters?: { name?: string; email?: string; departmentId?: string; pageSize?: number; skip?: number }
  ): Observable<any | CommonError> {
    const params: any = {};
    if (filters?.name) params.name = filters.name;
    if (filters?.email) params.email = filters.email;
    if (filters?.departmentId) params.departmentId = filters.departmentId;
    if (typeof filters?.pageSize === 'number') params.pageSize = String(filters.pageSize);
    if (typeof filters?.skip === 'number') params.skip = String(filters.skip);
    const query = new URLSearchParams(params).toString();
    const url = query ? `profiles?${query}` : `profiles`;
    return this.httpClient.get<any[]>(url, { observe: 'response' })
      .pipe(
        // Normalize to { items, totalCount, pageSize, skip }
        // Map here inline to avoid changing many callers
        (source) => new Observable((subscriber) => {
          const subscription = source.subscribe({
            next: (resp: any) => {
              const headers = resp?.headers;
              const totalCount = parseInt(headers?.get('totalCount') || '0', 10);
              const pageSize = parseInt(headers?.get('pageSize') || '10', 10);
              const skip = parseInt(headers?.get('skip') || '0', 10);
              subscriber.next({ items: resp?.body || [], totalCount, pageSize, skip });
              subscriber.complete();
            },
            error: (err) => subscriber.error(err),
          });
          return () => subscription.unsubscribe();
        }),
        catchError(this.commonHttpErrorService.handleError)
      );
  }

  getUserProfile(id: string): Observable<any | CommonError> {
    const url = `user/${id}/profile`;
    return this.httpClient.get<any>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateCurrentUserProfile(profileData: any): Observable<any | CommonError> {
    const url = `user/profile`;
    return this.httpClient.post<any>(url, profileData)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  // Department-related methods
  assignDepartment(userId: string, departmentId: string): Observable<User | CommonError> {
    const url = `user/${userId}/assign-department`;
    return this.httpClient.put<User>(url, { departmentId })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getUsersByDepartment(departmentId: string): Observable<User[] | CommonError> {
    const url = `user/department/${departmentId}`;
    return this.httpClient.get<User[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getDepartments(): Observable<Department[] | CommonError> {
    const url = `departments`;
    return this.httpClient.get<Department[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getPublicDepartments(): Observable<Department[] | CommonError> {
    const url = `departments/public`;
    console.log('UserService: Calling getPublicDepartments with URL:', url);
    return this.httpClient.get<Department[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  createDepartment(department: Department): Observable<Department | CommonError> {
    const url = `departments`;
    return this.httpClient.post<Department>(url, department)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getDepartment(id: string): Observable<Department | CommonError> {
    const url = `departments/${id}`;
    return this.httpClient.get<Department>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  updateDepartment(id: string, department: Department): Observable<Department | CommonError> {
    const url = `departments/${id}`;
    return this.httpClient.put<Department>(url, department)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }
}
