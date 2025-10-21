import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard } from '@core/security/auth.guard';
import { ProfilesListComponent } from './profiles-list/profiles-list.component';
import { ViewProfileComponent } from '../user/view-profile/view-profile.component';

const routes: Routes = [
  {
    path: '',
    component: ProfilesListComponent,
    data: { claimType: 'PROFILES_VIEW_PROFILES' },
    canActivate: [AuthGuard],
  },
  {
    path: ':id',
    component: ViewProfileComponent,
    data: { claimType: 'USER_VIEW_PROFILE,PROFILES_VIEW_PROFILES' },
    canActivate: [AuthGuard],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ProfilesRoutingModule {}


