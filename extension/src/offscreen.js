chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message?.target !== 'offscreen') return;
  const { text, html } = message.payload;
  document.addEventListener(
    'copy',
    (event) => {
      event.preventDefault();
      event.clipboardData.setData('text/plain', text);
      if (html) event.clipboardData.setData('text/html', html);
    },
    { once: true },
  );
  respond(document.execCommand('copy'));
});
