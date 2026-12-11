import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { AnalysisUpdate, Api } from '../api/api';
import { t } from '../shared/i18n';

/**
 * Interactive Analysis for one Game view. Talks to the backend's analysis hub: each analyse()
 * restarts the Engine on a new position, stop() ends the Engine process. Leaving the view closes
 * the connection, which stops the Engine too.
 */
@Injectable()
export class EngineSession {
  private readonly api = inject(Api);

  /** The latest lines for the position last asked about. */
  readonly update = signal<AnalysisUpdate | null>(null);
  readonly error = signal('');
  readonly on = signal(false);
  /** What Stockfish calls itself, e.g. "Stockfish 17.1". */
  readonly engineName = signal('');

  private connection: HubConnection | null = null;
  private requestId = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => void this.close());
    this.loadEngineName();
  }

  /** Settings may have pointed to another Stockfish meanwhile; the backend always runs the current one. */
  private loadEngineName() {
    this.api.getEngine().subscribe((engine) => this.engineName.set(engine.reportedName ?? engine.name));
  }

  /** Analyses the position after these moves (UCI, from the start of the Game, or from `fen` when given). */
  async analyse(moves: string[], fen: string | null = null) {
    const id = ++this.requestId;
    this.update.set(null);
    this.error.set('');
    try {
      const connection = await this.connect();
      if (id !== this.requestId || !this.on()) return;
      if (fen) await connection.invoke('AnalyseFrom', id, fen, moves);
      else await connection.invoke('Analyse', id, moves);
    } catch (e) {
      if (id !== this.requestId) return;
      this.error.set(hubMessage(e));
      this.on.set(false);
    }
  }

  async start(moves: string[], fen: string | null = null) {
    this.on.set(true);
    this.loadEngineName();
    await this.analyse(moves, fen);
  }

  async stop() {
    this.on.set(false);
    this.requestId++;
    this.update.set(null);
    if (this.connection?.state === HubConnectionState.Connected) await this.connection.invoke('Stop').catch(() => {});
  }

  private async connect(): Promise<HubConnection> {
    if (this.connection?.state === HubConnectionState.Connected) return this.connection;
    if (!this.connection) {
      this.connection = new HubConnectionBuilder().withUrl('/hubs/analysis').configureLogging(LogLevel.Warning).build();
      this.connection.on('lines', (update: AnalysisUpdate) => {
        if (update.requestId === this.requestId && this.on()) this.update.set(update);
      });
      this.connection.on('engineError', (message: string) => {
        this.error.set(message);
        this.on.set(false);
      });
      this.connection.onclose(() => this.on.set(false));
    }
    if (this.connection.state === HubConnectionState.Disconnected) await this.connection.start();
    return this.connection;
  }

  private async close() {
    this.on.set(false);
    await this.connection?.stop();
    this.connection = null;
  }
}

/** The message of a HubException from the server, without SignalR's wrapping. */
function hubMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const marker = 'HubException: ';
  const at = text.indexOf(marker);
  if (at >= 0) return text.slice(at + marker.length);
  return t('The Engine could not be reached.');
}
