import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  selector: 'app-not-found',
  template: `
    <div class="page">
      <h1>Página não encontrada</h1>
      <p class="muted">O endereço aberto não existe no SolScope.</p>
      <a class="btn" routerLink="/">Ir para o início</a>
    </div>
  `,
  styles: `
    h1 {
      font-size: 28px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }

    p {
      margin: 8px 0 20px;
    }
  `,
})
export class NotFound {}
