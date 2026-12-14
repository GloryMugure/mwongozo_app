(() => {
  const root = document.documentElement;
  const themeButton = document.getElementById('theme-toggle');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const storedTheme = (() => {
    try { return localStorage.getItem('mwongozo-theme'); } catch { return null; }
  })();
  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    themeColor?.setAttribute('content', theme === 'dark' ? '#081222' : '#18251f');
  };
  if (storedTheme === 'dark' || storedTheme === 'light') applyTheme(storedTheme);

  themeButton?.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    try { localStorage.setItem('mwongozo-theme', nextTheme); } catch { /* local storage is optional */ }
  });

  const sidebar = document.getElementById('sidebar');
  const scrim = document.getElementById('sidebar-scrim');
  const menuButton = document.getElementById('mobile-menu');
  const closeMenu = () => {
    sidebar?.classList.remove('open');
    scrim?.classList.remove('visible');
  };
  menuButton?.addEventListener('click', () => {
    sidebar?.classList.toggle('open');
    scrim?.classList.toggle('visible');
  });
  scrim?.addEventListener('click', closeMenu);
  sidebar?.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

  const search = document.getElementById('global-search');
  const emptyRoadmaps = document.getElementById('search-empty-roadmaps');
  const emptyLibrary = document.getElementById('search-empty-library');
  const categoryFilter = document.getElementById('category-filter');
  let searchTerm = '';

  function applyFilters() {
    const cards = [...document.querySelectorAll('.searchable')];
    const lessonRows = [...document.querySelectorAll('.lesson-row')];
    let visible = 0;
    cards.forEach(card => {
      const text = (card.dataset.search || card.textContent || '').toLowerCase();
      const category = card.dataset.category || 'all';
      const searchMatch = !searchTerm || text.includes(searchTerm);
      const categoryMatch = !categoryFilter || categoryFilter.value === 'all' || category === categoryFilter.value;
      const show = searchMatch && categoryMatch;
      card.hidden = !show;
      if (show) visible += 1;
    });
    lessonRows.forEach(row => {
      const show = !searchTerm || row.textContent.toLowerCase().includes(searchTerm);
      row.hidden = !show;
      if (show && searchTerm) visible += 1;
    });
    document.querySelectorAll('.module-card').forEach(module => {
      const rows = [...module.querySelectorAll('.lesson-row')];
      if (rows.length) module.hidden = rows.every(row => row.hidden);
    });
    if (emptyRoadmaps) emptyRoadmaps.hidden = visible > 0 || !searchTerm;
    if (emptyLibrary) emptyLibrary.hidden = visible > 0;
  }

  search?.addEventListener('input', () => {
    searchTerm = search.value.trim().toLowerCase();
    applyFilters();
  });
  categoryFilter?.addEventListener('change', applyFilters);
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      search?.focus();
    }
    if (event.key === 'Escape' && document.activeElement === search) {
      search.value = '';
      searchTerm = '';
      applyFilters();
      search.blur();
    }
  });

  document.querySelectorAll('[data-reveal]').forEach(button => {
    button.addEventListener('click', () => {
      const panel = document.getElementById(button.dataset.reveal);
      if (!panel) return;
      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      const plus = button.querySelector('.toggle-plus');
      if (plus) plus.textContent = willOpen ? '−' : '＋';
    });
  });

  document.querySelectorAll('.copy-code').forEach(button => {
    button.addEventListener('click', async () => {
      const code = button.closest('.code-window, .solution-content')?.querySelector('code')?.textContent || '';
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        const original = button.textContent;
        button.textContent = 'Copied!';
        window.setTimeout(() => { button.textContent = original; }, 1400);
      } catch {
        button.textContent = 'Select and copy';
      }
    });
  });

  function setOverall(value) {
    const label = document.getElementById('overall-value');
    const bar = document.getElementById('overall-bar');
    if (label) label.textContent = `${value}%`;
    if (bar) bar.style.width = `${value}%`;
  }

  function updatePathUI(value) {
    const label = document.getElementById('path-pct');
    const bar = document.getElementById('path-bar');
    if (label) label.textContent = `${value}%`;
    if (bar) bar.style.width = `${value}%`;
  }

  function updateCourseUI(value) {
    document.querySelectorAll('.course-percent-value').forEach(node => { node.textContent = `${value}%`; });
    document.querySelectorAll('.score-ring').forEach(node => { node.style.setProperty('--progress', value); });
    document.querySelectorAll('.aside-progress span').forEach(node => { node.style.width = `${value}%`; });
    document.querySelectorAll('.aside-progress').forEach(node => {
      const label = node.nextElementSibling;
      if (label?.tagName === 'B') label.textContent = `${value}% complete`;
    });
  }

  function updateNodeUI(input) {
    const node = input.closest('.path-node');
    if (node) {
      node.classList.toggle('node-complete', input.checked);
      const check = node.querySelector('.node-check');
      const state = node.querySelector('.node-state');
      if (check) check.textContent = input.checked ? '✓' : check.dataset.number || '·';
      if (state) state.textContent = input.checked ? 'Done' : 'Mark done';
    }
  }

  document.querySelectorAll('input[data-progress-id]').forEach(input => {
    input.addEventListener('change', async () => {
      const original = !input.checked;
      input.disabled = true;
      try {
        const response = await fetch('/api/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content || '' },
          body: JSON.stringify({ id: input.dataset.progressId }),
        });
        if (response.status === 409) { const blocked = await response.json(); window.alert(blocked.error || 'Complete the prerequisite first.'); throw new Error(blocked.error || 'Prerequisite required'); }
        if (!response.ok) throw new Error('Could not save progress');
        const result = await response.json();
        input.checked = result.done;
        setOverall(result.overall);
        if (result.path !== null && result.path !== undefined) updatePathUI(result.path);
        if (result.course !== null && result.course !== undefined) updateCourseUI(result.course);
        updateNodeUI(input);
        const progressState = new Map([...document.querySelectorAll('input[data-progress-id]')]
          .map(item => [item.dataset.progressId, item.checked]));
        document.querySelectorAll('input[data-required]').forEach(dependent => {
          const requiredIds = (dependent.dataset.required || '').split('|').filter(Boolean);
          const unlocked = requiredIds.every(requiredId => progressState.get(requiredId) === true);
          const locked = requiredIds.length > 0 && !unlocked;
          dependent.disabled = locked;
          const parent = dependent.closest('.path-node');
          if (parent) {
            parent.classList.toggle('node-locked', locked);
            const state = parent.querySelector('.node-state');
            const check = parent.querySelector('.node-check');
            const hint = parent.querySelector('.node-prerequisite');
            if (!dependent.checked) {
              if (state) state.textContent = locked ? 'Locked' : 'Mark done';
              if (check) check.textContent = locked ? '⌑' : (check.dataset.number || '·');
            }
            if (hint) hint.hidden = !locked;
            if (locked) parent.title = 'Complete every checkpoint in the previous stage to unlock this one';
            else parent.removeAttribute('title');
          }
        });
        const saved = document.querySelector('[data-saved-note]');
        if (saved && result.certificate_url) {
          saved.replaceChildren(document.createTextNode('Course certificate earned · '));
          const certificateLink = document.createElement('a');
          certificateLink.href = result.certificate_url;
          certificateLink.textContent = 'View certificate →';
          saved.appendChild(certificateLink);
        } else if (saved) {
          saved.textContent = 'Saved just now';
        }
      } catch {
        input.checked = original;
        const saved = document.querySelector('[data-saved-note]');
        if (saved) saved.textContent = 'Could not save — try again';
      } finally {
        input.disabled = false;
      }
    });
  });
})();
