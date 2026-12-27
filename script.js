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
let realtimeChannel = null;

const el = (id) => document.getElementById(id);

function showToast(msg) {
  const t = el('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add('hidden'), 2800);
}

function setSyncStatus(text, isWarn = false) {
  const pill = el('syncStatus');
  if (!pill) return;
  pill.textContent = text;
  pill.classList.toggle('warn', isWarn);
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
  if (el('treeBadge')) el('treeBadge').textContent = isMain ? 'Cây chung Tết 2027' : `Cây riêng: ${currentTreeName}`;
  if (el('pageTitle')) el('pageTitle').textContent = isMain ? 'Cây Hoa Đào Đinh Mùi 2027' : currentTreeName;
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
      ? 'Đang ở <b>Cây chung</b>: hiển thị mọi lời chúc đồng bộ. Muốn nhận QR riêng, bấm <b>+ Tạo cây riêng</b>.'
      : 'Đang ở <b>Cây riêng</b>: gửi link/QR cho bạn bè chúc nhau. Chuyển sang <b>Cây chung (đồng bộ)</b> để xem tất cả.';
  }
  document.querySelectorAll('.filter-group .chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === activeFilter);
  });
}

function renderSvgPeachBlossoms() {
  const g = el('svgPeachBlossoms');
  if (!g) return;

  const buds = [
    [156, 140, -35], [184, 114, -28], [224, 88, -20], [208, 186, -45],
    [316, 96, -15], [382, 84, 22], [486, 118, 35], [540, 148, 42],
    [444, 206, 48], [286, 134, -24], [362, 146, 18], [420, 152, 26]
  ];

  const flowers = [
    [176, 132, 12], [204, 124, 9], [244, 106, 13], [278, 126, 10],
    [326, 116, 14], [356, 104, 15], [388, 112, 11], [430, 140, 13],
    [468, 138, 12], [506, 150, 11], [234, 162, 9], [398, 174, 10]
  ];

  const budMarkup = buds
    .map(([x, y, rot]) => `<ellipse cx="${x}" cy="${y}" rx="5.5" ry="9.5" transform="rotate(${rot} ${x} ${y})" fill="#ff9ebb" />`)
    .join('');

  const flowerMarkup = flowers
    .map(([x, y, r]) => {
      const p = r * 0.68;
      return `
        <g transform="translate(${x},${y})">
          <circle cx="0" cy="${-p}" r="${p * 0.72}" fill="#ffc4d6" />
          <circle cx="${p}" cy="${-p * 0.25}" r="${p * 0.72}" fill="#ffd6e3" />
          <circle cx="${p * 0.62}" cy="${p * 0.78}" r="${p * 0.72}" fill="#ffb3cb" />
          <circle cx="${-p * 0.62}" cy="${p * 0.78}" r="${p * 0.72}" fill="#ffb3cb" />
          <circle cx="${-p}" cy="${-p * 0.25}" r="${p * 0.72}" fill="#ffd6e3" />
          <circle cx="0" cy="0" r="${r * 0.32}" fill="#ffe58f" />
        </g>
      `;
    })
    .join('');

  g.innerHTML = budMarkup + flowerMarkup;
}

function renderBlossoms(count) {
  const layer = el('blossomsLayer');
  if (!layer) return;
  const anchors = [
    [24, 34], [30, 22], [44, 24], [52, 18], [62, 26], [73, 35],
    [19, 44], [36, 40], [49, 36], [66, 42], [28, 52], [58, 50]
  ];
  const total = Math.min(Math.max(count + 4, 8), 22);
  layer.innerHTML = '';

  for (let i = 0; i < total; i++) {
    const span = document.createElement('span');
    span.className = 'blossom';
    span.textContent = i % 5 === 0 ? '✨' : '🌸';
    if (i < anchors.length) {
      span.style.left = `${anchors[i][0]}%`;
      span.style.top = `${anchors[i][1]}%`;
    } else {
      span.style.left = `${(i * 37) % 86 + 7}%`;
      span.style.top = `${(i * 23) % 54 + 16}%`;
    }
    span.style.animationDelay = `${(i % 7) * 0.42}s`;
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

async function fetchWishes(silent = false) {
  if (!sb) {
    setSyncStatus('Chưa có client', true);
    renderWishes('Không khởi tạo được Supabase client.');
    return;
  }

  setSyncStatus('Đang đồng bộ...', true);
  const { data, error } = await sb
    .from('wishes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(150);

  if (error) {
    console.error('Supabase fetchWishes error:', error);
    setSyncStatus('Lỗi đồng bộ', true);
    renderWishes(`Lỗi tải lời chúc: ${error.message || 'kiểm tra RLS SELECT'}`);
    if (!silent) showToast('Không tải được lời chúc từ Supabase.');
    return;
  }

  allWishes = data || [];
  setSyncStatus(`Đã đồng bộ (${allWishes.length})`, false);
  renderWishes();
}

function subscribeRealtime() {
  if (!sb || realtimeChannel) return;
  realtimeChannel = sb
    .channel('wishes-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wishes' }, () => {
      fetchWishes(true);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') setSyncStatus(`Live (${allWishes.length})`, false);
    });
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

document.addEventListener('click', (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;

  const closeId = target.closest('[data-close]')?.getAttribute('data-close');
  if (closeId) return closeModal(closeId);
  if (target.classList.contains('modal')) return target.classList.add('hidden');

  if (target.closest('#btnGuide')) return openModal('guideModal');
  if (target.closest('#btnCreateTree')) return openModal('treeModal');
  if (target.closest('#btnRefreshWishes')) return fetchWishes(false);

  if (target.closest('#btnQrCurrent')) {
    renderQrForUrl(buildTreeUrl(currentTreeId, currentTreeName));
    return openModal('treeModal');
  }
  if (target.closest('#btnCopyCurrent')) {
    navigator.clipboard?.writeText(buildTreeUrl(currentTreeId, currentTreeName));
    return showToast('Đã copy link cây hiện tại.');
  }

  const authorChip = target.closest('#authorChips .preset');
  if (authorChip && el('authorInput')) {
    el('authorInput').value = authorChip.dataset.author || '';
    saveDraft();
    return;
  }

  const treePreset = target.closest('#treePresetChips .preset');
  if (treePreset && el('newTreeName')) {
    el('newTreeName').value = treePreset.dataset.treeName || '';
    return;
  }

  const treeTag = target.closest('#treeTagChips .preset');
  if (treeTag && el('newTreeName')) {
    const base = (el('newTreeName').value || 'Cây hoa đào').trim();
    const suffix = treeTag.dataset.suffix || '';
    el('newTreeName').value = base.includes(suffix) ? base : `${base} ${suffix}`.trim();
    return;
  }

  if (target.closest('#btnGenerateTree')) {
    const rawName = (el('newTreeName')?.value || '').trim();
    if (!rawName) return showToast('Chọn hoặc nhập tên cây trước nhé.');
    const slug =
      rawName
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      + '-' + Math.random().toString(36).slice(2, 6);
    renderQrForUrl(buildTreeUrl(slug, rawName));
    return showToast('Đã tạo cây riêng & mã QR!');
  }

  if (target.closest('#btnCopyGenerated')) {
    navigator.clipboard?.writeText(lastGeneratedUrl);
    return showToast('Đã copy link cây riêng.');
  }

  if (target.closest('#btnDownloadQr')) {
    const canvas = el('private-qr-box')?.querySelector('canvas');
    const img = el('private-qr-box')?.querySelector('img');
    const href = canvas ? canvas.toDataURL('image/png') : img?.src;
    if (!href) return showToast('Chưa có mã QR để tải.');
    const a = document.createElement('a');
    a.download = 'qr-cay-tet-2027.png';
    a.href = href;
    a.click();
    return;
  }

  const preset = target.closest('#presetChips .preset');
  if (preset && el('messageInput')) {
    el('messageInput').value = preset.dataset.text || '';
    saveDraft();
    return;
  }

  const chip = target.closest('.filter-group .chip');
  if (chip) {
    activeFilter = chip.dataset.filter || 'all';
    renderHeader();
    renderWishes();
    return;
  }

  const tpl = target.closest('.template-row .tpl');
  if (tpl) {
    activeTemplate = tpl.dataset.tpl || 'crimson';
    document.querySelectorAll('.tpl').forEach((b) => b.classList.toggle('active', b === tpl));
    return;
  }

  if (target.closest('#btnDivinate')) {
    const FORTUNES = [
      ['Thượng cát', 'Hoa đào nở rộ, quý nhân nâng đỡ, học tập bứt phá.'],
      ['Đại cát', 'Tài lộc hanh thông, gia đạo hòa thuận, mọi dự định đều thuận.'],
      ['Bình an', 'Vững tâm giữ nhịp, tích lũy đúng hướng, cuối năm gặt quả.'],
      ['Cát lợi', 'Cơ hội mới mở ra, hợp tác ăn ý, đi xa gặp may.']
    ];
    const lines = Array.from({ length: 6 }, () => (Math.random() > 0.5 ? '━━━' : '━ ━'));
    const [title, desc] = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
    if (el('hexagramBox')) el('hexagramBox').textContent = lines.join(' · ');
    if (el('hexDesc')) el('hexDesc').textContent = `${title}: ${desc}`;
    return;
  }

  if (target.closest('#btnExportCard')) {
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
    const sample =
      (el('messageInput')?.value || '').trim() ||
      getFilteredWishes()[0]?.message ||
      'Chúc mừng năm mới an khang thịnh vượng!';
    ctx.font = 'bold 46px sans-serif';
    wrapText(ctx, `“${sample}”`, 540, 620, 860, 68);
    ctx.font = '28px sans-serif';
    ctx.fillText(buildTreeUrl(currentTreeId, currentTreeName), 540, 1220);
    const a = document.createElement('a');
    a.download = `the-tet-2027-${currentTreeId}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('Đã tải thẻ chúc PNG.');
  }
});

document.addEventListener('input', (e) => {
  if (e.target?.id === 'authorInput' || e.target?.id === 'messageInput') saveDraft();
});

document.addEventListener('submit', async (e) => {
  if (e.target?.id !== 'wishForm') return;
  e.preventDefault();
  if (!sb) return showToast('Chưa khởi tạo được Supabase client.');

  const until = Number(localStorage.getItem(CD_KEY) || 0);
  if (Date.now() < until) return showToast('Đang trong thời gian chờ 30s.');

  const author = (el('authorInput')?.value || '').trim();
  const message = (el('messageInput')?.value || '').trim();
  if (!author || !message) return;

  const { error } = await sb.from('wishes').insert([
    { author, message, tree_id: currentTreeId, tree_name: currentTreeName }
  ]);
  if (error) return showToast(error.message || 'Gửi lời chúc thất bại.');

  localStorage.setItem(CD_KEY, String(Date.now() + COOLDOWN_MS));
  localStorage.removeItem(DRAFT_KEY);
  if (el('messageInput')) el('messageInput').value = '';
  updateCooldownUI();
  showToast('Đã treo lời chúc & đồng bộ lên cây chung!');
  await fetchWishes(true);
});

function initApp() {
  if (initApp._done) return;
  initApp._done = true;
  renderHeader();
  renderSvgPeachBlossoms();
  loadDraft();
  updateCooldownUI();
  setInterval(updateCooldownUI, 1000);
  fetchWishes(false);
  subscribeRealtime();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
