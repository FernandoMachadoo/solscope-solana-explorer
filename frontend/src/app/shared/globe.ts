import {
  AfterViewInit,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MotionStore } from '../core/motion-store';
import { Theme, ThemeStore } from '../core/theme-store';

interface Vector {
  x: number;
  y: number;
  z: number;
}

interface Pulse {
  from: Vector;
  to: Vector;
  progress: number;
  speed: number;
  color: number;
  landed: boolean;
}

interface Ripple {
  at: Vector;
  age: number;
  color: number;
}

const POINTS = 9000;
const TILT = -0.32;
const ROTATION_SPEED = 0.0016;
const TRAIL = 22;
const TRAIL_STEP = 0.011;
const ARC_LIFT = 0.3;
interface Palette {
  body: [string, string];
  /** Cor do halo em volta da esfera, como "r, g, b". */
  rim: [string, string, string];
  dots: string;
  dotAlpha: [number, number];
  pulses: string[];
}

const PALETTES: Record<Theme, Palette> = {
  dark: {
    body: ['rgba(26, 44, 58, 0.95)', 'rgba(8, 11, 17, 0.98)'],
    rim: ['94, 230, 176', '110, 215, 225', '120, 110, 255'],
    dots: '168, 236, 214',
    dotAlpha: [0.16, 0.74],
    pulses: ['94, 230, 176', '154, 140, 255', '127, 214, 255'],
  },
  light: {
    body: ['rgba(255, 255, 255, 0.97)', 'rgba(214, 228, 240, 0.98)'],
    rim: ['4, 108, 74', '40, 140, 190', '91, 69, 214'],
    dots: '14, 92, 88',
    dotAlpha: [0.22, 0.6],
    pulses: ['4, 128, 88', '91, 69, 214', '11, 105, 163'],
  },
};
/** Quadros calculados de antemão para o desenho parado já mostrar arcos. */
const STILL_FRAMES = 90;
const MAX_PULSES = 44;
const DEPTH_BUCKETS = 8;

/** Máscara orgânica: a densidade varia pela esfera e sugere massas de terra. */
function isLand(point: Vector): boolean {
  const noise =
    Math.sin(point.x * 2.3 + point.y * 1.3) +
    Math.sin(point.y * 3.1 - point.z * 1.9) +
    Math.sin(point.z * 2.7 + point.x * 2.1) +
    0.5 * Math.sin(point.x * 6.1 - point.y * 5.3 + point.z * 4.7);
  return noise > 0.1;
}

function buildPoints(): Vector[] {
  const points: Vector[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < POINTS; index++) {
    const y = 1 - (index / (POINTS - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const angle = golden * index;
    const point = { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius };
    if (isLand(point)) points.push(point);
  }
  return points;
}

function rotate(point: Vector, angle: number): Vector {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = point.x * cos - point.z * sin;
  const z = point.x * sin + point.z * cos;
  const tiltCos = Math.cos(TILT);
  const tiltSin = Math.sin(TILT);
  return { x, y: point.y * tiltCos - z * tiltSin, z: point.y * tiltSin + z * tiltCos };
}

/** Interpolação pela superfície da esfera, levantada no meio para formar um arco. */
function along(from: Vector, to: Vector, progress: number): Vector {
  const dot = Math.min(1, Math.max(-1, from.x * to.x + from.y * to.y + from.z * to.z));
  const theta = Math.acos(dot) || 0.0001;
  const a = Math.sin((1 - progress) * theta) / Math.sin(theta);
  const b = Math.sin(progress * theta) / Math.sin(theta);
  const lift = 1 + ARC_LIFT * Math.sin(Math.PI * progress) * theta;
  return {
    x: (a * from.x + b * to.x) * lift,
    y: (a * from.y + b * to.y) * lift,
    z: (a * from.z + b * to.z) * lift,
  };
}

@Component({
  selector: 'app-globe',
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class Globe implements AfterViewInit {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly destroyRef = inject(DestroyRef);

  /** Transações por segundo da rede: define quantos pulsos cruzam o globo. */
  readonly tps = input(0);

  private readonly points = buildPoints();
  private pulses: Pulse[] = [];
  private ripples: Ripple[] = [];
  private angle = 0;
  private width = 0;
  private height = 0;
  private frame = 0;
  private spawnBudget = 0;
  private onScreen = true;
  private readonly theme = inject(ThemeStore);
  private readonly motion = inject(MotionStore);
  private readonly reducedMotion = signal(false);
  private context: CanvasRenderingContext2D | null = null;
  private still = false;

  constructor() {
    // Em movimento o próximo quadro já usa o tema novo; parado, é preciso redesenhar
    effect(() => {
      this.theme.current();
      this.redrawStill();
    });
    effect(() => {
      const still = this.motion.paused() || this.reducedMotion();
      untracked(() => this.setStill(still));
    });
  }

  ngAfterViewInit(): void {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    this.context = context;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const follow = () => this.reducedMotion.set(preference.matches);
    preference.addEventListener?.('change', follow);
    follow();

    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 2);
      this.width = canvas.clientWidth;
      this.height = canvas.clientHeight;
      canvas.width = this.width * ratio;
      canvas.height = this.height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      // Redimensionar apaga o canvas
      this.redrawStill();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // Fora da tela, o globo não gasta quadros
    const visibility = new IntersectionObserver((entries) => {
      this.onScreen = entries.at(-1)?.isIntersecting ?? true;
    });
    visibility.observe(canvas);

    this.setStill(this.motion.paused() || this.reducedMotion());

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      preference.removeEventListener?.('change', follow);
      observer.disconnect();
      visibility.disconnect();
    });
  }

  private setStill(still: boolean): void {
    const context = this.context;
    if (!context) return;
    this.still = still;
    cancelAnimationFrame(this.frame);

    if (still) {
      // Parado desde o início: calcula alguns quadros para o desenho já ter arcos
      if (this.angle === 0) for (let frame = 0; frame < STILL_FRAMES; frame++) this.update();
      this.redrawStill();
      return;
    }
    const loop = () => {
      if (!document.hidden && this.onScreen) {
        this.update();
        this.draw(context);
      }
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private redrawStill(): void {
    if (this.still && this.context) this.draw(this.context);
  }

  private update(): void {
    this.angle += ROTATION_SPEED;

    // Mais TPS, mais pulsos: de 6 a cerca de 14 novos por segundo
    this.spawnBudget += (6 + Math.min(this.tps() / 400, 8)) / 60;
    while (this.spawnBudget >= 1 && this.pulses.length < MAX_PULSES) {
      this.spawnBudget -= 1;
      this.spawn();
    }

    for (const pulse of this.pulses) {
      pulse.progress += pulse.speed;
      // O pulso segue vivo até o rastro terminar; a onda nasce uma única vez, na chegada
      if (pulse.progress >= 1 && !pulse.landed) {
        pulse.landed = true;
        this.ripples.push({ at: pulse.to, age: 0, color: pulse.color });
      }
    }
    this.pulses = this.pulses.filter((pulse) => pulse.progress < 1 + TRAIL * TRAIL_STEP);

    for (const ripple of this.ripples) ripple.age += 0.03;
    this.ripples = this.ripples.filter((ripple) => ripple.age < 1);
  }

  private spawn(): void {
    // Só nasce pulso na face visível; do outro lado ele cruzaria o globo sem ninguém ver
    for (let attempt = 0; attempt < 12; attempt++) {
      const from = this.points[Math.floor(Math.random() * this.points.length)];
      const to = this.points[Math.floor(Math.random() * this.points.length)];
      const distance = Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
      if (
        distance < 0.5 ||
        distance > 1.5 ||
        rotate(from, this.angle).z < 0.1 ||
        rotate(to, this.angle).z < 0.1
      )
        continue;
      this.pulses.push({
        from,
        to,
        progress: 0,
        speed: 0.006 + Math.random() * 0.006,
        color: Math.floor(Math.random() * PALETTES.dark.pulses.length),
        landed: false,
      });
      return;
    }
  }

  private draw(context: CanvasRenderingContext2D): void {
    const { width, height, angle } = this;
    const radius = Math.min(width, height) * 0.44;
    const centerX = width / 2;
    const centerY = height / 2;

    const palette = PALETTES[this.theme.current()];
    context.clearRect(0, 0, width, height);

    // Disco opaco: esconde o que está atrás e dá volume à esfera
    const body = context.createRadialGradient(
      centerX - radius * 0.3,
      centerY - radius * 0.35,
      radius * 0.1,
      centerX,
      centerY,
      radius,
    );
    body.addColorStop(0, palette.body[0]);
    body.addColorStop(1, palette.body[1]);
    context.fillStyle = body;
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fill();

    const rim = context.createRadialGradient(
      centerX,
      centerY,
      radius * 0.9,
      centerX,
      centerY,
      radius * 1.16,
    );
    rim.addColorStop(0, `rgba(${palette.rim[0]}, 0)`);
    rim.addColorStop(0.42, `rgba(${palette.rim[1]}, 0.2)`);
    rim.addColorStop(1, `rgba(${palette.rim[2]}, 0)`);
    context.fillStyle = rim;
    context.fillRect(0, 0, width, height);

    // Pontos agrupados por profundidade: um fillStyle por grupo, em vez de um por ponto
    const buckets: Vector[][] = Array.from({ length: DEPTH_BUCKETS }, () => []);
    for (const point of this.points) {
      const rotated = rotate(point, angle);
      if (rotated.z <= 0) continue;
      buckets[Math.min(DEPTH_BUCKETS - 1, Math.floor(rotated.z * DEPTH_BUCKETS))].push(rotated);
    }
    buckets.forEach((points, bucket) => {
      const depth = (bucket + 1) / DEPTH_BUCKETS;
      const size = 1.1 + depth * 1.2;
      const alpha = palette.dotAlpha[0] + depth * palette.dotAlpha[1];
      context.fillStyle = `rgba(${palette.dots}, ${alpha})`;
      for (const point of points) {
        context.fillRect(centerX + point.x * radius, centerY + point.y * radius, size, size);
      }
    });

    context.lineCap = 'round';
    for (const pulse of this.pulses) {
      let previous: Vector | null = null;
      for (let step = TRAIL; step >= 0; step--) {
        const progress = pulse.progress - step * TRAIL_STEP;
        if (progress < 0 || progress > 1) {
          previous = null;
          continue;
        }
        const rotated = rotate(along(pulse.from, pulse.to, progress), angle);
        if (rotated.z < 0) {
          previous = null;
          continue;
        }
        if (previous) {
          const fade = 1 - step / TRAIL;
          context.strokeStyle = `rgba(${palette.pulses[pulse.color]}, ${fade * fade})`;
          context.lineWidth = 0.6 + fade * 1.5;
          context.beginPath();
          context.moveTo(centerX + previous.x * radius, centerY + previous.y * radius);
          context.lineTo(centerX + rotated.x * radius, centerY + rotated.y * radius);
          context.stroke();
        }
        previous = rotated;
      }
    }

    for (const ripple of this.ripples) {
      const rotated = rotate(ripple.at, angle);
      if (rotated.z < 0) continue;
      const x = centerX + rotated.x * radius;
      const y = centerY + rotated.y * radius;
      context.strokeStyle = `rgba(${palette.pulses[ripple.color]}, ${(1 - ripple.age) * 0.85})`;
      context.lineWidth = 1.2;
      context.beginPath();
      context.arc(x, y, 2 + ripple.age * 16, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = `rgba(${palette.pulses[ripple.color]}, ${1 - ripple.age})`;
      context.beginPath();
      context.arc(x, y, 2, 0, Math.PI * 2);
      context.fill();
    }
  }
}
