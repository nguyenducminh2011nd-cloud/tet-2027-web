// === CẤU HÌNH SUPABASE ===
const cfg = window.SUPABASE_CONFIG || {};
const SUPABASE_URL = (cfg.url || 'https://iuezvuzvnhscxkqdrccp.supabase.co').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = cfg.anonKey || 'sb_publishable_o8O08I4ZFykn4f7It54BmA_tr_8lhDq';

const sb =
  window.supabase?.createClient && SUPABASE_URL.startsWith('https://')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// === NHẬN DIỆN CÂY TỪ URL ===
const params = new URLSearchParams(window.location.search);
const rawTree = (params.get('tree') || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '');
const currentTreeId = rawTree || 'main';
const currentTreeName =
  (params.get('name') || '').trim().slice(0, 60) ||
  (currentTreeId === 'main' ? 'Cây chung Tết 2027' : currentTreeId);

const COOLDOWN_MS = 30_000;
const DRAFT_KEY = `tet2027_draft_${currentTreeId}`;
const CD_KEY = `tet2027_cd_${currentTreeId}`;

let allWishes = [];
let activeFilter = currentTreeId === 'main' ? 'all' : 'current';
let activeTemplate = 'crimson';
let lastGeneratedUrl = '';

const el = (id) => document.getElementById(id);

function showToast(msg) {
  const t = el('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add('hidden'), 2800);
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function buildTreeUrl(treeId, treeName) {
  const url = new URL(window.location.href);
  url.searchParams.set('tree', treeId);
  if (treeId === 'main') url.searchParams.delete('name');
  else url.searchParams.set('name', treeName);
  return url.toString();
}

function renderHeader() {
  const isMain = currentTreeId === 'main';
  if (el('treeBadge')) {
    el('treeBadge').textContent = isMain ? 'Cây chung Tết 2027' : `Cây riêng: ${currentTreeName}`;
  }
  if (el('pageTitle')) {
    el('pageTitle').textContent = isMain ? 'Cây Hoa Đào Đinh Mùi 2027' : currentTreeName;
  }
  if (el('crownLabel')) {
    el('crownLabel').textContent = isMain
      ? '🌸 Cây chung • Chúc tất cả mọi người 🌸'
      : `🌸 Cây riêng • ${currentTreeName} 🌸`;
  }
  if (el('formHeading')) {
    el('formHeading').textContent = isMain
      ? 'Gửi lời chúc cho tất cả mọi người'
      : `Treo lời chúc lên "${currentTreeName}"`;
  }
  if (el('modeBanner')) {
    el('modeBanner').innerHTML = isMain
      ? 'Đang ở <b>Cây chung</b>: hiển thị mọi lời chúc đồng bộ. Muốn nhận QR cho nhóm/gia đình riêng, bấm <b>+ Tạo cây riêng</b>.'
      : 'Đang ở <b>Cây riêng</b>: chia sẻ link/QR để bạn bè chúc nhau. Chuyển sang <b>Cây chung (đồng bộ)</b> để xem tất cả.';
  }

  document.querySelectorAll('.filter-group .chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === activeFilter);
  });
}

function renderBlossoms(count) {
  const layer = el('blossomsLayer');
  if (!layer) return;
  const petals = Math.min(Math.max(count * 2, 12), 46);
  layer.innerHTML = '';
  for (let i = 0; i < petals; i++) {
    const span = document.createElement('span');
    span.className = 'blossom';
    span.textContent = i % 6 === 0 ? '✨' : i % 4 === 0 ? '🏮' : '🌸';
    span.style.left = `${(i * 37) % 94 + 2}%`;
    span.style.top = `${(i * 29) % 72 + 4}%`;
    span.style.animationDelay = `${(i % 7) * 0.45}s`;
    layer.appendChild(span);
  }
}

function getFilteredWishes() {
  const now = Date.now();
  return allWishes.filter((w) => {
    if (activeFilter === 'current' && (w.tree_id || 'main') !== currentTreeId) return false;
    if (activeFilter === '24h') {
      const t = new Date(w.created_at || 0).getTime();
      if (!t || now - t > 86_400_000) return false;
    }
    return true;
  });
}

function renderWishes(emptyMessage = 'Chưa có lời chúc nào trong bộ lọc này.') {
  const list = getFilteredWishes();
  renderBlossoms(list.length);
  const container = el('wishesList');
  if (!container) return;

  if (!list.length) {
    container.innerHTML = `<p class="muted">${escapeHtml(emptyMessage)}</p>`;
    return;
  }

  container.innerHTML = list.map((w) => {
    const tName = w.tree_name || w.tree_id || 'Cây chung Tết 2027';
    const timeLabel = w.created_at
      ? new Date(w.created_at).toLocaleString('vi-VN', {
          hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'
        })
      : '';
    return `
      <article class="wish-card">
        <div class="wish-meta">
          <strong>${escapeHtml(w.author || 'Ẩn danh')}</strong>
          <span>${escapeHtml(timeLabel)}</span>
        </div>
        <p>${escapeHtml(w.message || '')}</p>
        <span class="wish-tree-tag">${escapeHtml(tName)}</span>
      </article>
    `;
  }).join('');
}

async function fetchWishes() {
  if (!sb) {
    renderWishes('Không khởi tạo được Supabase client.');
    return;
  }
  const { data, error } = await sb
    .from('wishes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(120);

  if (error) {
    console.error('Supabase fetchWishes error:', error);
    renderWishes(`Lỗi tải lời chúc: ${error.message || 'kiểm tra RLS SELECT'}`);
    showToast('Không tải được lời chúc từ Supabase.');
    return;
  }
  allWishes = data || [];
  renderWishes();
}

function loadDraft() {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    if (raw.author && el('authorInput')) el('authorInput').value = raw.author;
    if (raw.message && el('messageInput')) el('messageInput').value = raw.message;
  } catch (_) {}
}

function saveDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({
    author: el('authorInput')?.value || '',
    message: el('messageInput')?.value || ''
  }));
}

function updateCooldownUI() {
  const until = Number(localStorage.getItem(CD_KEY) || 0);
  const left = Math.ceil((until - Date.now()) / 1000);
  const btn = el('btnSubmitWish');
  const text = el('cooldownText');
  if (!btn || !text) return;
  if (left > 0) {
    btn.disabled = true;
    text.textContent = `Vui lòng đợi ${left}s trước khi gửi tiếp.`;
  } else {
    btn.disabled = false;
    text.textContent = 'Nháp tự lưu theo từng cây • Cooldown 30s';
  }
}

function openModal(id) { el(id)?.classList.remove('hidden'); }
function closeModal(id) { el(id)?.classList.add('hidden'); }

function renderQrForUrl(url) {
  lastGeneratedUrl = url;
  const box = el('private-qr-box');
  if (!box || typeof QRCode === 'undefined') return;
  box.innerHTML = '';
  new QRCode(box, {
    text: url,
    width: 220,
    height: 220,
    colorDark: '#b91c1c',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });
  if (el('generatedTreeUrl')) el('generatedTreeUrl').value = url;
  if (el('btnOpenGenerated')) el('btnOpenGenerated').href = url;
  el('qrResultBox')?.classList.remove('hidden');
}

function bindEvents() {
  el('authorInput')?.addEventListener('input', saveDraft);
  el('messageInput')?.addEventListener('input', saveDraft);

  el('presetChips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset');
    if (!btn || !el('messageInput')) return;
    el('messageInput').value = btn.dataset.text;
    saveDraft();
  });

  el('wishForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sb) return showToast('Chưa khởi tạo được Supabase client.');
    const until = Number(localStorage.getItem(CD_KEY) || 0);
    if (Date.now() < until) return showToast('Đang trong thời gian chờ 30s.');

    const author = (el('authorInput')?.value || '').trim();
    const message = (el('messageInput')?.value || '').trim();
    if (!author || !message) return;

    const { error } = await sb.from('wishes').insert([{
      author, message, tree_id: currentTreeId, tree_name: currentTreeName
    }]);
    if (error) return showToast(error.message || 'Gửi lời chúc thất bại.');

    localStorage.setItem(CD_KEY, String(Date.now() + COOLDOWN_MS));
    localStorage.removeItem(DRAFT_KEY);
    if (el('messageInput')) el('messageInput').value = '';
    updateCooldownUI();
    showToast('Đã treo lời chúc!');
    await fetchWishes();
  });

  document.querySelector('.filter-group')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    activeFilter = btn.dataset.filter;
    renderHeader();
    renderWishes();
  });

  const FORTUNES = [
    ['Thượng cát', 'Hoa đào nở rộ, quý nhân nâng đỡ, học tập bứt phá.'],
    ['Đại cát', 'Tài lộc hanh thông, gia đạo hòa thuận, mọi dự định đều thuận.'],
    ['Bình an', 'Vững tâm giữ nhịp, tích lũy đúng hướng, cuối năm gặt quả.'],
    ['Cát lợi', 'Cơ hội mới mở ra, hợp tác ăn ý, đi xa gặp may.']
  ];
  el('btnDivinate')?.addEventListener('click', () => {
    const lines = Array.from({ length: 6 }, () => (Math.random() > 0.5 ? '━━━' : '━ ━'));
    const [title, desc] = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
    if (el('hexagramBox')) el('hexagramBox').textContent = lines.join(' · ');
    if (el('hexDesc')) el('hexDesc').textContent = `${title}: ${desc}`;
  });

  document.querySelector('.template-row')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.tpl');
    if (!btn) return;
    activeTemplate = btn.dataset.tpl;
    document.querySelectorAll('.tpl').forEach((b) => b.classList.toggle('active', b === btn));
  });

  el('btnExportCard')?.addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const palettes = {
      crimson: ['#4a060f', '#be123c', '#fef3c7'],
      gold: ['#451a03', '#d97706', '#fffbeb'],
      peach: ['#6b1138', '#f472b6', '#fff1f2']
    };
    const [bg1, bg2, fg] = palettes[activeTemplate] || palettes.crimson;
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, bg1);
    grad.addColorStop(1, bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('TẾT ĐINH MÙI 2027', 540, 220);
    ctx.font = '36px sans-serif';
    ctx.fillText(currentTreeName, 540, 300);
    const sample = (el('messageInput')?.value || '').trim() || getFilteredWishes()[0]?.message || 'Chúc mừng năm mới an khang thịnh vượng!';
    ctx.font = 'bold 46px sans-serif';
    wrapText(ctx, `“${sample}”`, 540, 620, 860, 68);
    ctx.font = '28px sans-serif';
    ctx.fillText(buildTreeUrl(currentTreeId, currentTreeName), 540, 1220);
    const a = document.createElement('a');
    a.download = `the-tet-2027-${currentTreeId}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('Đã tải thẻ chúc PNG.');
  });

  document.addEventListener('click', (e) => {
    const closeId = e.target.dataset?.close;
    if (closeId) closeModal(closeId);
    if (e.target.classList?.contains('modal')) e.target.classList.add('hidden');
  });

  el('btnGuide')?.addEventListener('click', () => openModal('guideModal'));
  el('btnCreateTree')?.addEventListener('click', () => openModal('treeModal'));

  el('btnGenerateTree')?.addEventListener('click', () => {
    const rawName = (el('newTreeName')?.value || '').trim();
    if (!rawName) return showToast('Nhập tên cây trước nhé.');
    const slug = rawName
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      + '-' + Math.random().toString(36).slice(2, 6);
    renderQrForUrl(buildTreeUrl(slug, rawName));
    showToast('Đã tạo cây riêng & mã QR!');
  });

  el('btnQrCurrent')?.addEventListener('click', () => {
    renderQrForUrl(buildTreeUrl(currentTreeId, currentTreeName));
    openModal('treeModal');
  });

  el('btnCopyCurrent')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(buildTreeUrl(currentTreeId, currentTreeName));
    showToast('Đã copy link cây hiện tại.');
  });

  el('btnCopyGenerated')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(lastGeneratedUrl);
    showToast('Đã copy link cây riêng.');
  });

  el('btnDownloadQr')?.addEventListener('click', () => {
    const canvas = el('private-qr-box')?.querySelector('canvas');
    const img = el('private-qr-box')?.querySelector('img');
    const href = canvas ? canvas.toDataURL('image/png') : img?.src;
    if (!href) return showToast('Chưa có mã QR để tải.');
    const a = document.createElement('a');
    a.download = 'qr-cay-tet-2027.png';
    a.href = href;
    a.click();
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let offsetY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, offsetY);
      line = word;
      offsetY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, offsetY);
}

window.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  bindEvents();
  loadDraft();
  updateCooldownUI();
  setInterval(updateCooldownUI, 1000);
  fetchWishes();
});
