import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-loader-boxes',
  templateUrl: './loader-boxes.component.html',
  styleUrls: ['./loader-boxes.component.scss']
})
export class LoaderBoxesComponent {
  @Input() size = 32; // base size for a single cube
}


