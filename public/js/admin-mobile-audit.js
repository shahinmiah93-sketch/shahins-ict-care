/* Label record tables after asynchronous filters and module renders. */
(() => {
  const root = document.getElementById('content');
  if (!root) return;
  const pages = new Set(['ratings','notices','faqs','ebooks','access','batchmove','fees']);
  let queued = false;
  const label = () => {
    queued = false;
    if (!pages.has(document.body.dataset.adminPage)) return;
    root.querySelectorAll('table').forEach(table => {
      if(document.body.dataset.adminPage === 'fees' && !table.classList.contains('fr-tbl')) return;
      const headers = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
      if (!headers.length || table.closest('dialog')) return;
      table.classList.add('mobile-record-table');
      table.parentElement.classList.add('mobile-record-wrap');
      table.querySelectorAll('tbody tr').forEach(tr => [...tr.cells].forEach((td,i) => {
        if (td.colSpan === 1) td.dataset.label = headers[i] || '';
      }));
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(label); } };
  new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
  addEventListener('hashchange',schedule);
  label();
})();

