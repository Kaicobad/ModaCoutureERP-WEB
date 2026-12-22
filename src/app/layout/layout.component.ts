import { Component, input, output } from '@angular/core';
import { HeaderComponent } from './header/header.component';
import { FooterComponent } from './footer/footer.component';
import { NzLayoutModule } from 'ng-zorro-antd/layout';

@Component({
  selector: 'app-layout',
  imports: [HeaderComponent, FooterComponent, NzLayoutModule],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css'
})
export class LayoutComponent {
  readonly signedIn = input(false);
  readonly displayName = input('');
  readonly signOut = output<void>();
}
