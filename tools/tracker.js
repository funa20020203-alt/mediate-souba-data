// Mediate Cars - カーセンサー ポルシェ相場トラッカー v7.0（v7.0: 掲載車一覧に販売店名・地域を載せる（販売店ごとの分析用）／v6.9: 世代の境目の年式の車は、カーセンサーの世代も発売年月で確かめ、違えば直す（車種全体の期間でも判断）／v6.8: 世代なしの車を初めて加える日は「新規掲載」に数えない・掲載終了車も境目の年式は発売年月を読み直す／v6.7: カーセンサーで世代が付いていない車も、発売年月・掲載文の型式・年式から世代を判断して数える。世代の境目の年式は発売年月か型式で判断し、わからなければ数えない／911の前期・後期も境目の年式は発売年月か掲載文で判断／価格応談の車も掲載車一覧・グレードの台数に含める／年式・走行距離の効き方をグレード・系統ごとに補正／オプション価格を911は系統ごと（カレラ系・カブリオレ/タルガ系・GT系・ターボ系）、ほかはグレードごとに補正／オプション等は値下げ要因にしない・年式の範囲を記録／相場モデルは過去60日の掲載車＋掲載終了車から毎日作成／グレード・色・オプション・相場モデル・911の前期/後期・否定表現と標準装備の除外・グレードをMT/PDK/ティプトロニックで分類）
// 内蔵ブラウザで carsensor.net のページ上で実行する。状態は localStorage に保持。
window.__mcResult = null;
window.__mcRun = (async () => {
const KEY = 'mcTracker_v1';
const CFG = window.__mcCfg || {};
const today = CFG.date || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // JST
const GENS = [
  ['911','964','s001','f001','911'],['911','993','s001','f002','911'],['911','996','s001','f003','911'],
  ['911','997','s001','f004','911'],['911','991','s001','f005','911'],['911','992','s001','f006','911'],
  ['911','993','s002','f001','911カブリオレ'],['911','996','s002','f002','911カブリオレ'],['911','997','s002','f003','911カブリオレ'],
  ['911','991','s002','f004','911カブリオレ'],['911','992','s002','f005','911カブリオレ'],['911','992','s027','f001','911ダカール'],
  ['ケイマン','987','s006','f001','ケイマン'],['ケイマン','981','s006','f002','ケイマン'],['ケイマン','982(718)','s020','f001','718ケイマン'],
  ['ボクスター','986','s007','f001','ボクスター'],['ボクスター','987','s007','f002','ボクスター'],['ボクスター','981','s007','f003','ボクスター'],
  ['ボクスター','982(718)','s019','f001','718ボクスター'],['ボクスター','982(718)','s022','f001','718スパイダー'],
  ['マカン','95B','s017','f001','マカン'],['マカン','XAB(EV)','s017','f002','マカン'],
  ['カイエン','9PA(955/957)','s008','f001','カイエン'],['カイエン','92A(958)','s008','f002','カイエン'],['カイエン','9Y0(E3)','s008','f003','カイエン'],
  ['カイエン','最新型(2025.11〜)','s008','f004','カイエン'],['カイエン','9Y0(E3)','s023','f001','カイエンクーペ'],['カイエン','最新型(2025.11〜)','s023','f002','カイエンクーペ'],
  ['パナメーラ','970','s015','f001','パナメーラ'],['パナメーラ','971','s015','f002','パナメーラ'],['パナメーラ','976','s015','f003','パナメーラ'],
  ['パナメーラ','971','s021','f001','パナメーラST'],
];
// v6.7: 車種ページ（世代を絞らない一覧）。世代が付いていない車を拾うため
const SERIES = [...new Map(GENS.map(g => [g[2], [g[0], g[2], g[4]]])).values()];
const serOf = (o) => (GENS.find(g => g[0] === o.m && g[4] === o.sr) || [])[2];
const RANGES = {}; // 車種ページ → [{g, f, from:'YYYY-MM', to:'YYYY-MM', fy, ty}]（カーセンサーの世代の期間）
// 車種（911・ケイマン…）ごとにまとめた世代の期間（911カブリオレのページに無い964も911のページの期間で判断する）
const RM = {}; const rangesOf = (m) => RM[m] || (RM[m] = (() => { const by = {};
  SERIES.filter(sv => sv[0] === m).forEach(sv => (RANGES[sv[1]] || []).forEach(r => { const b = by[r.g]; by[r.g] = b ? { ...b, from: r.from < b.from ? r.from : b.from, to: r.to > b.to ? r.to : b.to, fy: Math.min(b.fy, r.fy), ty: Math.max(b.ty, r.ty) } : { ...r }; }));
  const a = Object.values(by).sort((x, y) => (x.from < y.from ? -1 : 1)); return a.length ? a : null; })());
const relOf = (s) => { const m = String(s || '').match(/(\d{2})\([^)]*\)\/(\d{2})/); if (!m) return null; const yy = +m[1]; return (yy >= 50 ? 1900 + yy : 2000 + yy) + '-' + m[2]; };
// 年式から考えられる世代（登録が発売の翌年にずれることがあるので、終了年の翌年まで含める）
const yearCands = (R, y) => (R || []).filter(r => y && r.fy <= y && y <= r.ty + 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const num = s => { const v = parseFloat(String(s || '').replace(/[^\d.]/g, '')); return isNaN(v) ? null : v; };
const txt = (el, sel) => (el.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
async function getDoc(url) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url); if (r.status === 404) return null; if (r.ok) return new DOMParser().parseFromString(await r.text(), 'text/html'); } catch (e) {}
    await sleep(1500 * (i + 1));
  }
  throw new Error('fetch failed ' + url);
}
function parse(c, g) {
  const id = (c.id || '').replace('_cas', '');
  const spec = {}; c.querySelectorAll('.specList__detailBox').forEach(b => spec[txt(b, 'dt')] = txt(b, 'dd'));
  const title = txt(c, '.cassetteMain__title');
  return { id, m: g[0], g: g[1], sr: g[4], gr: title.replace(/^\S+\s*/, '').slice(0, 60),
    y: num(spec['年式']?.slice(0, 4)), km: spec['走行距離'] ? Math.round((num(spec['走行距離']) || 0) * (spec['走行距離'].includes('万') ? 10000 : 1)) : null,
    p: num(txt(c, '.basePrice__content')), tp: num(txt(c, '.totalPrice__content')),
    mi: (spec['ミッション'] || '').slice(0, 20), rp: spec['修復歴'] || '', pr: txt(c, '.cassetteSub__area').split(' ')[0],
    sh: txt(c, '.cassetteSub__shop a, .cassetteSub__shop p').slice(0, 40) || txt(c, '.cassetteSub__shop').slice(0, 40),
    cl: (c.querySelectorAll('.carBodyInfoList__item')[1]?.textContent || '').trim() };
}
// ===== v2 追加部分: 詳細ページ（グレード・色・オプション）、グレード別集計、週次の相場モデル =====
const NK = s => String(s || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
// オプション辞書（911は991以降、ケイマン/ボクスターは981以降で使用）。キーの順番＝ビット位置なので末尾にだけ追加すること。
const OPTS = [
  ['スポーツクロノ', /スポ(ーツ)?\s?クロ|sport\s?chrono/i],
  ['スポーツエグゾースト', /スポ(ーツ)?\s?(エグ|エキ)|スポエキ|スポエグ|sport\s?exhaust|\bPSE\b/i],
  ['PASM', /PASM/i],
  ['PDCC', /PDCC/i],
  ['PTV', /PTV|トルクベクタリング/i],
  ['PCCB', /PCCB|セラミック\s?コンポジット|カーボン\s?セラミック|セラミックブレーキ/i],
  ['フロントリフト', /フロント(アクスル)?\s?リフト|ノーズ\s?リフト|リフティング|フロントリフ/i],
  ['リアアクスルステア', /リア\s?(アクスル)?\s?ステア|後輪操舵/i],
  ['LEDマトリクス/PDLS+', /PDLS\s?(プラス|\+)|マトリ(ッ)?クス|HDマトリ/i],
  ['PDLS', /PDLS(?!\s?(プラス|\+))/i],
  ['スポーツシートプラス', /スポーツシート\s?プラス|スポーツシート\+/i],
  ['アダプティブスポーツシート(18way)', /18\s?way|アダプティブ\s?スポーツシート/i],
  ['フルバケットシート', /バケット/i],
  ['シートベンチレーション', /ベンチレーション|シートエアコン|シートクーラー/i],
  ['BOSE', /BOSE|ボーズ/i],
  ['ブルメスター', /ブルメスター|burmester/i],
  ['サンルーフ/ガラスルーフ', /サンルーフ|ガラス\s?(スライディング)?\s?ルーフ|パノラマ\s?ルーフ|SR付/i],
  ['スポーツデザインパッケージ', /スポーツ\s?デザイン|sport\s?design|エアロキット/i],
  ['カーボンインテリア', /カーボン\s?(インテリア|トリム|パッケージ|インテリアパッケージ)/i],
  ['レザーインテリア拡張', /(フル|拡張|エクステンデッド)\s?レザー|レザー\s?インテリア|レザーパッケージ/i],
  ['ACC', /\bACC\b|アダプティブ\s?クルーズ/i],
  ['ヴァイザッハパッケージ', /ヴァイザッハ|ヴァイサッハ|weissach/i],
  ['クラブスポーツ', /クラブ\s?スポーツ|clubsport/i],
  ['ペイントトゥサンプル', /\bPTS\b|ペイント\s?トゥ\s?サンプル|ペイントトゥサンプル/i],
  ['21インチ以上ホイール', /2[12]\s?(インチ|inch|in\b)/i],
  ['スポーツサスペンション', /スポーツ\s?(シャシー|サスペンション)|PASMスポーツ|ローダウン/i],
];
const optNames = (o) => OPT_TARGET(o.m, o.g) && o.det === 1 ? OPTS.filter((_, i) => effOp(o) & (1 << i)).map(x => x[0]).join('、') : '';
const PHASE = { '997': 2009, '991': 2016, '992': 2025 }; // 911の前期・後期の境目（この年式以降を後期とする）
const baseGen = (g) => String(g).replace(/(前期|後期)$/, '');
const PHASE_REL = { '997': '2008-07', '991': '2015-09', '992': '2024-06' }; // v6.7: 後期型の発売年月（カタログの発売年月がこれ以降なら後期）
// v6.7: 前期・後期。発売年月があればそれで判断。境目の年式（後期の初年とその前年）で発売年月が無ければ掲載文の「前期/後期・991.2」などで判断し、わからなければどちらにも入れない
const subGen = (m, g, y, o) => { if (m !== '911' || !PHASE[g] || !y) return null;
  if (o && o.rel) return g + (o.rel >= PHASE_REL[g] ? '後期' : '前期');
  if (o && (y === PHASE[g] - 1 || y === PHASE[g])) return o.phk ? g + o.phk : null;
  return g + (y >= PHASE[g] ? '後期' : '前期'); };
const OPT_TARGET = (m, g) => { g = baseGen(g); return (m === '911' && (g === '991' || g === '992')) || ((m === 'ケイマン' || m === 'ボクスター') && (g === '981' || g === '982(718)')); };
// 否定の記載（「無し」「付いていません」など）が直後に続く場合は「あり」と数えない
const NEG = /^[^\s、。,，;；\/／|｜]{0,10}?[\s:：・\-（(]*(は|が|も)?[\s:：]*(無し|なし|ナシ|無(?![料段償線])|レス|未装着|非装着|非装備|未装備|非搭載|付いていません|ついていません|付いておりません|ついておりません|付きません|つきません|ございません|ありません|ではありません|装備されていません|装着されていません|搭載されていません|×|✕|✖)/;
const hasOpt = (re, text) => { const g = new RegExp(re.source, re.flags.replace('g', '') + 'g'); let m; while ((m = g.exec(text))) { const e = m.index + m[0].length; if (!NEG.test(text.slice(e, e + 16))) return true; if (!m[0].length) g.lastIndex++; } return false; };
// グレード別の標準装備（オプションとして数えない）。出典：ポルシェジャパン・Porscheニュースルームのプレスリリース、国内外カタログ等（2026-11-25調査）。日本仕様が見つからないものは欧州仕様。
const SC = 'スポーツクロノ', SE = 'スポーツエグゾースト', SS = 'スポーツサスペンション', SP = 'スポーツシートプラス', A18 = 'アダプティブスポーツシート(18way)', FB = 'フルバケットシート',
  RAS = 'リアアクスルステア', LED = 'LEDマトリクス/PDLS+', W21 = '21インチ以上ホイール', LTH = 'レザーインテリア拡張', CBI = 'カーボンインテリア', SDP = 'スポーツデザインパッケージ', FL = 'フロントリフト';
const G992_GTS = ['PASM', SS, SE, SC, LED, SP, SDP, W21], G992_TS = ['PASM', 'PCCB', 'PDCC', RAS, SC, LED, A18, 'BOSE', LTH, W21];
const G992b_GTS = [LED, RAS, 'PASM', SS, SC, SE, W21], G992b_S = [LED, 'PASM', SE, 'PTV', W21];
const G981_GTS = [SC, SE, 'PASM', 'PDLS', SP], G981_GT = [SE, 'PTV', SS, SP];
const G982_GTS4 = [SC, SE, 'PASM', SS, 'PTV', SP];
const STD = {
  '911|991前期': { 'カレラS': ['PASM', 'PTV'], 'カレラ4S': ['PASM'], 'タルガ4S': ['PASM'],
    'カレラGTS': [SC, SE, 'PASM', SS, 'PDLS'], 'カレラ4GTS': [SC, SE, 'PASM', SS, 'PDLS'], 'タルガ4GTS': [SC, SE, 'PASM', 'PDLS'],
    'ターボ': ['PASM', 'PTV', RAS, 'BOSE'], 'ターボS': [SC, 'PASM', 'PDCC', 'PTV', 'PCCB', RAS, A18, 'BOSE'],
    'GT3': ['PASM', 'PTV', RAS], 'GT3RS': ['PASM', 'PTV', RAS, FB], '50thアニバーサリーエディション': ['PASM', 'PTV', SE, 'PDLS'],
    'カレラブラックエディション': [LED], 'カレラ4ブラックエディション': [LED] },
  '911|991後期': { 'カレラ': ['PASM'], 'カレラS': ['PASM'], 'カレラ4': ['PASM'], 'カレラ4S': ['PASM'], 'タルガ4': ['PASM'], 'タルガ4S': ['PASM'],
    'カレラT': ['PASM', SS, 'PTV', SC, SE, SP], 'カレラGTS': ['PASM', SE, SS, SC], 'カレラ4GTS': ['PASM', SE, SS, SC], 'タルガ4GTS': ['PASM', SE, SC],
    'ターボ': ['PASM', 'PTV', RAS, 'PDLS', 'BOSE', LTH, SC], 'ターボS': ['PASM', 'PDCC', 'PTV', 'PCCB', RAS, LED, A18, 'BOSE', CBI, LTH, SC],
    'GT3': ['PASM', RAS, SP], 'GT3RS': ['PASM', RAS], 'GT2RS': ['PASM', RAS, 'PCCB', CBI], 'スピードスター': ['PCCB', RAS] },
  '911|992前期': { 'カレラ': ['PASM'], 'カレラ4': ['PASM'], 'タルガ4': ['PASM'], 'カレラS': ['PASM', W21], 'カレラ4S': ['PASM', W21], 'タルガ4S': ['PASM', 'PTV', W21],
    'カレラT': ['PASM', SS, SC, SE, 'PTV', SP, W21], 'カレラGTS': G992_GTS, 'カレラ4GTS': G992_GTS, 'タルガ4GTS': G992_GTS.filter(x => x !== SS),
    'エディション50イヤーズポルシェデザイン': [...G992_GTS.filter(x => x !== SS), A18],
    'ターボ': ['PASM', RAS, SC, LED, W21], 'ターボS': G992_TS, 'ターボ50イヤーズ': [...G992_TS, SE, SS, FL, 'PTV'],
    'GT3': ['PASM', RAS, SE, LED, SP, W21], 'GT3ツーリング': ['PASM', RAS, SE, LED, SP, W21], 'GT3ツーリングパッケージ': ['PASM', RAS, SE, LED, SP, W21],
    'GT3RS': ['PASM', RAS, FB, W21], 'ダカール': [RAS, 'PDCC', FL, FB, SC, LED, 'BOSE'], 'S/T': ['PCCB', FB, SE, W21], 'スポーツクラシック': ['PASM', SS, SE, 'PCCB', SC, RAS] },
  '911|992後期': { 'カレラ': [LED, 'PASM'], 'カレラ4': [LED, 'PASM'], 'タルガ4': [LED, 'PASM'], 'カレラT': [LED, SC, RAS, 'PASM', SS, SE, W21],
    'カレラS': G992b_S, 'カレラ4S': G992b_S, 'タルガ4S': [...G992b_S, RAS], 'カレラGTS': G992b_GTS, 'カレラ4GTS': G992b_GTS, 'タルガ4GTS': G992b_GTS.filter(x => x !== SS),
    'ターボS': ['PCCB', 'PDCC', 'PTV', RAS, SC, 'PASM', LED, SE, A18, 'BOSE', W21],
    'GT3': [LED, SE, SP, W21, 'PASM', RAS], 'GT3ツーリング': [LED, SE, SP, W21, 'PASM', RAS], 'GT3ツーリングパッケージ': [LED, SE, SP, W21, 'PASM', RAS] },
  'ケイマン|981': { 'GTS': G981_GTS, 'GT4': G981_GT, 'ブラックエディション': ['PDLS'], 'Sブラックエディション': ['PDLS'] },
  'ボクスター|981': { 'GTS': G981_GTS, 'スパイダー': G981_GT, 'ブラックエディション': ['PDLS'], 'Sブラックエディション': ['PDLS'] },
  'ケイマン|982(718)': { 'T': [SC, SS, 'PASM', SE], 'GTS': [SC, 'PASM', 'PTV', SE, SP], 'GTS4.0': G982_GTS4, 'GT4': ['PASM', SS, 'PTV', SE, SP], 'GT4RS': [FB, 'PASM', SS] },
  'ボクスター|982(718)': { 'T': [SC, SS, 'PASM', SE], 'GTS': [SC, 'PASM', 'PTV', SE, SP], 'GTS4.0': G982_GTS4, 'スパイダー': ['PASM', SS, 'PTV', SC, SP, SE],
    'スパイダー4.0': ['PASM', SS, 'PTV', SC, SP, SE], 'スパイダーベース': ['PASM', SS, 'PTV', SC, SP, SE], 'スパイダーRS': [FB, 'PASM', SS, 'PTV'], '25イヤーズ': [...G982_GTS4, LTH] },
};
// v5: 変速機の分類。ミッション欄でMTかATかを決め、ATはグレード名・掲載文の「PDK」「ティプトロニック」で、無ければ段数と車種で判定する。
const tmOf = (mi, o, extra) => { mi = NK(mi).replace(/MTモード付/, ''); const t = NK((extra || '') + ' ' + (o.gr || ''));
  const pdk = /PDK/i.test(t), tip = /ティプトロ|tiptronic/i.test(t);
  if (/MT/.test(mi)) return 'MT';
  if (!/AT|A$/.test(mi)) return pdk ? 'PDK' : tip ? 'ティプトロニック' : /\dMT|\bMT\b|マニュアル/i.test(t) ? 'MT' : '';
  if (pdk) return 'PDK'; if (tip) return 'ティプトロニック';
  if (o.m === 'マカン' && o.g === 'XAB(EV)' && /その他/.test(mi)) return 'EV';
  const n = +((mi.match(/(\d)A/) || [])[1] || 0);
  if (n && n <= 6) return 'ティプトロニック'; if (n === 7) return 'PDK';
  return o.m === 'カイエン' || (o.m === 'パナメーラ' && baseGen(o.g) === '970') ? 'ティプトロニック' : 'PDK'; };
// 集計・表示用のグレード名（例: GTS (MT)、GTS (PDK)）。ケイマン/ボクスターのベースグレードは、カーセンサーでATが「PDK」「ティプトロニック」、MTが排気量（2.7など）の名前で載るので「ベース」にまとめる
// 911のオプション価格を計算するくくり（GT系→ターボ系→カブリオレ/タルガ系→それ以外はカレラ系の順に判定）
const grp911 = (gd) => { const s = String(gd || ''); if (/GT[23]|S\/T|^R\b|スポーツカーナ/.test(s)) return 'GT系'; if (/ターボ|Turbo/i.test(s)) return 'ターボ系';
  if (/カブリオレ|タルガ|スピードスター|50イヤーズ ポルシェデザイン/.test(s)) return 'カブリオレ/タルガ系'; return 'カレラ系'; };
const grpOf = (o) => (o.m === '911' ? grp911(o.gd) : gdT(o));
const gdT = (o) => { if (!o.gd) return ''; const g = (o.m === 'ケイマン' || o.m === 'ボクスター') && /^\d\.\d$/.test(o.gd) ? 'ベース' : o.gd; return o.tm ? g + ' (' + o.tm + ')' : g; };
const gKey = (m, gd) => { let s = NK(gd).replace(/カブリオレ/g, '').replace(/\s+/g, ''); if (m === '911' && s === 'ベース') s = 'カレラ'; if (m === '911' && s === 'S') s = 'カレラS'; return s; };
const stdList = (m, g, y, gd) => { if (!gd) return []; g = baseGen(g); const k = gKey(m, gd); const sg = subGen(m, g, y) || g; let t = STD[m + '|' + sg]; let r = t && t[k];
  if (!r && PHASE[g] && m === '911') { t = STD[m + '|' + g + (sg.endsWith('前期') ? '後期' : '前期')]; r = t && t[k]; } return r || []; };
const stdMask = (o) => stdList(o.m, o.g, o.y, o.gd).reduce((a, nm) => { const i = OPTS.findIndex(x => x[0] === nm); return i >= 0 ? a | (1 << i) : a; }, 0);
const effOp = (o) => (o.op || 0) & ~stdMask(o); // 標準装備を除いたオプション
const colorGroup = (c) => {
  const s = NK(c);
  if (!s) return '不明';
  const R = [['白', /ホワイト|白|キャララ|パール/], ['黒', /ブラック|黒|ジェット/], ['グレー', /グレー|灰|チョーク|クレヨン|アゲート|クォーツ|ガンメタ/], ['銀', /シルバー|銀|GTシルバー/],
    ['赤', /レッド|赤|カーマイン|ガーズ|ルビー/], ['青', /ブルー|青|ジェンティアン|マイアミ|シャーク|サファイア|ネプチューン|マリン/], ['黄', /イエロー|黄|レーシングイエロー/],
    ['緑', /グリーン|緑|パイソン|オーク|ブリティッシュ|ミント|オリーブ/], ['橙', /オレンジ|橙|ラバ/], ['茶・ベージュ', /ブラウン|茶|ベージュ|マホガニー|ゴールド|金|カーキ/], ['紫・ピンク', /パープル|紫|ヴァイオラ|ピンク|フローズンベリー|ルビースター/]];
  for (const [k, re] of R) if (re.test(s)) return k;
  return 'その他';
};
const GRADE_FALLBACK = ['GT3 RS', 'GT2 RS', 'GT3 ツーリング', 'GT3', 'GT2', 'GT4 RS', 'GT4', 'スパイダー RS', 'スパイダー', 'ターボ S', 'ターボ', 'カレラ 4 GTS', 'カレラ GTS', 'カレラ 4S', 'カレラ S', 'カレラ 4', 'カレラ T', 'カレラ RS', 'カレラ 2', 'カレラ',
  'タルガ 4 GTS', 'タルガ 4S', 'タルガ 4', 'タルガ', 'スピードスター', 'スポーツクラシック', 'S/T', 'ダカール', 'GTS 4.0', 'GTS', 'S', 'T', 'ベース',
  'ターボ GT', 'E-ハイブリッド', 'E ハイブリッド', 'ディーゼル', '4S', '4', 'エレクトリック'];
function gradeFrom(o, ns, title) {
  let g = '';
  if (ns) {
    g = NK(ns.slice(ns.indexOf('(') + 1).replace(/\)\s*$/, '')).replace(/^ポルシェ\s*/, '');
    for (const p of [o.sr, o.m, '911カブリオレ', '911', '718ケイマン', '718ボクスター', '718スパイダー', 'カイエンクーペ', 'パナメーラスポーツツーリスモ']) if (p && g.startsWith(NK(p))) { g = g.slice(NK(p).length).trim(); break; }
  } else {
    const t = NK(title).replace(/\s+/g, '');
    const hit = GRADE_FALLBACK.find(x => t.includes(x.replace(/\s+/g, '')));
    g = hit || '';
  }
  g = g.replace(/\b(PDK|4WD|AT|MT)\b/gi, '').replace(/ティプトロニック\s?S?|tiptronic\s?S?/gi, '').replace(/\s+/g, ' ').trim();
  if (!g) g = 'ベース';
  if (/カブリオレ/.test(o.sr) && !/カブリオレ/.test(g)) g += ' カブリオレ';
  if (o.sr === '718スパイダー' && !/スパイダー/.test(g)) g = 'スパイダー ' + g;
  if (o.sr === 'カイエンクーペ' && !/クーペ/.test(g)) g += ' クーペ';
  if (o.sr === 'パナメーラST' && !/スポーツツーリスモ/.test(g)) g += ' スポーツツーリスモ';
  if (o.sr === '911ダカール') g = 'ダカール';
  return g;
}
async function enrich(id, o) {
  const d = await getDoc(`/usedcar/detail/${id}/index.html`);
  if (!d) { o.det = -1; return; }
  const T = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const kv = {}; d.querySelectorAll('th,dt').forEach(th => { const k = T(th); if (k && !(k in kv)) kv[k] = T(th.nextElementSibling); });
  const ns = [...d.querySelectorAll('.title3')].map(T).find(t => t.startsWith('新車時の基本スペック'));
  const title = T(d.querySelector('.simulator__inquiryInfoTitle')) || o.gr;
  // 写真ごとのコメント（img の alt）に装備やオプションを書く販売店が多いので、すべて読む
  const caps = [...new Set([...d.querySelectorAll('.js-comment')].map(T).concat([...d.querySelectorAll('img[alt]')].map(i => NK(i.alt)).filter(a => a.length > 3 && !/カーセンサー|リクルート/.test(a))))].join(' ');
  const eq = [...d.querySelectorAll('.equipmentList__item--active')].map(T).join(' ');
  const text = NK([title, o.gr, caps, T(d.querySelector('.shopComment')), eq].join(' '));
  o.gd = gradeFrom(o, ns, title);
  o.col = NK(kv['色'] || o.cl || '').slice(0, 30); o.cg = colorGroup(o.col || o.cl);
  o.lhd = /左/.test(kv['ハンドル'] || '') ? 1 : 0;
  o.one = /◯|○/.test(kv['ワンオーナー'] || '') ? 1 : 0;
  o.tm = tmOf(kv['ミッション'] || o.mi, o, [ns, title].join(' ')); o.tmv = 1; o.mt = o.tm === 'MT' ? 1 : 0;
  o.dl = /ポルシェセンター/.test(o.sh || '') ? 1 : 0;
  let bits = 0; OPTS.forEach(([, re], i) => { if (hasOpt(re, text)) bits |= (1 << i); });
  if (/サンルーフ・ガラスルーフ/.test(eq)) bits |= (1 << OPTS.findIndex(x => x[0] === 'サンルーフ/ガラスルーフ'));
  if (/シートエアコン/.test(eq)) bits |= (1 << OPTS.findIndex(x => x[0] === 'シートベンチレーション'));
  o.rel = relOf(kv['発売年月']); o.disp = num(kv['排気量']);
  if (o.m === '911' && PHASE[baseGen(o.g)]) { const g = baseGen(o.g); const late = new RegExp(`${g}[.\\-]2|${g}\\s?後期|後期型|後期モデル|mk\\s?(ii|2)(?![0-9i])`, 'i').test(text), early = new RegExp(`${g}[.\\-]1(?!\\d)|${g}\\s?前期|前期型|前期モデル|mk\\s?(i|1)(?![0-9i])`, 'i').test(text); o.phk = late && !early ? '後期' : early && !late ? '前期' : null; }
  // v6.7: カーセンサーの世代とカタログの発売年月が食い違うときは、発売年月（年式とも矛盾しないとき）の世代に直す
  // v6.9: まずその車種ページの世代の期間で（境目の月は新しい世代を優先）、無ければ車種全体の期間で（1つに決まるときだけ）判断する。年式と矛盾する世代には直さない
  { const inR = (A) => (A || []).filter(r => o.rel && r.from <= o.rel && o.rel <= r.to).sort((a, b) => (a.from < b.from ? 1 : -1)); const RA = rangesOf(o.m);
    const own = inR(RANGES[serOf(o)]), all = inR(RA); const hit = own[0] || (all.length === 1 ? all[0] : null);
    if (hit && hit.g !== baseGen(o.g) && yearCands(RA, o.y).some(r => r.g === hit.g)) { o.g0 = o.g0 || o.g; o.g = hit.g; genFix.push(id); } }
  o.op = bits | (o.ocrBits || 0); o.det = 1; o.dv = 3; // dv3: 否定表現を除いて読み直し（画像の文字認識の結果は残す）
  if (OPT_TARGET(o.m, o.g)) { // 写真の一覧（オプション一覧表の画像を読むため）
    const altBy = {}; d.querySelectorAll('img[alt]').forEach(i => { const src = i.getAttribute('data-original') || i.getAttribute('src') || ''; const m = src.match(/_(\d+_\d+)\.jpg/); if (m) altBy[m[1]] = (altBy[m[1]] || '') + i.alt; });
    const html = d.documentElement.innerHTML; const seen = {}; let dir = null, uid = null;
    for (const m of html.matchAll(/\/CSphoto\/ml\/(\d+\/\d+\/(U\w+?))\/SU\w+?_(\d+_\d+)\.jpg/g)) { dir = m[1]; uid = m[2]; seen[m[3]] = /オプション|装備|仕様|ステッカー|注文書|オーダー|OPTION/i.test(altBy[m[3]] || '') ? 1 : 0; }
    o.ph = dir ? { d: dir, f: Object.entries(seen) } : null;
  }
}
async function enrichAll(ids, limit) {
  const list = ids.slice(0, limit); let k = 0, done = 0;
  await Promise.all([0, 1].map(async () => { while (k < list.length) { const id = list[k++]; try { await enrich(id, st.cars[id]); done++; } catch (e) {} await sleep(350); } }));
  return done;
}
// リッジ回帰（正規方程式＋ガウス消去）
function ridge(X, y, lam) {
  const p = X[0].length, A = Array.from({ length: p }, () => new Float64Array(p + 1));
  for (let i = 0; i < X.length; i++) { const x = X[i]; for (let j = 0; j < p; j++) { if (!x[j]) continue; A[j][p] += x[j] * y[i]; for (let k = 0; k < p; k++) if (x[k]) A[j][k] += x[j] * x[k]; } }
  for (let j = 1; j < p; j++) A[j][j] += lam;
  for (let c = 0; c < p; c++) { let piv = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r; [A[c], A[piv]] = [A[piv], A[c]];
    const v = A[c][c] || 1e-9; for (let k = c; k <= p; k++) A[c][k] /= v; for (let r = 0; r < p; r++) if (r !== c && A[r][c]) { const f = A[r][c]; for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k]; } }
  return A.map(r => r[p]);
}
function fitGen(cars, refYear, useOpts) {
  const ok = cars.filter(o => (o.tp ?? o.p) > 0 && o.y && o.km != null && o.det === 1);
  if (ok.length < 25) return null;
  const cnt = (f) => { const m = {}; ok.forEach(o => { const v = f(o); m[v] = (m[v] || 0) + 1; }); return m; };
  const gc = cnt(o => gdT(o)), cc = cnt(o => o.cg);
  const top = (m) => Object.entries(m).sort((a, b) => b[1] - a[1])[0][0];
  const baseG = top(gc), baseC = top(cc);
  const grades = Object.keys(gc).filter(g => g !== baseG && gc[g] >= 2), colors = Object.keys(cc).filter(c => c !== baseC && cc[c] >= 5);
  const opts = useOpts ? OPTS.map((x, i) => [x[0], i]).filter(([, i]) => { const n = ok.filter(o => effOp(o) & (1 << i)).length; return n >= 5 && n <= ok.length - 5; }) : [];
  const flags = [['左ハンドル', o => o.lhd], ['ワンオーナー', o => o.one], ['正規ディーラー', o => o.dl], ['修復歴あり', o => o.rp === 'あり' ? 1 : 0]]
    .filter(([, f]) => { const n = ok.filter(o => f(o)).length; return n >= 5 && n <= ok.length - 5; });
  const names = ['切片', '経過年数', '走行距離(log)', ...grades.map(g => 'g:' + g), ...colors.map(c => 'c:' + c), ...opts.map(x => 'o:' + x[0]), ...flags.map(x => 'f:' + x[0])];
  const row = (o) => [1, refYear - o.y, Math.log(1 + o.km / 10000), ...grades.map(g => gdT(o) === g ? 1 : 0), ...colors.map(c => o.cg === c ? 1 : 0), ...opts.map(([, i]) => (effOp(o) & (1 << i)) ? 1 : 0), ...flags.map(([, f]) => f(o) ? 1 : 0)];
  const X = ok.map(row), y = ok.map(o => Math.log(o.tp ?? o.p));
  // v6.2: オプション・ワンオーナー・正規ディーラーは価格を下げない（係数≥0）、修復歴ありは上げない（係数≤0）。符号に反する項目は0に固定して推定し直す
  const sgn = names.map(nm => /^o:/.test(nm) || nm === 'f:ワンオーナー' || nm === 'f:正規ディーラー' ? 1 : nm === 'f:修復歴あり' ? -1 : 0);
  const fixed = new Set(); let b = null;
  for (let it = 0; it < 80; it++) {
    const act = names.map((_, j) => j).filter(j => !fixed.has(j));
    const ba = ridge(X.map(x => act.map(j => x[j])), y, 0.5);
    b = names.map(() => 0); act.forEach((j, i) => { b[j] = ba[i]; });
    const bad = act.filter(j => sgn[j] && b[j] * sgn[j] < 0).sort((p, q) => b[p] * sgn[p] - b[q] * sgn[q]);
    if (!bad.length) break;
    fixed.add(bad[0]);
  }
  const pred = X.map(x => x.reduce((a, v, j) => a + v * b[j], 0));
  // v6.5: 年式・走行距離の効き方は、グレード（911は先に系統）ごとに違う（例：991後期は高いGT3 RSが新しい年式に多く、世代全体だと年式の効きが強く出てカレラが高くなりすぎる）。
  // 掲載8台以上のくくりごとに、残りの差を「切片＋経過年数＋走行距離」で補正する（リッジで世代全体の値に寄せる）。ga＝くくり→[切片, 経過年数, 走行距離(log), 台数]
  const ga = {}, r5 = (v) => Math.round(v * 100000) / 100000;
  const lvl = (key) => { for (const k of new Set(ok.map(key))) { const idx = ok.map((o, i) => (key(o) === k ? i : -1)).filter(i => i >= 0); if (idx.length < 8) continue;
    const d = ridge(idx.map(i => [1, X[i][1], X[i][2]]), idx.map(i => y[i] - pred[i]), 3); const a = ga[k] = [r5(d[0]), r5(d[1]), r5(d[2]), idx.length];
    idx.forEach(i => { pred[i] += a[0] + a[1] * X[i][1] + a[2] * X[i][2]; }); } };
  if (ok[0].m === '911') lvl(grpOf); lvl(gdT);
  const my = y.reduce((a, v) => a + v, 0) / y.length;
  const sse = y.reduce((a, v, i) => a + (v - pred[i]) ** 2, 0), sst = y.reduce((a, v) => a + (v - my) ** 2, 0);
  const counts = X[0].map((_, j) => X.reduce((a, x) => a + (x[j] ? 1 : 0), 0));
  const med = (() => { const a = ok.map(o => o.tp ?? o.p).sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; })();
  // v6.4: くくりごとのオプション価格。世代全体の値を出発点に、同じくくりの掲載車（15台以上）で補正する（台数が少ないほど世代全体の値に近くなる）
  // 911は4つの系統（カレラ系・カブリオレ/タルガ系・GT系・ターボ系）、ほかの車種はグレードごと。gg＝グレード→くくりの対応
  const go = {}, gg = {};
  ok.forEach(o => { gg[gdT(o)] = grpOf(o); });
  if (opts.length) {
    const predAll = pred; // グレード・系統ごとの補正を含めた予測
    for (const g of [...new Set(Object.values(gg))]) {
      const idx = ok.map((o, i) => (grpOf(o) === g ? i : -1)).filter(i => i >= 0);
      if (idx.length < 15) continue;
      const oo = opts.filter(([, i]) => { const n = idx.filter(r => effOp(ok[r]) & (1 << i)).length; return n >= 3 && n <= idx.length - 3; });
      if (!oo.length) continue;
      const d = ridge(idx.map(r => [1, ...oo.map(([, i]) => ((effOp(ok[r]) & (1 << i)) ? 1 : 0))]), idx.map(r => y[r] - predAll[r]), 3);
      const res = {};
      oo.forEach(([nm, i], k) => { const j = names.indexOf('o:' + nm); res[nm] = [Math.round(Math.max(0, b[j] + d[k + 1]) * 100000) / 100000, idx.filter(r => effOp(ok[r]) & (1 << i)).length]; });
      go[g] = { n: idx.length, o: res };
    }
  }
  return { go, gg, ga, gn: gc, n: ok.length, r2: Math.round((1 - sse / sst) * 1000) / 1000, rmse: Math.round(Math.sqrt(sse / ok.length) * 10000) / 10000, refYear, baseGrade: baseG, baseColor: baseC, median: med,
    coef: names.map((nm, j) => (fixed.has(j) ? [nm, 0, counts[j], 1] : [nm, Math.round(b[j] * 100000) / 100000, counts[j]])), // 4番目の1＝データ上は逆向きの差だったので0に固定
    yr: [Math.min(...ok.map(o => o.y)), Math.max(...ok.map(o => o.y))],
    gyr: Object.fromEntries(Object.keys(gc).map(g => { const ys = ok.filter(o => gdT(o) === g).map(o => o.y); return [g, [Math.min(...ys), Math.max(...ys)]]; })),
    std: (() => { const r = {}; if (useOpts) ok.forEach(o => { if (!(gdT(o) in r)) { const l = stdList(o.m, o.g, o.y, o.gd).filter(nm => opts.some(x => x[0] === nm)); if (l.length) r[gdT(o)] = l; } }); return r; })() };
}

async function crawlGen(g) {
  const base = `/usedcar/bPO/${g[2]}/${g[3]}/`;
  const d1 = await getDoc(base + 'index.html');
  if (!d1) return { cars: [], total: 0, ok: true };
  const h = d1.body.innerHTML; const m = h.match(/([\d,]+)<\/span>\s*台/);
  const total = m ? +m[1].replace(/,/g, '') : null;
  const pages = Math.max(1, ...[...d1.querySelectorAll('.pager a')].map(a => +((a.getAttribute('href') || '').match(/index(\d+)\.html/) || [])[1] || 0));
  const docs = [d1];
  for (let p = 2; p <= pages; p++) { docs.push(await getDoc(base + `index${p}.html`)); await sleep(300); }
  const seen = new Map();
  docs.forEach(d => d && d.querySelectorAll('.cassette.js_listTableCassette').forEach(c => { const x = parse(c, g); if (x.id) seen.set(x.id, x); }));
  const cars = [...seen.values()];
  const ok = total == null ? cars.length > 0 : cars.length >= total * 0.97;
  return { cars, total, ok };
}
// v6.7: 車種ページ全体を取り、世代の期間も読む
async function crawlSeries(sv) {
  const [m, s, sr] = sv; const base = `/usedcar/bPO/${s}/`;
  const d1 = await getDoc(base + 'index.html'); if (!d1) return { cars: [], total: 0, ok: true };
  const R = []; d1.querySelectorAll(`a[href*="/usedcar/bPO/${s}/f"]`).forEach(a => { const f = ((a.getAttribute('href') || '').match(/\/(f\d+)\//) || [])[1];
    const t = a.textContent.replace(/\s+/g, ''); const x = t.match(/(\d{4})年(\d{2})月〜(?:(\d{4})年(\d{2})月|生産中)/); const gg = GENS.find(g => g[2] === s && g[3] === f);
    if (f && x && gg && !R.some(r => r.f === f)) R.push({ g: gg[1], f, from: x[1] + '-' + x[2], to: x[3] ? x[3] + '-' + x[4] : '9999-12', fy: +x[1], ty: x[3] ? +x[3] : 9999 }); });
  if (R.length) RANGES[s] = R.sort((a, b) => (a.from < b.from ? -1 : 1));
  const h = d1.body.innerHTML; const mm = h.match(/([\d,]+)<\/span>\s*台/); const total = mm ? +mm[1].replace(/,/g, '') : null;
  const pages = Math.max(1, ...[...d1.querySelectorAll('.pager a')].map(a => +((a.getAttribute('href') || '').match(/index(\d+)\.html/) || [])[1] || 0));
  const docs = [d1]; for (let p = 2; p <= pages; p++) { docs.push(await getDoc(base + `index${p}.html`)); await sleep(300); }
  const seen = new Map(); const g = [m, null, s, null, sr];
  // 一覧には他メーカーの広告の車（例：ダカールのページにウルス）が混ざることがあるので、タイトルの先頭がその車種名の車だけ残す
  const MRE = { '911': /^911/, 'ケイマン': /ケイマン/, 'ボクスター': /ボクスター|スパイダー/, 'マカン': /マカン/, 'カイエン': /カイエン/, 'パナメーラ': /パナメーラ/ }[m] || /./;
  docs.forEach(d => d && d.querySelectorAll('.cassette.js_listTableCassette').forEach(c => { if (!MRE.test(txt(c, '.cassetteMain__title').split(' ')[0])) return; const x = parse(c, g); if (x.id) seen.set(x.id, x); }));
  const cars = [...seen.values()]; return { cars, total, ok: total == null ? cars.length > 0 : cars.length >= total * 0.97 };
}
// v6.7: 世代が付いていない車の世代を判断する（詳細ページの発売年月 → 掲載文の型式 → 年式。境目の年式で決まらなければ数えない）
const EXCL = /カップカー|cup\s?カー|cup\s?car|公道走行不可|競技車両|競技専用|レース車両/i;
const OLD911 = /930|ナロー|(?<![A-Za-z])SC(?![A-Za-z])|カレラ\s?3\.2|3\.2\s?カレラ/;
const genTok = (g) => (String(g).match(/[0-9A-Z]{3,}/g) || []).filter(t => !/^(19|20)\d\d$/.test(t));
async function classify(c, s) {
  const R = rangesOf(c.m); if (!R || !R.length) return { g: null, h: '世代の期間を読めず' };
  const d = await getDoc(`/usedcar/detail/${c.id}/index.html`); if (!d) return { g: null, h: '詳細なし' };
  const T = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const kv = {}; d.querySelectorAll('th,dt').forEach(th => { const k = T(th); if (k && !(k in kv)) kv[k] = T(th.nextElementSibling); });
  const text = NK([c.gr, T(d.querySelector('.simulator__inquiryInfoTitle')), T(d.querySelector('.shopComment')), [...d.querySelectorAll('.js-comment')].map(T).join(' ')].join(' '));
  const rel = relOf(kv['発売年月']), disp = num(kv['排気量']), y = c.y;
  if (EXCL.test(text)) return { g: null, h: 'レース車両など' };
  if (c.m === '911' && y && y <= 1995 && (OLD911.test(text) || (y <= 1990 && disp && disp < 3500 && !/964/.test(text)))) return { g: null, h: '964より前' };
  const yc = [...new Set(yearCands(R, y).map(r => r.g))];
  // 発売年月は、まずその車種ページの世代の期間で（境目の月は新しい世代を優先）、無ければ車種全体の期間で（1つに決まるときだけ）判断する
  const inR = (A) => (A || []).filter(r => r.from <= rel && rel <= r.to).sort((a, b) => (a.from < b.from ? 1 : -1));
  if (rel && (!y || rel.slice(0, 4) <= String(y + 1))) { const own = inR(RANGES[s]), all = inR(R); const hit = own[0] || (all.length === 1 ? all[0] : null); if (hit && (!y || yc.includes(hit.g))) return { g: hit.g, h: '発売年月', rel };
    if (!all.length && rel < R[0].from && y && y < R[0].fy) return { g: null, h: '対象の世代より前（発売年月）' }; }
  // 掲載文の型式は、年式と矛盾しないものだけ使う（例：古い911に993のエンジンを載せた車）
  const named = [...new Set(R.filter(r => (!y || yc.includes(r.g)) && genTok(r.g).some(t => new RegExp(`(?<![0-9A-Za-z])${t}(?![0-9A-Za-z])`).test(text))).map(r => r.g))];
  if (named.length === 1) return { g: named[0], h: '型式', rel };
  if (yc.length === 1) return { g: yc[0], h: '年式', rel };
  if (y && y < R[0].fy) return { g: null, h: '対象の世代より前（年式）' };
  return { g: null, h: yc.length > 1 ? '境目の年式で判断できず' : '年式なし' };
}
const genFix = [];
let st; try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
const fresh = !st;
if (!st) st = { v: 1, start: today, runs: [], cars: {} };
const SNAP_ONLY = CFG.mode === 'snapshot'; // 取得はせず、詳細の補完と週次スナップショットだけ作る
const GONLY = SNAP_ONLY && !!CFG.gradesOnly; // スナップショットのうちグレード別集計だけ作り直す（相場モデル・掲載車一覧・長期在庫は作らない）
if (!SNAP_ONLY && st.runs.includes(today) && !CFG.force) return JSON.stringify({ date: today, skipped: 'already ran today' });
st.rs = st.rs || []; st.snapIds = (st.snapIds || []).filter(p => !/\/(models|cars)\//.test(p)); // v6: 相場モデル・掲載車一覧はDBに置かない
// ---- crawl (並列3) ----
const results = new Array(GENS.length); let gi = 0;
if (SNAP_ONLY) GENS.forEach((g, i) => results[i] = { cars: [...Object.entries(st.cars)].filter(([, o]) => o.miss === 0 && o.m === g[0] && o.g === g[1] && o.sr === g[4]).map(([id, o]) => ({ ...o, id })), total: null, ok: true });
else await Promise.all([0, 1, 2].map(async () => { while (gi < GENS.length) { const i = gi++; try { results[i] = await crawlGen(GENS[i]); } catch (e) { results[i] = { cars: [], total: null, ok: false, err: String(e) }; } } }));
// 1回目に取り切れなかった世代はリトライ
if (!SNAP_ONLY) for (let i = 0; i < GENS.length; i++) if (!results[i].ok) { await sleep(2000); try { results[i] = await crawlGen(GENS[i]); } catch (e) {} }
// v6.7: 車種ページ全体（世代が付いていない車を拾う）
const serRes = new Array(SERIES.length); let si = 0;
if (!SNAP_ONLY) { await Promise.all([0, 1, 2].map(async () => { while (si < SERIES.length) { const i = si++; try { serRes[i] = await crawlSeries(SERIES[i]); } catch (e) { serRes[i] = { cars: [], total: null, ok: false, err: String(e) }; } } }));
  for (let i = 0; i < SERIES.length; i++) if (!serRes[i].ok) { await sleep(2000); try { serRes[i] = await crawlSeries(SERIES[i]); } catch (e) {} } }

// ---- state update ----
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const genKey = (m, g, sr) => m + '|' + g + '|' + sr;
const okGen = new Set(); const issues = [];
GENS.forEach((g, i) => { const r = results[i]; if (r.ok) okGen.add(genKey(g[0], g[1], g[4])); else issues.push(`${g[4]} ${g[1]}: ${r.cars.length}/${r.total} ${r.err || ''}`); });
const seenAll = new Map(); results.forEach(r => r.cars.forEach(c => seenAll.set(c.id, c)));
// v6.7: 世代が付いていない車を判断して加える（判断結果は物件ごとに覚えておき、詳細ページを読むのは初めて見た車だけ）
const uaFirst = !SNAP_ONLY && !st.uaSince; if (!SNAP_ONLY && !st.uaSince) st.uaSince = today;
const okSer = new Set(); const uaStat = { n: 0, added: 0, excluded: {}, pending: 0, cand: 0 }; st.ucls = st.ucls || {};
if (!SNAP_ONLY) {
  const ua = []; SERIES.forEach((sv, i) => { const r = serRes[i]; if (!r || !r.ok) { issues.push(`${sv[2]}（車種ページ）: ${r ? r.cars.length + '/' + r.total + ' ' + (r.err || '') : '未取得'}`); return; } okSer.add(sv[1]);
    r.cars.forEach(c => { if (!seenAll.has(c.id)) ua.push([c, sv[1]]); }); });
  uaStat.n = ua.length; const todo = ua.filter(([c]) => !st.ucls[c.id]); uaStat.cand = todo.length;
  const lim = todo.slice(0, CFG.maxClassify ?? 300); let k = 0;
  await Promise.all([0, 1].map(async () => { while (k < lim.length) { const [c, s] = lim[k++]; try { const r = await classify(c, s); st.ucls[c.id] = { g: r.g, h: r.h, d: today }; } catch (e) {} await sleep(350); } }));
  uaStat.pending = todo.length - lim.length;
  for (const [c] of ua) { const u = st.ucls[c.id]; if (!u) continue; u.d = today;
    if (u.g) { c.g = u.g; c.ua = 1; seenAll.set(c.id, c); uaStat.added++; } else uaStat.excluded[u.h] = (uaStat.excluded[u.h] || 0) + 1; }
  for (const [id, u] of Object.entries(st.ucls)) if (days(u.d, today) > 30) delete st.ucls[id];
}
const sold = [], newIds = [], cuts = {}, rises = {}, sgById = {};
for (const [id, c] of SNAP_ONLY ? [] : seenAll) { // スナップショットのときは掲載状態を変えない
  const o = st.cars[id];
  // v6.8: 世代なしの車を拾い始めた日は、すでに載っていた車なので「新規掲載」に数えず、計測前から掲載の扱いにする
  if (!o) { const old = c.ua && uaFirst; st.cars[id] = { ...c, fs: today, ls: today, p0: c.p, tp0: c.tp, pc: 0, miss: 0, pre: fresh || old ? 1 : 0 }; if (!old) newIds.push(id); continue; }
  const k = genKey(o.m, o.g, o.sr);
  if (c.p != null && o.p != null && c.p !== o.p) { const sg = subGen(o.m, o.g, o.y, o); for (const kk of sg ? [k, genKey(o.m, sg, o.sr)] : [k]) { if (c.p < o.p) cuts[kk] = (cuts[kk] || 0) + 1; else rises[kk] = (rises[kk] || 0) + 1; } o.pc++; }
  Object.assign(o, { p: c.p, tp: c.tp, km: c.km, gr: c.gr, ls: today, miss: 0, ua: c.ua ? 1 : 0 });
}
for (const [id, o] of SNAP_ONLY ? [] : Object.entries(st.cars)) {
  if (seenAll.has(id)) continue;
  if (o.ua) { if (!okSer.has(serOf(o))) continue; } // v6.7: 世代なしで拾った車は、車種ページを取れた日だけ判定する
  else if (!okGen.has(genKey(o.m, o.g0 || o.g, o.sr))) continue; // 取得失敗の世代は判定しない（世代を直した車は元の世代のページで判定）
  o.miss = (o.miss || 0) + 1;
  if (!o.end) o.end = today;
  if (o.miss >= 2) { // 2日連続で掲載なし → 掲載終了（売約等）と判定
    sgById[id] = subGen(o.m, o.g, o.y, o);
    sold.push([o.end, id, o.m, o.g, o.sr, o.gr, o.y, o.km, o.p0, o.p, o.tp, o.fs, o.ls, days(o.fs, o.end), o.pre ? '計測開始前から掲載' : '', o.pc, o.mi, o.rp, o.pr, o.sh, gdT(o), o.col || '', optNames(o)]);
    st.rs.push([o.end, o.m, o.g, gdT(o), days(o.fs, o.end)]); if (subGen(o.m, o.g, o.y, o)) st.rs.push([o.end, o.m, subGen(o.m, o.g, o.y, o), gdT(o), days(o.fs, o.end)]);
    st.arch = st.arch || {}; // v6.1: 掲載終了車も60日間は相場モデルに使う
    st.arch[id] = { m: o.m, g: o.g, sr: o.sr, gd: o.gd, tm: o.tm, y: o.y, km: o.km, p: o.p, tp: o.tp, cg: o.cg, op: o.op, lhd: o.lhd, one: o.one, dl: o.dl, rp: o.rp, det: o.det, end: o.end, rel: o.rel, phk: o.phk, sh: o.sh, pr: o.pr };
    delete st.cars[id];
  }
}
for (const o of Object.values(st.cars)) if (o.miss === 0) delete o.end;
st.rs = st.rs.filter(r => days(r[0], today) <= 60);
const MODEL_DAYS = CFG.modelDays ?? 60; // 相場モデルに使う期間（日）
st.arch = Object.fromEntries(Object.entries(st.arch || {}).filter(([, a]) => days(a.end, today) <= MODEL_DAYS));
// ---- 詳細ページ（新しく見つかった車だけ）----
// v6.7: 911の前期・後期の境目の年式の車は、発売年月を読むためにもう一度詳細ページを読む
// （世代そのものはカーセンサーが付けたものを使う。抜き取り確認で60台すべて発売年月と一致した。食い違えば詳細を読んだときに直す）
const atBoundary = (o) => o.y && ((o.m === '911' && PHASE[baseGen(o.g)] && (o.y === PHASE[baseGen(o.g)] - 1 || o.y === PHASE[baseGen(o.g)])) || yearCands(rangesOf(o.m), o.y).length > 1); // v6.9: 世代の境目の年式も
const needDetail = Object.entries(st.cars).filter(([, o]) => o.miss === 0 && (!o.det || (o.det === 1 && OPT_TARGET(o.m, o.g) && (o.dv || 1) < 3) || (o.det === 1 && o.rel === undefined && atBoundary(o)))).sort((a, b) => (b[1].fs > a[1].fs ? 1 : -1)).map(([id]) => id);
const detailDone = await enrichAll(needDetail, CFG.maxDetail ?? 1600);
// v6.8: 掲載終了車（相場モデルに60日間使う）も、境目の年式なら発売年月を読み直す（掲載ページが残っていれば）。読めなければ前期・後期に入れない
async function relOnly(id, a) { const d = await getDoc(`/usedcar/detail/${id}/index.html`); a.rel = null; if (!d) return;
  const T = e => (e?.textContent || '').replace(/\s+/g, ' ').trim(); d.querySelectorAll('th,dt').forEach(th => { if (a.rel == null && T(th) === '発売年月') a.rel = relOf(T(th.nextElementSibling)); });
  const inR = (A) => (A || []).filter(r => a.rel && r.from <= a.rel && a.rel <= r.to).sort((x, y) => (x.from < y.from ? 1 : -1)); const RA = rangesOf(a.m);
  const own = inR(RANGES[serOf(a)]), all = inR(RA); const hit = own[0] || (all.length === 1 ? all[0] : null);
  if (hit && hit.g !== baseGen(a.g) && yearCands(RA, a.y).some(r => r.g === hit.g)) { a.g0 = a.g0 || a.g; a.g = hit.g; genFix.push(id); } }
const archNeed = Object.entries(st.arch || {}).filter(([, a]) => a.rel === undefined && atBoundary(a)).map(([id]) => id).slice(0, CFG.maxArchRel ?? 300);
{ let k = 0; await Promise.all([0, 1].map(async () => { while (k < archNeed.length) { const id = archNeed[k++]; try { await relOnly(id, st.arch[id]); } catch (e) {} await sleep(300); } })); }
const pendingDetail = needDetail.length - detailDone;
// ---- 画像のオプション一覧表を文字認識（911の991/992、ケイマン/ボクスターの981/982）----
const OCR_MAX = CFG.maxOcr ?? 250;
const needOcr = Object.entries(st.cars).filter(([, o]) => o.miss === 0 && OPT_TARGET(o.m, o.g) && o.ph && !o.ocr).sort((a, b) => (b[1].fs > a[1].fs ? 1 : -1)).map(([id]) => id);
let ocrDone = 0, ocrFound = 0, ocrErr = '';
async function whiteScore(path) {
  const r = await fetch(path); if (!r.ok) return 0; const bm = await createImageBitmap(await r.blob());
  const c = new OffscreenCanvas(bm.width, bm.height); const x = c.getContext('2d'); x.drawImage(bm, 0, 0); const px = x.getImageData(0, 0, bm.width, bm.height).data;
  let w = 0, sat = 0; for (let i = 0; i < px.length; i += 4) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3, s = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]); if (l > 200 && s < 30) w++; sat += s; }
  const n = px.length / 4; return sat / n < 20 ? w / n : 0;
}
if (needOcr.length && OCR_MAX > 0) {
  try {
    if (!window.Tesseract) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('tesseract load failed')); document.head.appendChild(s); });
    const workers = await Promise.all([0, 1].map(() => Tesseract.createWorker(['jpn', 'eng'])));
    const list = needOcr.slice(0, OCR_MAX); let k = 0;
    await Promise.all(workers.map(async (wk) => { while (k < list.length) { const id = list[k++]; const o = st.cars[id];
      try {
        const base = '/CSphoto/ml/' + o.ph.d.replace(/\/[^/]+$/, '') + '/' + o.ph.d.split('/').pop() + '/';
        const uid = o.ph.d.split('/').pop(); const scored = [];
        for (const [f, cap] of o.ph.f) { const sc = await whiteScore(`${base}S${uid}_${f}.jpg`); scored.push([f, sc + (cap ? 0.5 : 0)]); }
        const pick = scored.filter(([, sc]) => sc >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 3);
        let text = '';
        for (const [f] of pick) { const bm = await createImageBitmap(await (await fetch(`${base}${uid}_${f}.jpg`)).blob());
          const c = document.createElement('canvas'); c.width = bm.width * 2; c.height = bm.height * 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, c.width, c.height);
          const r = await wk.recognize(c); if (r.data.confidence >= 50) text += ' ' + r.data.text; }
        text = NK(text).replace(/(?<=[^\x00-\x7F]) (?=[^\x00-\x7F])/g, '');
        let bits = 0; OPTS.forEach(([, re], i) => { if (hasOpt(re, text)) bits |= (1 << i); });
        o.ocrBits = bits; o.op = (o.op || 0) | bits; o.ocr = pick.length ? 1 : -1; ocrDone++; if (bits) ocrFound++;
      } catch (e) { ocrErr = String(e); }
      await sleep(200); } }));
    await Promise.all(workers.map(w => w.terminate()));
  } catch (e) { ocrErr = String(e); }
}
const pendingOcr = needOcr.length - ocrDone;
// v5: 変速機をまだ判定していない車は、一覧の情報（ミッション欄・タイトル）から判定する
for (const o of Object.values(st.cars)) if (o.tmv !== 1) { o.tm = tmOf(o.mi, o, ''); o.tmv = 1; o.mt = o.tm === 'MT' ? 1 : 0; }
// ---- stats ----
const tx = v => (v != null && /^\d+$/.test(String(v)) ? "'" + v : v); // 数字だけの車種・世代名を文字列として書く
const q = (arr, p) => { if (!arr.length) return null; const a = [...arr].sort((x, y) => x - y); const i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return Math.round((a[lo] + (a[hi] - a[lo]) * (i - lo)) * 10) / 10; };
const groups = {};
const add = (k, o) => (groups[k] = groups[k] || []).push(o);
for (const o of Object.values(st.cars)) if (o.miss === 0) { add(o.m + '|' + o.g, o); const sg = subGen(o.m, o.g, o.y, o); if (sg) add(o.m + '|' + sg, o); add(o.m + '|全世代', o); }
const soldBy = {}; sold.forEach(s => { const sg = sgById[s[1]]; [s[2] + '|' + s[3], s[2] + '|全世代', ...(sg ? [s[2] + '|' + sg] : [])].forEach(k => (soldBy[k] = soldBy[k] || []).push(s)); });
const newBy = {}; newIds.forEach(id => { const o = st.cars[id]; const sg = subGen(o.m, o.g, o.y, o); [o.m + '|' + o.g, o.m + '|全世代', ...(sg ? [o.m + '|' + sg] : [])].forEach(k => newBy[k] = (newBy[k] || 0) + 1); });
const sumKeys = (obj, m, g) => Object.entries(obj).filter(([k]) => k.startsWith(m + '|') && (g === '全世代' ? !/(前期|後期)$/.test(k.split('|')[1]) : k.split('|')[1] === g)).reduce((a, [, v]) => a + v, 0);
const order = []; GENS.forEach(g => { [g[0] + '|全世代', g[0] + '|' + g[1], ...(g[0] === '911' && PHASE[g[1]] ? [g[0] + '|' + g[1] + '前期', g[0] + '|' + g[1] + '後期'] : [])].forEach(k => { if (!order.includes(k)) order.push(k); }); });
const stats = order.filter(k => groups[k] || soldBy[k]).map(k => {
  const [m, g] = k.split('|'); const a = groups[k] || [];
  const tp = a.map(o => o.tp ?? o.p).filter(v => v != null), p = a.map(o => o.p).filter(v => v != null);
  const age = a.map(o => days(o.fs, today)); const s = soldBy[k] || [];
  return [today, tx(m), tx(g), a.length, q(tp, .5), q(tp, .25), q(tp, .75), tp.length ? Math.min(...tp) : null, tp.length ? Math.max(...tp) : null, q(p, .5),
    q(a.map(o => o.y).filter(Boolean), .5), q(a.map(o => o.km).filter(v => v != null), .5),
    fresh ? null : (newBy[k] || 0), s.length, s.length ? q(s.map(x => x[13]), .5) : null, sumKeys(cuts, m, g), sumKeys(rises, m, g),
    q(age, .5), age.filter(d => d >= 30).length, age.filter(d => d >= 60).length, age.filter(d => d >= 90).length];
});
// ---- グレード別集計 ----
const gGroups = {};
for (const o of Object.values(st.cars)) if (o.miss === 0 && o.gd) [o.g, subGen(o.m, o.g, o.y, o)].filter(Boolean).forEach(g => (gGroups[o.m + '|' + g + '|' + gdT(o)] = gGroups[o.m + '|' + g + '|' + gdT(o)] || []).push(o));
const gSold = {}; sold.forEach(s => { if (s[20]) [s[3], sgById[s[1]]].filter(Boolean).forEach(g => (gSold[s[2] + '|' + g + '|' + s[20]] = gSold[s[2] + '|' + g + '|' + s[20]] || []).push(s)); });
const gNew = {}; newIds.forEach(id => { const o = st.cars[id]; if (o.gd) [o.g, subGen(o.m, o.g, o.y, o)].filter(Boolean).forEach(g => gNew[o.m + '|' + g + '|' + gdT(o)] = (gNew[o.m + '|' + g + '|' + gdT(o)] || 0) + 1); });
const gOrder = Object.keys({ ...gGroups, ...gSold }).sort((a, b) => order.indexOf(a.split('|').slice(0, 2).join('|')) - order.indexOf(b.split('|').slice(0, 2).join('|')) || (gGroups[b]?.length || 0) - (gGroups[a]?.length || 0));
const G_COLS = ['日付', '車種', '世代', 'グレード', '掲載台数', '支払総額 中央値(万円)', '支払総額 25%(万円)', '支払総額 75%(万円)', '年式 中央値', '走行距離 中央値(km)', '新規掲載(台)', '掲載終了(台・売約推定)', '掲載終了車の掲載日数 中央値'];
const gStats = gOrder.map(k => { const [m, g, gd] = k.split('|'); const a = gGroups[k] || []; const tp = a.map(o => o.tp ?? o.p).filter(v => v != null); const s = gSold[k] || [];
  return [today, m, g, gd, a.length, q(tp, .5), q(tp, .25), q(tp, .75), q(a.map(o => o.y).filter(Boolean), .5), q(a.map(o => o.km).filter(v => v != null), .5),
    fresh || SNAP_ONLY ? null : (gNew[k] || 0), SNAP_ONLY ? null : s.length, s.length ? q(s.map(x => x[13]), .5) : null]; });
// ---- 週次スナップショット（相場モデル・掲載車一覧）----
const isMonday = new Date(today + 'T00:00:00Z').getUTCDay() === 1;
const doSnap = SNAP_ONLY || CFG.snapshot || isMonday; // 週次（グレード別シート・相場の効き方シート・長期在庫）
const doModel = !GONLY; // v6: 相場モデルと掲載車一覧は毎日作る（値付けを常に最新に）
const refYear = +today.slice(0, 4) + (+today.slice(5, 7) - 1) / 12;
let models = {}, points = [];
if (doModel) {
  const byGen = {}; for (const o of [...Object.values(st.cars).filter(o => o.miss === 0), ...Object.values(st.arch)]) [o.g, subGen(o.m, o.g, o.y, o)].filter(Boolean).forEach(g => (byGen[o.m + '|' + g] = byGen[o.m + '|' + g] || []).push(o));
  for (const [k, a] of Object.entries(byGen)) { const [m, g] = k.split('|'); const f = fitGen(a, refYear, OPT_TARGET(m, g)); if (f) { const okc = a.filter(o => (o.tp ?? o.p) > 0 && o.y && o.km != null && o.det === 1); f.nSold = okc.filter(o => o.end).length; f.nActive = okc.length - f.nSold; f.days = MODEL_DAYS;
    // v6.6: 価格応談（価格の表示が無い）の掲載中の車は、価格が無いので推定には使えないが、グレードの台数（gna）と年式の範囲には含める
    f.gna = {}; a.filter(o => o.miss === 0 && o.det === 1 && !((o.tp ?? o.p) > 0) && o.y).forEach(o => { const g = gdT(o); f.gna[g] = (f.gna[g] || 0) + 1; const r = f.gyr[g]; f.gyr[g] = r ? [Math.min(r[0], o.y), Math.max(r[1], o.y)] : [o.y, o.y]; });
    models[k] = f; } }
  for (const [id, o] of Object.entries(st.cars)) if (o.miss === 0 && o.det === 1) // v6.6: 価格応談の車も載せる（価格は空欄）
    points.push([id, o.m, o.g, gdT(o), o.y, o.km, (o.tp ?? o.p) || null, o.cg, o.mt, OPT_TARGET(o.m, o.g) ? effOp(o) : 0, (o.lhd ? 1 : 0) | (o.one ? 2 : 0) | (o.dl ? 4 : 0) | (o.rp === 'あり' ? 8 : 0) | (/後期$/.test(subGen(o.m, o.g, o.y, o) || '') ? 16 : 0) | (/前期$/.test(subGen(o.m, o.g, o.y, o) || '') ? 32 : 0), days(o.fs, today), o.pre ? 1 : 0, o.sh || '', o.pr || '']);
}
if (!SNAP_ONLY) { st.runs.push(today); if (st.runs.length > 400) st.runs = st.runs.slice(-400); }
st.lastRun = today;
localStorage.setItem(KEY, JSON.stringify(st));
let longStock = [];
const LS_N = CFG.longStock ?? (GONLY ? 0 : isMonday || SNAP_ONLY ? 100 : 0); // 月曜は長期在庫を更新
if (LS_N) longStock = Object.entries(st.cars).filter(([, o]) => o.miss === 0).map(([id, o]) => [today, id, o.m, o.g, o.sr, o.gr, o.y, o.km, o.p0, o.p, o.tp, o.fs, days(o.fs, today), o.pre ? '計測開始前から掲載' : '', o.pc, o.pr, o.sh, gdT(o), o.col || '', optNames(o)])
  .sort((a, b) => b[12] - a[12]).slice(0, LS_N);
const KEYS = ['911|全世代','911|964','911|993','911|996','911|997','911|991','911|992','ケイマン|全世代','ケイマン|987','ケイマン|981','ケイマン|982(718)',
  'ボクスター|全世代','ボクスター|986','ボクスター|987','ボクスター|981','ボクスター|982(718)','マカン|全世代','マカン|95B','マカン|XAB(EV)',
  'カイエン|全世代','カイエン|9PA(955/957)','カイエン|92A(958)','カイエン|9Y0(E3)','カイエン|最新型(2025.11〜)','パナメーラ|全世代','パナメーラ|970','パナメーラ|971','パナメーラ|976',
  '911|997前期','911|997後期','911|991前期','911|991後期','911|992前期','911|992後期']; // 911の前期・後期は列の末尾（AD〜AI列）
const byKey = {}; stats.forEach(r => byKey[String(r[1]).replace(/^'/, '') + '|' + String(r[2]).replace(/^'/, '')] = r);
const wideRow = ci => [[today, ...KEYS.map(k => byKey[k] ? byKey[k][ci] : null)]];
const url = id => `https://www.carsensor.net/usedcar/detail/${id}/index.html`;
const un = r => r.map(v => (typeof v === 'string' && /^'\d+$/.test(v) ? v.slice(1) : v));
const pad = (rows, n, w) => { const r = rows.slice(0, n); while (r.length < n) r.push(new Array(w).fill(null)); return r; };
// 評価額: 中央値の車にその項目が付いたときの価格差（万円）
const evalRows = [];
for (const [k, md] of Object.entries(models)) { const [m, g] = k.split('|'); if (!OPT_TARGET(m, g)) continue;
  md.coef.slice(3).forEach(([nm, b, n]) => { const kind = { g: 'グレード', c: '色', o: 'オプション', f: '仕様' }[nm[0]];
    evalRows.push([today, tx(m), tx(g), kind, nm.slice(2), n, b, Math.round((Math.exp(b) - 1) * md.median * 10) / 10, kind === 'グレード' ? `基準: ${md.baseGrade}` : kind === '色' ? `基準: ${md.baseColor}` : '']); });
  evalRows.push([today, tx(m), tx(g), '年式', '1年古くなるごと', md.n, md.coef[1][1], Math.round((Math.exp(-md.coef[1][1]) - 1) * md.median * 10) / 10, `決定係数 ${md.r2}`]);
  evalRows.push([today, tx(m), tx(g), '走行距離', '1万km→3万km', md.n, md.coef[2][1], Math.round((Math.exp(md.coef[2][1] * (Math.log(4) - Math.log(2))) - 1) * md.median * 10) / 10, `中央値 ${md.median}万円・誤差目安 ±${Math.round((Math.exp(md.rmse) - 1) * 100)}%`]);
}
// ---- スプレッドシート用（applyEdits の edits を、1回の更新に収まる大きさに分けて返す）----
const eGroups = []; // 一緒に送る必要のある edits のまとまり
if (!SNAP_ONLY) {
  eGroups.push([{ kind: 'insertRows', sheet: '日次データ', besideRow: 1, side: 'below', count: stats.length }, { kind: 'writeCells', sheet: '日次データ', topLeft: 'A2', rows: stats }]);
  [['相場推移', 4], ['掲載台数推移', 3], ['売約推定推移', 13]].forEach(([sh, ci]) => eGroups.push([{ kind: 'insertRows', sheet: sh, besideRow: 1, side: 'below', count: 1 }, { kind: 'writeCells', sheet: sh, topLeft: 'A2', rows: wideRow(ci) }]));
  for (let i = 0; i < sold.length; i += 150) { const part = sold.slice(i, i + 150);
    eGroups.push([{ kind: 'insertRows', sheet: '掲載終了車', besideRow: 1 + i, side: 'below', count: part.length },
      { kind: 'writeCells', sheet: '掲載終了車', topLeft: 'A' + (2 + i), rows: part.map(s => [s[0], s[1], tx(s[2]), tx(s[3]), tx(s[4]), ...s.slice(5, 20), url(s[1]), s[20], s[21], s[22]]) }]); }
}
if (longStock.length) eGroups.push([{ kind: 'writeCells', sheet: '長期在庫', topLeft: 'A2', rows: pad(longStock.map(s => [s[0], s[1], tx(s[2]), tx(s[3]), tx(s[4]), ...s.slice(5, 17), url(s[1]), s[17], s[18], s[19]]), 100, 21) }]);
if (doSnap) {
  const gr = gStats.map(r => [r[0], tx(r[1]), tx(r[2]), r[3], ...r.slice(4, 10), st.rs.filter(x => days(x[0], today) < 7 && x[1] === r[1] && x[2] === r[2] && x[3] === r[3]).length]);
  for (let i = 0; i < gr.length; i += 300) { const part = gr.slice(i, i + 300);
    eGroups.push([{ kind: 'insertRows', sheet: 'グレード別（週次）', besideRow: 1 + i, side: 'below', count: part.length }, { kind: 'writeCells', sheet: 'グレード別（週次）', topLeft: 'A' + (2 + i), rows: part }]); }
  if (!GONLY) eGroups.push([{ kind: 'writeCells', sheet: '相場の効き方（週次）', topLeft: 'A2', rows: pad(evalRows, 600, 9) }]);
}
const cellsOf = (e) => e.rows ? e.rows.length * e.rows[0].length : 0;
const editBatches = []; let cur = [], curN = 0;
for (const g of eGroups) { const n = g.reduce((a, e) => a + cellsOf(e), 0); if (cur.length && curN + n > 4500) { editBatches.push(cur); cur = []; curN = 0; } cur.push(...g); curN += n; }
if (cur.length) editBatches.push(cur);
window.__mcEditBatches = editBatches.map(b => JSON.stringify(b));
// ---- ダッシュボード用（db_write の ops を、1回の書き込みに収まる大きさに分けて返す）----
const H_DAY = ['日付','車種','世代','掲載台数','支払総額 中央値(万円)','支払総額 25%(万円)','支払総額 75%(万円)','最安(万円)','最高(万円)','本体価格 中央値(万円)','年式 中央値','走行距離 中央値(km)','新規掲載(台)','掲載終了(台・売約推定)','掲載終了車の掲載日数 中央値','値下げ(件)','値上げ(件)','在庫日数 中央値','30日以上在庫(台)','60日以上在庫(台)','90日以上在庫(台)'];
const H_SOLD = ['掲載終了日','物件ID','車種','世代','シリーズ','グレード','年式','走行距離(km)','初回価格(万円)','最終価格(万円)','最終支払総額(万円)','初掲載日','最終確認日','掲載日数','備考','価格変更回数','ミッション','修復歴','地域','店舗','正規グレード','色','オプション','URL'];
const H_LONG = ['集計日','物件ID','車種','世代','シリーズ','グレード','年式','走行距離(km)','初回価格(万円)','現在価格(万円)','現在支払総額(万円)','初掲載日','掲載日数','備考','価格変更回数','地域','店舗','正規グレード','色','オプション','URL'];
const H_PT = ['物件ID','車種','世代','グレード','年式','走行距離(km)','価格(万円)','色','MT','オプション','フラグ','掲載日数','計測前から'];
const ops = [];
if (!SNAP_ONLY) ops.push({ op: 'set', path: `data/shared/days/${today}`, data: { date: today, cols: H_DAY, rows: stats.map(un), gcols: G_COLS, grows: gStats } });
else ops.push({ op: 'update', path: `data/shared/days/${today}`, ifVersion: CFG.dayVersion || 1, data: { gcols: G_COLS, grows: gStats } });
if (sold.length) ops.push({ op: 'set', path: `data/shared/sold/${today}`, data: { date: today, cols: H_SOLD, rows: sold.map(s => [...s, url(s[1])]) } });
const newSnap = [];
if (longStock.length) { newSnap.push(`data/shared/long/${today}`); ops.push({ op: 'set', path: `data/shared/long/${today}`, data: { date: today, cols: H_LONG, rows: longStock.map(s => [...s, url(s[1])]) } }); }
const snapOps = []; // v6: 相場モデルと掲載車一覧はダッシュボードのDBではなくファイル（app-export.js が書き出す）で渡す
if (doModel) {
  snapOps.push({ op: 'set', path: `data/shared/models/${today}`, data: { date: today, opts: OPTS.map(x => x[0]), models: JSON.stringify(models) } });
  // 掲載車一覧は文字数を抑えるため、世代ごとに「辞書＋1台1行の文字列」で書く（AUを省き、走行距離は100km単位）
  const byG = {}; points.forEach(p => (byG[p[1] + '|' + p[2]] = byG[p[1] + '|' + p[2]] || []).push(p));
  let n = 0;
  for (const [k, pts] of Object.entries(byG)) { const [m, g] = k.split('|');
    for (let i = 0; i < pts.length; i += 700, n++) { const part = pts.slice(i, i + 700); const gds = [...new Set(part.map(p => p[3]))], cgs = [...new Set(part.map(p => p[7]))], shs = [...new Set(part.map(p => p[13]))], prs = [...new Set(part.map(p => p[14]))];
      const p = `data/shared/cars/${today}_${String(n).padStart(2, '0')}`;
      snapOps.push({ op: 'set', path: p, data: { date: today, model: m, gen: g, opts: OPTS.map(x => x[0]), grades: gds, colors: cgs,
        shops: shs, prefs: prs, format: '物件ID(AU省略)|グレード番号（グレード名に変速機を含む）|年式|走行距離(100km)|価格(万円・応談は空欄)|色番号|MT|オプション|フラグ|掲載日数|計測前から|販売店番号|地域番号',
        rows: part.map(p => [String(p[0]).replace(/^AU/, ''), gds.indexOf(p[3]), p[4], Math.round((p[5] || 0) / 100), p[6], cgs.indexOf(p[7]), p[8] ? 1 : 0, p[9] || 0, p[10], p[11], p[12], shs.indexOf(p[13]), prs.indexOf(p[14])].join('|')).join(';') } }); } }
}
if (newSnap.length) { // 前回のスナップショットは消す（作ってから一度も書き換えていないので version 1）
  const keep = new Set(newSnap); const kinds = new Set(newSnap.map(p => p.split('/')[2]));
  st.snapIds.filter(p => !keep.has(p) && kinds.has(p.split('/')[2])).forEach(p => ops.push({ op: 'delete', path: p, ifVersion: 1 }));
  st.snapIds = [...st.snapIds.filter(p => !kinds.has(p.split('/')[2])), ...newSnap];
  localStorage.setItem(KEY, JSON.stringify(st));
}
const dbBatches = []; let cb = [], cbN = 0;
for (const o of ops) { const n = JSON.stringify(o).length * 1.2; if (cb.length && (cbN + n > 50000 || cb.length >= 40)) { dbBatches.push(cb); cb = []; cbN = 0; } cb.push(o); cbN += n; }
if (cb.length) dbBatches.push(cb);
window.__mcDbBatches = dbBatches.map(b => JSON.stringify(b));
window.__mcSnapOps = JSON.stringify(snapOps);
return JSON.stringify({ date: today, mode: SNAP_ONLY ? 'snapshot' : 'daily', firstRun: fresh, start: st.start, active: Object.values(st.cars).filter(o => o.miss === 0).length, issues,
  nSold: sold.length, nNew: newIds.length, unassigned: uaStat, uaFirst, genFixed: genFix.length, archRel: archNeed.length, detailDone, pendingDetail, ocrDone, ocrFound, pendingOcr, ocrErr, snapshot: doSnap, model: doModel, nModels: Object.keys(models).length, nArch: Object.keys(st.arch).length, nPoints: points.length,
  editBatches: editBatches.length, dbBatches: dbBatches.length, dbKB: Math.round(window.__mcDbBatches.join('').length / 1024), storageKB: Math.round(localStorage.getItem(KEY).length / 1024) });
})().then(r => window.__mcResult = r, e => window.__mcResult = JSON.stringify({ error: String(e && e.stack || e) }));
'started';
