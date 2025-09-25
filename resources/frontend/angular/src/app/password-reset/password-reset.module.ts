import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { RouterModule, Routes } from '@angular/router';
import { ForgotPasswordComponent } from './forgot-password/forgot-password.component';
import { ResetPasswordComponent } from './reset-password/reset-password.component';

const routes: Routes = [
  { path: '', component: ForgotPasswordComponent },
  { path: 'reset', component: ResetPasswordComponent },
];

@NgModule({
  declarations: [ForgotPasswordComponent, ResetPasswordComponent],
  imports: [CommonModule, ReactiveFormsModule, TranslateModule, RouterModule.forChild(routes)],
})
export class PasswordResetModule {}


