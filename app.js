/* ============================================================
   植物管理システム plant manager デモ版 v0.2
   app.js — 個体管理 / 数量管理 の両対応

   【データ構造】
   species（樹種）
     ↓
   collections（導入単位）── 管理モード mode: 'individual' / 'quantity'
     ├ individualモード → plants（個体）が1本ずつぶら下がる
     └ quantityモード   → stocks（在庫数）を区画ごとに持つ

   fields（圃場）→ sections（区画）

   個体（plants）：health_status（生死）と sale_status（販売）を別管理
   数量（stocks） ：区画ごとの在庫本数

   【保存】localStorage（ブラウザ内・リロードしても残る）
   ============================================================ */

const STORAGE_KEY = 'plant_manager_demo_v02';
let DB = null;
let mapObj = null;
let qrScanner = null;

// 状態の選択肢
const HEALTH_STATUSES = ['active', 'maintenance', 'dead', 'removed'];
const HEALTH_LABEL = { active:'生存', maintenance:'養生中', dead:'枯死', removed:'撤去' };
const SALE_STATUSES = ['available', 'reserved', 'sold', 'notforsale'];
const SALE_LABEL = { available:'販売可', reserved:'予約済', sold:'出荷済', notforsale:'非売品' };


// ============================================================
// サンプルデータ
// ============================================================
function getSampleData() {
  return {
    fields: [
      { id:'fld1', code:'F-01', name:'北圃場', area:1200, lat:35.0036, lng:135.8550, desc:'日当たり良好' },
      { id:'fld2', code:'F-02', name:'南圃場', area:800, lat:35.0010, lng:135.8580, desc:'量産苗エリア' },
      { id:'fld3', code:'H-01', name:'温室', area:300, lat:35.0050, lng:135.8520, desc:'希少種・養生' },
    ],
    sections: [
      { id:'sec1', field_id:'fld1', code:'F-01-01', desc:'北圃場1列目' },
      { id:'sec2', field_id:'fld1', code:'F-01-02', desc:'北圃場2列目' },
      { id:'sec3', field_id:'fld2', code:'F-02-01', desc:'南圃場・量産' },
      { id:'sec4', field_id:'fld3', code:'H-01-01', desc:'1号ハウス' },
    ],
    species: [
      { id:'sp1', jp:'ヤマザクラ', sci:'Cerasus jamasakura', fam:'バラ科', genus:'サクラ属' },
      { id:'sp2', jp:'アオダモ', sci:'Fraxinus lanuginosa', fam:'モクセイ科', genus:'トネリコ属' },
      { id:'sp3', jp:'イロハモミジ', sci:'Acer palmatum', fam:'ムクロジ科', genus:'カエデ属' },
      { id:'sp4', jp:'シマトネリコ', sci:'Fraxinus griffithii', fam:'モクセイ科', genus:'トネリコ属' },
    ],
    collections: [
      // 個体管理：希少な古木
      { id:'col1', code:'COL-2026-001', species_id:'sp1', mode:'individual', source:'○○山採取', date:'2024-03-01', origin:'天然木・希少', notes:'母樹候補' },
      { id:'col2', code:'COL-2026-002', species_id:'sp3', mode:'individual', source:'△△植物園', date:'2024-04-01', origin:'接木A系統', notes:'' },
      // 数量管理：外構用の量産苗
      { id:'col3', code:'COL-2026-003', species_id:'sp2', mode:'quantity', source:'□□ナーセリー', date:'2026-04-01', origin:'実生・規格品', notes:'外構用H2.0' },
      { id:'col4', code:'COL-2026-004', species_id:'sp4', mode:'quantity', source:'□□ナーセリー', date:'2026-04-10', origin:'規格品', notes:'生垣用' },
    ],
    // 個体（individualモードのcollectionにぶら下がる）
    plants: [
      { id:'pl1', code:'P-000001', collection_id:'col1', section_id:'sec1', height:300, dia:8.0, health:'active', sale:'notforsale', notes:'母樹' },
      { id:'pl2', code:'P-000002', collection_id:'col1', section_id:'sec1', height:280, dia:7.0, health:'active', sale:'available', notes:'' },
      { id:'pl3', code:'P-000003', collection_id:'col2', section_id:'sec2', height:180, dia:4.0, health:'active', sale:'available', notes:'' },
      { id:'pl4', code:'P-000004', collection_id:'col2', section_id:'sec4', height:170, dia:3.8, health:'maintenance', sale:'notforsale', notes:'養生中' },
    ],
    // 数量在庫（quantityモードのcollection × 区画）
    stocks: [
      { id:'st1', collection_id:'col3', section_id:'sec3', qty:50 },
      { id:'st2', collection_id:'col4', section_id:'sec3', qty:30 },
    ],
    // 移動履歴（個体・数量どちらも記録）
    movements: [],
    counters: { collection:4, plant:4, field:3, section:4, species:4 },
  };
}


// ============================================================
// 読み込み・保存
// ============================================================
function loadDB() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { DB = JSON.parse(raw); }
    catch(e) { DB = getSampleData(); saveDB(); }
  } else { DB = getSampleData(); saveDB(); }
}
function saveDB() { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB)); }
function resetDemoData() {
  if (confirm('デモデータを初期状態に戻します。入力内容は消えますがよろしいですか？')) {
    DB = getSampleData(); saveDB(); renderDashboard(); showToast('初期化しました'); showScreen('home');
  }
}


// ============================================================
// 参照ヘルパー
// ============================================================
function getSpecies(id){ return DB.species.find(s=>s.id===id); }
function getCollection(id){ return DB.collections.find(c=>c.id===id); }
function getField(id){ return DB.fields.find(f=>f.id===id); }
function getSection(id){ return DB.sections.find(s=>s.id===id); }
function getSectionByCode(code){ return DB.sections.find(s=>s.code===code.trim().toUpperCase()); }

function collectionLabel(col) {
  const sp = getSpecies(col.species_id);
  return `${sp?sp.jp:'?'}（${col.code}）`;
}

// 区画にある個体
function plantsInSection(secId){ return DB.plants.filter(p=>p.section_id===secId); }
// 区画にある数量在庫
function stocksInSection(secId){ return DB.stocks.filter(s=>s.section_id===secId && s.qty>0); }


// ============================================================
// 画面切り替え
// ============================================================
function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  const t = document.getElementById('screen-'+name);
  if (t) t.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.screen===name));
  if (name==='map') initMap();
  if (name==='sections') renderSections();
  if (name==='home') renderDashboard();
  window.scrollTo(0,0);
}


// ============================================================
// ダッシュボード
// ============================================================
function renderDashboard() {
  // 個体数
  const indCount = DB.plants.length;
  const indAlive = DB.plants.filter(p=>p.health==='active').length;
  const indDead = DB.plants.filter(p=>p.health==='dead').length;
  // 数量在庫の合計本数
  const qtyTotal = DB.stocks.reduce((sum,s)=>sum+s.qty, 0);
  // 販売可能（個体available ＋ 数量在庫全部）
  const availInd = DB.plants.filter(p=>p.sale==='available').length;
  const reservedInd = DB.plants.filter(p=>p.sale==='reserved').length;
  const soldInd = DB.plants.filter(p=>p.sale==='sold').length;

  const items = [
    { num:DB.species.length, label:'樹種数' },
    { num:DB.collections.length, label:'Collection数' },
    { num:indCount, label:'個体数（管理）' },
    { num:qtyTotal, label:'数量在庫（本）' },
    { num:availInd, label:'販売可（個体）' },
    { num:reservedInd, label:'予約済（個体）' },
    { num:soldInd, label:'出荷済（個体）' },
    { num:indDead, label:'枯死（個体）' },
  ];
  document.getElementById('dashboard').innerHTML = items.map(it=>`
    <div class="dash-item"><div class="dash-num">${it.num}</div><div class="dash-label">${it.label}</div></div>
  `).join('');
}


// ============================================================
// 地図
// ============================================================
function initMap() {
  if (mapObj) { setTimeout(()=>mapObj.invalidateSize(),100); return; }
  mapObj = L.map('map').setView([35.003,135.855], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:'© OpenStreetMap contributors', maxZoom:19,
  }).addTo(mapObj);

  DB.fields.forEach(field=>{
    const secs = DB.sections.filter(s=>s.field_id===field.id);
    const secIds = secs.map(s=>s.id);
    const plantCount = DB.plants.filter(p=>secIds.includes(p.section_id)).length;
    const stockSum = DB.stocks.filter(s=>secIds.includes(s.section_id)).reduce((a,b)=>a+b.qty,0);
    const total = plantCount + stockSum;

    let color = '#40916c';
    if (total===0) color='#c62828'; else if (total<=10) color='#e9a719';

    const marker = L.circleMarker([field.lat,field.lng], {
      radius:14, fillColor:color, color:'#fff', weight:2, fillOpacity:0.9,
    }).addTo(mapObj);
    marker.bindPopup(`
      <b>${field.name}（${field.code}）</b><br>
      面積：${field.area} ㎡<br>
      区画数：${secs.length}<br>
      個体：${plantCount}本／数量在庫：${stockSum}本<br>
      <small>${field.desc||''}</small>
    `);
  });
}


// ============================================================
// 区画一覧
// ============================================================
function renderSections() {
  const html = DB.fields.map(field=>{
    const secs = DB.sections.filter(s=>s.field_id===field.id);
    const cards = secs.map(sec=>{
      const pCount = plantsInSection(sec.id).length;
      const sSum = stocksInSection(sec.id).reduce((a,b)=>a+b.qty,0);
      return `
        <div class="card card-tappable" onclick="openSectionDetail('${sec.id}')">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div><div class="code">${sec.code}</div><div class="detail">${sec.desc||''}</div></div>
            <div style="text-align:right;">
              <div class="big-qty">${pCount + sSum}</div>
              <div class="detail">個体${pCount}・数量${sSum}</div>
            </div>
          </div>
        </div>`;
    }).join('');
    return `<div class="group-head">🏡 ${field.name}</div>${cards||'<p class="empty-msg">区画なし</p>'}`;
  }).join('');
  document.getElementById('sections-list').innerHTML = html;
}


// ============================================================
// 区画詳細（個体・数量を両方表示）
// ============================================================
function openSectionDetail(secId) {
  const sec = getSection(secId);
  const plants = plantsInSection(secId);
  const stocks = stocksInSection(secId);

  let body = '';

  // 個体管理パート
  if (plants.length > 0) {
    // Collectionごとにまとめる
    const byCol = {};
    plants.forEach(p=>{ (byCol[p.collection_id]=byCol[p.collection_id]||[]).push(p); });
    body += Object.keys(byCol).map(colId=>{
      const col = getCollection(colId);
      const rows = byCol[colId].map(p=>`
        <div class="row">
          <div>
            <span class="code">${p.code}</span>
            <span class="detail">H${p.height}cm</span>
            <span class="badge s-${p.health}">${HEALTH_LABEL[p.health]}</span>
            <span class="badge sale-${p.sale}">${SALE_LABEL[p.sale]}</span>
          </div>
          <div><button class="btn btn-sm btn-gray" style="margin:0;" onclick="openPlantDetail('${p.id}')">詳細</button></div>
        </div>`).join('');
      return `<div class="group-head">${collectionLabel(col)}<span class="mode-badge mode-individual">個体管理</span></div>${rows}`;
    }).join('');
  }

  // 数量管理パート
  if (stocks.length > 0) {
    body += stocks.map(st=>{
      const col = getCollection(st.collection_id);
      return `
        <div class="group-head">${collectionLabel(col)}<span class="mode-badge mode-quantity">数量管理</span></div>
        <div class="row">
          <div><span class="big-qty">${st.qty}</span> 本</div>
          <div>
            <button class="btn btn-sm btn-blue" style="margin:0;" onclick="openStockOp('${st.id}','in')">入庫</button>
            <button class="btn btn-sm btn-amber" style="margin:0;" onclick="openStockOp('${st.id}','out')">出庫</button>
          </div>
        </div>`;
    }).join('');
  }

  if (!body) body = '<p class="empty-msg">この区画には植物がありません</p>';

  openModal(`
    <div class="modal-title">📍 区画 ${sec.code}</div>
    <div class="detail" style="margin-bottom:12px;">${sec.desc||''}</div>
    ${body}
    <button class="btn btn-gray" style="margin-top:14px;" onclick="closeModal()">閉じる</button>
  `);
}


// ============================================================
// 個体詳細
// ============================================================
function openPlantDetail(plId) {
  const p = DB.plants.find(x=>x.id===plId);
  const col = getCollection(p.collection_id);
  const sp = getSpecies(col.species_id);
  const sec = getSection(p.section_id);

  openModal(`
    <div class="modal-title">🪴 ${p.code}</div>
    <table class="detail-table">
      <tr><td>樹種</td><td>${sp.jp}（${sp.sci}）</td></tr>
      <tr><td>Collection</td><td>${col.code}</td></tr>
      <tr><td>由来</td><td>${col.source}・${col.origin}</td></tr>
      <tr><td>現在区画</td><td>${sec?sec.code:'—'}</td></tr>
      <tr><td>樹高 / 幹径</td><td>H${p.height}cm / ${p.dia}cm</td></tr>
      <tr><td>生育状態</td><td><span class="badge s-${p.health}">${HEALTH_LABEL[p.health]}</span></td></tr>
      <tr><td>販売状態</td><td><span class="badge sale-${p.sale}">${SALE_LABEL[p.sale]}</span></td></tr>
      <tr><td>備考</td><td>${p.notes||'—'}</td></tr>
    </table>
    <button class="btn btn-blue" style="margin-top:12px;" onclick="openPlantMove('${p.id}')">🚚 移動する</button>
    <button class="btn btn-amber" onclick="openPlantStatus('${p.id}')">🔄 状態を変更する</button>
    <button class="btn btn-gray" onclick="closeModal()">閉じる</button>
  `);
}

// 個体の移動
function openPlantMove(plId) {
  const p = DB.plants.find(x=>x.id===plId);
  const opts = DB.sections.map(s=>`<option value="${s.id}" ${s.id===p.section_id?'selected':''}>${s.code}</option>`).join('');
  openModal(`
    <div class="modal-title">🚚 ${p.code} を移動</div>
    <div class="form-group"><label class="form-label">移動先区画 <span class="req">必須</span></label>
      <select class="form-select" id="mv-to">${opts}</select></div>
    <div class="form-group"><label class="form-label">担当者</label>
      <input class="form-input" id="mv-op" placeholder="名前"></div>
    <button class="btn btn-blue" onclick="savePlantMove('${plId}')">移動を記録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function savePlantMove(plId) {
  const p = DB.plants.find(x=>x.id===plId);
  const to = document.getElementById('mv-to').value;
  if (to===p.section_id) { showToast('移動先が現在地と同じです'); return; }
  DB.movements.push({ id:'mv'+Date.now(), type:'plant', plant_id:plId, from:p.section_id, to:to, date:new Date().toISOString(), op:document.getElementById('mv-op').value||'未記入' });
  p.section_id = to;
  saveDB(); closeModal(); showToast('移動しました'); renderDashboard();
}

// 個体の状態変更（生育＋販売）
function openPlantStatus(plId) {
  const p = DB.plants.find(x=>x.id===plId);
  const hOpts = HEALTH_STATUSES.map(s=>`<option value="${s}" ${s===p.health?'selected':''}>${HEALTH_LABEL[s]}</option>`).join('');
  const sOpts = SALE_STATUSES.map(s=>`<option value="${s}" ${s===p.sale?'selected':''}>${SALE_LABEL[s]}</option>`).join('');
  openModal(`
    <div class="modal-title">🔄 ${p.code} の状態変更</div>
    <div class="form-group"><label class="form-label">生育状態</label><select class="form-select" id="st-health">${hOpts}</select></div>
    <div class="form-group"><label class="form-label">販売状態</label><select class="form-select" id="st-sale">${sOpts}</select></div>
    <div class="detail">※生育状態（生きているか）と販売状態（売れるか）は別管理です</div>
    <button class="btn btn-amber" style="margin-top:10px;" onclick="savePlantStatus('${plId}')">保存</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function savePlantStatus(plId) {
  const p = DB.plants.find(x=>x.id===plId);
  p.health = document.getElementById('st-health').value;
  p.sale = document.getElementById('st-sale').value;
  saveDB(); closeModal(); showToast('状態を変更しました'); renderDashboard();
}


// ============================================================
// 数量在庫の入出庫
// ============================================================
function openStockOp(stId, type) {
  const st = DB.stocks.find(s=>s.id===stId);
  const col = getCollection(st.collection_id);
  const label = type==='in' ? '入庫' : '出庫';
  openModal(`
    <div class="modal-title">${type==='in'?'📥':'📤'} ${collectionLabel(col)} ${label}</div>
    <div class="detail" style="margin-bottom:10px;">現在の在庫：<b>${st.qty}本</b></div>
    <div class="form-group"><label class="form-label">${label}する本数 <span class="req">必須</span></label>
      <input class="form-input" id="op-qty" type="number" min="1" value="1"></div>
    <div class="form-group"><label class="form-label">担当者</label>
      <input class="form-input" id="op-op" placeholder="名前"></div>
    <button class="btn ${type==='in'?'btn-blue':'btn-amber'}" onclick="saveStockOp('${stId}','${type}')">${label}を記録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function saveStockOp(stId, type) {
  const st = DB.stocks.find(s=>s.id===stId);
  const qty = Number(document.getElementById('op-qty').value)||0;
  if (qty<1) { showToast('本数を入力してください'); return; }
  if (type==='out' && qty>st.qty) { showToast('在庫が足りません'); return; }
  st.qty += (type==='in' ? qty : -qty);
  DB.movements.push({ id:'mv'+Date.now(), type:'stock', stock_id:stId, op_type:type, qty:qty, date:new Date().toISOString(), op:document.getElementById('op-op').value||'未記入' });
  saveDB(); closeModal(); showToast((type==='in'?'入庫':'出庫')+'しました'); renderDashboard();
}


// ============================================================
// 登録：圃場
// ============================================================
function openFieldForm() {
  openModal(`
    <div class="modal-title">🏡 圃場を登録</div>
    <div class="form-group"><label class="form-label">圃場コード <span class="req">必須</span></label>
      <input class="form-input" id="f-code" placeholder="例：F-03"></div>
    <div class="form-group"><label class="form-label">圃場名 <span class="req">必須</span></label>
      <input class="form-input" id="f-name" placeholder="例：東圃場"></div>
    <div class="form-group"><label class="form-label">面積（㎡）</label>
      <input class="form-input" id="f-area" type="number" placeholder="例：1000"></div>
    <div class="form-group"><label class="form-label">緯度</label>
      <input class="form-input" id="f-lat" type="number" step="0.0001" value="35.0030"></div>
    <div class="form-group"><label class="form-label">経度</label>
      <input class="form-input" id="f-lng" type="number" step="0.0001" value="135.8550"></div>
    <button class="btn btn-primary" onclick="saveField()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function saveField() {
  const code = document.getElementById('f-code').value.trim().toUpperCase();
  const name = document.getElementById('f-name').value.trim();
  if (!code || !name) { showToast('コードと名前は必須です'); return; }
  DB.counters.field++;
  DB.fields.push({ id:'fld'+Date.now(), code, name,
    area:Number(document.getElementById('f-area').value)||0,
    lat:Number(document.getElementById('f-lat').value)||35.003,
    lng:Number(document.getElementById('f-lng').value)||135.855, desc:'' });
  saveDB(); closeModal(); showToast('圃場を登録しました'); renderDashboard();
}


// ============================================================
// 登録：区画
// ============================================================
function openSectionForm() {
  const opts = DB.fields.map(f=>`<option value="${f.id}">${f.name}</option>`).join('');
  openModal(`
    <div class="modal-title">📍 区画を登録</div>
    <div class="form-group"><label class="form-label">所属圃場 <span class="req">必須</span></label>
      <select class="form-select" id="s-field">${opts}</select></div>
    <div class="form-group"><label class="form-label">区画番号 <span class="req">必須</span></label>
      <input class="form-input" id="s-code" placeholder="例：F-01-03">
      <div class="detail">形式：F/W/H-エリア-区画</div></div>
    <div class="form-group"><label class="form-label">説明</label>
      <input class="form-input" id="s-desc" placeholder="例：北側3列目"></div>
    <button class="btn btn-primary" onclick="saveSection()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function saveSection() {
  const code = document.getElementById('s-code').value.trim().toUpperCase();
  if (!code) { showToast('区画番号は必須です'); return; }
  if (getSectionByCode(code)) { showToast('その区画番号は既に存在します'); return; }
  DB.counters.section++;
  DB.sections.push({ id:'sec'+Date.now(), field_id:document.getElementById('s-field').value, code, desc:document.getElementById('s-desc').value.trim() });
  saveDB(); closeModal(); showToast('区画を登録しました'); renderDashboard();
}


// ============================================================
// 登録：樹種
// ============================================================
function openSpeciesForm() {
  openModal(`
    <div class="modal-title">🌱 樹種を登録</div>
    <div class="form-group"><label class="form-label">和名 <span class="req">必須</span></label>
      <input class="form-input" id="sp-jp" placeholder="例：シラカシ"></div>
    <div class="form-group"><label class="form-label">学名</label>
      <input class="form-input" id="sp-sci" placeholder="例：Quercus myrsinifolia"></div>
    <div class="form-group"><label class="form-label">科名</label>
      <input class="form-input" id="sp-fam" placeholder="例：ブナ科"></div>
    <button class="btn btn-primary" onclick="saveSpecies()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
}
function saveSpecies() {
  const jp = document.getElementById('sp-jp').value.trim();
  if (!jp) { showToast('和名は必須です'); return; }
  DB.counters.species++;
  DB.species.push({ id:'sp'+Date.now(), jp, sci:document.getElementById('sp-sci').value.trim(), fam:document.getElementById('sp-fam').value.trim(), genus:'' });
  saveDB(); closeModal(); showToast('樹種を登録しました'); renderDashboard();
}


// ============================================================
// 登録：Collection（ここで管理モードを選ぶ＝今回の肝）
// ============================================================
let selectedMode = 'individual';
function openCollectionForm() {
  const spOpts = DB.species.map(s=>`<option value="${s.id}">${s.jp}</option>`).join('');
  const secOpts = DB.sections.map(s=>`<option value="${s.id}">${s.code}</option>`).join('');
  const nextCode = 'COL-' + new Date().getFullYear() + '-' + String(DB.counters.collection+1).padStart(3,'0');
  selectedMode = 'individual';

  openModal(`
    <div class="modal-title">📦 Collection（導入単位）を登録</div>
    <div class="detail" style="margin-bottom:10px;">同じ仕入先・導入日・由来をまとめた単位。次の番号：<b>${nextCode}</b></div>

    <div class="form-group">
      <label class="form-label">管理モード <span class="req">必須</span></label>
      <div class="mode-select">
        <div class="mode-option selected" id="mode-ind" onclick="selectMode('individual')">
          <div class="mo-title">🪴 個体管理</div>
          <div class="mo-desc">1本ずつ番号を発行<br>希少木・母樹向き</div>
        </div>
        <div class="mode-option" id="mode-qty" onclick="selectMode('quantity')">
          <div class="mo-title">📊 数量管理</div>
          <div class="mo-desc">在庫本数だけ管理<br>量産苗・外構向き</div>
        </div>
      </div>
    </div>

    <div class="form-group"><label class="form-label">樹種 <span class="req">必須</span></label>
      <select class="form-select" id="col-species">${spOpts}</select></div>
    <div class="form-group"><label class="form-label">仕入先 <span class="req">必須</span></label>
      <input class="form-input" id="col-source" placeholder="例：□□ナーセリー"></div>
    <div class="form-group"><label class="form-label">導入日</label>
      <input class="form-input" id="col-date" type="date"></div>
    <div class="form-group"><label class="form-label">由来・規格メモ</label>
      <input class="form-input" id="col-origin" placeholder="例：実生・H2.0規格品"></div>

    <div class="group-head" style="margin-top:8px;">初期在庫を登録</div>
    <div class="form-group"><label class="form-label">配置する区画</label>
      <select class="form-select" id="col-section">${secOpts}</select></div>
    <div class="form-group" id="init-qty-group">
      <label class="form-label">初期本数（数量管理）/ 個体数（個体管理）</label>
      <input class="form-input" id="col-initqty" type="number" min="0" value="1">
      <div class="detail">個体管理なら連番で個体を作成、数量管理なら在庫数として登録</div>
    </div>

    <button class="btn btn-amber" onclick="saveCollection()">登録</button>
    <button class="btn btn-gray" onclick="closeModal()">キャンセル</button>
  `);
  document.getElementById('col-date').valueAsDate = new Date();
}
function selectMode(mode) {
  selectedMode = mode;
  document.getElementById('mode-ind').classList.toggle('selected', mode==='individual');
  document.getElementById('mode-qty').classList.toggle('selected', mode==='quantity');
}
function saveCollection() {
  const source = document.getElementById('col-source').value.trim();
  if (!source) { showToast('仕入先は必須です'); return; }
  DB.counters.collection++;
  const code = 'COL-' + new Date().getFullYear() + '-' + String(DB.counters.collection).padStart(3,'0');
  const colId = 'col'+Date.now();
  const speciesId = document.getElementById('col-species').value;
  const sectionId = document.getElementById('col-section').value;
  const initQty = Number(document.getElementById('col-initqty').value)||0;

  DB.collections.push({
    id:colId, code, species_id:speciesId, mode:selectedMode,
    source, date:document.getElementById('col-date').value,
    origin:document.getElementById('col-origin').value.trim(), notes:'',
  });

  // モードに応じて初期在庫を作成
  if (selectedMode==='individual') {
    for (let i=0;i<initQty;i++) {
      DB.counters.plant++;
      DB.plants.push({
        id:'pl'+Date.now()+'_'+i, code:'P-'+String(DB.counters.plant).padStart(6,'0'),
        collection_id:colId, section_id:sectionId, height:0, dia:0,
        health:'active', sale:'available', notes:'',
      });
    }
  } else {
    DB.stocks.push({ id:'st'+Date.now(), collection_id:colId, section_id:sectionId, qty:initQty });
  }

  saveDB(); closeModal();
  showToast(code + ' を登録しました（' + (selectedMode==='individual'?'個体':'数量') + '）');
  renderDashboard();
}


// ============================================================
// 検索（個体・数量の両方を対象）
// ============================================================
function doSearch() {
  const q = document.getElementById('search-input').value.trim().toLowerCase();
  const box = document.getElementById('search-results');
  if (!q) { box.innerHTML = '<p class="empty-msg">キーワードを入力してください</p>'; return; }

  let html = '';

  // 個体ヒット
  const pHits = DB.plants.filter(p=>{
    const col = getCollection(p.collection_id); const sp = getSpecies(col.species_id); const sec = getSection(p.section_id);
    return [p.code, col.code, col.source, sp.jp, sp.sci, sec?sec.code:''].join(' ').toLowerCase().includes(q);
  });
  pHits.forEach(p=>{
    const col=getCollection(p.collection_id); const sp=getSpecies(col.species_id); const sec=getSection(p.section_id);
    html += `<div class="card card-tappable" onclick="openPlantDetail('${p.id}')">
      <div style="display:flex;justify-content:space-between;">
        <div><span class="code">${p.code}</span> <span class="mode-badge mode-individual">個体</span>
          <div class="detail">${sp.jp}・${col.code}</div></div>
        <div class="detail" style="text-align:right;">📍${sec?sec.code:'—'}<br>
          <span class="badge sale-${p.sale}">${SALE_LABEL[p.sale]}</span></div>
      </div></div>`;
  });

  // 数量ヒット
  const sHits = DB.stocks.filter(st=>{
    const col=getCollection(st.collection_id); const sp=getSpecies(col.species_id); const sec=getSection(st.section_id);
    return [col.code, col.source, sp.jp, sp.sci, sec?sec.code:''].join(' ').toLowerCase().includes(q);
  });
  sHits.forEach(st=>{
    const col=getCollection(st.collection_id); const sp=getSpecies(col.species_id); const sec=getSection(st.section_id);
    html += `<div class="card card-tappable" onclick="openSectionDetail('${st.section_id}')">
      <div style="display:flex;justify-content:space-between;">
        <div><span class="code">${sp.jp}</span> <span class="mode-badge mode-quantity">数量</span>
          <div class="detail">${col.code}</div></div>
        <div style="text-align:right;"><span class="big-qty">${st.qty}</span>本<br><span class="detail">📍${sec?sec.code:'—'}</span></div>
      </div></div>`;
  });

  box.innerHTML = html || '<p class="empty-msg">該当なし</p>';
}


// ============================================================
// QRスキャナ
// ============================================================
function openQrScanner() {
  document.getElementById('qr-modal').classList.add('active');
  if (typeof Html5Qrcode==='undefined') { showToast('QRライブラリ読込失敗'); return; }
  qrScanner = new Html5Qrcode('qr-reader');
  qrScanner.start({ facingMode:'environment' }, { fps:10, qrbox:{width:220,height:220} },
    (text)=>onQrSuccess(text), ()=>{}
  ).catch(()=>showToast('カメラを起動できません。手入力してください'));
}
function onQrSuccess(text) {
  closeQrScanner();
  const sec = getSectionByCode(text);
  if (sec) openSectionDetail(sec.id); else showToast('区画「'+text+'」が見つかりません');
}
function manualSectionEntry() {
  const code = document.getElementById('manual-section').value.trim();
  if (!code) { showToast('区画番号を入力してください'); return; }
  const sec = getSectionByCode(code); closeQrScanner();
  if (sec) openSectionDetail(sec.id); else showToast('区画「'+code+'」が見つかりません');
}
function closeQrScanner() {
  document.getElementById('qr-modal').classList.remove('active');
  if (qrScanner) { qrScanner.stop().then(()=>{qrScanner.clear();qrScanner=null;}).catch(()=>qrScanner=null); }
}


// ============================================================
// モーダル・トースト
// ============================================================
function openModal(html) { document.getElementById('modal-body').innerHTML = html; document.getElementById('modal').classList.add('active'); }
function closeModal() { document.getElementById('modal').classList.remove('active'); }
document.getElementById('modal').addEventListener('click', function(e){ if(e.target===this) closeModal(); });
function showToast(msg) { const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2000); }


// ===== 起動 =====
loadDB();
renderDashboard();
