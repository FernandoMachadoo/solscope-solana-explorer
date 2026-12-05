import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TpsPoint } from '../core/models';

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 24, left: 52 };

@Component({
  selector: 'app-tps-chart',
  template: `
    <div
      #frame
      class="frame"
      role="slider"
      tabindex="0"
      aria-label="Gráfico de transações por segundo. Use as setas para percorrer as amostras."
      aria-valuemin="1"
      [attr.aria-valuemax]="series().length"
      [attr.aria-valuenow]="selected() + 1"
      [attr.aria-valuetext]="valueText()"
      (pointermove)="track($event)"
      (pointerleave)="hovered.set(null)"
      (focus)="hovered.set(selected())"
      (blur)="hovered.set(null)"
      (keydown)="navigate($event)"
    >
      @if (geometry(); as g) {
        <svg [attr.width]="width()" [attr.height]="height" aria-hidden="true">
          <defs>
            <linearGradient id="tps-wash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--series-in)" stop-opacity="0.2" />
              <stop offset="100%" stop-color="var(--series-in)" stop-opacity="0" />
            </linearGradient>
          </defs>
          @for (tick of g.ticks; track tick.value) {
            <line
              [attr.x1]="pad.left"
              [attr.x2]="width() - pad.right"
              [attr.y1]="tick.y"
              [attr.y2]="tick.y"
              stroke="var(--grid)"
            />
            <text [attr.x]="pad.left - 10" [attr.y]="tick.y + 4" text-anchor="end" class="label">
              {{ tick.label }}
            </text>
          }
          <path [attr.d]="g.area" fill="url(#tps-wash)" class="area" />
          <path
            [attr.d]="g.line"
            fill="none"
            stroke="var(--series-in)"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
            pathLength="1"
            class="line"
          />
          @if (active(); as point) {
            <line
              [attr.x1]="point.x"
              [attr.x2]="point.x"
              [attr.y1]="pad.top"
              [attr.y2]="height - pad.bottom"
              stroke="var(--text-muted)"
              stroke-opacity="0.6"
            />
            <circle
              [attr.cx]="point.x"
              [attr.cy]="point.y"
              r="5"
              fill="var(--series-in)"
              stroke="var(--surface)"
              stroke-width="2"
            />
          } @else {
            <circle
              [attr.cx]="g.last.x"
              [attr.cy]="g.last.y"
              r="5"
              fill="var(--series-in)"
              stroke="var(--surface)"
              stroke-width="2"
            />
          }
          <text [attr.x]="pad.left" [attr.y]="height - 6" class="label">{{ g.startLabel }}</text>
          <text
            [attr.x]="width() - pad.right"
            [attr.y]="height - 6"
            text-anchor="end"
            class="label"
          >
            {{ stale() ? 'última amostra' : 'agora' }}
          </text>
        </svg>

        @if (active(); as point) {
          <div class="tooltip" [style.left.px]="point.tooltipX" [style.top.px]="pad.top">
            <strong>{{ point.tps.toLocaleString('pt-BR') }} TPS</strong>
            <span>slot {{ point.slot.toLocaleString('pt-BR') }}</span>
          </div>
        }
      }
    </div>
  `,
  styles: `
    .frame {
      position: relative;
      width: 100%;
      height: 220px;
      touch-action: pan-y;
    }

    svg {
      display: block;
    }

    .label {
      fill: var(--text-muted);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }

    .line {
      stroke-dasharray: 1;
      animation: draw 1.4s var(--ease) both;
    }

    .area {
      animation: fade 900ms ease 500ms both;
    }

    .tooltip {
      position: absolute;
      display: flex;
      flex-direction: column;
      padding: 6px 10px;
      background: var(--surface-raised);
      border: 1px solid var(--border-strong);
      border-radius: 9px;
      box-shadow: 0 12px 32px var(--shadow);
      font-size: 12px;
      white-space: nowrap;
      pointer-events: none;

      strong {
        font-size: 14px;
        font-weight: 600;
      }

      span {
        color: var(--text-muted);
      }
    }

    @keyframes draw {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }

    @keyframes fade {
      from {
        opacity: 0;
      }
    }
  `,
})
export class TpsChart {
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly destroyRef = inject(DestroyRef);

  readonly series = input.required<TpsPoint[]>();
  readonly stale = input(false);

  protected readonly pad = PAD;
  protected readonly height = HEIGHT;
  protected readonly width = signal(0);
  protected readonly hovered = signal<number | null>(null);

  protected readonly selected = computed(() => this.hovered() ?? this.series().length - 1);
  protected readonly valueText = computed(() => {
    const point = this.series()[this.selected()];
    if (!point) return 'Sem amostras';
    const age = this.series().length - 1 - this.selected();
    const latest = this.stale() ? 'na última amostra' : 'agora';
    const when = age === 0 ? latest : `há ${age} min`;
    return `${point.tps.toLocaleString('pt-BR')} transações por segundo, ${when}`;
  });

  protected readonly geometry = computed(() => {
    const series = this.series();
    const width = this.width();
    if (series.length < 2 || width === 0) return null;

    const peak = Math.max(...series.map((point) => point.tps), 1);
    const step = Math.pow(10, Math.floor(Math.log10(peak))) / 2;
    const top = Math.ceil(peak / step) * step;
    const innerWidth = width - PAD.left - PAD.right;
    const innerHeight = HEIGHT - PAD.top - PAD.bottom;
    const x = (index: number) => PAD.left + (index / (series.length - 1)) * innerWidth;
    const y = (value: number) => PAD.top + innerHeight - (value / top) * innerHeight;

    const line = series
      .map(
        (point, index) =>
          `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(point.tps).toFixed(1)}`,
      )
      .join(' ');
    const base = PAD.top + innerHeight;
    const ticks = [0, top / 2, top].map((value) => ({
      value,
      y: y(value),
      label: Math.round(value).toLocaleString('pt-BR'),
    }));

    return {
      line,
      area: `${line} L${x(series.length - 1).toFixed(1)} ${base} L${PAD.left} ${base} Z`,
      ticks,
      x,
      y,
      last: { x: x(series.length - 1), y: y(series.at(-1)?.tps ?? 0) },
      startLabel: `${series.length} min atrás`,
    };
  });

  protected readonly active = computed(() => {
    const index = this.hovered();
    const geometry = this.geometry();
    const point = index === null ? undefined : this.series()[index];
    if (!geometry || !point || index === null) return null;

    const x = geometry.x(index);
    return {
      ...point,
      x,
      y: geometry.y(point.tps),
      tooltipX: x > this.width() - 150 ? x - 130 : x + 12,
    };
  });

  constructor() {
    afterNextRender(() => {
      const element = this.frame().nativeElement;
      const observer = new ResizeObserver(() => this.width.set(element.clientWidth));
      observer.observe(element);
      this.width.set(element.clientWidth);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected navigate(event: KeyboardEvent): void {
    const last = this.series().length - 1;
    const steps: Record<string, number> = {
      ArrowLeft: this.selected() - 1,
      ArrowDown: this.selected() - 1,
      ArrowRight: this.selected() + 1,
      ArrowUp: this.selected() + 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    this.hovered.set(Math.max(0, Math.min(last, steps[event.key])));
  }

  protected track(event: PointerEvent): void {
    const series = this.series();
    const element = this.frame().nativeElement;
    const offset = event.clientX - element.getBoundingClientRect().left - PAD.left;
    const innerWidth = this.width() - PAD.left - PAD.right;
    const index = Math.round((offset / innerWidth) * (series.length - 1));
    this.hovered.set(Math.max(0, Math.min(series.length - 1, index)));
  }
}
