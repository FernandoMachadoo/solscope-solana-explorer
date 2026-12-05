import { afterNextRender, Injector } from '@angular/core';

/** Foca também o que não é interativo, como um título. */
export function focusElement(
  element: HTMLElement | null | undefined,
  options?: FocusOptions,
): void {
  if (!element) return;
  if (!element.matches('a[href], button, input, [tabindex]'))
    element.setAttribute('tabindex', '-1');
  element.focus(options);
}

/**
 * Chamada antes de uma mudança de estado: se o controle focado sumir da tela com ela, o foco vai
 * para o destino indicado em vez de cair no `body`.
 */
export function rescueFocus(injector: Injector, fallback: () => HTMLElement | null): void {
  const active = document.activeElement;
  if (!active || active === document.body) return;
  afterNextRender(
    () => {
      if (!active.isConnected) focusElement(fallback());
    },
    { injector },
  );
}
