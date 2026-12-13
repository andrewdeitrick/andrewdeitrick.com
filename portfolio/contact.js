// Keep the form usable even when the 3D scene is unavailable.
(() => {
  const dialog = document.getElementById('contact');
  if (!dialog.showModal) return;
  // Changing history on close can leave :target matching a closed dialog.
  dialog.classList.add('enhanced');
  const form = dialog.querySelector('form');
  const receipt = dialog.querySelector('.receipt');
  const error = form.querySelector('[role=alert]');
  const send = form.querySelector('button');
  const label = send.querySelector('span');
  const close = dialog.querySelector('.dismiss');
  const done = receipt.querySelector('button');

  // Leave the current scene and scroll position intact. Also support
  // direct links and old bookmarks that end in #contact.
  function openContact() {
    if (!dialog.open) dialog.showModal();
  }
  document.querySelectorAll('a[href="#contact"]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openContact();
    });
  });
  function syncHash() {
    if (location.hash === '#contact') openContact();
    else dialog.close();
  }
  window.addEventListener('hashchange', syncHash);
  syncHash();
  close.onclick = event => {
    event.preventDefault();
    dialog.close();
  };
  done.onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (location.hash === '#contact') {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    form.hidden = false;
    receipt.hidden = true;
  });

  const fields = [form.elements.name, form.elements.email, form.elements.message];
  for (const field of fields) {
    field.addEventListener('input', () => field.setCustomValidity(''));
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (send.disabled) return;
    error.textContent = '';
    for (const field of fields) {
      if (!field.value.trim()) {
        field.setCustomValidity('Please fill in this field.');
        field.reportValidity();
        return;
      }
    }
    const body = new FormData(form);
    send.disabled = true;
    fields.forEach(field => field.readOnly = true);
    label.textContent = 'Sending…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(form.action, {
        method: 'POST', body, headers: { Accept: 'application/json' }, signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || result.ok === false || result.errors?.length) {
        error.textContent = result.errors?.[0]?.message || 'Your message could not be sent. Please try again later.';
        return;
      }
      form.reset();
      if (dialog.open) {
        form.hidden = true;
        receipt.hidden = false;
        done.focus();
      }
    } catch {
      error.textContent = 'Couldn’t confirm that your message was sent. Your draft is still here. Check your connection and try again.';
    } finally {
      clearTimeout(timer);
      send.disabled = false;
      fields.forEach(field => field.readOnly = false);
      label.textContent = 'Send message';
    }
  });
})();
