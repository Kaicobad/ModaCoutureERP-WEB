import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { SamplingList } from './sampling-list';

@Component({
  selector: 'app-sampling-list-controls',
  imports: [FormsModule, NzButtonModule, NzInputModule],
  template: `
    <form class="controls" (ngSubmit)="list().load(1)">
      <label [for]="searchId()">Search</label>
      <input nz-input [id]="searchId()" name="search" type="search" maxlength="256"
        placeholder="Search records" [(ngModel)]="list().search">
      <button nz-button type="submit" [disabled]="list().busy()">Search</button>
    </form>
    <div class="controls">
      <button nz-button type="button" [disabled]="list().busy() || list().search.trim() !== list().activeSearch() || list().page() <= 1"
        (click)="list().load(list().page() - 1)">Previous</button>
      <span>Page {{ list().page() }}</span>
      <button nz-button type="button" [disabled]="list().busy() || list().search.trim() !== list().activeSearch() || !list().hasNext()"
        (click)="list().load(list().page() + 1)">Next</button>
    </div>
    @if (list().failed()) { <p role="alert">Could not load records. Try searching or refreshing again.</p> }
  `,
  styles: [`
    .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
    input { width: 260px; max-width: 100%; }
  `]
})
export class SamplingListControlsComponent {
  readonly list = input.required<SamplingList>();
  readonly searchId = input.required<string>();
}
