import { ResolveFn, Routes } from '@angular/router';
import { clusterGuard } from './core/cluster-store';
import { ShortenPipe } from './shared/shorten.pipe';

/** Título com o começo e o fim do identificador, para distinguir abas e histórico. */
function titleFor(kind: string, param: string): ResolveFn<string> {
  return (route) => `${kind} ${new ShortenPipe().transform(route.params[param], 4)} · SolScope`;
}

const pages: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'SolScope · Explorador da rede Solana',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'conta/:address',
    title: titleFor('Conta', 'address'),
    loadComponent: () => import('./pages/account/account').then((m) => m.Account),
  },
  {
    path: 'tx/:signature',
    title: titleFor('Transação', 'signature'),
    loadComponent: () => import('./pages/transaction/transaction').then((m) => m.Transaction),
  },
  {
    path: '**',
    title: 'Página não encontrada · SolScope',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];

export const routes: Routes = pages.map((route) => ({
  ...route,
  canActivate: [clusterGuard],
  runGuardsAndResolvers: 'always' as const,
}));
