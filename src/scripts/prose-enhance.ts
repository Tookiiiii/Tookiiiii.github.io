/**
 * Shared Markdown prose enhancer for /posts/* and /logs/*:
 * 1) Wraps <pre> code blocks in terminal frame with language tag, >30-line collapse & COPY button
 *    while preserving dev data-md-* / data-lle* / data-src* attributes for LocalLiveEditor.
 * 2) Wraps ALL <table> elements (including nested tables inside blockquotes/lists) in .prose-table-wrap.
 */
export function enhanceProseContainer(
  prose: HTMLElement,
  onLayoutChange?: () => void,
): void {
  prose.querySelectorAll<HTMLPreElement>('pre').forEach((pre) => {
    if (pre.dataset.copyBound === '1') return;
    pre.dataset.copyBound = '1';
    if (pre.parentElement?.classList.contains('code-term-frame')) return;

    const frame = document.createElement('div');
    frame.className = 'code-term-frame';
    Array.from(pre.attributes).forEach((attr) => {
      if (
        attr.name.startsWith('data-md-') ||
        attr.name.startsWith('data-lle') ||
        attr.name.startsWith('data-src')
      ) {
        frame.setAttribute(attr.name, attr.value);
      }
    });

    const bar = document.createElement('div');
    bar.className = 'code-term-bar';

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2.5 min-w-0';
    const dots = document.createElement('span');
    dots.className = 'code-term-dots';
    dots.innerHTML =
      '<span style="background:#ef4444"></span><span style="background:#f59e0b"></span><span style="background:#10b981"></span>';
    const langEl = document.createElement('span');
    const rawLang =
      pre.getAttribute('data-language') ||
      (pre.querySelector('code')?.className.match(/language-([a-z0-9_+-]+)/i)?.[1] ?? '');
    langEl.textContent = (rawLang || 'text').toUpperCase();
    langEl.className = 'truncate opacity-85 tracking-wider';
    left.appendChild(dots);
    left.appendChild(langEl);

    const lineEls = pre.querySelectorAll('.line');
    const lineCount =
      lineEls.length || (pre.textContent || '').replace(/\n$/, '').split('\n').length;
    const isLong = lineCount > 30;

    const actions = document.createElement('div');
    actions.className = 'flex items-center gap-1.5 shrink-0';

    let toggleBtn: HTMLButtonElement | null = null;
    let footBtn: HTMLButtonElement | null = null;
    const syncCollapse = () => {
      const collapsed = frame.classList.contains('is-collapsed');
      if (toggleBtn) {
        toggleBtn.textContent = collapsed ? `展开 (${lineCount} 行)` : '收起';
        toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      }
      if (footBtn) {
        footBtn.textContent = `▾ 展开完整代码 (${lineCount} 行)`;
        footBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      }
    };

    const toggleLongCode = () => {
      frame.classList.toggle('is-collapsed');
      syncCollapse();
      if (onLayoutChange) requestAnimationFrame(() => onLayoutChange());
    };

    if (isLong) {
      frame.classList.add('is-collapsed');
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'code-term-toggle shrink-0';
      toggleBtn.addEventListener('click', toggleLongCode);
      actions.appendChild(toggleBtn);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'COPY';
    btn.className = 'code-term-copy shrink-0';
    let copyTimer = 0;
    btn.addEventListener('click', async () => {
      const code = pre.querySelector('code')?.textContent || pre.textContent || '';
      try {
        await navigator.clipboard.writeText(code);
        window.clearTimeout(copyTimer);
        btn.textContent = 'COPIED ✓';
        copyTimer = window.setTimeout(() => {
          btn.textContent = 'COPY';
        }, 1500);
      } catch {
        btn.textContent = 'ERR';
      }
    });

    actions.appendChild(btn);
    bar.appendChild(left);
    bar.appendChild(actions);

    pre.parentNode?.insertBefore(frame, pre);
    frame.appendChild(bar);
    frame.appendChild(pre);

    if (isLong) {
      footBtn = document.createElement('button');
      footBtn.type = 'button';
      footBtn.className = 'code-term-expand-foot';
      footBtn.addEventListener('click', toggleLongCode);
      frame.appendChild(footBtn);
      syncCollapse();
    }
  });

  prose.querySelectorAll<HTMLTableElement>('table').forEach((tbl) => {
    if (tbl.closest('.prose-table-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'prose-table-wrap';
    Array.from(tbl.attributes).forEach((attr) => {
      if (
        attr.name.startsWith('data-md-') ||
        attr.name.startsWith('data-lle') ||
        attr.name.startsWith('data-src')
      ) {
        wrap.setAttribute(attr.name, attr.value);
      }
    });
    tbl.parentNode?.insertBefore(wrap, tbl);
    wrap.appendChild(tbl);
  });
}
