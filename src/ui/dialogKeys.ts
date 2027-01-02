export function focusInView(element: HTMLElement | undefined | null): void {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Collect on each Tab press. Switching tiers and joining a room replace controls. */
export function cycleFocus(root: HTMLElement, event: KeyboardEvent): void {
  event.preventDefault();
  const targets = [...root.querySelectorAll<HTMLElement>(
    'button, input, select, textarea, a[href], [tabindex]'
  )].filter(el => el.tabIndex >= 0 && !el.matches(':disabled') &&
    !el.closest('.hidden, [inert]') && el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== 'hidden');
  if (!targets.length) return;
  const index = targets.indexOf(document.activeElement as HTMLElement);
  const next = index < 0
    ? (event.shiftKey ? targets.length - 1 : 0)
    : (index + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
  focusInView(targets[next]);
}

/** A virtual keyboard can cover fixed dialogs without resizing the layout viewport. */
export function followTextInputs(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  let active: HTMLElement | null = null;
  let frame = 0;
  const update = () => {
    frame = 0;
    const field = document.activeElement;
    const dialog = field instanceof HTMLInputElement && (field.type === 'text' || field.type === 'search')
      ? field.closest<HTMLElement>('#profile-setup-modal, #room-modal, #leaderboard-modal, #course-modal')
      : null;
    const next = viewport.height < window.innerHeight - 64 ? dialog : null;
    if (active && active !== next) {
      active.style.removeProperty('top');
      active.style.removeProperty('height');
      active.classList.remove('keyboard-open');
    }
    active = next;
    if (!active || !field) return;
    active.style.top = `${viewport.offsetTop}px`;
    active.style.height = `${viewport.height}px`;
    active.classList.add('keyboard-open');
    // Only scroll the dialog. Moving the document can fight the browser's
    // own adjustment of the visual viewport while the keyboard animates.
    const pane = field.closest<HTMLElement>('#room-browser-view') ?? active;
    const box = field.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    const header = pane.querySelector('.gallery-header')?.clientHeight ?? 0;
    const top = bounds.top + header + 8;
    if (box.top < top || box.bottom > bounds.bottom - 8) {
      pane.scrollTop += (box.top + box.bottom - top - bounds.bottom) / 2;
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
}
