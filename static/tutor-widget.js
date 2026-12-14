(() => {
  const root = document.querySelector('[data-tutor-widget]');
  if (!root) return;

  const panel = root.querySelector('#tutor-widget-panel');
  const toggle = root.querySelector('[data-widget-toggle]');
  const close = root.querySelector('[data-widget-close]');
  const newChat = root.querySelector('[data-widget-new]');
  const messages = root.querySelector('[data-widget-messages]');
  const form = root.querySelector('[data-widget-form]');
  const input = root.querySelector('[data-widget-input]');
  const send = root.querySelector('[data-widget-send]');
  const error = root.querySelector('[data-widget-error]');
  const status = root.querySelector('[data-widget-status]');
  const context = root.querySelector('[data-widget-context]');
  const usage = root.querySelector('[data-widget-usage]');

  let conversationId = '';
  let configured = false;
  let remaining = 0;
  let dailyLimit = 0;
  let loaded = false;
  let busy = false;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function formatMarkdown(raw) {
    let value = escapeHtml(raw || '');
    const blocks = [];
    value = value.replace(/```([\w+#.-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
      const index = blocks.length;
      const safeLanguage = escapeHtml(language || '');
      blocks.push(`<pre class="tutor-code-block"><code data-language="${safeLanguage}">${code.replace(/\n$/, '')}</code></pre>`);
      return `@@WIDGET_CODE_${index}@@`;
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
    value = value.replace(/@@WIDGET_CODE_(\d+)@@/g, (_, index) => blocks[Number(index)] || '');
    return value;
  }

  function renderMessage(role, content, timestamp = '') {
    const article = document.createElement('article');
    article.className = `tutor-message ${role === 'user' ? 'from-user' : 'from-assistant'}`;
    const label = document.createElement('div');
    label.className = 'tutor-message-label';
    label.textContent = role === 'user' ? 'YOU' : 'MWONGOZO TUTOR';
    const body = document.createElement('div');
    body.className = 'tutor-message-content';
    body.innerHTML = formatMarkdown(content);
    article.append(label, body);
    if (timestamp) {
      const time = document.createElement('time');
      time.textContent = timestamp;
      article.append(time);
    }
    messages.append(article);
    messages.scrollTop = messages.scrollHeight;
    return article;
  }

  function renderWelcome() {
    const welcome = document.createElement('div');
    welcome.className = 'tutor-widget-welcome';
    welcome.innerHTML = `
      <span class="tutor-widget-welcome-mark" aria-hidden="true">m<span>·</span></span>
      <b>What are you working on?</b>
      <p>Ask about a programming concept, paste an error, or get help with a course exercise.</p>
      <div class="tutor-widget-prompts">
        <button type="button" data-prompt="Explain a Python concept with a short example.">Explain a concept</button>
        <button type="button" data-prompt="Help me debug this code. Ask me for the error or output you need.">Debug my code</button>
        <button type="button" data-prompt="Give me a short coding exercise with hints, but do not show the solution yet.">Give me practice</button>
      </div>`;
    messages.replaceChildren(welcome);
    welcome.querySelectorAll('[data-prompt]').forEach(button => {
      button.addEventListener('click', () => {
        input.value = button.dataset.prompt || '';
        input.focus();
      });
    });
  }

  function renderSetupNotice() {
    const notice = document.createElement('div');
    notice.className = 'tutor-widget-setup';
    notice.innerHTML = '<b>The tutor is not connected yet.</b><p>Add <code>GEMINI_API_KEY</code> to the private <code>.env</code> file and restart Mwongozo.</p><a href="' + root.dataset.tutorPage + '">View setup instructions ↗</a>';
    messages.replaceChildren(notice);
  }

  function updateUsage() {
    usage.textContent = dailyLimit ? `${remaining} of ${dailyLimit} questions left today` : '';
  }

  function setBusy(value) {
    busy = value;
    input.disabled = !configured || remaining <= 0 || busy;
    send.disabled = !configured || remaining <= 0 || busy || !input.value.trim();
    form.classList.toggle('is-busy', busy);
    if (status) status.textContent = busy ? 'Thinking through your question…' : (configured ? 'Here to help with code and courses' : 'Not connected');
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }

  function hideError() {
    error.textContent = '';
    error.hidden = true;
  }

  function setContext(course, lesson) {
    if (!course) {
      context.hidden = true;
      context.textContent = '';
      return;
    }
    const courseName = course.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
    context.textContent = `Course context: ${courseName}${lesson ? ` · lesson ${lesson}` : ''}`;
    context.hidden = false;
  }

  async function loadState() {
    if (loaded) return;
    loaded = true;
    const params = new URLSearchParams();
    if (root.dataset.course) params.set('course', root.dataset.course);
    if (root.dataset.lesson) params.set('lesson', root.dataset.lesson);
    try {
      const response = await fetch(`${root.dataset.stateUrl}?${params.toString()}`, {
        headers: {'Accept': 'application/json'}
      });
      const state = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(state.error || 'Could not load your tutor conversation.');

      configured = Boolean(state.configured);
      conversationId = state.conversation_id || '';
      remaining = Number(state.remaining_today || 0);
      dailyLimit = Number(state.daily_limit || 0);
      setContext(root.dataset.course || state.course, root.dataset.lesson || state.lesson);
      updateUsage();

      if (!configured) {
        renderSetupNotice();
        setBusy(false);
        input.disabled = true;
        send.disabled = true;
        return;
      }
      if (Array.isArray(state.messages) && state.messages.length) {
        messages.replaceChildren();
        state.messages.forEach(message => renderMessage(message.role, message.content, message.created_at || ''));
      } else {
        renderWelcome();
      }
      if (remaining <= 0) {
        showError(`You've used your ${dailyLimit} questions for the rolling 24-hour period. Your allowance will reset automatically.`);
      }
      setBusy(false);
    } catch (err) {
      loaded = false;
      showError(err.message || 'Could not connect to the tutor. Refresh the page and try again.');
      messages.replaceChildren();
      renderWelcome();
      input.disabled = true;
      send.disabled = true;
      if (status) status.textContent = 'Connection unavailable';
    }
  }

  async function submitQuestion(questionText) {
    const question = String(questionText || '').trim();
    if (!question || !configured || busy || remaining <= 0) return;
    hideError();
    messages.querySelector('.tutor-widget-welcome')?.remove();
    const pendingMessage = renderMessage('user', question);
    input.value = '';
    setBusy(true);

    const thinking = document.createElement('div');
    thinking.className = 'tutor-widget-thinking';
    thinking.textContent = 'Mwongozo Tutor is thinking…';
    messages.append(thinking);
    messages.scrollTop = messages.scrollHeight;

    try {
      const payload = {
        message: question,
        conversation_id: conversationId || null,
        course: root.dataset.course || null,
        lesson: root.dataset.lesson || null,
      };
      const response = await fetch(root.dataset.apiUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRFToken': root.dataset.csrf || ''},
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      thinking.remove();
      if (!response.ok) {
        if (result.code === 'daily_limit' || result.code === 'installation_limit') remaining = 0;
        throw new Error(result.error || 'The tutor could not answer. Please try again.');
      }
      conversationId = result.conversation_id || conversationId;
      remaining = Number(result.remaining_today ?? Math.max(0, remaining - 1));
      updateUsage();
      renderMessage('assistant', result.reply);
      if (root.dataset.course) setContext(root.dataset.course, root.dataset.lesson);
      if (remaining <= 0) showError('You have reached your question allowance. It will reset automatically after the rolling 24-hour window.');
    } catch (err) {
      thinking.remove();
      pendingMessage.remove();
      showError(err.message || 'The tutor is unavailable. Please try again.');
      input.value = question;
    } finally {
      setBusy(false);
      if (remaining > 0 && configured) input.focus();
    }
  }

  function openPanel() {
    panel.hidden = false;
    panel.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    loadState().then(() => {
      if (!panel.hidden && configured && remaining > 0) input.focus();
    });
  }

  function closePanel() {
    panel.hidden = true;
    panel.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    toggle.focus();
  }

  toggle.addEventListener('click', () => panel.hidden ? openPanel() : closePanel());
  close.addEventListener('click', closePanel);
  newChat?.addEventListener('click', () => {
    conversationId = '';
    hideError();
    renderWelcome();
    input.value = '';
    input.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    submitQuestion(input.value);
  });
  input.addEventListener('input', () => {
    send.disabled = !configured || remaining <= 0 || busy || !input.value.trim();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) closePanel();
  });
})();
