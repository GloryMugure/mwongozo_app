(() => {
  const saveButton = document.getElementById('save-note');
  const bookmarkButton = document.getElementById('bookmark-lesson');
  const revisionButton = document.getElementById('queue-revision');
  const status = document.getElementById('study-tool-status');
  const send = async (url, payload) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content || '' }, body: JSON.stringify(payload) });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || 'Could not save. Please try again.');
    if (!result) throw new Error('The server returned an invalid response. Please refresh and try again.');
    return result;
  };
  const payloadFor = element => ({ course: element.dataset.course, lesson: Number(element.dataset.lesson) });
  saveButton?.addEventListener('click', async () => {
    const note = document.getElementById('lesson-note');
    saveButton.disabled = true;
    try { await send('/api/note', { ...payloadFor(saveButton), body: note.value }); if (status) status.textContent = note.value.trim() ? 'Notes saved locally.' : 'Note cleared.'; }
    catch (error) { if (status) status.textContent = error.message; }
    finally { saveButton.disabled = false; }
  });
  bookmarkButton?.addEventListener('click', async () => {
    bookmarkButton.disabled = true;
    try { const result = await send('/api/bookmark', payloadFor(bookmarkButton)); bookmarkButton.textContent = result.bookmarked ? 'Remove bookmark' : 'Bookmark lesson'; if (status) status.textContent = result.bookmarked ? 'Lesson bookmarked.' : 'Bookmark removed.'; }
    catch (error) { if (status) status.textContent = error.message; }
    finally { bookmarkButton.disabled = false; }
  });
  revisionButton?.addEventListener('click', async () => {
    revisionButton.disabled = true;
    try { const result = await send('/api/revision', payloadFor(revisionButton)); revisionButton.textContent = 'Revision scheduled'; if (status) status.textContent = `Added to revision queue for ${result.due_date}.`; }
    catch (error) { if (status) status.textContent = error.message; }
    finally { revisionButton.disabled = false; }
  });
})();
