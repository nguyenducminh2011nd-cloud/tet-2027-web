const SUPABASE_URL = 'https://iuezvuzvnhscxkqdrccp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_o8O08I4ZFykn4f7It54BmA_tr_8lhDq';

const sb = window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const TET_TARGET_MS = new Date('2027-02-06T00:00:00+07:00').getTime();
const COOLDOWN_MS = 30_000;
const SAVED_TREE_KEY = 'tet2027_personal_tree';

const FLOWER_SPOTS = [
  [24, 34], [36, 26], [50, 22], [64, 28], [75, 38],
  [29, 48], [43, 40], [57, 42], [70, 52], [49, 54]
];

const params = new URLSearchParams(window.location.search);
let savedPersonal = null;
try { savedPersonal = JSON.parse(localStorage.getItem(SAVED_TREE_KEY) || 'null'); } catch (_) {}

const urlTree = (params.get('tree') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
let currentTreeId = urlTree || 'main';
let currentTreeName =
  (params.get('name') || '').trim().slice(0, 60) ||
  (currentTreeId === 'main'
    ? 'Cây chung Tết 2027'
    : (savedPersonal?.id === currentTreeId ? savedPersonal.name : currentTreeId));

let personalTree = savedPersonal && savedPersonal.id !== 'main' ? savedPersonal : null;
if (currentTreeId !== 'main') {
  personalTree = { id: currentTreeId, name: currentTreeName };
  localStorage.setItem(SAVED_TREE_KEY, JSON.stringify(personalTree));
}

let allWishes = [];
let activeFilter = currentTreeId === 'main' ? 'all' : 'current';
let activeTemplate = 'crimson';
let lastGenerated = null;
let fxEnabled = true;
let presetBatchIdx = 0;
let realtimeChannel = null;

const el = (id) => document.getElementById(id);
const draftKey = () => `tet2027_draft_${currentTreeId}`;
const cdKey = () => `tet2027_cd_${currentTreeId}`;

function isTreeLocked() {
  return Date.now() < TET_TARGET_MS;
}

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

function switchToTree(treeId, treeName, updateUrl = true) {
  currentTreeId = treeId;
  currentTreeName = treeId === 'main' ? 'Cây chung Tết 2027' : treeName;
  activeFilter = treeId === 'main' ? 'all' : 'current';

  if (treeId !== 'main') {
    personalTree = { id: treeId, name: currentTreeName };
    localStorage.setItem(SAVED_TREE_KEY, JSON.stringify(personalTree));
  }
  if (updateUrl) {
    history.replaceState(null, '', buildTreeUrl(currentTreeId, currentTreeName));
  }
  renderHeader();
  loadDraft();
  updateCooldownUI();
  renderWishes();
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
  ]
];

function renderPresetChips() {
  const box = el('presetChips');
  if (!box) return;
  const batch = PRESET_BATCHES[presetBatchIdx % PRESET_BATCHES.length];
  box.innerHTML = batch.map(([l, tx]) => `<button type="button" class="preset" data-text="${escapeHtml(tx)}">${escapeHtml(l)}</button>`).join('');
}

function updateCountdown() {
  const diff = Math.max(0, TET_TARGET_MS - Date.now());
  if (el('cdDays')) el('cdDays').textContent = String(Math.floor(diff / 86_400_000)).padStart(2, '0');
  if (el('cdHours')) el('cdHours').textContent = String(Math.floor((diff % 86_400_000) / 3_600_000)).padStart(2, '0');
  if (el('cdMinutes')) el('cdMinutes').textContent = String(Math.floor((diff % 3_600_000) / 60_000)).padStart(2, '0');
  if (el('cdSeconds')) el('cdSeconds').textContent = String(Math.floor((diff % 60_000) / 1000)).padStart(2, '0');
  if (el('cdUnlockNote')) {
    el('cdUnlockNote').textContent = !isTreeLocked()
      ? 'Đã mở khóa toàn bộ hoa đào Đinh Mùi 2027!'
      : 'Gửi lời chúc lên cây đào — đúng Giao thừa toàn bộ hoa sẽ tự mở khóa!';
  }
}

const DAILY_HEX_BANK = [
  { name: 'Kiền Vi Thiên • Khởi Khí', tier: 'Đại Cát', study: 'Tư duy sắc, hợp thi cử.', money: 'Dòng tiền mở.', family: 'Có tin vui.' },
  { name: 'Địa Thiên Thái • Hanh Thông', tier: 'Thượng Cát', study: 'Học đâu thấm đó.', money: 'Thuận buồm.', family: 'Sum vầy ấm áp.' },
  { name: 'Phong Hỏa Gia Nhân • Vững Gốc', tier: 'Cát Lợi', study: 'Hợp làm nhóm.', money: 'Tích lũy bền.', family: 'Nhà cửa yên ổn.' },
  { name: 'Thủy Sơn Kiển • Tĩnh Tâm', tier: 'Bình Ổn', study: 'Rà lại lỗ hổng.', money: 'Giữ vốn là chính.', family: 'Lắng nghe nhiều hơn.' }
];

function getTodayKey() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function renderDailyFortune() {
  const today = getTodayKey();
  const key = `tet2027_fortune_${today}`;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}

  if (el('fortuneDateMeta')) el('fortuneDateMeta').textContent = saved ? `Ngày ${today} • Đã lưu cố định (0 lượt)` : `Ngày ${today} • Còn 1 lượt`;
  if (el('btnCastDaily')) el('btnCastDaily').disabled = Boolean(saved);
  if (!saved) return;

  if (el('fortuneTitle')) el('fortuneTitle').textContent = saved.title;
  if (el('fortuneDesc')) el('fortuneDesc').textContent = saved.desc;

  const rows = [...document.querySelectorAll('#hexBars .hex-row')];
  saved.lines.slice().reverse().forEach((line, idx) => {
    const r = rows[idx];
    if (!r) return;
    r.classList.toggle('yin', !line.yang);
    r.classList.toggle('moving', Boolean(line.moving));
  });
}

function castDailyFortune() {
  const today = getTodayKey();
  const key = `tet2027_fortune_${today}`;
  if (localStorage.getItem(key)) return showToast('Hôm nay đã gieo 1 quẻ rồi.');

  const lines = Array.from({ length: 6 }, (_, i) => ({ pos: i + 1, yang: Math.random() >= 0.48, moving: false }));
  const movingPos = Math.floor(Math.random() * 6) + 1;
  lines[movingPos - 1].moving = true;

  const yangCount = lines.filter((l) => l.yang).length;
  const pick = DAILY_HEX_BANK[(yangCount * 3 + movingPos) % DAILY_HEX_BANK.length];
  const transYang = lines.map((l) => (l.moving ? !l.yang : l.yang)).filter(Boolean).length;
  const trans = DAILY_HEX_BANK[transYang % DAILY_HEX_BANK.length];

  localStorage.setItem(key, JSON.stringify({
    title: `${pick.name} (${pick.tier})`,
    desc: `Hào ${movingPos} động → biến sang ${trans.name}. Học/việc: ${pick.study} Lộc: ${pick.money} Gia đạo: ${pick.family}`,
    lines
  }));
  renderDailyFortune();
  showToast('Đã gieo quẻ & lưu cố định cho hôm nay!');
}

function renderSvgPeachBlossoms() {
  const g = el('svgPeachBlossoms');
  if (!g) return;
  const buds = [[156,136,-35],[184,112,-28],[224,86,-20],[316,94,-15],[382,82,22],[486,116,35],[540,144,42]];
  const flowers = [[178,128,11],[246,102,12],[326,112,13],[358,100,14],[432,136,12],[470,134,11],[506,146,10]];
  const petals = (rad) => [0,72,144,216,288]
    .map((deg) => `<ellipse cx="0" cy="${-rad*0.58}" rx="${rad*0.42}" ry="${rad*0.58}" transform="rotate(${deg})" fill="#ffc4d6" opacity="0.95"/>`)
    .join('');
  g.innerHTML =
    buds.map(([x,y,r]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="9" transform="rotate(${r} ${x} ${y})" fill="#ff9ebb" />`).join('') +
    flowers.map(([x,y,rad]) => `<g transform="translate(${x},${y})">${petals(rad)}<circle r="${rad*0.28}" fill="#ffe58f"/></g>`).join('');
}

function renderHeader() {
  const isMain = currentTreeId === 'main';
  if (el('treeBadge')) el('treeBadge').textContent = isMain ? 'TẾT ĐINH MÙI 2027' : 'CÂY RIÊNG';
  if (el('pageTitle')) el('pageTitle').textContent = isMain ? 'Cây Hoa Đào Đinh Mùi 2027' : currentTreeName;
  if (el('crownLabel')) el('crownLabel').textContent = isMain ? '🌸 Cây chung • Chúc tất cả mọi người 🌸' : `🌸 Cây riêng • ${currentTreeName} 🌸`;
  if (el('formHeading')) el('formHeading').textContent = isMain ? 'Treo lời chúc lên Cây chung' : `Treo lời chúc lên "${currentTreeName}"`;

  el('modeMainBtn')?.classList.toggle('active', isMain);
  el('modePersonalBtn')?.classList.toggle('active', !isMain);

  if (el('modeBanner')) {
    el('modeBanner').innerHTML = isMain
      ? 'Đang ở <b>Cây chung</b>: bấm vào bông hoa trên cây để mở lời chúc (đang khóa tới Giao thừa).'
      : `Đang ở <b>Cây riêng</b> (${escapeHtml(currentTreeName)}): gửi link/QR cho bạn bè chúc nhau.`;
  }

  document.querySelectorAll('.filter-group .chip').forEach((b) => b.classList.toggle('active', b.dataset.filter === activeFilter));
}

function renderBlossoms(wishes) {
  const layer = el('blossomsLayer');
  if (!layer) return;
  const locked = isTreeLocked();
  const items = (wishes || []).slice(0, FLOWER_SPOTS.length);
  if (!items.length) {
    layer.innerHTML = '';
    return;
  }
  layer.innerHTML = items.map((w, i) => {
    const [left, top] = FLOWER_SPOTS[i % FLOWER_SPOTS.length];
    const wishId = escapeHtml(String(w.id ?? i));
    return `
      <button
        type="button"
        class="blossom-pin ${locked ? 'locked' : ''}"
        style="left:${left}%;top:${top}%"
        data-flower-wish="${wishId}"
        title="${locked ? 'Đang khóa tới Giao thừa' : escapeHtml(w.author || 'Lời chúc')}"
      >🌸</button>
    `;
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

function openWishModal(wish) {
  if (!wish) return;
  if (el('wishModalTree')) el('wishModalTree').textContent = wish.tree_name || wish.tree_id || 'Cây chung';
  if (el('wishModalAuthor')) el('wishModalAuthor').textContent = wish.author || 'Ẩn danh';
  if (el('wishModalTime')) {
    el('wishModalTime').textContent = wish.created_at
      ? new Date(wish.created_at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
      : '';
  }
  if (el('wishModalMessage')) el('wishModalMessage').textContent = wish.message || '';
  openModal('wishModal');
}

function renderWishes() {
  const list = getFilteredWishes();
  renderBlossoms(list);
  const box = el('wishesList');
  if (!box) return;

  if (isTreeLocked()) {
    box.innerHTML = `
      <article class="wish-card wish-card--locked">
        <div>🔒 Đang khóa tới Giao thừa (06/02/2027)</div>
        <div class="locked-count">${list.length} lời chúc đang nở ngầm trên cây</div>
        <p class="muted" style="margin: 0;">Bấm vào từng bông hoa trên cây để kiểm tra trạng thái khóa.</p>
      </article>
    `;
    return;
  }

  if (!list.length) {
    box.innerHTML = '<p class="muted">Chưa có lời chúc nào trong bộ lọc này.</p>';
    return;
  }

  box.innerHTML = list.map((w) => `
    <article class="wish-card">
      <div class="wish-meta">
        <strong>${escapeHtml(w.author || 'Ẩn danh')}</strong>
        <span>${w.created_at ? new Date(w.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
      </div>
      <p>${escapeHtml(w.message || '')}</p>
      <div class="wish-actions">
        <span class="wish-tree-tag">${escapeHtml(w.tree_name || w.tree_id || 'Cây chung')}</span>
        ${w.id != null ? `<button type="button" class="btn-delete-wish" data-delete-wish="${escapeHtml(String(w.id))}">Xóa</button>` : ''}
      </div>
    </article>
  `).join('');
}

async function fetchWishes(silent = false) {
  if (!sb) return;
  if (el('syncStatus')) el('syncStatus').textContent = '• Đang đồng bộ';
  const { data, error } = await sb.from('wishes').select('*').order('created_at', { ascending: false }).limit(150);
  if (error) {
    if (el('syncStatus')) el('syncStatus').textContent = '• Lỗi đồng bộ';
    if (!silent) showToast('Không tải được lời chúc.');
    return;
  }
  allWishes = data || [];
  if (el('syncStatus')) el('syncStatus').textContent = `• Đã đồng bộ (${allWishes.length})`;
  renderWishes();
}

function subscribeRealtime() {
  if (!sb || realtimeChannel) return;
  realtimeChannel = sb.channel('wishes-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wishes' }, () => fetchWishes(true))
    .subscribe();
}

function loadDraft() {
  try {
    const r = JSON.parse(localStorage.getItem(draftKey()) || '{}');
    if (el('authorInput')) el('authorInput').value = r.author || '';
    if (el('messageInput')) el('messageInput').value = r.message || '';
  } catch (_) {}
}
function saveDraft() {
  localStorage.setItem(draftKey(), JSON.stringify({ author: el('authorInput')?.value || '', message: el('messageInput')?.value || '' }));
}
function updateCooldownUI() {
  const left = Math.ceil((Number(localStorage.getItem(cdKey()) || 0) - Date.now()) / 1000);
  if (el('btnSubmitWish')) el('btnSubmitWish').disabled = left > 0;
  if (el('cooldownText')) el('cooldownText').textContent = left > 0 ? `Đợi ${left}s trước khi gửi tiếp.` : 'Nháp tự lưu theo từng cây • Cooldown 30s';
}

function openModal(id) { el(id)?.classList.remove('hidden'); }
function closeModal(id) { el(id)?.classList.add('hidden'); }

function renderQrForTree(treeId, treeName) {
  const url = buildTreeUrl(treeId, treeName);
  lastGenerated = { id: treeId, name: treeName, url };
  const box = el('private-qr-box');
  if (!box || typeof QRCode === 'undefined') return;
  box.innerHTML = '';
  new QRCode(box, { text: url, width: 210, height: 210, colorDark: '#881337', colorLight: '#ffffff' });
  if (el('generatedTreeUrl')) el('generatedTreeUrl').value = url;
  el('qrResultBox')?.classList.remove('hidden');
}

function bindDirectSwitchButtons() {
  el('modeMainBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    switchToTree('main', 'Cây chung Tết 2027');
  });

  el('modePersonalBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (personalTree?.id) {
      switchToTree(personalTree.id, personalTree.name || personalTree.id);
    } else {
      openModal('treeModal');
    }
  });
}

document.addEventListener('click', async (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;

  const flowerBtn = t.closest('[data-flower-wish]');
  if (flowerBtn) {
    if (isTreeLocked()) {
      return showToast('Hoa đang khóa — đúng Giao thừa (06/02/2027) mới mở lời chúc!');
    }
    const wishId = flowerBtn.getAttribute('data-flower-wish');
    const found = allWishes.find((w) => String(w.id) === String(wishId));
    if (found) openWishModal(found);
    return;
  }

  const closeId = t.closest('[data-close]')?.getAttribute('data-close');
  if (closeId) return closeModal(closeId);
  if (t.classList.contains('modal')) return t.classList.add('hidden');

  if (t.closest('#btnCreateTree')) {
    if (personalTree && el('newTreeName')) el('newTreeName').value = personalTree.name;
    return openModal('treeModal');
  }
  if (t.closest('#btnGuide')) return openModal('guideModal');
  if (t.closest('#btnRefreshWishes')) return fetchWishes(false);
  if (t.closest('#btnCastDaily')) return castDailyFortune();
  if (t.closest('#btnCycleWishes')) { presetBatchIdx += 1; renderPresetChips(); return showToast('Đã đổi bộ câu chúc.'); }

  if (t.closest('#btnToggleFx')) {
    fxEnabled = !fxEnabled;
    document.body.classList.toggle('fx-off', !fxEnabled);
    t.closest('#btnToggleFx').textContent = `Hiệu ứng: ${fxEnabled ? 'BẬT' : 'TẮT'}`;
    return;
  }

  if (t.closest('#btnQrCurrent')) { renderQrForTree(currentTreeId, currentTreeName); return openModal('treeModal'); }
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
    personalTree = { id: slug, name };
    localStorage.setItem(SAVED_TREE_KEY, JSON.stringify(personalTree));
    renderQrForTree(slug, name);
    renderHeader();
    return showToast('Đã lưu cây riêng & tạo QR!');
  }
  if (t.closest('#btnCopyGenerated')) { navigator.clipboard?.writeText(lastGenerated?.url || ''); return showToast('Đã copy link.'); }
  if (t.closest('#btnApplyGenerated')) {
    if (!lastGenerated) return;
    closeModal('treeModal');
    return switchToTree(lastGenerated.id, lastGenerated.name);
  }
  if (t.closest('#btnDownloadQr')) {
    const c = el('private-qr-box')?.querySelector('canvas');
    if (!c) return;
    const a = document.createElement('a'); a.download = 'qr-tet-2027.png'; a.href = c.toDataURL('image/png'); a.click();
  }

  const delBtn = t.closest('[data-delete-wish]');
  if (delBtn) {
    const wishId = delBtn.getAttribute('data-delete-wish');
    if (!wishId || !sb) return;
    if (!window.confirm('Xóa lời chúc này khỏi cây?')) return;
    const { error } = await sb.from('wishes').delete().eq('id', wishId);
    if (error) return showToast(error.message || 'Không xóa được (kiểm tra RLS DELETE).');
    allWishes = allWishes.filter((w) => String(w.id) !== String(wishId));
    renderWishes();
    return showToast('Đã xóa lời chúc.');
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
  if (Date.now() < Number(localStorage.getItem(cdKey()) || 0)) return showToast('Đang chờ cooldown 30s.');
  const author = (el('authorInput')?.value || '').trim();
  const message = (el('messageInput')?.value || '').trim();
  if (!author || !message) return;
  const { error } = await sb.from('wishes').insert([{ author, message, tree_id: currentTreeId, tree_name: currentTreeName }]);
  if (error) return showToast(error.message || 'Gửi thất bại.');
  localStorage.setItem(cdKey(), String(Date.now() + COOLDOWN_MS));
  localStorage.removeItem(draftKey());
  if (el('messageInput')) el('messageInput').value = '';
  updateCooldownUI();
  showToast('Đã treo lời chúc & đồng bộ!');
  await fetchWishes(true);
});

function init() {
  bindDirectSwitchButtons();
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
