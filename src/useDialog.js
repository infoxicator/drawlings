import {useEffect, useRef} from 'react';

const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]';

export default function useDialog(open, onClose) {
  const close = useRef(onClose);
  const trigger = useRef(null);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (!dialog) return;
    const prior = trigger.current || document.activeElement;
    const frame = requestAnimationFrame(() => dialog.querySelector('.close-button')?.focus());
    function onKey(event) {
      if (event.key === 'Escape') {
        close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const elements = [...dialog.querySelectorAll(focusable)].filter(element => element.tabIndex >= 0 && element.getClientRects().length);
      const first = elements[0], last = elements.at(-1), active = document.activeElement;
      if (!first) return;
      if (!dialog.contains(active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      trigger.current = null;
      prior?.focus({preventScroll: true});
    };
  }, [open]);

  return event => { trigger.current = event.currentTarget; };
}
