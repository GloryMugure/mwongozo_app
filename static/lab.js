(() => {
  const editor = document.getElementById('lab-editor');
  if (!editor) return;

  const panel = document.querySelector('[data-runner]');
  const runner = panel?.dataset.runner || 'offline';
  const output = document.getElementById('lab-output');
  const status = document.getElementById('run-status');
  const runButton = document.getElementById('run-editor');
  const key = `mwongozo:draft:${editor.dataset.course}:${editor.dataset.lesson}`;
  const original = editor.value;
  let saved = null;
  try { saved = localStorage.getItem(key); } catch { /* local storage is optional */ }
  if (saved !== null) editor.value = saved;
  editor.addEventListener('input', () => {
    try { localStorage.setItem(key, editor.value); } catch { /* storage may be disabled */ }
  });

  const write = value => { output.textContent = String(value ?? ''); };
  const setStatus = value => { if (status) status.textContent = value; };

  document.getElementById('reset-editor')?.addEventListener('click', () => {
    editor.value = original;
    try { localStorage.removeItem(key); } catch { /* storage may be disabled */ }
    write('Editor reset to the lesson starter code.');
    setStatus('Reset');
  });
  document.getElementById('copy-editor')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(editor.value); setStatus('Copied to clipboard'); }
    catch { setStatus('Select the code and copy it'); }
  });

  const fileInput = document.getElementById('lab-files');
  const fileSelection = document.getElementById('lab-file-selection');
  fileInput?.addEventListener('change', () => {
    const names = [...fileInput.files].map(file => file.name);
    if (fileSelection) fileSelection.textContent = names.length ? `Added files: ${names.join(', ')}` : 'No custom files selected.';
  });

  const sampleFiles = () => {
    const course = editor.dataset.course;
    const lesson = Number(editor.dataset.lesson);
    const files = [];
    if (course === 'data-analysis-pandas') {
      const sales = 'order_id,date,category,amount,customer_id\n1001,2026-01-03,Books,1250,C001\n1002,2026-01-08,Home,2400,C002\n1003,2026-01-14,Books,850,C001\n1004,2026-02-02,Electronics,12500,C003\n1005,2026-02-11,Home,1750,C004\n1006,2026-02-21,Books,950,C002\n1007,2026-03-05,Electronics,7200,C003\n1008,2026-03-18,Home,3100,C001\n1009,2026-03-22,Books,640,C004\n1010,2026-03-27,Electronics,4300,C002\n';
      if ([1, 3, 5, 6].includes(lesson)) files.push({ name: 'sales.csv', content: sales });
      if (lesson === 2) files.push({ name: 'messy_transactions.csv', content: 'date,amount,category,customer_id\n2026-01-03,1250,Books,C001\n2026/01/08,"2,400",Home,C002\nnot-a-date,850,Books,C001\n2026-02-02,,Electronics,C003\n2026-02-11,"1,750",Home,C004\n2026-02-21,950,,C002\n' });
      if (lesson === 4) {
        files.push({ name: 'orders.csv', content: 'order_id,customer_id,product_id,amount\n1001,C001,P01,1250\n1002,C002,P02,2400\n1003,C009,P03,850\n1004,C003,P04,12500\n' });
        files.push({ name: 'customers.csv', content: 'customer_id,customer_name,region\nC001,Amina,Nairobi\nC002,Otieno,Kisumu\nC003,Wanjiku,Mombasa\n' });
      }
    }
    if (course === 'python-from-zero-to-builder' && lesson === 17) {
      files.push({ name: 'people.csv', content: 'name,age,country\nAda,36,UK\nGrace,42,USA\nLinus,32,Finland\n' });
    }
    return files;
  };

  let pythonWorker = null;
  let pythonWorkerUrl = null;
  let pythonCurrentRun = null;
  let pythonRunCounter = 0;
  let chartObjectUrl = null;

  function resetPythonWorker() {
    if (pythonWorker) pythonWorker.terminate();
    if (pythonWorkerUrl) URL.revokeObjectURL(pythonWorkerUrl);
    pythonWorker = null;
    pythonWorkerUrl = null;
  }

  function finishPythonRun(type, text, fatal = false, chart = null) {
    const pending = pythonCurrentRun;
    if (!pending) return;
    window.clearTimeout(pending.timeout);
    pythonCurrentRun = null;
    write(text);
    const visualization = document.getElementById('lab-visualization');
    if (visualization) {
      visualization.replaceChildren();
      visualization.hidden = true;
      if (chart && chart.byteLength) {
        if (chartObjectUrl) URL.revokeObjectURL(chartObjectUrl);
        chartObjectUrl = URL.createObjectURL(new Blob([chart], { type: 'image/png' }));
        const image = document.createElement('img');
        image.src = chartObjectUrl;
        image.alt = 'Chart produced by your Python lab';
        visualization.appendChild(image);
        visualization.hidden = false;
      }
    }
    setStatus(type === 'done' ? 'Finished successfully' : 'Execution stopped');
    if (fatal) resetPythonWorker();
    pending.resolve();
  }

  function ensurePythonWorker() {
    if (pythonWorker) return pythonWorker;
    const pyodideUrl = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js';
    const workerSource = `
      importScripts(${JSON.stringify(pyodideUrl)});
      let runtimePromise = null;
      let pyodide = null;
      self.onmessage = async (event) => {
        const data = event.data || {};
        if (data.type !== 'run') return;
        const runId = data.runId;
        try {
          if (!runtimePromise) {
            runtimePromise = loadPyodide();
            pyodide = await runtimePromise;
            self.postMessage({ type: 'ready', runId });
          } else {
            pyodide = await runtimePromise;
          }
          if (data.packages && data.packages.length) await pyodide.loadPackage(data.packages);
          // The learner's Python runs in a worker, not on Flask. Disable network
          // entry points after runtime/package loading to keep lab code offline.
          try { self.fetch = undefined; self.XMLHttpRequest = undefined; self.WebSocket = undefined; self.EventSource = undefined; self.importScripts = undefined; } catch (_) {}
          for (const file of (data.files || [])) {
            const safeName = String(file.name || '').split(/[\\\\/]/).pop().replace(/[^A-Za-z0-9._-]/g, '_');
            if (safeName && typeof file.content === 'string') pyodide.FS.writeFile(safeName, file.content);
          }
          const output = [];
          const inputLines = String(data.stdin || '').split(/\\r?\\n/);
          let inputIndex = 0;
          if (pyodide.FS.analyzePath('mwz-chart.png').exists) pyodide.FS.unlink('mwz-chart.png');
          pyodide.setStdout({ batched: line => output.push(line) });
          pyodide.setStderr({ batched: line => output.push(line) });
          pyodide.setStdin({ stdin: () => inputIndex < inputLines.length ? inputLines[inputIndex++] : null });
          self.postMessage({ type: 'started', runId });
          const result = await pyodide.runPythonAsync(data.code || '');
          if (result !== undefined && result !== null && output.length === 0) {
            try { output.push(result.toString()); } catch (_) {}
          }
          if (result && typeof result.destroy === 'function') result.destroy();
          let chart = null;
          if ((data.packages || []).includes('matplotlib')) {
            try {
              await pyodide.runPythonAsync([
                'import matplotlib.pyplot as plt',
                '_mwz_figures = plt.get_fignums()',
                'if _mwz_figures:',
                "    plt.figure(_mwz_figures[-1]).savefig('mwz-chart.png', dpi=140, bbox_inches='tight')"
              ].join('\\n'));
              if (pyodide.FS.analyzePath('mwz-chart.png').exists) chart = pyodide.FS.readFile('mwz-chart.png').slice();
            } catch (_) {}
          }
          const message = { type: 'done', runId, output: output.join('\\n') || 'Program finished without printing output.' };
          if (chart) { message.chart = chart; self.postMessage(message, [chart.buffer]); }
          else self.postMessage(message);
        } catch (error) {
          self.postMessage({ type: 'error', runId, fatal: !pyodide, output: error && error.message ? error.message : String(error) });
        }
      };
    `;
    pythonWorkerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    pythonWorker = new Worker(pythonWorkerUrl);
    pythonWorker.onmessage = event => {
      const data = event.data || {};
      const pending = pythonCurrentRun;
      if (!pending || data.runId !== pending.id) return;
      if (data.type === 'ready') {
        setStatus('Python runtime ready · preparing your lab…');
      } else if (data.type === 'started') {
        setStatus('Running Python in an isolated worker…');
        window.clearTimeout(pending.timeout);
        pending.timeout = window.setTimeout(() => {
          finishPythonRun('error', 'Execution timed out after 10 seconds. Check for an infinite loop and try again.', true);
        }, 10000);
      } else if (data.type === 'done') {
        finishPythonRun('done', data.output, false, data.chart || null);
      } else if (data.type === 'error') {
        finishPythonRun('error', data.output, Boolean(data.fatal));
      }
    };
    pythonWorker.onerror = event => {
      finishPythonRun('error', event.message || 'The Python worker could not start.', true);
    };
    return pythonWorker;
  }

  async function runPython() {
    const worker = ensurePythonWorker();
    const selected = [...(document.getElementById('lab-files')?.files || [])];
    const oversized = selected.find(file => file.size > 5 * 1024 * 1024);
    if (oversized) throw new Error(`${oversized.name} is larger than the 5 MB lab file limit.`);
    const uploadedFiles = await Promise.all(selected.map(async file => ({ name: file.name, content: await file.text() })));
    const files = [...sampleFiles(), ...uploadedFiles];
    const packages = [];
    if (editor.dataset.course === 'data-analysis-pandas') {
      packages.push('numpy', 'pandas');
      if (/matplotlib/.test(editor.value)) packages.push('matplotlib');
    }
    const runId = ++pythonRunCounter;
    setStatus('Loading isolated Python runtime…');
    write('Starting Python…');
    return new Promise(resolve => {
      pythonCurrentRun = {
        id: runId,
        resolve,
        timeout: window.setTimeout(() => {
          finishPythonRun('error', 'Python runtime timed out while loading. Check your connection and try again.', true);
        }, 90000),
      };
      worker.postMessage({
        type: 'run', runId, code: editor.value,
        stdin: document.getElementById('lab-stdin')?.value || '',
        packages, files,
      });
    });
  }

  function runJavaScript() {
    let frame = document.getElementById('mwz-js-sandbox');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'mwz-js-sandbox';
      frame.title = 'Isolated JavaScript execution';
      frame.hidden = true;
      frame.setAttribute('sandbox', 'allow-scripts');
      document.body.appendChild(frame);
    }
    const token = `mwz-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const source = editor.value.replace(/<\/script/gi, '<\\/script');
    setStatus('Running in an isolated browser sandbox…');
    return new Promise(resolve => {
      let finished = false;
      const finish = (message, isError = false) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        window.removeEventListener('message', handler);
        if (isError) frame.srcdoc = '<!doctype html><title>Stopped</title>';
        write(message || 'Program finished without printing output.');
        setStatus(isError ? 'Execution stopped' : 'Finished successfully');
        resolve();
      };
      const handler = event => {
        if (event.source !== frame.contentWindow || event.data?.token !== token) return;
        finish(event.data.output || 'Program finished without printing output.', Boolean(event.data.error));
      };
      const timeout = window.setTimeout(() => finish('Execution timed out after 5 seconds. Check for an infinite loop and try again.', true), 5000);
      window.addEventListener('message', handler);
      frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'"><script>
        const output=[];
        const safeConsole={log:(...a)=>output.push(a.map(String).join(' ')),info:(...a)=>output.push(a.map(String).join(' ')),warn:(...a)=>output.push('WARN: '+a.map(String).join(' ')),error:(...a)=>output.push('ERROR: '+a.map(String).join(' '))};
        try { (async()=>{ const console=safeConsole; ${source}\n })().then(()=>parent.postMessage({token:${JSON.stringify(token)},output:output.join('\\n')},'*')).catch(e=>parent.postMessage({token:${JSON.stringify(token)},output:output.join('\\n')+'\\n'+e.message,error:true},'*')); }
        catch(e){ parent.postMessage({token:${JSON.stringify(token)},output:e.message,error:true},'*'); }
      </script>`;
    });
  }

  function runMarkup() {
    let frame = document.getElementById('mwz-preview');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'mwz-preview';
      frame.title = 'Sandboxed HTML and CSS preview';
      frame.setAttribute('sandbox', '');
      document.querySelector('.editor-panel')?.appendChild(frame);
    }
    const content = runner === 'css'
      ? `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;padding:24px} ${editor.value}</style><h1>Mwongozo preview</h1><p>Use this preview to inspect your CSS changes.</p><button>Example button</button><div class="card">Example card</div>`
      : editor.value;
    frame.srcdoc = content;
    write('Preview updated below the editor.');
    setStatus('Preview ready');
  }

  runButton?.addEventListener('click', async () => {
    runButton.disabled = true;
    write('Running…');
    try {
      if (runner === 'python') await runPython();
      else if (runner === 'javascript') await runJavaScript();
      else if (runner === 'html' || runner === 'css') runMarkup();
      else setStatus('Use your local language runtime');
    } catch (error) {
      write(error?.message || String(error));
      setStatus('Could not run code');
    } finally {
      runButton.disabled = false;
    }
  });
})();
