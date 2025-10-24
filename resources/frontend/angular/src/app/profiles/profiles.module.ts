import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProfilesListComponent } from './profiles-list/profiles-list.component';
import { ProfilesRoutingModule } from './profiles-routing.module';
import { TranslateModule } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { MatPaginatorModule } from '@angular/material/paginator';

@NgModule({
  declarations: [ProfilesListComponent],
  imports: [CommonModule, ProfilesRoutingModule, TranslateModule, FormsModule, NgSelectModule, MatPaginatorModule],
})
export class ProfilesModule {}



