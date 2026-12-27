const SUPABASE_URL = 'https://iuezvuzvnhscxkqdrccp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_o8O08I4ZFykn4f7It54BmA_tr_8lhDq';

const sb = window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const params = new URLSearchParams(window.location.search);
const currentTreeId = (params.get('tree') || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'main';
const currentTreeName = (params.get('name') || '').trim().slice(0, 60) || (currentTreeId === 'main' ? 'Cây chung Tết 2027' : currentTreeId);

const TET_TARGET_MS = new Date('2027-02-06T00:00:00+07:00').getTime();
const COOLDOWN_MS = 30_000;
const DRAFT_KEY = `tet2027_draft_${currentTreeId}`;
const CD_KEY = `tet2027_cd_${currentTreeId}`;

let allWishes = [];
let activeFilter = currentTreeId === 'main' ? 'all' : 'current';
let activeTemplate = 'crimson';
let lastGeneratedUrl = '';
let previewUnlocked = false;
let fxEnabled = true;
let presetBatchIdx = 0;
let realtimeChannel = null;

const el = (id) => document.getElementById(id);

function showToast(msg) {
  const t = el('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildTreeUrl(treeId, treeName) {
  const u = new URL(window.location.href);
  u.searchParams.set('tree', treeId);
  if (treeId === 'main') u.searchParams.delete('name');
  else u.searchParams.set('name', treeName);
  return u.toString();
}

const PRESET_BATCHES = [
  [
    ['Vạn sự như ý', 'Vạn sự như ý, Đinh Mùi bình an!'],
    ['Đỗ đạt 2027', 'Đề trúng tủ, tư duy mở khóa, bứt phá 2027!'],
    ['Tài lộc dồi dào', 'Lộc vào đúng nhịp, ví dày hơn mood!']
  ],
  [
    ['Ít deadline', 'Đinh Mùi 2027: deadline né xa, wifi khỏe quanh năm!'],
    ['Kèo thơm', 'Ít drama, nhiều kèo thơm, ngủ đủ giấc mà vẫn kịp mục tiêu!'],
    ['Sum vầy', 'Nhà cửa ấm lửa, mâm cơm đủ đầy, mỗi tối về đều nhẹ đầu.']
  ],
  [
    ['Vững gốc', 'Tích lũy đúng nhịp, gặp đúng thầy đúng bạn, cuối năm gặt quả!'],
    ['Code chạy 1 lần', 'Mọi dự án suôn sẻ, chạy 1 lần ăn ngay, không bug!']
  ]
];

function renderPresetChips() {
  const box = el('presetChips');
  if (!box) return;
  const batch = PRESET_BATCHES[presetBatchIdx % PRESET_BATCHES.length];
  box.innerHTML = batch
    .map(([label, text]) => `<button type="button" class="preset" data-text="${escapeHtml(text)}">${escapeHtml(label)}</button>`)
    .join('');
}

function updateCountdown() {
  const diff = Math.max(0, TET_TARGET_MS - Date.now());
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  if (el('cdDays')) el('cdDays').textContent = String(d).padStart(2, '0');
  if (el('cdHours')) el('cdHours').textContent = String(h).padStart(2, '0');
  if (el('cdMinutes')) el('cdMinutes').textContent = String(m).padStart(2, '0');
  if (el('cdSeconds')) el('cdSeconds').textContent = String(s).padStart(2, '0');

  if (el('cdUnlockNote')) {
    el('cdUnlockNote').textContent = (diff === 0 || previewUnlocked)
      ? 'Đã mở khóa toàn bộ hoa đào Đinh Mùi 2027!'
      : 'Gửi lời chúc lên cây đào — đúng Giao thừa toàn bộ hoa sẽ tự mở khóa!';
  }
}

const DAILY_HEX_BANK = [
  {
    name: 'Kiền Vi Thiên • Khởi Khí',
    tier: 'Đại Cát',
    study: 'Tư duy sắc, hợp chốt mục tiêu lớn và thi cử.',
    money: 'Dòng tiền mở, dám nhận kèo đúng tầm.',
    family: 'Gia đạo có tin vui, người lớn nâng đỡ.'
  },
  {
    name: 'Địa Thiên Thái • Hanh Thông',
    tier: 'Thượng Cát',
    study: 'Học đâu thấm đó, đúng nhịp ôn luyện.',
    money: 'Thuận buồm, dễ gặp đối tác/khách hợp gu.',
    family: 'Sum vầy ấm áp, bớt tranh luận lặt vặt.'
  },
  {
    name: 'Phong Hỏa Gia Nhân • Vững Gốc',
    tier: 'Cát Lợi',
    study: 'Hợp làm nhóm, giữ kỷ luật thời gian.',
    money: 'Tích lũy bền, hạn chế chi bốc đồng.',
    family: 'Nền tảng vững, nhà cửa yên ổn.'
  },
  {
    name: 'Thủy Sơn Kiển • Tĩnh Tâm',
    tier: 'Bình Ổn',
    study: 'Rà lại lỗ hổng trước khi tăng tốc.',
    money: 'Giữ vốn là chính, chờ thời điểm rõ hơn.',
    family: 'Lắng nghe nhiều hơn, tránh nói vội.'
  }
];

function getTodayKey() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function renderDailyFortune() {
  const today = getTodayKey();
  const storageKey = `tet2027_fortune_${today}`;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch (_) {}

  const bars = el('hexBars');
  const meta = el('fortuneDateMeta');
  const titleEl = el('fortuneTitle');
  const descEl = el('fortuneDesc');
  const btn = el('btnCastDaily');

  if (!saved) {
    if (meta) meta.textContent = `Ngày ${today} • Còn 1 lượt`;
    if (btn) btn.disabled = false;
    return;
  }

  if (meta) meta.textContent = `Ngày ${today} • Đã lưu cố định (0 lượt còn lại)`;
  if (btn) btn.disabled = true;
  if (titleEl) titleEl.textContent = saved.title;
  if (descEl) descEl.textContent = saved.desc;

  if (bars) {
    const spans = [...bars.querySelectorAll('span')];
    saved.lines.slice().reverse().forEach((line, i) => {
      const sp = spans[i];
      if (!sp) return;
      sp.className = '';
      if (!line.yang) sp.classList.add('yin');
      if (line.moving) sp.classList.add('moving');
    });
  }
}

function castDailyFortune() {
  const today = getTodayKey();
  const storageKey = `tet2027_fortune_${today}`;
  if (localStorage.getItem(storageKey)) return showToast('Hôm nay đã gieo 1 quẻ rồi.');

  const lines = Array.from({ length: 6 }, (_, idx) => ({
    pos: idx + 1,
    yang: Math.random() >= 0.48,
    moving: false
  }));
  const movingPos = Math.floor(Math.random() * 6) + 1;
  lines[movingPos - 1].moving = true;

  const yangCount = lines.filter((l) => l.yang).length;
  const pick = DAILY_HEX_BANK[(yangCount * 3 + movingPos) % DAILY_HEX_BANK.length];
  const changedYangCount = lines.map((l) => (l.moving ? !l.yang : l.yang)).filter(Boolean).length;
  const transformed = DAILY_HEX_BANK[changedYangCount % DAILY_HEX_BANK.length];

  const payload = {
    title: `${pick.name} (${pick.tier})`,
    desc: `Hào ${movingPos} động → biến sang ${transformed.name}. Học/việc: ${pick.study} Lộc: ${pick.money} Gia đạo: ${pick.family}`,
    movingPos,
    lines
  };

  localStorage.setItem(storageKey, JSON.stringify(payload));
  renderDailyFortune();
  showToast('Đã gieo quẻ 6 hào & lưu cố định cho hôm nay!');
}

function renderSvgPeachBlossoms() {
  const g = el('svgPeachBlossoms');
  if (!g) return;
  const buds = [[156,136,-35],[184,112,-28],[224,86,-20],[316,94,-15],[382,82,22],[486,116,35],[540,144,42]];
  const flowers = [[178,128,11],[246,102,12],[326,112,13],[358,100,14],[432,136,12],[470,134,11],[506,146,10]];
  g.innerHTML =
    buds.map(([x,y,r]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="9" transform="rotate(${r} ${x} ${y})" fill="#ff9ebb" />`).join('') +
    flowers.map(([x,y,rad]) => `<g transform="translate(${x},${y})"><circle r="${rad}" fill="#ffc4d6" opacity="0.92"/><circle r="${rad*0.35}" fill="#ffe58f"/></g>`).join('');
}

function renderHeader() {
  const isMain = currentTreeId === 'main';
  if (el('treeBadge')) el('treeBadge').textContent = isMain ? 'TẾT ĐINH MÙI 2027' : `CÂY RIÊNG: ${currentTreeName}`;
  if (el('pageTitle')) el('pageTitle').textContent = isMain ? 'Cây Hoa Đào Đinh Mùi 2027' : currentTreeName;
  if (el('crownLabel')) el('crownLabel').textContent = isMain ? '🌸 Cây chung • Chúc tất cả mọi người 🌸' : `🌸 Cây riêng • ${currentTreeName} 🌸`;
  if (el('modeBanner')) {
    el('modeBanner').innerHTML = isMain
      ? 'Đang ở <b>Cây chung</b>: đồng bộ lời chúc từ mọi cây. Bấm <b>+ Tạo cây riêng</b> để nhận QR gửi bạn bè.'
      : 'Đang ở <b>Cây riêng</b>: gửi link/QR để bạn bè chúc nhau. Chuyển sang <b>Cây chung</b> để xem tất cả.';
  }
  document.querySelectorAll('.filter-group .chip').forEach((b) => b.classList.toggle('active', b.dataset.filter === activeFilter));
}

function renderBlossoms(count) {
  const layer = el('blossomsLayer');
  if (!layer) return;
  const total = previewUnlocked ? 24 : Math.min(Math.max(count + 4, 6), 20);
  layer.innerHTML = Array.from({ length: total }, (_, i) => {
    const left = (i * 37) % 86 + 7;
    const top = (i * 23) % 54 + 16;
    return `<span class="blossom" style="left:${left}%;top:${top}%;animation-delay:${(i%6)*0.4}s">${i%5===0?'✨':'🌸'}</span>`;
  }).join('');
}

function getFilteredWishes() {
  const now = Date.now();
  return allWishes.filter((w) => {
    if (activeFilter === 'current' && (w.tree_id || 'main') !== currentTreeId) return false;
    if (activeFilter === '24h' && now - new Date(w.created_at || 0).getTime() > 86_400_000) return false;
    return true;
  });
}

function renderWishes() {
  const list = getFilteredWishes();
  renderBlossoms(list.length);
  const box = el('wishesList');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<p class="muted">Chưa có lời chúc nào trong bộ lọc này.</p>';
    return;
  }
  box.innerHTML = list.map((w) => `
    <article class="wish-card">
      <div class="wish-meta"><strong>${escapeHtml(w.author || 'Ẩn danh')}</strong><span>${w.created_at ? new Date(w.created_at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}) : ''}</span></div>
      <p>${escapeHtml(w.message || '')}</p>
      <span class="wish-tree-tag">${escapeHtml(w.tree_name || w.tree_id || 'Cây chung')}</span>
    </article>
  `).join('');
}

async function fetchWishes(silent = false) {
  if (!sb) return;
  if (el('syncStatus')) el('syncStatus').textContent = '• Đang đồng bộ';
  const { data, error } = await sb.from('wishes').select('*').order('created_at', { ascending: false }).limit(150);
  if (error) {
    if (el('syncStatus')) el('syncStatus').textContent = '• Lỗi đồng bộ';
    if (!silent) showToast('Không tải được lời chúc từ Supabase.');
    return;
  }
  allWishes = data || [];
  if (el('syncStatus')) el('syncStatus').textContent = `• Đã đồng bộ (${allWishes.length})`;
  renderWishes();
}

function subscribeRealtime() {
  if (!sb || realtimeChannel) return;
  realtimeChannel = sb
    .channel('wishes-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wishes' }, () => fetchWishes(true))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED' && el('syncStatus')) {
        el('syncStatus').textContent = `• Live (${allWishes.length})`;
      }
    });
}

function loadDraft() {
  try {
    const r = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    if (r.author && el('authorInput')) el('authorInput').value = r.author;
    if (r.message && el('messageInput')) el('messageInput').value = r.message;
  } catch (_) {}
}
function saveDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ author: el('authorInput')?.value || '', message: el('messageInput')?.value || '' }));
}
function updateCooldownUI() {
  const left = Math.ceil((Number(localStorage.getItem(CD_KEY) || 0) - Date.now()) / 1000);
  if (el('btnSubmitWish')) el('btnSubmitWish').disabled = left > 0;
  if (el('cooldownText')) el('cooldownText').textContent = left > 0 ? `Đợi ${left}s trước khi gửi tiếp.` : 'Nháp tự lưu theo từng cây • Cooldown 30s';
}

function openModal(id) { el(id)?.classList.remove('hidden'); }
function closeModal(id) { el(id)?.classList.add('hidden'); }

function renderQrForUrl(url) {
  lastGeneratedUrl = url;
  const box = el('private-qr-box');
  if (!box || typeof QRCode === 'undefined') return;
  box.innerHTML = '';
  new QRCode(box, { text: url, width: 210, height: 210, colorDark: '#881337', colorLight: '#ffffff' });
  if (el('generatedTreeUrl')) el('generatedTreeUrl').value = url;
  if (el('btnOpenGenerated')) el('btnOpenGenerated').href = url;
  el('qrResultBox')?.classList.remove('hidden');
}

document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;

  const closeId = t.closest('[data-close]')?.getAttribute('data-close');
  if (closeId) return closeModal(closeId);
  if (t.classList.contains('modal')) return t.classList.add('hidden');

  if (t.closest('#btnGuide')) return openModal('guideModal');
  if (t.closest('#btnCreateTree')) return openModal('treeModal');
  if (t.closest('#btnRefreshWishes')) return fetchWishes(false);
  if (t.closest('#btnCastDaily')) return castDailyFortune();
  if (t.closest('#btnCycleWishes')) {
    presetBatchIdx += 1;
    renderPresetChips();
    return showToast('Đã đổi bộ câu chúc.');
  }

  if (t.closest('#btnPreviewUnlock')) {
    previewUnlocked = !previewUnlocked;
    updateCountdown();
    renderBlossoms(getFilteredWishes().length);
    return showToast(previewUnlocked ? 'Đang xem thử hoa nở toàn bộ.' : 'Đã về chế độ đếm ngược.');
  }
  if (t.closest('#btnToggleFx')) {
    fxEnabled = !fxEnabled;
    document.body.classList.toggle('fx-off', !fxEnabled);
    t.closest('#btnToggleFx').textContent = `Hiệu ứng: ${fxEnabled ? 'BẬT' : 'TẮT'}`;
    return;
  }

  if (t.closest('#btnQrCurrent')) { renderQrForUrl(buildTreeUrl(currentTreeId, currentTreeName)); return openModal('treeModal'); }
  if (t.closest('#btnCopyCurrent')) { navigator.clipboard?.writeText(buildTreeUrl(currentTreeId, currentTreeName)); return showToast('Đã copy link.'); }

  const ac = t.closest('#authorChips .preset');
  if (ac && el('authorInput')) { el('authorInput').value = ac.dataset.author || ''; return saveDraft(); }
  const pc = t.closest('#presetChips .preset');
  if (pc && el('messageInput')) { el('messageInput').value = pc.dataset.text || ''; return saveDraft(); }
  const tp = t.closest('#treePresetChips .preset');
  if (tp && el('newTreeName')) { el('newTreeName').value = tp.dataset.treeName || ''; return; }
  const tt = t.closest('#treeTagChips .preset');
  if (tt && el('newTreeName')) {
    const base = (el('newTreeName').value || 'Cây hoa đào').trim();
    const suf = tt.dataset.suffix || '';
    el('newTreeName').value = base.includes(suf) ? base : `${base} ${suf}`;
    return;
  }

  if (t.closest('#btnGenerateTree')) {
    const name = (el('newTreeName')?.value || '').trim();
    if (!name) return showToast('Chọn hoặc nhập tên cây trước nhé.');
    const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') + '-' + Math.random().toString(36).slice(2,6);
    renderQrForUrl(buildTreeUrl(slug, name));
    return showToast('Đã tạo link & QR cây riêng!');
  }
  if (t.closest('#btnCopyGenerated')) { navigator.clipboard?.writeText(lastGeneratedUrl); return showToast('Đã copy link.'); }
  if (t.closest('#btnDownloadQr')) {
    const c = el('private-qr-box')?.querySelector('canvas');
    if (!c) return;
    const a = document.createElement('a'); a.download = 'qr-tet-2027.png'; a.href = c.toDataURL('image/png'); a.click();
  }

  const chip = t.closest('.filter-group .chip');
  if (chip) { activeFilter = chip.dataset.filter || 'all'; renderHeader(); renderWishes(); return; }

  const tpl = t.closest('.template-row .tpl');
  if (tpl) { activeTemplate = tpl.dataset.tpl || 'crimson'; document.querySelectorAll('.tpl').forEach(b=>b.classList.toggle('active',b===tpl)); return; }

  if (t.closest('#btnExportCard')) {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const pal = { crimson:['#32090d','#9f1239','#fff6ee'], gold:['#3a1905','#b45309','#fff8eb'], peach:['#58112d','#db2777','#fff1f2'] };
    const [b1,b2,fg] = pal[activeTemplate] || pal.crimson;
    const g = ctx.createLinearGradient(0,0,0,1350); g.addColorStop(0,b1); g.addColorStop(1,b2);
    ctx.fillStyle = g; ctx.fillRect(0,0,1080,1350);
    ctx.fillStyle = fg; ctx.textAlign = 'center';
    ctx.font = 'bold 54px sans-serif'; ctx.fillText('TẾT ĐINH MÙI 2027', 540, 220);
    ctx.font = '34px sans-serif'; ctx.fillText(currentTreeName, 540, 290);
    const quote = (el('messageInput')?.value || '').trim() || getFilteredWishes()[0]?.message || 'Chúc mừng năm mới an khang!';
    ctx.font = 'bold 44px sans-serif'; ctx.fillText(`“${quote.slice(0,56)}”`, 540, 650);
    const a = document.createElement('a'); a.download = `the-tet-2027-${currentTreeId}.png`; a.href = canvas.toDataURL('image/png'); a.click();
    showToast('Đã tải thẻ PNG.');
  }
});

document.addEventListener('input', (e) => { if (e.target?.id === 'authorInput' || e.target?.id === 'messageInput') saveDraft(); });
document.addEventListener('submit', async (e) => {
  if (e.target?.id !== 'wishForm') return;
  e.preventDefault();
  if (!sb) return;
  if (Date.now() < Number(localStorage.getItem(CD_KEY) || 0)) return showToast('Đang chờ cooldown 30s.');
  const author = (el('authorInput')?.value || '').trim();
  const message = (el('messageInput')?.value || '').trim();
  if (!author || !message) return;
  const { error } = await sb.from('wishes').insert([{ author, message, tree_id: currentTreeId, tree_name: currentTreeName }]);
  if (error) return showToast(error.message || 'Gửi thất bại.');
  localStorage.setItem(CD_KEY, String(Date.now() + COOLDOWN_MS));
  localStorage.removeItem(DRAFT_KEY);
  if (el('messageInput')) el('messageInput').value = '';
  updateCooldownUI();
  showToast('Đã treo lời chúc & đồng bộ!');
  await fetchWishes(true);
});

function init() {
  renderHeader();
  renderPresetChips();
  renderSvgPeachBlossoms();
  renderDailyFortune();
  loadDraft();
  updateCooldownUI();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  setInterval(updateCooldownUI, 1000);
  fetchWishes(false);
  subscribeRealtime();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
