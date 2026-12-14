// Mediate Cars - iPhoneアプリ「メディエイト相場」／Web版「ポルシェ相場」向けのデータ書き出し v4（v4: 掲載車一覧に販売店・地域の辞書、掲載終了車に販売店名を追加／tracker.js の実行後に内蔵ブラウザで実行）
// tracker.js が作ったダッシュボード用の書き込み内容（window.__mcDbBatches）と、相場モデル・掲載車一覧（window.__mcSnapOps、v6から毎日）から、アプリ用の小さなファイルを作る。
// 結果は window.__mcAppFiles = { "ファイルのパス": "中身のJSON文字列", ... }。戻り値は各ファイルの文字数。
(() => {
  let ops = [];
  try { ops = (window.__mcDbBatches || []).flatMap(s => JSON.parse(s)); } catch (e) { return JSON.stringify({ error: 'parse ' + e }); }
  try { ops = ops.concat(JSON.parse(window.__mcSnapOps || '[]')); } catch (e) { return JSON.stringify({ error: 'parse snap ' + e }); }
  const P = v => (typeof v === 'string' ? JSON.parse(v) : v);
  const day = ops.find(o => o.op === 'set' && /^data\/shared\/days\/\d{4}-\d{2}-\d{2}$/.test(o.path));
  if (!day || !Array.isArray(day.data.rows)) return JSON.stringify({ error: 'no day data' });
  const D = day.data, date = D.date, F = {};
  // 車種・世代ごと。並び: 車種,世代,台数,中央値,25%,75%,年式,走行,新規,売約,売約日数,値下げ,在庫日数,30日以上
  const r = D.rows.map(u => [String(u[1]), String(u[2]), u[3], u[4], u[5], u[6], u[10], u[11], u[12], u[13], u[14], u[15], u[17], u[18], u[19]]);
  F['d/' + date + '.json'] = JSON.stringify({ d: date, r });
  // グレード別。並び: 車種,世代,グレード,台数,中央値,25%,75%,年式,走行,新規,売約,売約日数
  const g = (D.grows || []).map(x => [String(x[1]), String(x[2]), String(x[3]), x[4], x[5], x[6], x[7], x[8], x[9], x[10], x[11], x[12]]);
  if (g.length) { F['g/' + date + '.json'] = JSON.stringify({ d: date, g }); F['g/latest.json'] = F['g/' + date + '.json']; }
  // 掲載終了車。並び: 掲載終了日,物件ID,車種,世代,グレード,年式,走行,価格,掲載日数,価格変更回数,地域,計測前から,販売店
  const sold = ops.find(o => o.op === 'set' && /^data\/shared\/sold\//.test(o.path));
  if (sold && Array.isArray(sold.data.rows)) {
    const c = sold.data.cols || []; const ix = n => c.indexOf(n);
    const v = (x, n) => (ix(n) >= 0 ? x[ix(n)] : null);
    F['s/' + date + '.json'] = JSON.stringify({ d: date, rows: sold.data.rows.map(x => [v(x, '掲載終了日'), v(x, '物件ID'), String(v(x, '車種')), String(v(x, '世代')),
      v(x, '正規グレード') || v(x, 'グレード'), v(x, '年式'), v(x, '走行距離(km)'), v(x, '最終支払総額(万円)') ?? v(x, '最終価格(万円)'), v(x, '掲載日数'), v(x, '価格変更回数'), v(x, '地域'), v(x, '備考') ? 1 : 0, v(x, '店舗') || '']) });
  }
  // 長期在庫（月曜）。並び: 集計日,物件ID,車種,世代,グレード,年式,走行,初回価格,現在価格,掲載日数,計測前から,価格変更回数,地域
  const long = ops.find(o => o.op === 'set' && /^data\/shared\/long\//.test(o.path));
  if (long && Array.isArray(long.data.rows)) {
    const c = long.data.cols || []; const ix = n => c.indexOf(n);
    const v = (x, n) => (ix(n) >= 0 ? x[ix(n)] : null);
    F['long.json'] = JSON.stringify({ d: date, rows: long.data.rows.map(x => [v(x, '集計日'), v(x, '物件ID'), String(v(x, '車種')), String(v(x, '世代')), v(x, '正規グレード') || v(x, 'グレード'),
      v(x, '年式'), v(x, '走行距離(km)'), v(x, '初回価格(万円)'), v(x, '現在支払総額(万円)') ?? v(x, '現在価格(万円)'), v(x, '掲載日数'), v(x, '備考') ? 1 : 0, v(x, '価格変更回数'), v(x, '地域')]) });
  }
  // 相場モデル（毎日）
  const mdl = ops.find(o => o.op === 'set' && /^data\/shared\/models\//.test(o.path));
  if (mdl) F['model.json'] = JSON.stringify({ d: date, models: P(mdl.data.models) });
  // 掲載車一覧（毎日）。ダッシュボードと同じ「辞書＋1台1行の文字列」の形のまま
  const cars = ops.filter(o => o.op === 'set' && /^data\/shared\/cars\//.test(o.path));
  if (cars.length) F['cars.json'] = JSON.stringify({ d: date, parts: cars.map(o => ({ model: String(o.data.model), gen: String(o.data.gen), opts: P(o.data.opts), grades: P(o.data.grades), colors: P(o.data.colors), shops: P(o.data.shops || []), prefs: P(o.data.prefs || []), rows: o.data.rows })) });
  window.__mcAppFiles = F;
  // 旧版（手順の互換用）
  window.__mcAppDay = F['d/' + date + '.json']; window.__mcAppGrades = JSON.stringify({ d: date, g });
  return JSON.stringify({ date, files: Object.fromEntries(Object.entries(F).map(([k, s]) => [k, s.length])) });
})()
