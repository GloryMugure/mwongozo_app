(() => {
  const requestJson = async (url, payload) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content || '' }, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error('Could not save this change. Refresh and try again.');
    return response.json();
  };
  document.querySelectorAll('.revision-row [data-quality]').forEach(button => {
    button.addEventListener('click', async () => {
      const row = button.closest('.revision-row');
      const id = Number(row.dataset.revisionId);
      row.querySelectorAll('button').forEach(item => item.disabled = true);
      try {
        const result = await requestJson('/api/review', { id, quality: button.dataset.quality });
        const label = row.querySelector('.study-list-type');
        label.textContent = `Next review · ${result.due_date} (${result.interval_days} days)`;
        row.querySelectorAll('button').forEach(item => item.disabled = false);
      } catch (error) {
        row.querySelector('.study-list-type').textContent = error.message;
        row.querySelectorAll('button').forEach(item => item.disabled = false);
      }
    });
  });
})();
