import { Component } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';

@Component({
  standalone: true,
  imports: [TranslocoModule],
  templateUrl: './blog.html',
  styleUrl: './blog.scss',
})
export class BlogPage {}
