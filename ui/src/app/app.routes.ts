import { Routes } from '@angular/router';
import { t } from './shared/i18n';
import { GameList } from './games/game-list';
import { NewGame } from './games/new-game';
import { GameReview } from './review/game-review';
import { SettingsPage } from './settings/settings-page';
import { AnalysisBoard } from './research/analysis-board';
import { MasterGamePage } from './research/master-game';
import { PlayersPage } from './people/players-page';
import { OwnerStatisticsPage } from './people/owner-statistics-page';
import { TournamentsPage } from './people/tournaments-page';
import { TournamentPage } from './people/tournament-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'games' },
  { path: 'games', component: GameList, title: `${t('Games')} · ${t('Chess Database')}` },
  { path: 'games/new', component: NewGame, title: `${t('New Game')} · ${t('Chess Database')}` },
  { path: 'games/:id', component: GameReview, title: `${t('Game')} · ${t('Chess Database')}` },
  { path: 'statistics', component: OwnerStatisticsPage, title: `${t('My statistics')} · ${t('Chess Database')}` },
  { path: 'players', component: PlayersPage, title: `${t('Players')} · ${t('Chess Database')}` },
  { path: 'tournaments', component: TournamentsPage, title: `${t('Tournaments')} · ${t('Chess Database')}` },
  { path: 'tournaments/:id', component: TournamentPage, title: `${t('Tournament')} · ${t('Chess Database')}` },
  { path: 'masters/:id', component: MasterGamePage, title: `${t('Master Game')} · ${t('Chess Database')}` },
  { path: 'board', component: AnalysisBoard, title: `${t('Analysis Board')} · ${t('Chess Database')}` },
  { path: 'settings', component: SettingsPage, title: `${t('Settings')} · ${t('Chess Database')}` },
  { path: '**', redirectTo: 'games' },
];
