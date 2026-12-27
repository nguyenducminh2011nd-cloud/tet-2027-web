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
