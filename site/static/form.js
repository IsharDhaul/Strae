// Sends a removal form without leaving the page, so nothing the person wrote is lost if it fails.
const form = document.querySelector('form');
const button = form.querySelector('button');
const failed = form.querySelector('.failed');
const sent = document.querySelector('.sent');

function showFailure(lines) {
  failed.replaceChildren(
    ...lines.map((line) => Object.assign(document.createElement('p'), { textContent: line })),
  );
  failed.hidden = false;
  failed.focus();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  failed.hidden = true;
  try {
    const response = await fetch(form.dataset.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const answer = await response.json();
    if (response.status === 400) {
      showFailure(answer.problems);
      return;
    }
    if (!answer.reference) throw new Error('No reference came back');
    sent.querySelector('.reference').textContent = answer.reference;
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
  } catch {
    showFailure([
      `This was not sent. What you wrote is still here, so you can try again, or email it to ${form.dataset.email}.`,
    ]);
  } finally {
    button.disabled = false;
  }
});
