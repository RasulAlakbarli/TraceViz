// TraceViz - shared rendering logic for both standalone and VS Code extension
(function () {
  const traceContainer = document.getElementById('trace-container');
  const statsEl = document.getElementById('stats');
  const searchBar = document.getElementById('search-bar');
  const searchInput = document.getElementById('search-input');
  const filterBar = document.getElementById('filter-bar');

  let messages = [];
  let traceMetadata = null;
  let activeFilters = new Set(['assistant', 'tool', 'user', 'system']);

  // Buttons
  document.getElementById('btn-search').addEventListener('click', () => {
    searchBar.classList.toggle('visible');
    if (searchBar.classList.contains('visible')) searchInput.focus();
  });
  document.getElementById('btn-filter').addEventListener('click', () => {
    filterBar.classList.toggle('visible');
  });
  document.getElementById('btn-expand-all').addEventListener('click', () => {
    document.querySelectorAll('.message').forEach(m => m.classList.add('expanded'));
  });
  document.getElementById('btn-collapse-all').addEventListener('click', () => {
    document.querySelectorAll('.message').forEach(m => m.classList.remove('expanded'));
  });

  // Search
  searchInput.addEventListener('input', () => performSearch());
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      searchBar.classList.add('visible');
      searchInput.focus();
    }
    if (e.key === 'Escape') {
      searchBar.classList.remove('visible');
      clearSearch();
    }
  });

  function clearSearch() {
    searchInput.value = '';
    document.getElementById('search-count').textContent = '';
    document.querySelectorAll('.message').forEach(m => m.classList.remove('hidden'));
    applyFilters();
  }

  // Wire up clear search button
  const clearBtn = document.getElementById('btn-clear-search');
  if (clearBtn) clearBtn.addEventListener('click', clearSearch);

  function performSearch() {
    const q = searchInput.value.toLowerCase().trim();
    if (!q) { clearSearch(); return; }
    let count = 0;
    document.querySelectorAll('.message').forEach(el => {
      const idx = parseInt(el.dataset.index);
      const msg = messages[idx];
      const text = JSON.stringify(msg).toLowerCase();
      const match = text.includes(q);
      el.classList.toggle('hidden', !match);
      if (match) count++;
    });
    updateGroupVisibility();
    document.getElementById('search-count').textContent = `${count} match${count !== 1 ? 'es' : ''}`;
  }

  function toggleFilter(chip) {
    const role = chip.dataset.role;
    chip.classList.toggle('active');
    if (chip.classList.contains('active')) activeFilters.add(role);
    else activeFilters.delete(role);
    applyFilters();
  }

  // Wire up filter chips
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => toggleFilter(chip));
  });

  function applyFilters() {
    document.querySelectorAll('.message').forEach(el => {
      const idx = parseInt(el.dataset.index);
      const role = messages[idx].role || 'unknown';
      if (!activeFilters.has(role)) el.classList.add('hidden');
    });
    updateGroupVisibility();
  }

  function updateGroupVisibility() {
    document.querySelectorAll('.turn-group').forEach(group => {
      const hasVisible = group.querySelector('.message:not(.hidden)');
      group.classList.toggle('hidden', !hasVisible);
    });
  }

  function parseTraceData(text) {
    messages = [];
    traceMetadata = null;
    const lines = text.split('\n');
    const skippedLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
        skippedLines.push(trimmed);
        continue;
      }
      try { messages.push(JSON.parse(trimmed)); }
      catch { skippedLines.push(trimmed); }
    }
    if (messages.length === 0) {
      try {
        const arr = JSON.parse(text);
        messages = Array.isArray(arr) ? arr : [arr];
      } catch {
        return false;
      }
    }
    if (skippedLines.length) {
      const meta = skippedLines.filter(l => l.includes('='));
      if (meta.length) {
        traceMetadata = {};
        meta.forEach(l => {
          const [k, ...v] = l.split('=');
          traceMetadata[k.trim()] = v.join('=').trim();
        });
      }
    }
    return true;
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderTrace() {
    const roleCounts = {};
    messages.forEach(m => { roleCounts[m.role] = (roleCounts[m.role] || 0) + 1; });
    const statParts = Object.entries(roleCounts).map(([r, c]) => `${c} ${r}`);
    let statText = `${messages.length} messages (${statParts.join(', ')})`;
    if (traceMetadata?.VIBE_EXIT_CODE !== undefined) {
      statText += ` | Exit: ${traceMetadata.VIBE_EXIT_CODE}`;
    }
    statsEl.textContent = statText;

    traceContainer.innerHTML = '';

    const groups = [];
    let current = null;
    messages.forEach((msg, i) => {
      if (msg.role === 'assistant') {
        current = { msgs: [{ msg, i }] };
        groups.push(current);
      } else if (msg.role === 'tool' && current) {
        current.msgs.push({ msg, i });
      } else {
        current = { msgs: [{ msg, i }] };
        groups.push(current);
        current = null;
      }
    });

    groups.forEach(group => {
      const wrapper = document.createElement('div');
      wrapper.className = 'turn-group';
      wrapper.dataset.lead = group.msgs[0].msg.role || 'unknown';
      group.msgs.forEach(({ msg, i }) => {
        wrapper.appendChild(createMessageEl(msg, i));
      });
      traceContainer.appendChild(wrapper);
    });
  }

  function getSummary(msg) {
    if (msg.role === 'assistant') {
      if (msg.tool_calls && msg.tool_calls.length) {
        const names = msg.tool_calls.map(tc => tc.function?.name || 'unknown');
        return `Called: ${names.join(', ')}`;
      }
      if (msg.content) return truncate(msg.content, 120);
      return '(empty)';
    }
    if (msg.role === 'tool') {
      const name = msg.name || 'tool';
      const content = msg.content || '';
      const preview = truncate(content.split('\n')[0], 80);
      return `${name}: ${preview}`;
    }
    if (msg.content) return truncate(String(msg.content), 120);
    return '(empty)';
  }

  function truncate(s, n) {
    return s.length > n ? s.slice(0, n) + '...' : s;
  }

  function createMessageEl(msg, index) {
    const div = document.createElement('div');
    const role = msg.role || 'unknown';
    div.className = 'message';
    div.dataset.role = role;
    div.dataset.index = index;

    const badgeClass = `badge-${role}`;

    div.innerHTML = `
      <div class="msg-header">
        <span class="chevron">&#9654;</span>
        <span class="msg-badge ${badgeClass}">${escapeHtml(role)}</span>
        <span class="msg-summary">${escapeHtml(getSummary(msg))}</span>
        <span class="msg-index">#${index}</span>
      </div>
      <div class="msg-body"></div>
    `;

    div.querySelector('.msg-header').addEventListener('click', () => {
      div.classList.toggle('expanded');
    });

    const body = div.querySelector('.msg-body');

    if (msg.reasoning_content) {
      const r = document.createElement('div');
      r.className = 'reasoning';
      r.innerHTML = `<div class="reasoning-label">Thinking</div>${escapeHtml(msg.reasoning_content)}`;
      body.appendChild(r);
    }

    if (msg.role === 'tool') {
      body.appendChild(renderToolResult(msg));
    } else if (msg.content) {
      const p = document.createElement('div');
      p.className = 'content-text';
      p.textContent = msg.content;
      body.appendChild(p);
    }

    if (msg.tool_calls && msg.tool_calls.length) {
      msg.tool_calls.forEach(tc => {
        body.appendChild(renderToolCall(tc));
      });
    }

    return div;
  }

  function renderToolCall(tc) {
    const fn = tc.function || {};
    const name = fn.name || 'unknown';
    const argsRaw = fn.arguments || '';
    const div = document.createElement('div');
    div.className = 'tool-call';

    let headerHtml = `
      <div class="tool-call-header">
        <span class="tool-name">${escapeHtml(name)}</span>
        <span class="tool-id">${escapeHtml(tc.id || '')}</span>
      </div>
    `;

    let bodyHtml = '';

    if (name === 'bash') {
      const args = tryParseJSON(argsRaw);
      const cmd = args?.command || argsRaw;
      bodyHtml = `<div class="bash-cmd"><span class="bash-prompt">$</span><span class="bash-text">${escapeHtml(cmd)}</span></div>`;
    } else if (name === 'search_replace') {
      const args = tryParseJSON(argsRaw);
      if (args?.content) {
        bodyHtml = renderDiffHtml(args.content, args.file_path);
      } else {
        bodyHtml = `<div class="json-args">${escapeHtml(formatJSON(argsRaw))}</div>`;
      }
    } else {
      bodyHtml = renderSmartArgs(argsRaw, name);
    }

    div.innerHTML = headerHtml + bodyHtml;
    return div;
  }

  function renderToolResult(msg) {
    const frag = document.createDocumentFragment();
    const content = msg.content || '';

    if (msg.name === 'search_replace') {
      const lines = content.split('\n');
      const meta = [];
      let contentStart = 0;

      for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(/^(\w[\w_]*): (.*)$/);
        if (match && !match[1].startsWith('content')) {
          meta.push({ key: match[1], value: match[2] });
          contentStart = i + 1;
        } else break;
      }

      if (meta.length) {
        const metaDiv = document.createElement('div');
        metaDiv.className = 'tool-meta';
        meta.forEach(m => {
          const item = document.createElement('span');
          item.className = 'tool-meta-item';
          item.innerHTML = `${escapeHtml(m.key)}: <span>${escapeHtml(m.value)}</span>`;
          metaDiv.appendChild(item);
        });
        frag.appendChild(metaDiv);
      }

      const contentLine = lines.find(l => l.startsWith('content: '));
      if (contentLine) {
        const diffContent = contentLine.slice('content: '.length);
        const diffEl = document.createElement('div');
        diffEl.innerHTML = renderDiffHtml(diffContent, meta.find(m => m.key === 'file')?.value);
        frag.appendChild(diffEl);
      } else {
        const remaining = lines.slice(contentStart).join('\n').trim();
        if (remaining) {
          const el = document.createElement('div');
          el.innerHTML = renderDiffHtml(remaining, meta.find(m => m.key === 'file')?.value);
          frag.appendChild(el);
        }
      }
    } else {
      const el = document.createElement('div');
      el.innerHTML = renderSmartContent(content);
      frag.appendChild(el);
    }

    return frag;
  }

  function renderDiffHtml(content, filePath) {
    return renderSearchReplace(content, filePath);
  }

  function renderSearchReplace(content, filePath) {
    const parts = [];
    const regex = /<<<<<<< SEARCH\n([\s\S]*?)\n=======\n([\s\S]*?)\n>>>>>>> REPLACE/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', content: content.slice(lastIndex, match.index) });
      }
      parts.push({ type: 'diff', search: match[1], replace: match[2] });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < content.length) {
      parts.push({ type: 'text', content: content.slice(lastIndex) });
    }

    if (parts.length === 0 || (parts.length === 1 && parts[0].type === 'text')) {
      let html = '<div class="diff-block">';
      if (filePath) html += `<div class="diff-file">${escapeHtml(filePath)}</div>`;
      const lines = content.split('\n');
      for (const line of lines) {
        if (line.startsWith('<<<<<<< SEARCH') || line === '=======' || line.startsWith('>>>>>>> REPLACE')) {
          html += `<div class="diff-line diff-marker">${escapeHtml(line)}</div>`;
        } else {
          html += `<div class="diff-line">${escapeHtml(line)}</div>`;
        }
      }
      html += '</div>';
      return html;
    }

    let html = '<div class="diff-block">';
    if (filePath) html += `<div class="diff-file">${escapeHtml(filePath)}</div>`;

    for (const part of parts) {
      if (part.type === 'text') {
        const t = part.content.trim();
        if (t) html += `<div class="diff-line">${escapeHtml(t)}</div>`;
      } else {
        html += `<div class="diff-line diff-marker"><<<<<<< SEARCH</div>`;
        for (const line of part.search.split('\n')) {
          html += `<div class="diff-line diff-del">${escapeHtml(line)}</div>`;
        }
        html += `<div class="diff-line diff-marker">=======</div>`;
        for (const line of part.replace.split('\n')) {
          html += `<div class="diff-line diff-add">${escapeHtml(line)}</div>`;
        }
        html += `<div class="diff-line diff-marker">>>>>>>> REPLACE</div>`;
      }
    }

    html += '</div>';
    return html;
  }

  function tryParseJSON(s) {
    try { return JSON.parse(s); } catch { return null; }
  }

  function formatJSON(s) {
    const obj = tryParseJSON(s);
    if (obj) return JSON.stringify(obj, null, 2);
    return s;
  }

  function renderSmartArgs(argsRaw, toolName) {
    const args = tryParseJSON(argsRaw);
    if (!args || typeof args !== 'object') {
      return `<div class="json-args">${escapeHtml(formatJSON(argsRaw))}</div>`;
    }

    let html = '';
    const codeKeys = findCodeKeys(args);

    if (codeKeys.length === 0) {
      return `<div class="json-args">${escapeHtml(formatJSON(argsRaw))}</div>`;
    }

    const metaFields = Object.entries(args).filter(([k]) => !codeKeys.includes(k));
    if (metaFields.length) {
      html += '<div class="tool-meta">';
      for (const [k, v] of metaFields) {
        const val = typeof v === 'object' ? JSON.stringify(v) : String(v);
        html += `<span class="tool-meta-item">${escapeHtml(k)}: <span>${escapeHtml(truncate(val, 120))}</span></span>`;
      }
      html += '</div>';
    }

    for (const key of codeKeys) {
      const val = String(args[key]);
      if (val.includes('<<<<<<< SEARCH') && val.includes('>>>>>>> REPLACE')) {
        const filePath = args.file_path || args.path || args.filename || null;
        html += renderSearchReplace(val, filePath);
      } else {
        const label = codeKeys.length > 1 || metaFields.length ? `<div class="code-label">${escapeHtml(key)}</div>` : '';
        html += `${label}<div class="code-block">${escapeHtml(val)}</div>`;
      }
    }

    return html;
  }

  function findCodeKeys(args) {
    const codeKeys = [];
    const codeHints = ['content', 'code', 'source', 'script', 'body', 'text', 'snippet',
      'program', 'template', 'query', 'sql', 'html', 'css', 'js', 'yaml', 'xml',
      'patch', 'diff', 'input', 'output', 'stdin', 'data', 'payload', 'markup',
      'file_content', 'new_content', 'old_content', 'replacement', 'insert'];

    for (const [key, val] of Object.entries(args)) {
      if (typeof val !== 'string') continue;
      const isMultiline = val.includes('\n') && val.split('\n').length > 2;
      const isCodeKey = codeHints.some(h => key.toLowerCase().includes(h));
      const looksLikeCode = isMultiline && (
        /[{};()=]/.test(val) ||
        /^\s*(def |class |function |import |#include|const |let |var |if |for |while |return )/m.test(val) ||
        /<<<<<<< SEARCH/.test(val)
      );
      if (isCodeKey || looksLikeCode) {
        codeKeys.push(key);
      }
    }
    return codeKeys;
  }

  function renderSmartContent(content) {
    if (!content) return '';

    if (content.includes('<<<<<<< SEARCH') && content.includes('>>>>>>> REPLACE')) {
      const lines = content.split('\n');
      let metaHtml = '';
      let diffStart = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('<<<<<<< SEARCH')) { diffStart = i; break; }
        const m = lines[i].match(/^(\w[\w_]*): (.*)$/);
        if (m) {
          if (!metaHtml) metaHtml = '<div class="tool-meta">';
          metaHtml += `<span class="tool-meta-item">${escapeHtml(m[1])}: <span>${escapeHtml(m[2])}</span></span>`;
          diffStart = i + 1;
        }
      }
      if (metaHtml) metaHtml += '</div>';
      const diffContent = lines.slice(diffStart).join('\n');
      return metaHtml + renderSearchReplace(diffContent, null);
    }

    const lines = content.split('\n');
    const metaLines = [];
    let bodyStart = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(\w[\w_]*): (.*)$/);
      if (m && lines[i].length < 200) {
        metaLines.push({ key: m[1], value: m[2] });
        bodyStart = i + 1;
      } else {
        break;
      }
    }

    const body = lines.slice(bodyStart).join('\n').trim();

    if (metaLines.length && body) {
      let html = '<div class="tool-meta">';
      for (const m of metaLines) {
        html += `<span class="tool-meta-item">${escapeHtml(m.key)}: <span>${escapeHtml(m.value)}</span></span>`;
      }
      html += '</div>';
      html += `<div class="code-block">${escapeHtml(body)}</div>`;
      return html;
    }

    return `<div class="code-block">${escapeHtml(content)}</div>`;
  }

  // Initialize: if TRACE_DATA is set (VS Code extension), parse and render immediately
  if (typeof TRACE_DATA !== 'undefined' && TRACE_DATA) {
    parseTraceData(TRACE_DATA);
    renderTrace();
  }
})();
