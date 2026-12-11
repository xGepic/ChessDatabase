import { Component, computed, inject, signal } from '@angular/core';
import { ANALYSIS_SECONDS, Api, Engine, EngineForm, problemMessage } from '../api/api';
import { TPipe, t } from '../shared/i18n';

/**
 * Settings → Engine: the Stockfish program and the settings Interactive Analysis and Game Analysis
 * run with. Saving checks the program by starting it once, so it happens on the button.
 */
@Component({
  selector: 'app-engine-settings',
  imports: [TPipe],
  template: `
    <section class="card narrow-card" data-testid="engine-settings">
      <header class="card-head"><h2>{{ 'Engine' | t }}</h2></header>
      @if (engine(); as e) {
        <form class="form-grid engine-form" data-testid="engine-form" (submit)="$event.preventDefault(); save()">
          <label for="engine-path">Stockfish</label>
          <div>
            <div class="path-row">
              <input id="engine-path" data-testid="engine-path" [value]="draft()!.path" (input)="set('path', value($event))"
                     placeholder="e.g. C:\\Tools\\stockfish\\stockfish.exe" />
              <button type="button" data-testid="engine-browse" (click)="browse()" [disabled]="browsing() || saving()"
                      [title]="'Find the program in a Windows dialog' | t">{{ 'Browse…' | t }}</button>
            </div>
            <p class="hint">
              @if (e.reportedName; as reported) { {{ 'Found' | t }} <strong data-testid="engine-name">{{ reported }}</strong>. }
              {{ "Stockfish's .exe: Browse… finds it, or paste its path. Replace it any time to update Stockfish." | t }}
            </p>
          </div>

          <label for="engine-threads">{{ 'Threads' | t }}</label>
          <div>
            <input id="engine-threads" class="elo" type="number" min="1" max="1024" [value]="draft()!.threads"
                   (input)="set('threads', number($event))" />
            <p class="hint">{{ 'CPU threads. Game Analysis splits them into several engines of 4 threads each.' | t }}</p>
          </div>

          <label for="engine-hash">Hash (MB)</label>
          <input id="engine-hash" class="elo" type="number" min="1" [value]="draft()!.hashMb" (input)="set('hashMb', number($event))" />

          <label for="engine-lines">{{ 'Lines' | t }}</label>
          <div>
            <input id="engine-lines" class="elo" type="number" min="1" max="3" [value]="draft()!.multiPv" (input)="set('multiPv', number($event))" />
            <p class="hint">{{ 'How many best lines Interactive Analysis shows (up to 3).' | t }}</p>
          </div>

          <label for="engine-limit">{{ 'Time limit' | t }}</label>
          <div>
            <input id="engine-limit" class="elo" type="number" min="1" max="3600" [value]="draft()!.interactiveSecondsLimit ?? ''"
                   [placeholder]="'none' | t" (input)="set('interactiveSecondsLimit', optionalNumber($event))" /><span class="unit">{{ 'seconds' | t }}</span>
            <p class="hint">{{ 'How long Interactive Analysis thinks about a position. Leave empty to let it think until you move on.' | t }}</p>
          </div>

          <label for="engine-seconds">{{ 'Game Analysis' | t }}</label>
          <div>
            <input id="engine-seconds" class="elo" type="number" [min]="analysisSeconds.min" [max]="analysisSeconds.max" step="0.1"
                   [value]="draft()!.analysisSecondsPerMove" (input)="set('analysisSecondsPerMove', number($event))" /><span class="unit">{{ 'seconds per position' | t }}</span>
            <p class="hint">{{ 'At most; a position stops earlier once it reaches depth 20.' | t }}</p>
          </div>

          <span></span>
          <div class="form-actions">
            <button type="submit" class="primary" data-testid="engine-save" [disabled]="saving()">{{ 'Save' | t }}</button>
            @if (message()) { <span class="status" data-testid="engine-status" role="status">{{ message() }}</span> }
          </div>
        </form>
      }
    </section>
  `,
})
export class EngineSettings {
  private readonly api = inject(Api);

  protected readonly engine = signal<Engine | null>(null);
  protected readonly analysisSeconds = ANALYSIS_SECONDS;
  protected readonly saving = signal(false);
  protected readonly browsing = signal(false);
  protected readonly message = signal('');
  private readonly edits = signal<Partial<EngineForm>>({});
  protected readonly draft = computed<EngineForm | null>(() => {
    const engine = this.engine();
    return engine && { ...engine, ...this.edits() };
  });

  constructor() {
    this.api.getEngine().subscribe((engine) => this.engine.set(engine));
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
  protected number(event: Event): number {
    return Number(this.value(event));
  }
  protected optionalNumber(event: Event): number | null {
    const text = this.value(event).trim();
    return text ? Number(text) : null;
  }

  protected set<K extends keyof EngineForm>(field: K, value: EngineForm[K]) {
    this.edits.update((e) => ({ ...e, [field]: value }));
    this.message.set('');
  }

  /** Lets the Owner pick the program in the Windows dialog, then saves at once, which checks it. */
  protected browse() {
    this.browsing.set(true);
    this.message.set(t('Choose the program in the window that opened…'));
    this.api.browseProgram(this.draft()?.path ?? '').subscribe({
      next: ({ path }) => {
        this.browsing.set(false);
        this.message.set('');
        if (!path) return;
        this.set('path', path);
        this.save();
      },
      error: (e) => {
        this.browsing.set(false);
        this.message.set(problemMessage(e));
      },
    });
  }

  protected save() {
    const draft = this.draft();
    if (!draft) return;
    this.saving.set(true);
    this.message.set('');
    this.api.saveEngine(draft).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.edits.set({});
        this.engine.set(saved);
        this.message.set(saved.reportedName ? t('Saved. Found {0}.', saved.reportedName) : t('Saved'));
      },
      error: (e) => {
        this.saving.set(false);
        this.message.set(problemMessage(e));
      },
    });
  }
}
