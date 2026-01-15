<?php


use Illuminate\Support\Facades\Route;
use App\Http\Controllers\CategoryController;
// use App\Http\Controllers\FolderController; // Not used
use App\Http\Controllers\AuthController;
use App\Http\Controllers\PagesController;
use App\Http\Controllers\ActionsController;
use App\Http\Controllers\ArchiveDocumentController;
use App\Http\Controllers\CompanyProfileController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DocumentCommentController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\UserClaimController;
use App\Http\Controllers\EmailSMTPSettingController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\DocumentPermissionController;
use App\Http\Controllers\DocumentVersionController;
use App\Http\Controllers\DocumentAuditTrailController;
use App\Http\Controllers\DocumentTokenController;
use App\Http\Controllers\EmailController;
use App\Http\Controllers\LanguageController;
use App\Http\Controllers\RoleUsersController;
use App\Http\Controllers\LoginAuditController;
use App\Http\Controllers\ReminderController;
use App\Http\Controllers\UserNotificationController;
use App\Http\Controllers\DepartmentsController;
use App\Http\Controllers\TermsAndConditionsController;
use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\TwoFactorController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| is assigned the "api" middleware group. Enjoy building your API!
|
*/

Route::controller(AuthController::class)->group(function () {
    Route::post('auth/login', 'login');
    Route::post('auth/logout', 'logout');
    Route::post('auth/register', 'register');
});

// Password reset (public)
Route::controller(PasswordResetController::class)->group(function () {
    Route::post('auth/forgot-password', 'forgot');
    Route::post('auth/reset-password', 'reset');
});

// Email verification routes (no authentication required)
Route::controller(EmailVerificationController::class)->group(function () {
    Route::post('auth/send-verification', 'sendVerification');
    Route::post('auth/verify-email', 'verifyEmail');
    Route::post('auth/resend-verification', 'resendVerification');
});

// Public office viewer endpoint: accepts document id or version id and a token
Route::get('document/{id}/officeviewer', [DocumentController::class, 'officeviewer']);
Route::get('/companyProfile', [CompanyProfileController::class, 'getCompanyProfile']);
Route::get('/departments/public', [UserController::class, 'getPublicDepartments']);


// Token refresh should not be blocked by 'auth' middleware so expired tokens can be refreshed.
Route::post('auth/refresh', [AuthController::class, 'refresh']);

Route::middleware(['auth','single_session'])->group(function () {

    Route::middleware('hasToken:ARCHIVE_DOCUMENT_VIEW_DOCUMENTS')->group(function () {
        Route::get('/archived-documents', [ArchiveDocumentController::class, 'getDocuments']);
    });

    Route::middleware('hasToken:ARCHIVE_DOCUMENT_RESTORE_DOCUMENT')->group(function () {
        Route::put('/archived-documents/{id}/restore', [ArchiveDocumentController::class, 'restoreDocument']);
    });

    Route::middleware('hasToken:SETTING_MANAGE_PROFILE')->group(function () {
        Route::post('/companyProfile', [CompanyProfileController::class, 'updateCompanyProfile']);
    });

    Route::middleware('hasToken:SETTINGS_STORAGE_SETTINGS')->group(function () {
        Route::post('/storage', [CompanyProfileController::class, 'updateStorage']);
    });

    Route::get('/storage', [CompanyProfileController::class, 'getStorage']);

    // refresh is defined outside the auth group (above)

    // Two-factor authentication endpoints
    Route::get('auth/2fa/status', [TwoFactorController::class, 'status']);
    Route::post('auth/2fa/setup', [TwoFactorController::class, 'setup']);
    Route::post('auth/2fa/enable', [TwoFactorController::class, 'enable']);
    Route::post('auth/2fa/disable', [TwoFactorController::class, 'disable']);

    Route::group(['middleware' => ['hasToken:USER_VIEW_USERS']], function () {
        Route::get('/user', [UserController::class, 'index']);
        Route::get('/user-paged', [UserController::class, 'indexPaged']);
    });

    // Profiles list (dropdown and summaries) visible to users with PROFILES_VIEW_PROFILES
    Route::middleware('hasToken:PROFILES_VIEW_PROFILES')->group(function () {
        Route::get('/user-dropdown', [UserController::class, 'dropdown']);
        Route::get('/profiles', [UserController::class, 'profilesList']);
    });

    Route::middleware('hasToken:USER_CREATE_USER')->group(function () {
        Route::post('/user', [UserController::class, 'create']);
    });

    Route::middleware('hasToken:USER_EDIT_USER')->group(function () {
        Route::put('/user/{id}', [UserController::class, 'update']);
    });

    Route::middleware('hasToken:USER_DELETE_USER')->group(function () {
        Route::delete('/user/{id}', [UserController::class, 'destroy']);
    });

    // Profile routes - accessible to any authenticated user (MUST BE BEFORE /user/{id} routes)
    Route::get('/user/profile', [UserController::class, 'getProfile']);
    Route::post('/user/profile', [UserController::class, 'updateProfile']);

    // Allow fetching a user's basic details for edit OR for profile view
    Route::middleware('hasToken:USER_EDIT_USER,USER_VIEW_PROFILE,PROFILES_VIEW_PROFILES')->group(function () {
        Route::get('/user/{id}', [UserController::class, 'edit']);
    });

    // Viewing another user's profile requires USER_VIEW_PROFILE or PROFILES_VIEW_PROFILES
    Route::middleware('hasToken:USER_VIEW_PROFILE,PROFILES_VIEW_PROFILES')->group(function () {
        Route::get('/user/{id}/profile', [UserController::class, 'getUserProfile']);
    });

    Route::middleware('hasToken:USER_VIEW_USERS')->group(function () {
        Route::get('/user/{id}/permissions', [UserController::class, 'getUserPermissions']);
    });

    Route::middleware('hasToken:USER_EDIT_USER')->group(function () {
        Route::put('/user/{id}/assign-department', [UserController::class, 'assignDepartment']);
    });

    Route::middleware('hasToken:USER_VIEW_USERS')->group(function () {
        Route::get('/user/department/{departmentId}', [UserController::class, 'getUsersByDepartment']);
        Route::get('/departments', [UserController::class, 'getDepartments']);
        Route::post('/departments', [DepartmentsController::class, 'store']);
        Route::get('/departments/{id}', [DepartmentsController::class, 'show']);
        Route::put('/departments/{id}', [DepartmentsController::class, 'update']);
    });

    Route::middleware('hasToken:USER_RESET_PASSWORD')->group(function () {
        Route::post('/user/resetpassword', [UserController::class, 'submitResetPassword']);
    });


    Route::post('/user/changepassword', [UserController::class, 'changePassword']);

    Route::put('/users/profile', [UserController::class, 'updateUserProfile']);

    Route::middleware('hasToken:USER_ASSIGN_PERMISSION')->group(function () {
        Route::put('/userClaim/{id}', [UserClaimController::class, 'update']);
    });


    Route::middleware('hasToken:DASHBOARD_VIEW_DASHBOARD')->group(function () {
        Route::get('/dashboard/reminders/{month}/{year}', [DashboardController::class, 'getReminders']);
        Route::get('/Dashboard/GetDocumentByCategory', [DocumentController::class, 'getDocumentsByCategoryQuery']);
    });

    Route::get('/category/dropdown', [CategoryController::class, 'GetAllCategoriesForDropDown']);
    // Public read for category dynamic fields (used by upload modal, previews, etc.)
    Route::get('/category/{id}/fields', [\App\Http\Controllers\CategoryFieldController::class, 'getFields']);
    Route::middleware('hasToken:DOCUMENT_CATEGORY_MANAGE_DOCUMENT_CATEGORY')->group(function () {
        Route::get('category', [CategoryController::class, 'index']);
        Route::post('/category', [CategoryController::class, 'create']);
        Route::put('/category/{id}', [CategoryController::class, 'update']);
        Route::delete('/category/{id}', [CategoryController::class, 'destroy']);
        Route::get('/category/{id}/subcategories', [CategoryController::class, 'subcategories']);
        // Dynamic category fields (admin/manage only)
        Route::get('/category/{id}/own-fields', [\App\Http\Controllers\CategoryFieldController::class, 'getOwnFields']);
        Route::put('/category/{id}/fields', [\App\Http\Controllers\CategoryFieldController::class, 'saveFields']);
    });

    // Folder routes - Removed (not used in this system)

    Route::get('/pages', [PagesController::class, 'index']);
    Route::post('/pages', [PagesController::class, 'create']);
    Route::put('/pages/{id}', [PagesController::class, 'update']);
    Route::delete('/pages/{id}', [PagesController::class, 'destroy']);


    Route::get('/actions', [ActionsController::class, 'index']);
    Route::post('/actions', [ActionsController::class, 'create']);
    Route::put('/actions/{id}', [ActionsController::class, 'update']);
    Route::delete('/actions/{id}', [ActionsController::class, 'destroy']);

    Route::get('/role-dropdown', [RoleController::class, 'dropdown']);

    Route::group(['middleware' => ['hasToken:ROLE_VIEW_ROLES']], function () {
        Route::get('/role', [RoleController::class, 'index']);
    });

    Route::middleware('hasToken:ROLE_CREATE_ROLE')->group(function () {
        Route::post('/role', [RoleController::class, 'create']);
    });

    Route::middleware('hasToken:ROLE_EDIT_ROLE')->group(function () {
        Route::put('/role/{id}', [RoleController::class, 'update']);
    });

    Route::middleware('hasToken:ROLE_DELETE_ROLE')->group(function () {
        Route::delete('/role/{id}', [RoleController::class, 'destroy']);
    });

    Route::middleware('hasToken:ROLE_EDIT_ROLE')->group(function () {
        Route::get('/role/{id}', [RoleController::class, 'edit']);
    });

    Route::middleware('hasToken:EMAIL_MANAGE_SMTP_SETTINGS')->group(function () {
        Route::get('/emailSMTPSetting', [EmailSMTPSettingController::class, 'index']);
        Route::post('/emailSMTPSetting', [EmailSMTPSettingController::class, 'create']);
        Route::put('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'update']);
        Route::delete('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'destroy']);
        Route::get('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'edit']);
    });

    // Dedicated inline stream endpoint: use auth only; fine-grained permission is enforced in controller
    Route::get('/document/{id}/stream/{isVersion}', [DocumentController::class, 'streamDocument']);

    Route::middleware('hasToken:ALL_DOCUMENTS_DOWNLOAD_DOCUMENT,ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT,DOCUMENT_SUBMISSIONS_DOWNLOAD')->group(function () {
        Route::get('/document/{id}/download/{isVersion}', [DocumentController::class, 'downloadDocument']);
    });
    Route::middleware('hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS,DOCUMENT_SUBMISSIONS_VIEW')->group(function () {
        Route::get('/document/{id}/readText/{isVersion}', [DocumentController::class, 'readTextDocument']);
    });
    // Allow viewing the documents list to users with any viewing capability;
    // repository applies fine-grained scoping (global vs assigned vs department).
    Route::middleware('hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS,DOCUMENT_SUBMISSIONS_VIEW')->group(function () {
    Route::get('/documents', [DocumentController::class, 'getDocuments']);
    });

    // Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_EDIT_DOCUMENT,ASSIGNED_DOCUMENTS_EDIT_DOCUMENT']], function () {
    //     Route::post('/document', [DocumentController::class, 'saveDocument']);
    // });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_CREATE_DOCUMENT,ASSIGNED_DOCUMENTS_CREATE_DOCUMENT']], function () {
        Route::post('/document', [DocumentController::class, 'saveDocument']);
    });

    // Assigned documents should be visible to any authenticated user; filtering is done per-user in repository
    Route::get('/document/assignedDocuments', [DocumentController::class, 'assignedDocuments']);

    Route::middleware('hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS,DOCUMENT_SUBMISSIONS_VIEW')->group(function () {
        Route::get('/document/{id}', [DocumentController::class, 'getDocumentbyId']);
    });

    // Allow viewing metatags for documents to users who can view submissions/documents
    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS,DOCUMENT_SUBMISSIONS_VIEW']], function () {
        Route::get('/document/{id}/getMetatag', [DocumentController::class, 'getDocumentMetatags']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_ARCHIVE_DOCUMENT,ASSIGNED_DOCUMENTS_ARCHIVE_DOCUMENT']], function () {
        Route::delete('/document/{id}/archive', [DocumentController::class, 'archiveDocument']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_EDIT_DOCUMENT,ASSIGNED_DOCUMENTS_EDIT_DOCUMENT']], function () {
        Route::put('/document/{id}', [DocumentController::class, 'updateDocument']);
    });

    // Allow any authenticated user; controller enforces owner/submitter rule
    Route::post('/document/{id}/append-metadata', [DocumentController::class, 'appendMetadata']);

    // Archive a specific submission (document version) - requires submissions archive permission
    Route::middleware('hasToken:DOCUMENT_SUBMISSIONS_ARCHIVE')->group(function () {
        Route::delete('/documentversion/{versionId}/archive', [\App\Http\Controllers\DocumentVersionController::class, 'archiveVersion']);
        Route::put('/archived-versions/{versionId}/restore', [\App\Http\Controllers\DocumentVersionController::class, 'restoreArchivedVersion']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_DELETE_DOCUMENT,ASSIGNED_DOCUMENTS_DELETE_DOCUMENT,ARCHIVE_DOCUMENT_DELETE_DOCUMENTS']], function () {
        Route::delete('/document/{id}', [DocumentController::class, 'deleteDocument']);
    });

    Route::middleware('hasToken:DOCUMENT_AUDIT_TRAIL_VIEW_DOCUMENT_AUDIT_TRAIL')->group(function () {
        Route::get('/documentAuditTrail', [DocumentAuditTrailController::class, 'getDocumentAuditTrails']);
    });

    Route::post('/documentAuditTrail', [DocumentAuditTrailController::class, 'saveDocumentAuditTrail']);

    Route::middleware('hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS,DOCUMENT_SUBMISSIONS_VIEW,DOCUMENT_SUBMISSIONS_COMMENT')->group(function () {
        Route::get('/documentComment/{documentId}', [DocumentCommentController::class, 'index']);
        Route::post('/documentComment', [DocumentCommentController::class, 'saveDocumentComment']);
        Route::delete('/documentComment/{id}', [DocumentCommentController::class, 'destroy']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::get('/DocumentRolePermission/{id}', [DocumentPermissionController::class, 'edit']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::post('/documentRolePermission', [DocumentPermissionController::class, 'addDocumentRolePermission']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::post('/documentDepartmentPermission', [DocumentPermissionController::class, 'addDocumentDepartmentPermission']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::post('/documentUserPermission', [DocumentPermissionController::class, 'addDocumentUserPermission']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::post('/documentRolePermission/multiple', [DocumentPermissionController::class, 'multipleDocumentsToUsersAndRoles']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::delete('/documentUserPermission/{id}', [DocumentPermissionController::class, 'deleteDocumentUserPermission']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::delete('/documentRolePermission/{id}', [DocumentPermissionController::class, 'deleteDocumentRolePermission']);
    });

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SHARE_DOCUMENT,ASSIGNED_DOCUMENTS_SHARE_DOCUMENT']], function () {
        Route::delete('/documentDepartmentPermission/{id}', [DocumentPermissionController::class, 'deleteDocumentDepartmentPermission']);
    });


    // Download-flag check should be available to any authenticated user; repository enforces fine-grained rules
    Route::get('/document/{id}/isDownloadFlag/isPermission/{isPermission}', [DocumentPermissionController::class, 'getIsDownloadFlag']);

    Route::get('/documentversion/{documentId}', [DocumentVersionController::class, 'index']);
    


    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_UPLOAD_NEW_VERSION']], function () {
        Route::post('/documentversion', [DocumentVersionController::class, 'saveNewVersionDocument']);
    });

    // Route for uploading own version (non-admin users with permission)
    Route::post('/documentversion/own', [DocumentVersionController::class, 'saveOwnVersionDocument']);
    // Post-upload fields update for own versions
    Route::post('/documentversion/{versionId}/fields', [DocumentVersionController::class, 'updateVersionFields']);
    // Replace an existing version's file (no new submission)
    Route::post('/documentversion/{versionId}/replace', [DocumentVersionController::class, 'replaceVersionFile']);

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_VIEW_DOCUMENTS,ASSIGNED_DOCUMENTS_UPLOAD_NEW_VERSION']], function () {
        Route::post('/documentversion/{id}/restore/{versionId}', [DocumentVersionController::class, 'restoreDocumentVersion']);
    });

    Route::get('/documentToken/{documentId}/token', [DocumentTokenController::class, 'getDocumentToken']);
    Route::delete('/documentToken/{token}', [DocumentTokenController::class, 'deleteDocumentToken']);
    Route::post('/reminder/document', [ReminderController::class, 'addReminder']);
    Route::get('/reminder/{id}/myreminder', [ReminderController::class, 'edit']);

    Route::middleware('hasToken:USER_ASSIGN_USER_ROLE')->group(function () {
        Route::get('/roleusers/{roleId}', [RoleUsersController::class, 'getRoleUsers']);
    });

    Route::middleware('hasToken:USER_ASSIGN_USER_ROLE')->group(function () {
        Route::put('/roleusers/{roleId}', [RoleUsersController::class, 'updateRoleUsers']);
    });

    Route::middleware('hasToken:LOGIN_AUDIT_VIEW_LOGIN_AUDIT_LOGS')->group(function () {
        Route::get('/loginAudit', [LoginAuditController::class, 'getLoginAudit']);
    });

    Route::middleware('hasToken:REMINDER_VIEW_REMINDERS')->group(function () {
        Route::get('/reminder/all', [ReminderController::class, 'getReminders']);
    });

    Route::middleware('hasToken:REMINDER_CREATE_REMINDER')->group(function () {
        Route::post('/reminder', [ReminderController::class, 'addReminder']);
    });

    Route::middleware('hasToken:REMINDER_EDIT_REMINDER')->group(function () {
        Route::get('/reminder/{id}', [ReminderController::class, 'edit']);
    });

    Route::middleware('hasToken:REMINDER_EDIT_REMINDER')->group(function () {
        Route::put('/reminder/{id}', [ReminderController::class, 'updateReminder']);
    });

    Route::middleware('hasToken:REMINDER_DELETE_REMINDER')->group(function () {
        Route::delete('/reminder/{id}', [ReminderController::class, 'deleteReminder']);
    });

    Route::get('/reminder/all/currentuser', [ReminderController::class, 'getReminderForLoginUser']);

    Route::delete('/reminder/currentuser/{id}', [ReminderController::class, 'deleteReminderCurrentUser']);

    Route::middleware('hasToken:EMAIL_MANAGE_SMTP_SETTINGS')->group(function () {
        Route::put('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'update']);
        Route::delete('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'destroy']);
        Route::get('/emailSMTPSetting/{id}', [EmailSMTPSettingController::class, 'edit']);
    });

    Route::get('/userNotification/notification', [UserNotificationController::class, 'index']);
    Route::get('/userNotification/notifications', [UserNotificationController::class, 'getNotifications']);
    Route::post('/userNotification/MarkAsRead', [UserNotificationController::class, 'markAsRead']);
    Route::post('/UserNotification/MarkAllAsRead', [UserNotificationController::class, 'markAllAsRead']);
    Route::post('/notifications/mark-read-by-document/{documentId}', [UserNotificationController::class, 'markAsReadByDocumentId']);
    Route::post('/notifications/mark-read-by-version/{documentId}/{versionId}', [UserNotificationController::class, 'markAsReadByVersionId']);

    Route::group(['middleware' => ['hasToken:ALL_DOCUMENTS_SEND_EMAIL,ASSIGNED_DOCUMENTS_SEND_EMAIL']], function () {
        Route::post('/email', [EmailController::class, 'sendEmail']);
    });

    //languages
    Route::post('/languages', [LanguageController::class, 'saveLanguage']);
    Route::delete('/languages/{id}', [LanguageController::class, 'deleteLanguage']);
    Route::get('/languages', [LanguageController::class, 'getLanguages']);
    Route::get('/defaultlanguage', [LanguageController::class, 'defaultlanguage']);
    Route::get('/languageById/{id}', [LanguageController::class, 'getFileContentById']);

    //terms and conditions
    Route::middleware('hasToken:SETTING_MANAGE_TERMS')->group(function () {
        Route::get('/terms-and-conditions/admin', [TermsAndConditionsController::class, 'getTermsForAdmin']);
        Route::put('/terms-and-conditions', [TermsAndConditionsController::class, 'updateTerms']);
    });
});

Route::get('/i18n/{fileName}', [LanguageController::class, 'downloadFile']);

// Public terms and conditions route (no authentication required)
Route::get('/terms-and-conditions', [TermsAndConditionsController::class, 'getTerms']);


// Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
//     return $request->user();
// });
