import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Create account',
    loadComponent: () =>
      import('./features/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'feed',
    title: 'Feed',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/feed/feed.component').then((m) => m.FeedComponent),
  },
  {
    path: 'sources',
    title: 'Sources',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/sources/sources.component').then((m) => m.SourcesComponent),
  },
  {
    path: 'topics',
    title: 'Topics',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/topics/topics.component').then((m) => m.TopicsComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'feed' },
  { path: '**', redirectTo: 'feed' },
];
