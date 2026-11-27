// Install button, shown only when the browser can actually install the app.

import { $, setStatus } from './ui.ts';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallingNavigator = Navigator & { install(): Promise<unknown> };

export function initInstall(): void {
  const button = $<HTMLButtonElement>('#install');
  const native = typeof (Navigator.prototype as Partial<InstallingNavigator>).install === 'function';
  let deferred: InstallPromptEvent | undefined;
  if (native && !window.matchMedia('(display-mode: standalone)').matches) button.hidden = false;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    button.hidden = false;
  });
  window.addEventListener('appinstalled', () => (button.hidden = true));

  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    // aria-disabled keeps the focus on the button.
    button.setAttribute('aria-disabled', 'true');
    try {
      if (native) {
        // Called straight from the click to keep the user activation.
        await (navigator as InstallingNavigator).install();
        button.hidden = true;
        setStatus('Application installée ou ouverte.', 'success');
      } else if (deferred) {
        // The event can be used only once.
        const prompt = deferred;
        deferred = undefined;
        await prompt.prompt();
        const { outcome } = await prompt.userChoice;
        setStatus(outcome === 'accepted' ? 'Application installée.' : 'Installation annulée.');
        if (!deferred) button.hidden = true;
      }
    } catch (error) {
      const cancelled = error instanceof Error && error.name === 'AbortError';
      setStatus(cancelled ? 'Installation annulée.' : 'L’installation n’a pas pu démarrer.', 'error');
    } finally {
      button.removeAttribute('aria-disabled');
    }
  });
}
