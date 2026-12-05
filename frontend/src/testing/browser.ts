/** APIs do navegador que o jsdom não implementa. */
export function stubBrowserApis(): void {
  class Observer {
    observe(): void {
      // sem layout no jsdom
    }
    disconnect(): void {
      // nada a liberar
    }
  }
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('IntersectionObserver', Observer);
  // Com movimento reduzido, contadores e globo desenham direto o valor final
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
}
