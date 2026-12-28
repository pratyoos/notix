// Show this server's address in the samples, so copied commands work as they are.
const wsOrigin = location.origin.replace(/^http/, 'ws');
for (const code of document.querySelectorAll('.sample code')) {
  code.textContent = code.textContent
    .replaceAll('http://localhost:3000', location.origin)
    .replaceAll('ws://localhost:3000', wsOrigin);
}

// The clipboard API only exists on HTTPS and localhost.
if (navigator.clipboard) {
  for (const sample of document.querySelectorAll('.sample[data-copy]')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          sample.querySelector('code').textContent,
        );
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed';
      }
      setTimeout(() => (button.textContent = 'Copy'), 2000);
    });
    sample.append(button);
  }
}
