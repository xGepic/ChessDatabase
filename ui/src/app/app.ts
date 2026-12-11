import { Component, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AnalysisStrip } from './engine/analysis-strip';
import { TPipe } from './shared/i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AnalysisStrip, TPipe],
  templateUrl: './app.html',
})
export class App {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // On a narrow window the section rail scrolls: keep the current section in view after each navigation.
    inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() =>
      requestAnimationFrame(() =>
        this.host.nativeElement.querySelector('.tabs a.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
      ),
    );
  }
}
