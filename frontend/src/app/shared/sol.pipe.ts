import { Pipe, PipeTransform } from '@angular/core';

const formatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 9 });

@Pipe({ name: 'sol' })
export class SolPipe implements PipeTransform {
  transform(value: number, signed = false): string {
    const sign = signed && value > 0 ? '+' : '';
    return `${sign}${formatter.format(value)} SOL`;
  }
}
