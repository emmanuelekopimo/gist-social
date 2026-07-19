'use strict';

// Voting: click ▲/▼ toggles the vote; clicking your active vote removes it.
document.addEventListener('click', async (e) => {
  const button = e.target.closest('.vote');
  if (!button) return;
  const holder = button.closest('[data-type][data-id]');
  if (!holder) return;

  const type = holder.dataset.type; // 'post' | 'reply'
  const id = holder.dataset.id;
  const isUp = button.classList.contains('up');
  const currentlyVoted = button.classList.contains('voted');
  const dir = currentlyVoted ? 0 : (isUp ? 1 : -1);

  try {
    const res = await fetch(`/${type}/${id}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ dir }),
    });
    if (res.status === 401) {
      window.location.href = '/auth/login?next=' + encodeURIComponent(window.location.pathname);
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    holder.querySelector('.score').textContent = data.score > 0 ? '+' + data.score : String(data.score);
    holder.querySelector('.vote.up').classList.toggle('voted', data.dir === 1);
    holder.querySelector('.vote.down').classList.toggle('voted', data.dir === -1);
  } catch {
    /* network hiccup — leave the UI as it was */
  }
});
