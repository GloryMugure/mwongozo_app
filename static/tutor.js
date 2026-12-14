(() => {
  const root = document.querySelector('[data-tutor-root]');
  if (!root) return;
  const form = document.getElementById('tutor-form');
  const input = document.getElementById('tutor-input');
  const send = document.getElementById('tutor-send');
  const messages = document.getElementById('tutor-messages');
  const errorBox = document.getElementById('tutor-error');
  const usage = document.getElementById('tutor-usage');
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
  let conversationId = root.dataset.conversation || '';
  const configured = root.dataset.configured === 'true';
  let limitReached = Number(root.dataset.remaining || 0) <= 0;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function formatMarkdown(raw) {
    let value = escapeHtml(raw || '');
    const codeBlocks = [];
    value = value.replace(/```([\w+#.-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
      const index = codeBlocks.length;
      codeBlocks.push(`<pre class="tutor-code-block"><code>${code.replace(/\n$/, '')}</code></pre>`);
      return `@@CODEBLOCK${index}@@`;
    });
    value = value.replace(/`([^`]+)`/g, '<code>$1</code>');
    value = value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    value = value.replace(/^### (.+)$/gm, '<h4>$1</h4>');
    value = value.replace(/^## (.+)$/gm, '<h3>$1</h3>');
    value = value.replace(/^# (.+)$/gm, '<h3>$1</h3>');
    value = value.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
    value = value.replace(/(^|\n)([-*] .+(?:\n[-*] .+)*)/g, (match, prefix, list) => {
      const items = list.split('\n').map(line => `<li>${line.replace(/^[-*] /, '')}</li>`).join('');
      return `${prefix}<ul>${items}</ul>`;
    });
    value = value.replace(/\n/g, '<br>');
    value = value.replace(/@@CODEBLOCK(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || '');
    return value;
  }
  function enhanceMarkdown(scope = messages) {
    scope.querySelectorAll('[data-format-markdown]').forEach(node => {
      if (node.dataset.formatted) return;
      const raw = node.textContent;
      node.innerHTML = formatMarkdown(raw);
      node.dataset.formatted = 'true';
    });
  }
  enhanceMarkdown();

  function addMessage(role, content) {
    const article = document.createElement('article');
    article.className = `tutor-message ${role === 'user' ? 'from-user' : 'from-assistant'}`;
    const label = document.createElement('div');
    label.className = 'tutor-message-label';
    label.textContent = role === 'user' ? 'YOU' : 'MWONGOZO TUTOR';
    const body = document.createElement('div');
    body.className = 'tutor-message-content';
    body.dataset.formatMarkdown = 'true';
    body.textContent = content;
    const time = document.createElement('time');
    time.textContent = 'just now';
    article.append(label, body, time);
    messages.append(article);
    enhanceMarkdown(article);
    messages.scrollTop = messages.scrollHeight;
  }
  function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = false;
  }
  function hideError() {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }
  function setBusy(busy) {
    send.disabled = busy || !configured || limitReached;
    input.disabled = busy || !configured || limitReached;
    send.textContent = busy ? 'Thinking…' : 'Send question ↗';
    form.classList.toggle('is-busy', busy);
  }
  async function submitQuestion(text) {
    const question = (text || '').trim();
    if (!question || !configured) return;
    hideError();
    document.getElementById('tutor-welcome')?.remove();
    addMessage('user', question);
    const pendingUserMessage = messages.lastElementChild;
    input.value = '';
    setBusy(true);
    const waiting = document.createElement('div');
    waiting.className = 'tutor-thinking';
    waiting.id = 'tutor-thinking';
    waiting.textContent = 'Mwongozo Tutor is working through your question…';
    messages.append(waiting);
    messages.scrollTop = messages.scrollHeight;
    try {
      const response = await fetch(root.dataset.apiUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRFToken': csrf},
        body: JSON.stringify({
          message: question,
          conversation_id: conversationId || null,
          course: root.dataset.course || null,
          lesson: root.dataset.lesson || null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      waiting.remove();
      if (!response.ok) throw new Error(result.error || 'The tutor could not answer. Please try again.');
      conversationId = result.conversation_id;
      root.dataset.conversation = conversationId;
      if (usage && typeof result.remaining_today === 'number') {
        const total = Number(usage.textContent.match(/of (\d+)/)?.[1] || 0);
        usage.textContent = `${result.remaining_today} of ${total || result.remaining_today} questions left in the rolling 24-hour window`;
      }
      addMessage('assistant', result.reply);
      if (window.history?.replaceState) {
        const url = new URL(window.location.href);
        url.searchParams.delete('course');
        url.searchParams.delete('lesson');
        url.searchParams.set('conversation', conversationId);
        window.history.replaceState({}, '', url);
      }
      if (result.remaining_today <= 0) {
        limitReached = true;
        input.disabled = true;
        send.disabled = true;
      }
    } catch (error) {
      waiting.remove();
      showError(error.message || 'The tutor is unavailable. Try again shortly.');
      pendingUserMessage?.remove();
      input.value = question;
    } finally {
      setBusy(false);
      if (input.disabled && configured) send.disabled = true;
      if (!input.disabled) input.focus();
    }
  }
  form?.addEventListener('submit', event => {
    event.preventDefault();
    submitQuestion(input.value);
  });
  input?.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  document.querySelectorAll('[data-tutor-prompt]').forEach(button => {
    button.addEventListener('click', () => {
      input.value = button.dataset.tutorPrompt || '';
      input.focus();
    });
  });
})();
