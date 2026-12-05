import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, TimeoutError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AccountOverview, Cluster, HistoryPage, NetworkStats, TxDetail } from './models';

const API_UNREACHABLE =
  'Não foi possível falar com a API. Ela pode estar iniciando; tente em instantes.';

export function apiErrorMessage(error: unknown): string {
  if (error instanceof TimeoutError) return API_UNREACHABLE;
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return API_UNREACHABLE;
    // O limitador da API pode responder texto puro, sem o campo `message`
    if (error.status === 429) {
      return 'Muitas requisições em pouco tempo. Aguarde um minuto e tente novamente.';
    }
    if (typeof error.error?.message === 'string') return error.error.message;
  }
  return 'Algo deu errado ao consultar a rede.';
}

@Injectable({ providedIn: 'root' })
export class SolanaApi {
  private readonly http = inject(HttpClient);

  network(cluster: Cluster): Observable<NetworkStats> {
    return this.http.get<NetworkStats>(this.url('network'), { params: { cluster } });
  }

  account(address: string, cluster: Cluster): Observable<AccountOverview> {
    return this.http.get<AccountOverview>(this.url('accounts', address), { params: { cluster } });
  }

  history(
    address: string,
    cluster: Cluster,
    before?: string,
    limit?: number,
  ): Observable<HistoryPage> {
    return this.http.get<HistoryPage>(this.url('accounts', address, 'transactions'), {
      params: { cluster, ...(before && { before }), ...(limit && { limit }) },
    });
  }

  transaction(signature: string, cluster: Cluster): Observable<TxDetail> {
    return this.http.get<TxDetail>(this.url('transactions', signature), { params: { cluster } });
  }

  private url(...segments: string[]): string {
    return `${environment.apiUrl}/api/${segments.map(encodeURIComponent).join('/')}`;
  }
}
