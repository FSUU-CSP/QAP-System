<?php

use App\Http\Controllers\AngularController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| Here is where you can register web routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| contains the "web" middleware group. Now create something great!
|
*/

// Route::get('/', function () {
//     return view('angular');
// });

// Password reset bridge page - opened from email, broadcasts token to app and closes
Route::get('/password-reset-bridge', function () {
    return view('password-reset-bridge');
});

Route::any('/{any}', [AngularController::class, 'index'])
    ->where('any', '^(?!api|assets|install|update|password-reset-bridge).*$');
    // ->where('any', '^(?!update).*$');
// Route::get('/category', [CategoryController::class, 'index']);
// Route::get('/category',function(){
// });
