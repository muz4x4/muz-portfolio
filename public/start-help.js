/**
 * Loaded before the app, so that a page that can't start is never left blank. It uses nothing of the app's, because the
 * app is what is missing. Its name never changes, so a page of any version finds it. Saved data is never touched.
 */
(() => {
  const base = new URL('.', document.currentScript.src);
  const TRIED = `${base.pathname}:start-repaired`;
  /** Once its script is here, the app speaks up by itself within 16 seconds. */
  const SILENT_FOR = 20_000;
  /** Its script can be slow to arrive, which is no fault. Asking for it again would only start it from the beginning. */
  const SAY_SLOW_AFTER = 12_000;
  const GIVE_UP_AFTER = 90_000;
  const ANSWER_WITHIN = 10_000;
  let box;
  let hasFailed = false;
  const isBlank = () => [...(document.getElementById('root')?.childNodes ?? [])].every((part) => part === box);
  const within = (work) => Promise.race([work, new Promise((_, fail) => { setTimeout(() => fail(new Error('No answer')), ANSWER_WITHIN); })]);

  /**
   * True if the app's address gives a page and that page's script. The stored files answer for the usual address, also
   * offline, so this adds something they don't know.
   */
  async function isWholeOnline() {
    const ask = (address, method) => within(fetch(`${address}?fresh=${Date.now()}`, { cache: 'no-store', method }));
    const page = await ask(base, 'GET');
    const script = page.ok && /<script type="module"[^>]* src="([^"]+)"/.exec(await page.text())?.[1];
    // Only asked after, not fetched, because it can take a while to arrive.
    return Boolean(script) && (await ask(new URL(script, base), 'HEAD')).ok;
  }

  /**
   * Lets go of the stored files and opens the app from its address. Only once the app is known to be there, because
   * without stored files it needs the internet to open. False if it isn't.
   */
  async function repair() {
    try {
      if (!(await isWholeOnline())) return false;
      const registration = await within(navigator.serviceWorker?.getRegistration(base));
      // The browser can answer with a worker for the whole of the address, which would be another app's.
      if (registration?.scope === base.href) await within(registration.unregister());
      for (const name of await caches.keys()) if (name.endsWith(base.href)) await caches.delete(name);
    } catch {
      return false;
    }
    location.reload();
    return true;
  }

  /** Shows a message in place of the blank page, or of the message before. Gives a way to add to it. */
  function say(heading, words) {
    box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'max-width:480px;margin:0 auto;padding:calc(24px + env(safe-area-inset-top)) 20px 24px;color:#fff;font:400 17px/1.45 system-ui,sans-serif';
    const add = (kind, text, style = '') => {
      const part = document.createElement(kind);
      part.textContent = text;
      part.style.cssText = style;
      box.append(part);
      return part;
    };
    add('h1', heading, 'font-size:24px;margin:0 0 12px');
    add('p', words, 'margin:0 0 14px');
    document.getElementById('root')?.replaceChildren(box);
    return add;
  }

  function sayFailed() {
    if (hasFailed || !isBlank()) return;
    hasFailed = true;
    const add = say('The app didn’t open', 'Your saved data hasn’t been touched. Please don’t remove the app, because that would delete it.');
    const says = add('p', 'While you’re online, tap Open again. The app then gets a fresh copy of itself.', 'margin:0 0 18px');
    const button = add('button', 'Open again', 'width:100%;min-height:52px;border:0;border-radius:26px;background:#2a3ce8;color:#fff;font:700 17px system-ui,sans-serif');
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = 'Opening…';
      if (await repair()) return;
      button.disabled = false;
      button.textContent = 'Open again';
      says.textContent = 'The app can’t be fetched just now. Check your connection. If that’s fine, wait 10 minutes, then tap Open again.';
    });
  }

  // A script that can't be loaded will never start the app, so there is nothing to wait for. Once is enough to try by itself.
  window.addEventListener('error', async ({ target }) => {
    if (!(target instanceof HTMLScriptElement) || !isBlank()) return;
    if (sessionStorage.getItem(TRIED) === null) {
      sessionStorage.setItem(TRIED, 'yes');
      if (await repair()) return;
    }
    sayFailed();
  }, { capture: true });

  let hasArrived = false;
  window.addEventListener('load', ({ target }) => {
    if (!(target instanceof HTMLScriptElement) || target.type !== 'module') return;
    hasArrived = true;
    setTimeout(sayFailed, SILENT_FOR);
  }, { capture: true });
  setTimeout(() => {
    if (!hasArrived && isBlank() && !box) say('Still opening', 'The app is taking a while to arrive. It opens by itself once it’s here.');
  }, SAY_SLOW_AFTER);
  setTimeout(() => { if (!hasArrived) sayFailed(); }, GIVE_UP_AFTER);
})();
