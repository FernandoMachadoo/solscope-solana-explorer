import { Pipe, PipeTransform } from '@angular/core';

/** Nomes conhecidos têm no máximo 16 caracteres; acima disso é o ID de um programa. */
const LONGEST_NAME = 18;

@Pipe({ name: 'programName' })
export class ProgramNamePipe implements PipeTransform {
  transform(name: string): string {
    return name.length > LONGEST_NAME ? `${name.slice(0, 6)}…${name.slice(-6)}` : name;
  }
}
