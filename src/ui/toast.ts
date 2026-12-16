export type ToastKind = 'ok' | 'error' | 'info';

/**
 * Floating bottom-right toast notification stack mounted on document.body.
 * Causes zero layout shift and never triggers an app re-render on show/dismiss.
 */
export class ToastManager {
  private container: HTMLElement;

  constructor() {
    const existing = document.querySelector<HTMLElement>('.toast-stack');
    if (existing) {
      this.container = existing;
    } else {
      this.container = document.createElement('div');
      this.container.className = 'toast-stack';
      this.container.setAttribute('aria-live', 'polite');
      this.container.setAttribute('aria-atomic', 'false');
      document.body.appendChild(this.container);
    }
  }

  show(text: string, kind: ToastKind = 'info', durationMs = 3400): void {
    const item = document.createElement('div');
    item.className = `toast-item toast-${kind}`;
    item.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');

    const msg = document.createElement('span');
    msg.className = 'toast-msg';
    msg.textContent = text;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';

    item.append(dot, msg, closeBtn);
    this.container.appendChild(item);

    // Keep at most 4 stacked toasts
    while (this.container.children.length > 4) {
      this.container.firstElementChild?.remove();
    }

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      item.classList.add('is-leaving');
      window.setTimeout(() => item.remove(), 200);
    };

    closeBtn.addEventListener('click', dismiss);

    // Trigger entrance transition on next frame
    requestAnimationFrame(() => {
      item.classList.add('is-visible');
    });

    if (durationMs > 0) {
      window.setTimeout(dismiss, durationMs);
    }
  }
}
