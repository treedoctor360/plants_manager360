/* ============================================================
   植物戸籍・住民票管理システム デモ版 v0.1
   app.js — アプリ本体ロジック

   【データ構造】
   樹種(plants) → 戸籍(families) → 個体(individuals)
   圃場(fields) → 区画(sections)
   個体は「現在の区画」と「所属する戸籍」を持つ
   移動履歴(moveHistories)で転居を記録

   【保存方法】
   localStorage（ブラウザ内保存・リロードしても残る）
   ============================================================ */

// ----- localStorage のキー名 -----
const STORAGE_KEY = 'plant_koseki_demo_v01';

// ----- アプリ全体のデータを保持する変数 -----
let DB = null;

// ----- 地図オブジェクト（Leaflet）を保持 -----
let mapObj = null;

// ----- QRスキャナオブジェクトを保持 -----
let qrScanner = null;


// ============================================================
// サンプルデータ（初回起動時・初期化時に投入）
// ============================================================
function getSampleData() {
  return {
    // 圃場（緯度経度は滋賀県大津市付近のサンプル座標）
    fields: [
      { id: 'fld1', name: '北圃場', area_sqm: 1200, lat: 35.0036, lng: 135.8550, desc: '日当たり良好' },
      { id: 'fld2', name: '南圃場', area_sqm: 800,  lat: 35.0010, lng: 135.8580, desc: '半日陰' },
      { id: 'fld3', name: '温室エリア', area_sqm: 300, lat: 35.0050, lng: 135.8520, desc: 'ハウス3棟' },
    ],
    // 区画
    sections: [
      { id: 'sec1', field_id: 'fld1', code: 'F-01-01', desc: '北圃場1列目' },
      { id: 'sec2', field_id: 'fld1', code: 'F-01-02', desc: '北圃場2列目' },
      { id: 'sec3', field_id: 'fld2', code: 'F-02-01', desc: '南圃場1列目' },
      { id: 'sec4', field_id: 'fld3', code: 'H-01-01', desc: '1号ハウス左' },
    ],
    // 樹種マスタ
    plants: [
      { id: 'plt1', jp: 'イロハモミジ', sci: 'Acer palmatum',       fam: 'ムクロジ科', genus: 'カエデ属', cultivar: '' },
      { id: 'plt2', jp: 'アオダモ',     sci: 'Fraxinus lanuginosa', fam: 'モクセイ科', genus: 'トネリコ属', cultivar: '' },
      { id: 'plt3', jp: 'ヤマザクラ',   sci: 'Cerasus jamasakura',  fam: 'バラ科',     genus: 'サクラ属', cultivar: '' },
    ],
    // 戸籍（同一由来・系統グループ）
    families: [
      { id: 'fam1', code: 'FAM-0001', plant_id: 'plt1', year: 2024, source: '○○植物園', lineage: '接木', notes: '親木A系統' },
      { id: 'fam2', code: 'FAM-0002', plant_id: 'plt1', year: 2025, source: '△△農園',   lineage: '実生', notes: '' },
      { id: 'fam3', code: 'FAM-0003', plant_id: 'plt2', year: 2024, source: '自家採取',   lineage: '実生', notes: '' },
      { id: 'fam4', code: 'FAM-0004', plant_id: 'plt3', year: 2023, source: '□□苗園',   lineage: '接木', notes: '希少個体' },
    ],
    // 個体（住民票）
    individuals: [
      { id: 'ind1', code: 'T-000001', family_id: 'fam1', section_id: 'sec1', height: 150, dia: 3.2, status: '生存', notes: '' },
      { id: 'ind2', code: 'T-000002', family_id: 'fam1', section_id: 'sec1', height: 145, dia: 3.0, status: '生存', notes: '' },
      { id: 'ind3', code: 'T-000003', family_id: 'fam1', section_id: 'sec1', height: 160, dia: 3.5, status: '生存', notes: '' },
      { id: 'ind4', code: 'T-000004', family_id: 'fam2', section_id: 'sec2', height: 80,  dia: 1.5, status: '生存', notes: '実生苗' },
      { id: 'ind5', code: 'T-000005', family_id: 'fam3', section_id: 'sec3', height: 200, dia: 4.0, status: '生存', notes: '' },
      { id: 'ind6', code: 'T-000006', family_id: 'fam4', section_id: 'sec4', height: 250, dia: 6.0, status: '隔離中', notes: '病害観察中' },
      { id: 'ind7', code: 'T-000007', family_id: 'fam2', section_id: 'sec2', height: 75,  dia: 1.2, status: '枯死', notes: '夏季の高温で枯死' },
    ],
    // 移動履歴
    moveHistories: [
      { id: 'mv1', individual_id: 'ind5', from_section_id: 'sec1', to_section_id: 'sec3', moved_at: '2026-05-01T09:00:00', operator: '川喜多', notes: '生育スペース確保のため' },
    ],
    // 連番カウンタ（新規登録時の番号生成用）
    counters: { family: 4, individual: 7, field: 3, section: 4, plant: 3 },
  };
}


// ============================================================
// データの読み込み・保存
// ============================================================
function loadDB() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      DB = JSON.parse(raw);
    } catch (e) {
      // 壊れていたらサンプルで初期化
      DB = getSampleData();
      saveDB();
    }
  } else {
    // 初回はサンプルデータを投入
    DB = getSampleData();
    saveDB();
  }
}

function saveDB() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(DB));
}

// デモデータを初期化（確認あり）
function resetDemoData() {
  if (confirm('デモデータを初期状態に戻します。入力した内容は消えますがよろしいですか？')) {
    DB = getSampleData();
    saveDB();
    renderDashboard();
    showToast('デモデータを初期化しました');
    showScreen('home');
  }
}


// ============================================================
// 検索・参照のヘルパー関数
// ============================================================
function getPlant(id)   { return DB.plants.find(p => p.id === id); }
function getFamily(id)  { return DB.families.find(f => f.id === id); }
function getField(id)   { return DB.fields.find(f => f.id === id); }
function getSection(id)  { return DB.sections.find(s => s.id === id); }
function getSectionByCode(code) { return DB.sections.find(s => s.code === code.trim().toUpperCase()); }

// 戸籍の表示名を作る（樹種名＋由来）
function familyLabel(fam) {
  const plant = getPlant(fam.plant_id);
  const plantName = plant ? plant.jp : '不明樹種';
  return `${plantName}（${fam.code}・${fam.source}）`;
}

// ある区画にいる「生存以外も含む」個体を取得
function individualsInSection(sectionId) {
  return DB.individuals.filter(i => i.section_id === sectionId);
}


// ============================================================
// 画面切り替え
// ============================================================
function showScreen(name) {
  // すべての画面を非表示
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  // 指定画面を表示
  const target = document.getElementById('screen-' + name);
  if (target) target.classList.add('active');

  // 下部ナビのハイライト更新
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.screen === name);
  });

  // 画面ごとの初期処理
  if (name === 'map')      initMap();
  if (name === 'sections') renderSections();
  if (name === 'home')     renderDashboard();

  // 画面上部へスクロール
  window.scrollTo(0, 0);
}


// ============================================================
// ダッシュボード描画
// ============================================================
function renderDashboard() {
  const alive = DB.individuals.filter(i => i.status === '生存').length;
  const dead  = DB.individuals.filter(i => i.status === '枯死').length;
  // 今月の移動数
  const now = new Date();
  const thisMonthMoves = DB.moveHistories.filter(m => {
    const d = new Date(m.moved_at);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

  const items = [
    { num: DB.plants.length,      label: '樹種数' },
    { num: DB.families.length,    label: '戸籍数' },
    { num: DB.individuals.length, label: '総個体数' },
    { num: alive,                 label: '生存個体' },
    { num: DB.fields.length,      label: '圃場数' },
    { num: DB.sections.length,    label: '区画数' },
    { num: thisMonthMoves,        label: '今月の移動' },
    { num: dead,                  label: '枯死個体' },
  ];

  document.getElementById('dashboard').innerHTML = items.map(it => `
    <div class="dash-item">
      <div class="dash-num">${it.num}</div>
      <div class="dash-label">${it.label}</div>
    </div>
  `).join('');
}


// ============================================================
// 地図描画（Leaflet）
// ============================================================
function initMap() {
  // すでに地図がある場合はサイズだけ再計算して終了
  if (mapObj) {
    setTimeout(() => mapObj.invalidateSize(), 100);
    return;
  }

  // 圃場の中心あたりに地図を配置
  mapObj = L.map('map').setView([35.003, 135.855], 15);

  // 地図タイル（OpenStreetMap・無料）
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(mapObj);

  // 圃場ごとにピンを立てる
  DB.fields.forEach(field => {
    // この圃場の区画
    const secs = DB.sections.filter(s => s.field_id === field.id);
    const secIds = secs.map(s => s.id);
    // この圃場にいる個体
    const inds = DB.individuals.filter(i => secIds.includes(i.section_id));
    const aliveCount = inds.filter(i => i.status === '生存').length;
    // 樹種数（重複除外）
    const familyIds = [...new Set(inds.map(i => i.family_id))];
    const plantIds = [...new Set(familyIds.map(fid => {
      const f = getFamily(fid); return f ? f.plant_id : null;
    }).filter(Boolean))];

    // 在庫量（生存個体数）に応じてピンの色を変える
    let color = '#40916c';       // 緑：多い
    if (aliveCount === 0)      color = '#c62828'; // 赤：なし
    else if (aliveCount <= 2)  color = '#e9a719'; // 黄：少ない

    // 色付きの円マーカー
    const marker = L.circleMarker([field.lat, field.lng], {
      radius: 14,
      fillColor: color,
      color: '#fff',
      weight: 2,
      fillOpacity: 0.9,
    }).addTo(mapObj);

    // ピンタップで表示する情報
    marker.bindPopup(`
      <b>${field.name}</b><br>
      面積：${field.area_sqm} ㎡<br>
      区画数：${secs.length}<br>
      樹種数：${plantIds.length}<br>
      個体数：${inds.length}（生存${aliveCount}）<br>
      <small>${field.desc || ''}</small>
    `);
  });
}


// ============================================================
// 区画一覧の描画
// ============================================================
function renderSections() {
  const html = DB.fields.map(field => {
    const secs = DB.sections.filter(s => s.field_id === field.id);
    const secCards = secs.map(sec => {
      const inds = individualsInSection(sec.id);
      const alive = inds.filter(i => i.status === '生存').length;
      return `
        <div class="card card-tappable" onclick="openSectionDetail('${sec.id}')">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div class="ind-code">${sec.code}</div>
              <div class="ind-detail">${sec.desc || ''}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:1.3rem;font-weight:700;color:var(--green-dark);">${inds.length}</div>
              <div class="ind-detail">個体（生存${alive}）</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
    return `
      <div class="family-group-head">🏡 ${field.name}</div>
      ${secCards || '<p class="empty-msg">区画なし</p>'}
    `;
  }).join('');

  document.getElementById('sections-list').innerHTML = html;
}


// ============================================================
// 区画詳細（その区画にいる個体一覧）
// ============================================================
function openSectionDetail(sectionId) {
  const sec = getSection(sectionId);
  const inds = individualsInSection(sectionId);

  // 戸籍ごとにグループ化して表示
  const byFamily = {};
  inds.forEach(ind => {
    if (!byFamily[ind.family_id]) byFamily[ind.family_id] = [];
    byFamily[ind.family_id].push(ind);
  });

  let groupsHtml = '';
  if (inds.length === 0) {
    groupsHtml = '<p class="empty-msg">この区画にはまだ個体がいません</p>';
  } else {
    groupsHtml = Object.keys(byFamily).map(famId => {
      const fam = getFamily(famId);
      const rows = byFamily[famId].map(ind => `
        <div class="individual-row">
          <div>
            <span class="ind-code">${ind.code}</span>
            <span class="ind-detail">　H${ind.height}cm</span>
            <span class="status-badge status-${ind.status}">${ind.status}</span>
          </div>
          <div>
            <button class="btn btn-sm btn-blue" style="margin:0;" onclick="openMoveForm('${ind.id}')">移動</button>
            <button class="btn btn-sm btn-gray" style="margin:0;" onclick="openIndividualDetail('${ind.id}')">詳細</button>
          </div>
        </div>
      `).join('');
      return `<div class="family-group-head">${familyLabel(fam)}</div>${rows}`;
    }).join('');
  }

  openModal(`
    <div class="modal-title">📍 区画 ${sec.code}</div>
    <div class="ind-detail" style="margin-bottom:12px;">${sec.desc || ''}</div>
    ${groupsHtml}
    <button class="btn btn-primary" style="margin-top:14px;" onclick="openIndividualForm('${sectionId}')">＋ この区画に個体を登録</button>
    <button class="btn btn-gray" onclick="closeModal()">閉じる</button>
  `);
}


// ============================================================
// 個体詳細（住民票）
// ============================================================
function openIndividualDetail(indId) {
  const ind = DB.individuals.find(i => i.id === indId);
  const fam = getFamily(ind.family_id);
  const plant = getPlant(fam.plant_id);
  const sec = getSection(ind.section_id);

  // この個体の移動履歴
  const moves = DB.moveHistories
    .filter(m => m.individual_id === indId)
    .sort((a, b) => new Date(b.moved_at) - new Date(a.moved_at));
  const moveHtml = moves.length
    ? moves.map(m => {
        const from = getSection(m.from_section_id);
        const to = getSection(m.to_section_id);
        const d = new Date(m.moved_at).toLocaleDateString('ja-JP');
        return `<div class="individual-row"><div class="ind-detail">${d}　${from ? from.code : '?'} → ${to ? to.code : '?'}　(${m.operator})</div></div>`;
      }).join('')
    : '<p class="ind-detail">移動履歴なし</p>';

  openModal(`
    <div class="modal-title">🪴 ${ind.code}</div>
    <table class="detail-table">
      <tr><td>樹種</td><td>${plant.jp}（${plant.sci}）</td></tr>
      <tr><td>戸籍</td><td>${fam.code}</td></tr>
      <tr><td>由来</td><td>${fam.source}・${fam.lineage}</td></tr>
      <tr><td>導入年</td><td>${fam.year}年</td></tr>
      <tr><td>現在区画</td><td>${sec ? sec.code : '未配置'}</td></tr>
      <tr><td>樹高</td><td>${ind.height} cm</td></tr>
      <tr><td>幹径</td><td>${ind.dia} cm</td></tr>
      <tr><td>状態</td><td><span class="status-badge status-${ind.status}">${ind.status}</span></td></tr>
      <tr><td>備考</td><td>${ind.notes || '—'}</td></tr>
    </table>
    <div class="family-group-head" style="margin-top:14px;">🚚 移動履歴</div>
    ${moveHtml}
    <button class="btn btn-blue" style="margin-top:14px;" onclick="openMoveForm('${ind.id}')">この個体を移動する</button>
    <button class="btn btn-amber" onclick="openStatusForm('${ind.id}')">状態を変更する</button>
    <button class="btn btn-gray" onclick="closeModal()">閉じる</button>
  `);
}


// ============================================================
// 個体の移動フォーム
// ============================================================
function openMoveForm(indId) {
  const ind = DB.individuals.find(i => i.id === indId);
  const sectionOptions = DB.sections.map(s =>
    `<option value="${s.id}" ${s.id === ind.section_id ? 'selected' : ''}>${s.code}（${s.desc || ''}）</option>`
  ).join('');

  openModal(`
    <div class="modal-title">🚚 ${ind.code} を移動</div>
    <div class="form-group">
      <label class="form-label">移動先の区画 <span class="required">必須</span></label>
      <select class="form-select" id="move-to">${sectionOptions}</select>
    </div>
    <div class="form-group">
      <label class="form-label">担当者</label>
      <input class="form-input" id="move-operator" placeholder="名前を入力">
    </div>
    <div class="form-group">
      <label class="form-label">メモ</label>
      <input class="form-input" id="move-notes" placeholder="移動理由など（任意）">
    </div>
    <button class="btn btn-blue" onclick="saveMove('${indId}')">移動を記録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveMove(indId) {
  const ind = DB.individuals.find(i => i.id === indId);
  const toId = document.getElementById('move-to').value;
  const operator = document.getElementById('move-operator').value || '未記入';
  const notes = document.getElementById('move-notes').value || '';

  if (toId === ind.section_id) {
    showToast('移動先が現在地と同じです');
    return;
  }

  // 履歴に記録
  DB.moveHistories.push({
    id: 'mv' + Date.now(),
    individual_id: indId,
    from_section_id: ind.section_id,
    to_section_id: toId,
    moved_at: new Date().toISOString(),
    operator: operator,
    notes: notes,
  });
  // 個体の現在区画を更新
  ind.section_id = toId;
  saveDB();
  closeModal();
  showToast('移動を記録しました');
  renderDashboard();
}


// ============================================================
// 状態変更フォーム
// ============================================================
function openStatusForm(indId) {
  const ind = DB.individuals.find(i => i.id === indId);
  const statuses = ['生存', '枯死', '譲渡', '廃棄', '行方不明', '隔離中'];
  const opts = statuses.map(s => `<option value="${s}" ${s === ind.status ? 'selected' : ''}>${s}</option>`).join('');

  openModal(`
    <div class="modal-title">🔄 ${ind.code} の状態変更</div>
    <div class="form-group">
      <label class="form-label">状態</label>
      <select class="form-select" id="status-select">${opts}</select>
    </div>
    <button class="btn btn-amber" onclick="saveStatus('${indId}')">変更を保存</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveStatus(indId) {
  const ind = DB.individuals.find(i => i.id === indId);
  ind.status = document.getElementById('status-select').value;
  saveDB();
  closeModal();
  showToast('状態を変更しました');
  renderDashboard();
}


// ============================================================
// 登録フォーム：圃場
// ============================================================
function openFieldForm() {
  openModal(`
    <div class="modal-title">🏡 圃場を登録</div>
    <div class="form-group">
      <label class="form-label">圃場名 <span class="required">必須</span></label>
      <input class="form-input" id="f-name" placeholder="例：東圃場">
    </div>
    <div class="form-group">
      <label class="form-label">面積（㎡）</label>
      <input class="form-input" id="f-area" type="number" placeholder="例：1000">
    </div>
    <div class="form-group">
      <label class="form-label">緯度</label>
      <input class="form-input" id="f-lat" type="number" step="0.0001" placeholder="例：35.0030" value="35.0030">
    </div>
    <div class="form-group">
      <label class="form-label">経度</label>
      <input class="form-input" id="f-lng" type="number" step="0.0001" placeholder="例：135.8550" value="135.8550">
    </div>
    <button class="btn btn-primary" onclick="saveField()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveField() {
  const name = document.getElementById('f-name').value.trim();
  if (!name) { showToast('圃場名は必須です'); return; }
  DB.counters.field++;
  DB.fields.push({
    id: 'fld' + Date.now(),
    name: name,
    area_sqm: Number(document.getElementById('f-area').value) || 0,
    lat: Number(document.getElementById('f-lat').value) || 35.003,
    lng: Number(document.getElementById('f-lng').value) || 135.855,
    desc: '',
  });
  saveDB();
  closeModal();
  showToast('圃場を登録しました');
  renderDashboard();
}


// ============================================================
// 登録フォーム：区画
// ============================================================
function openSectionForm() {
  const fieldOpts = DB.fields.map(f => `<option value="${f.id}">${f.name}</option>`).join('');
  openModal(`
    <div class="modal-title">📍 区画を登録</div>
    <div class="form-group">
      <label class="form-label">所属する圃場 <span class="required">必須</span></label>
      <select class="form-select" id="s-field">${fieldOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">区画番号 <span class="required">必須</span></label>
      <input class="form-input" id="s-code" placeholder="例：F-01-03">
      <div class="ind-detail">形式：F/W/H-エリア-区画（露地F・倉庫W・温室H）</div>
    </div>
    <div class="form-group">
      <label class="form-label">説明</label>
      <input class="form-input" id="s-desc" placeholder="例：北側3列目">
    </div>
    <button class="btn btn-primary" onclick="saveSection()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveSection() {
  const code = document.getElementById('s-code').value.trim().toUpperCase();
  if (!code) { showToast('区画番号は必須です'); return; }
  if (getSectionByCode(code)) { showToast('その区画番号は既に存在します'); return; }
  DB.counters.section++;
  DB.sections.push({
    id: 'sec' + Date.now(),
    field_id: document.getElementById('s-field').value,
    code: code,
    desc: document.getElementById('s-desc').value.trim(),
  });
  saveDB();
  closeModal();
  showToast('区画を登録しました');
  renderDashboard();
}


// ============================================================
// 登録フォーム：樹種
// ============================================================
function openPlantForm() {
  openModal(`
    <div class="modal-title">🌱 樹種を登録</div>
    <div class="form-group">
      <label class="form-label">和名 <span class="required">必須</span></label>
      <input class="form-input" id="p-jp" placeholder="例：シラカシ">
    </div>
    <div class="form-group">
      <label class="form-label">学名</label>
      <input class="form-input" id="p-sci" placeholder="例：Quercus myrsinifolia">
    </div>
    <div class="form-group">
      <label class="form-label">科名</label>
      <input class="form-input" id="p-fam" placeholder="例：ブナ科">
    </div>
    <button class="btn btn-primary" onclick="savePlant()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function savePlant() {
  const jp = document.getElementById('p-jp').value.trim();
  if (!jp) { showToast('和名は必須です'); return; }
  DB.counters.plant++;
  DB.plants.push({
    id: 'plt' + Date.now(),
    jp: jp,
    sci: document.getElementById('p-sci').value.trim(),
    fam: document.getElementById('p-fam').value.trim(),
    genus: '', cultivar: '',
  });
  saveDB();
  closeModal();
  showToast('樹種を登録しました');
  renderDashboard();
}


// ============================================================
// 登録フォーム：戸籍
// ============================================================
function openFamilyForm() {
  const plantOpts = DB.plants.map(p => `<option value="${p.id}">${p.jp}</option>`).join('');
  const nextCode = 'FAM-' + String(DB.counters.family + 1).padStart(4, '0');
  openModal(`
    <div class="modal-title">📋 戸籍を登録</div>
    <div class="ind-detail" style="margin-bottom:10px;">戸籍＝同一由来・同一系統のグループ。次の番号：<b>${nextCode}</b></div>
    <div class="form-group">
      <label class="form-label">樹種 <span class="required">必須</span></label>
      <select class="form-select" id="fam-plant">${plantOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">導入元 <span class="required">必須</span></label>
      <input class="form-input" id="fam-source" placeholder="例：○○植物園">
    </div>
    <div class="form-group">
      <label class="form-label">系統種別</label>
      <select class="form-select" id="fam-lineage">
        <option>実生</option><option>接木</option><option>挿し木</option>
        <option>株分け</option><option>クローン</option><option>不明</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">導入年</label>
      <input class="form-input" id="fam-year" type="number" placeholder="例：2026" value="2026">
    </div>
    <div class="form-group">
      <label class="form-label">備考</label>
      <input class="form-input" id="fam-notes" placeholder="親木情報など（任意）">
    </div>
    <button class="btn btn-amber" onclick="saveFamily()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveFamily() {
  const source = document.getElementById('fam-source').value.trim();
  if (!source) { showToast('導入元は必須です'); return; }
  DB.counters.family++;
  const code = 'FAM-' + String(DB.counters.family).padStart(4, '0');
  DB.families.push({
    id: 'fam' + Date.now(),
    code: code,
    plant_id: document.getElementById('fam-plant').value,
    year: Number(document.getElementById('fam-year').value) || new Date().getFullYear(),
    source: source,
    lineage: document.getElementById('fam-lineage').value,
    notes: document.getElementById('fam-notes').value.trim(),
  });
  saveDB();
  closeModal();
  showToast('戸籍 ' + code + ' を登録しました');
  renderDashboard();
}


// ============================================================
// 登録フォーム：個体（複数一括登録対応）
// ============================================================
function openIndividualForm(presetSectionId) {
  const famOpts = DB.families.map(f => `<option value="${f.id}">${familyLabel(f)}</option>`).join('');
  const secOpts = DB.sections.map(s =>
    `<option value="${s.id}" ${s.id === presetSectionId ? 'selected' : ''}>${s.code}</option>`
  ).join('');

  openModal(`
    <div class="modal-title">🪴 個体を登録（住民票）</div>
    <div class="form-group">
      <label class="form-label">戸籍 <span class="required">必須</span></label>
      <select class="form-select" id="ind-family">${famOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">現在の区画 <span class="required">必須</span></label>
      <select class="form-select" id="ind-section">${secOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">登録する個体数 <span class="required">必須</span></label>
      <input class="form-input" id="ind-count" type="number" value="1" min="1" max="100">
      <div class="ind-detail">複数本まとめて登録できます（連番で個体番号を付与）</div>
    </div>

    <button class="collapsible-toggle" onclick="toggleCollapsible(this)">▼ 詳細を入力（任意）</button>
    <div class="collapsible-body">
      <div class="form-group">
        <label class="form-label">樹高（cm）</label>
        <input class="form-input" id="ind-height" type="number" placeholder="例：150">
      </div>
      <div class="form-group">
        <label class="form-label">幹径（cm）</label>
        <input class="form-input" id="ind-dia" type="number" step="0.1" placeholder="例：3.0">
      </div>
      <div class="form-group">
        <label class="form-label">備考</label>
        <input class="form-input" id="ind-notes" placeholder="任意">
      </div>
    </div>

    <button class="btn btn-blue" style="margin-top:12px;" onclick="saveIndividuals()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}

function saveIndividuals() {
  const familyId = document.getElementById('ind-family').value;
  const sectionId = document.getElementById('ind-section').value;
  const count = Number(document.getElementById('ind-count').value) || 1;
  const height = Number(document.getElementById('ind-height').value) || 0;
  const dia = Number(document.getElementById('ind-dia').value) || 0;
  const notes = document.getElementById('ind-notes').value.trim();

  if (count < 1) { showToast('個体数は1以上にしてください'); return; }

  // 連番で個体を一括作成
  for (let i = 0; i < count; i++) {
    DB.counters.individual++;
    const code = 'T-' + String(DB.counters.individual).padStart(6, '0');
    DB.individuals.push({
      id: 'ind' + Date.now() + '_' + i,
      code: code,
      family_id: familyId,
      section_id: sectionId,
      height: height,
      dia: dia,
      status: '生存',
      notes: notes,
    });
  }
  saveDB();
  closeModal();
  showToast(count + '個体を登録しました');
  renderDashboard();
}


// ============================================================
// 検索
// ============================================================
function doSearch() {
  const q = document.getElementById('search-input').value.trim().toLowerCase();
  const box = document.getElementById('search-results');
  if (!q) { box.innerHTML = '<p class="empty-msg">キーワードを入力してください</p>'; return; }

  // 個体を中心に検索（和名・学名・個体番号・戸籍番号・区画番号）
  const hits = DB.individuals.filter(ind => {
    const fam = getFamily(ind.family_id);
    const plant = fam ? getPlant(fam.plant_id) : null;
    const sec = getSection(ind.section_id);
    const haystack = [
      ind.code,
      fam ? fam.code : '',
      fam ? fam.source : '',
      plant ? plant.jp : '',
      plant ? plant.sci : '',
      sec ? sec.code : '',
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  });

  if (hits.length === 0) { box.innerHTML = '<p class="empty-msg">該当なし</p>'; return; }

  box.innerHTML = hits.map(ind => {
    const fam = getFamily(ind.family_id);
    const plant = getPlant(fam.plant_id);
    const sec = getSection(ind.section_id);
    return `
      <div class="card card-tappable" onclick="openIndividualDetail('${ind.id}')">
        <div style="display:flex;justify-content:space-between;">
          <div>
            <span class="ind-code">${ind.code}</span>
            <span class="status-badge status-${ind.status}">${ind.status}</span>
            <div class="ind-detail">${plant.jp}・${fam.code}</div>
          </div>
          <div class="ind-detail" style="text-align:right;">📍${sec ? sec.code : '—'}</div>
        </div>
      </div>
    `;
  }).join('');
}


// ============================================================
// QRスキャナ
// ============================================================
function openQrScanner() {
  document.getElementById('qr-modal').classList.add('active');
  // html5-qrcodeが読み込まれているか確認
  if (typeof Html5Qrcode === 'undefined') {
    showToast('QRライブラリの読み込みに失敗しました');
    return;
  }
  qrScanner = new Html5Qrcode('qr-reader');
  qrScanner.start(
    { facingMode: 'environment' },  // 背面カメラ
    { fps: 10, qrbox: { width: 220, height: 220 } },
    (decodedText) => {
      // QRが読めたら
      onQrSuccess(decodedText);
    },
    () => { /* 読み取り中のエラーは無視 */ }
  ).catch(err => {
    showToast('カメラを起動できませんでした。区画番号を手入力してください');
  });
}

function onQrSuccess(text) {
  closeQrScanner();
  const sec = getSectionByCode(text);
  if (sec) {
    openSectionDetail(sec.id);
  } else {
    showToast('区画「' + text + '」が見つかりません');
  }
}

function manualSectionEntry() {
  const code = document.getElementById('manual-section').value.trim();
  if (!code) { showToast('区画番号を入力してください'); return; }
  const sec = getSectionByCode(code);
  closeQrScanner();
  if (sec) {
    openSectionDetail(sec.id);
  } else {
    showToast('区画「' + code + '」が見つかりません');
  }
}

function closeQrScanner() {
  document.getElementById('qr-modal').classList.remove('active');
  if (qrScanner) {
    qrScanner.stop().then(() => {
      qrScanner.clear();
      qrScanner = null;
    }).catch(() => { qrScanner = null; });
  }
}


// ============================================================
// モーダル・トースト・折りたたみ
// ============================================================
function openModal(html) {
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal').classList.add('active');
}
function closeModal() {
  document.getElementById('modal').classList.remove('active');
}
// オーバーレイの外側タップで閉じる
document.getElementById('modal').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2000);
}

function toggleCollapsible(btn) {
  const body = btn.nextElementSibling;
  body.classList.toggle('open');
  btn.textContent = body.classList.contains('open') ? '▲ 詳細を閉じる' : '▼ 詳細を入力（任意）';
}


// ============================================================
// 起動処理
// ============================================================
loadDB();
renderDashboard();
