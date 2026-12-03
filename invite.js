(() => {
  'use strict';

  const heading = document.querySelector('#gate-heading');
  const message = document.querySelector('#gate-status');
  const gate = document.querySelector('#gate');
  const frame = document.querySelector('#guide');
  const keyPattern = /^#invite=([A-Za-z0-9_-]{43})$/;
  const photoPattern = /^[a-f0-9]{24}$/;
  let active = null;

  function showMessage(title, text) {
    heading.textContent = title;
    message.textContent = text;
    gate.hidden = false;
  }

  function clearGuide() {
    const previous = active;
    active = null;
    frame.hidden = true;
    frame.removeAttribute('src');
    gate.hidden = true;
    if (previous) {
      previous.controller.abort();
      for (const url of previous.urls) URL.revokeObjectURL(url);
    }
  }

  async function decryptFile(path, key, signal) {
    const response = await fetch(path, {signal, referrerPolicy:'no-referrer'});
    if (!response.ok) throw new Error('Missing encrypted file');
    const encrypted = new Uint8Array(await response.arrayBuffer());
    if (encrypted.length < 28) throw new Error('Invalid encrypted file');
    return crypto.subtle.decrypt({
      name: 'AES-GCM',
      iv: encrypted.subarray(0, 12)
    }, key, encrypted.subarray(12));
  }

  function objectURL(session, data, type) {
    if (session !== active) throw new Error('Invitation changed');
    const url = URL.createObjectURL(new Blob([data], {type}));
    session.urls.add(url);
    return url;
  }

  window.housingInvitePhoto = (id, caller) => {
    const session = active;
    if (!session?.key || caller !== frame.contentWindow || !photoPattern.test(id)) {
      return Promise.reject(new Error('Photo unavailable'));
    }
    if (!session.photos.has(id)) {
      const promise = decryptFile('photos/' + id + '.aes', session.key, session.controller.signal)
        .then(data => objectURL(session, data, 'image/webp'))
        .catch(error => {
          session.photos.delete(id);
          throw error;
        });
      session.photos.set(id, promise);
    }
    return session.photos.get(id);
  };

  async function showGuide() {
    clearGuide();
    const invitation = keyPattern.exec(window.location.hash);
    if (!invitation) {
      showMessage('Invite required', 'Open the full invitation link you received to view the apartment guide.');
      return;
    }
    if (!window.crypto?.subtle) {
      showMessage('Open in your browser', 'Use a recent browser over HTTPS to open this invitation.');
      return;
    }
    const session = {controller:new AbortController(), key:null, urls:new Set(), photos:new Map()};
    active = session;

    try {
      const base64 = invitation[1].replace(/-/g, '+').replace(/_/g, '/') + '=';
      const rawKey = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
      session.key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
      const fast = typeof DecompressionStream === 'function';
      const source = fast ? 'guide-fast-2027-r2.aes' : 'guide-houses-2027.aes';
      const decrypted = await decryptFile(source, session.key, session.controller.signal);
      const data = fast
        ? await new Response(new Blob([decrypted]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        : decrypted;
      frame.src = objectURL(session, data, 'text/html;charset=utf-8');
      frame.hidden = false;
    } catch {
      if (active !== session) return;
      clearGuide();
      showMessage('Couldn’t open this invitation', 'Check that you opened the full invitation link, including everything after the #, then try again.');
    }
  }

  window.addEventListener('hashchange', showGuide);
  showGuide();
})();
