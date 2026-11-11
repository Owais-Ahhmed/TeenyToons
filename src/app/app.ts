import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ButtonMotion } from './shared/animations/button-motion';
import { ContentMotion } from './shared/animations/content-motion';

@Component({
  imports: [RouterOutlet],
  // Keep page scrolling native. The category row still uses native horizontal
  // smooth scrolling, while avoiding Lenis/GSAP competition with sticky layout.
  hostDirectives: [ButtonMotion, ContentMotion],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {}
