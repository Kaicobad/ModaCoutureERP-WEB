import { Component, input, output } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMenuModule } from 'ng-zorro-antd/menu';

export type AppView =
  | 'users'
  | 'roles'
  | 'register'
  | 'sampling-master-data'
  | 'sampling-samples'
  | 'sampling-bulk-orders'
  | 'sampling-tracker';

@Component({
  selector: 'app-sidebar',
  imports: [NzIconModule, NzMenuModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css'
})
export class SidebarComponent {
  readonly selected = input.required<AppView>();
  readonly selectedChange = output<AppView>();
  readonly isAdmin = input(false);
}
