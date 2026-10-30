import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ButtonMotion } from './shared/animations/button-motion';
import { ContentMotion } from './shared/animations/content-motion';
import { SmoothScroll } from './shared/animations/smooth-scroll';

@Component({
  imports: [RouterOutlet],
  hostDirectives: [ButtonMotion, ContentMotion, SmoothScroll],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {}
