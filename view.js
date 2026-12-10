const statusText = document.querySelector('#status');
const viewer = document.querySelector('#viewer');
const initialToken = location.hash.slice(1);
const allowed = new Set(['index.html', 'event.html', 'schedule.html', 'entry.html', 'review.html', 'complete.html']);
let content;
let sheet;

async function unlock(secret) {
  if (!/^[a-f\d]{128}$/.test(secret)) throw new Error('Link missing');
  const response = await fetch('content.bin?v=20', {referrerPolicy: 'no-referrer'});
  if (!response.ok) throw new Error('Content unavailable');
  const raw = new Uint8Array(await response.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['decrypt']);
  const decoded = await crypto.subtle.decrypt({name:'AES-GCM', iv:raw.slice(0, 12)}, key, raw.slice(12));
  const stream = new Blob([decoded]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function navigate(page, quantity = '') {
  if (!allowed.has(page)) return;
  history.pushState({page, quantity}, '');
  render(page, quantity);
}

function render(page, quantity = '') {
  if (!allowed.has(page)) page = 'index.html';
  if ((page === 'review.html' || page === 'complete.html') && !quantity) page = 'entry.html';
  const markup = content.pages[page].replace('</head>', '<link rel="stylesheet" href="' + sheet + '"></head>');
  viewer.onload = () => {
    const doc = viewer.contentDocument;
    doc.title && (document.title = doc.title);
    doc.querySelectorAll('[data-quantity]').forEach(el => el.textContent = quantity + '枚');
    doc.querySelectorAll('[data-total]').forEach(el => {
      const amount = Number(quantity) * Number(el.dataset.total);
      el.textContent = new Intl.NumberFormat('ja-JP').format(amount) + '円';
    });
    const form = doc.querySelector('#dptForm');
    if (form) {
      const select = form.querySelector('#EventEntry_Number');
      if (quantity) select.value = quantity;
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (select.value === '1' || select.value === '2') navigate('review.html', select.value);
      });
    }
    doc.addEventListener('click', event => {
      const button = event.target.closest('[data-back], [data-next]');
      if (button) {
        event.preventDefault();
        const target = button.dataset.back || button.dataset.next;
        navigate(target, target === 'index.html' ? '' : quantity);
        return;
      }
      const link = event.target.closest('a[href]');
      if (!link) return;
      event.preventDefault();
      const next = link.getAttribute('href');
      if (allowed.has(next)) navigate(next, next === 'entry.html' ? quantity : '');
    });
    statusText.hidden = true;
    viewer.hidden = false;
  };
  viewer.srcdoc = markup;
}

window.addEventListener('popstate', event => {
  if (content) render(event.state?.page || 'index.html', event.state?.quantity || '');
});

unlock(initialToken).then(decoded => {
  content = decoded;
  sheet = URL.createObjectURL(new Blob([decoded.css], {type:'text/css'}));
  if (!history.state?.page) history.replaceState({page:'index.html', quantity:''}, '');
  render(history.state.page, history.state.quantity);
}).catch(() => {
  statusText.textContent = '確認用リンクを開けませんでした。';
  statusText.hidden = false;
});
