import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiWake, apiWakeInterceptor, SLEEPS_AFTER_MS, SLOW_AFTER_MS } from './api-wake';

describe('aviso de cold start', () => {
  let wake: ApiWake;
  let http: HttpTestingController;
  const get = () =>
    TestBed.inject(HttpClient)
      .get('/api/x')
      .subscribe({ error: () => undefined });

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiWakeInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    wake = TestBed.inject(ApiWake);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.useRealTimers());

  it('aparece só quando a primeira resposta passa de 4 segundos', () => {
    get();
    vi.advanceTimersByTime(SLOW_AFTER_MS - 500);
    expect(wake.waitingSeconds()).toBeNull();

    vi.advanceTimersByTime(8500);
    expect(wake.waitingSeconds()).toBe(12);

    http.expectOne('/api/x').flush({});
    expect(wake.waitingSeconds()).toBeNull();
  });

  it('não reaparece em consultas lentas depois que a API respondeu', () => {
    get();
    http.expectOne('/api/x').flush({});

    get();
    vi.advanceTimersByTime(SLOW_AFTER_MS * 3);

    expect(wake.waitingSeconds()).toBeNull();
  });

  it('volta a valer se a API deixar de responder, e some ao desistir', () => {
    get();
    http.expectOne('/api/x').error(new ProgressEvent('x'));
    expect(wake.waitingSeconds()).toBeNull();

    get();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    expect(wake.waitingSeconds()).toBe(4);
    http.expectOne('/api/x').flush('', { status: 503, statusText: 'x' });
    expect(wake.waitingSeconds()).toBeNull();
  });

  it('volta a avisar depois de tempo suficiente para o servidor hibernar', () => {
    get();
    http.expectOne('/api/x').flush({});

    vi.advanceTimersByTime(SLEEPS_AFTER_MS);
    get();
    vi.advanceTimersByTime(SLOW_AFTER_MS);

    expect(wake.waitingSeconds()).toBe(4);
    http.expectOne('/api/x').flush({});
  });
});
