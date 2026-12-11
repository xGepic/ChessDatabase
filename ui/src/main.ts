import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { language } from './app/shared/i18n';

document.documentElement.lang = language;
bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
