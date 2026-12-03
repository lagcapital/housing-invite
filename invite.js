(() => {
  'use strict';

  const heading = document.querySelector('#gate-heading');
  const message = document.querySelector('#gate-status');
  const gate = document.querySelector('#gate');
  const frame = document.querySelector('#guide');
  const keyPattern = /^#invite=([A-Za-z0-9_-]{43})$/;
  let openedDocument = null;
  let pending = null;

  function setMessage(title, text) {
    heading.textContent = title;
    message.textContent = text;
  }

  function closeGuide() {
    frame.hidden = true;
    frame.removeAttribute('src');
    gate.hidden = false;
    if (openedDocument) {
      URL.revokeObjectURL(openedDocument);
      openedDocument = null;
    }
  }

  async function showGuide() {
    if (pending) pending.abort();
    closeGuide();

    const invitation = keyPattern.exec(window.location.hash);
    if (!invitation) {
      setMessage('Invite required', 'Open the full invitation link you received to view the apartment guide.');
      return;
    }

    if (!window.crypto?.subtle) {
      setMessage('Open in your browser', 'Use a recent browser over HTTPS to open this invitation.');
      return;
    }
    const request = new AbortController();
    pending = request;
    setMessage('Opening the apartment guide', 'Loading the encrypted file…');

    try {
      const response = await fetch('guide-houses-2027.aes', {signal:request.signal, referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('Missing guide');
      const encrypted = new Uint8Array(await response.arrayBuffer());
      const base64 = invitation[1].replace(/-/g, '+').replace(/_/g, '/') + '=';
      const rawKey = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
      const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
      const payload = await crypto.subtle.decrypt({
        name: 'AES-GCM',
        iv: encrypted.subarray(0, 12)
      }, key, encrypted.subarray(12));
      if (request.signal.aborted) return;
      openedDocument = URL.createObjectURL(new Blob([payload], {type:'text/html;charset=utf-8'}));
      frame.src = openedDocument;
      frame.hidden = false;
      gate.hidden = true;
    } catch {
      if (request.signal.aborted) return;
      setMessage('Couldn’t open this invitation', 'Check that you opened the full invitation link, including everything after the #, then try again.');
    }
  }

  window.addEventListener('hashchange', showGuide);
  showGuide();
})();
