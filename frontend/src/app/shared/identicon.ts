import { Component, computed, input } from '@angular/core';

const GRID = 5;

/** Ícone gerado do próprio endereço: a mesma conta sempre tem o mesmo desenho. */
@Component({
  selector: 'app-identicon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 5 5"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <rect width="5" height="5" [attr.fill]="background()" />
      @for (cell of cells(); track $index) {
        <rect [attr.x]="cell.x" [attr.y]="cell.y" width="1" height="1" [attr.fill]="color()" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      overflow: hidden;
      border-radius: 28%;
    }
  `,
})
export class Identicon {
  readonly value = input.required<string>();
  readonly size = input(40);

  private readonly hash = computed(() => {
    let hash = 2166136261;
    for (const char of this.value()) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    }
    return hash >>> 0;
  });

  protected readonly color = computed(() => `hsl(${this.hash() % 360} 72% 66%)`);
  protected readonly background = computed(() => `hsl(${this.hash() % 360} 40% 14%)`);

  protected readonly cells = computed(() => {
    const cells: { x: number; y: number }[] = [];
    let bits = this.hash();
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < Math.ceil(GRID / 2); x++) {
        if (bits & 1) {
          cells.push({ x, y });
          if (x !== GRID - 1 - x) cells.push({ x: GRID - 1 - x, y });
        }
        bits = (bits >>> 1) | ((bits & 1) << 31);
      }
    }
    return cells;
  });
}
