# -*- coding: utf-8 -*-
"""相場の動向（news）を作る。

使い方: python3 news.py <データのフォルダ(repo)> <出力フォルダ> [--date YYYY-MM-DD] [--cars F] [--model F]
  入力: d/*.json（世代ごとの日次集計）, s/*.json（掲載終了車）, cars.json（掲載中の全車両）, model.json（相場モデル）
  出力: <出力>/n/<date>.json と <出力>/news.json（直近14日分）
  標準出力: {"date","count","top","text"}

大きな変化だけを載せる。基準:
  price  相場の上下   : 世代の支払総額の中央値が、約1週間前（窓の前日）から±5%以上（両日とも10台以上）。±10%以上は重要度2
  stock  在庫の増減   : 世代の掲載台数が約1週間前から±10台以上かつ±8%以上。±20%以上は重要度2
  sold   売れ行き     : 直近7日の掲載終了（売約推定）が前の7日より5台以上かつ1.5倍以上（前の7日が丸ごとそろってから）。2倍以上は重要度2
  cheap  安い新着     : その日の新着で、値付けタブと同じ計算の推定相場より15%以上安い（R²0.6以上・グレード3台以上）。25%以上は重要度2
  fast   早く売れた高額車: 1,500万円以上の車が掲載14日以内で掲載終了（計測開始前からの車は除く）。7日以内かつ3,000万円以上は重要度2
  cut    値下げ       : 直近7日の値下げ件数が10件以上かつ在庫の10%以上。20%以上は重要度2
"""
import json, math, os, sys, glob, datetime as dt, statistics

KIND_ORDER = ['price', 'stock', 'sold', 'cheap', 'fast', 'cut']
NK = {'cheap': '相場より安い新着', 'price': '相場の上下', 'sold': '売れ行き', 'fast': '早く売れた高額車', 'stock': '在庫の増減', 'cut': '値下げ'}
I = dict(m=0, g=1, n=2, med=3, p25=4, p75=5, y=6, km=7, nw=8, sd=9, sdd=10, cut=11, age=12, a30=13, a60=14)
FLAGS = [(1, '左ハンドル'), (2, 'ワンオーナー'), (4, '正規ディーラー'), (8, '修復歴あり')]
MIN_R2, MIN_GRADE, MIN_OPT = 0.6, 3, 10
WINDOW = 7


def fm(x):
    return f"{round(x):,}"


def man(x):
    return f"{x / 10000:.1f}万km"


def md2(d):
    return f"{int(d[5:7])}/{int(d[8:10])}"


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def dates_in(repo, sub):
    return sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(repo, sub, '20??-??-??.json')))


def is_phase(g):
    return g.endswith('前期') or g.endswith('後期')


# ---------- 掲載車と相場モデル ----------
def parse_cars(C):
    out = []
    for pt in C.get('parts', []):
        opts = pt.get('opts') or C.get('opts') or []
        for line in str(pt.get('rows', '')).split(';'):
            if not line:
                continue
            v = line.split('|')
            op = int(v[7] or 0)
            out.append(dict(
                id=v[0] if v[0][:1].isalpha() else 'AU' + v[0], model=pt['model'], gen=pt['gen'],
                gr=pt['grades'][int(v[1])], y=int(v[2]), km=int(v[3] or 0) * 100,
                p=None if v[4] == '' else float(v[4]), c=pt['colors'][int(v[5])],
                ops=[o for i, o in enumerate(opts) if op & (1 << i)], fl=int(v[8] or 0),
                days=int(v[9] or 0), pre=int(v[10] or 0)))
    return out


def gnof(md, g):
    if 'gn' in md:
        return md['gn'].get(g, 0)
    if g == md['baseGrade']:
        return md['n']
    for c in md['coef']:
        if c[0] == 'g:' + g:
            return c[2]
    return 1


def estimate(md, car):
    """Web版の値付け（pEst）と同じ計算。返り値: (推定額, 内訳[(項目, 万円)], 理由) / 出せない時は (None, None, 理由)"""
    if md['r2'] < MIN_R2:
        return None, None, 'r2'
    gr = car['gr']
    if gr != md['baseGrade'] and gnof(md, gr) < MIN_GRADE:
        return None, None, 'grade'
    C = {c[0]: c for c in md['coef']}
    y, k = car['y'], car['km']
    lp = C['切片'][1] + C['経過年数'][1] * (md['refYear'] - y) + C['走行距離(log)'][1] * math.log(1 + k / 10000)
    for g in dict.fromkeys([(md.get('gg') or {}).get(gr, gr), gr]):
        a = (md.get('ga') or {}).get(g)
        if a:
            lp += a[0] + a[1] * (md['refYear'] - y) + a[2] * math.log(1 + k / 10000)
    if gr != md['baseGrade'] and ('g:' + gr) in C:
        lp += C['g:' + gr][1]
    base = math.exp(lp)
    parts = []

    def cap(n, v):
        if n[:2] in ('f:', 'c:'):
            return max(math.log(0.9), min(math.log(1.1), v))
        return v

    def add(label, n):
        nonlocal lp
        c = C.get(n)
        if not c:
            return
        before = math.exp(lp)
        lp += cap(n, c[1])
        parts.append((label, math.exp(lp) - before))

    if car['c'] and car['c'] != md.get('baseColor'):
        add(f"色（{car['c']}）", 'c:' + car['c'])
    std = (md.get('std') or {}).get(gr, [])
    GK = (md.get('gg') or {}).get(gr, gr)
    GO = (md.get('go') or {}).get(GK)
    for o in car['ops']:
        if o in std:
            continue
        x = GO and GO.get('o', {}).get(o)
        if x:
            before = math.exp(lp)
            lp += x[0]
            parts.append((o, math.exp(lp) - before))
        else:
            add(o, 'o:' + o)
    for bit, f in FLAGS:
        if car['fl'] & bit:
            add(f, 'f:' + f)
    return math.exp(lp), [('グレード・年式・走行での基準', base)] + parts, ''


# ---------- 本体 ----------
def build(repo, date=None, cars_path=None, model_path=None):
    ddates = dates_in(repo, 'd')
    if not ddates:
        raise SystemExit('d/ にデータがありません')
    date = date or ddates[-1]
    ddates = [d for d in ddates if d <= date]
    if date not in ddates:
        raise SystemExit(f'd/{date}.json がありません')
    D = {d: {(r[0], r[1]): r for r in load(os.path.join(repo, 'd', d + '.json'))['r']} for d in ddates}
    dd = dt.date.fromisoformat(date)
    wstart = (dd - dt.timedelta(days=WINDOW - 1)).isoformat()
    win = [d for d in ddates if d >= wstart]
    prior = [d for d in ddates if d < wstart]
    base = prior[-1] if prior else ddates[0]
    today = D[date]
    items = []

    gens = [k for k in today if k[1] != '全世代' and not is_phase(k[1])]

    def series(key, col):
        return [[d, D[d][key][col]] for d in ddates if key in D[d] and D[d][key][col] is not None]

    # 相場の上下
    if base != date:
        for key in gens:
            r, b = today[key], D[base].get(key)
            if not b or r[I['med']] is None or b[I['med']] is None or r[I['n']] < 10 or b[I['n']] < 10:
                continue
            ch = r[I['med']] / b[I['med']] - 1
            if abs(ch) >= 0.05:
                up = ch > 0
                items.append(dict(kind='price', level=2 if abs(ch) >= 0.10 else 1, model=key[0], gen=key[1],
                    title=f"{key[0]} {key[1]}の相場が{abs(ch) * 100:.0f}%{'上がった' if up else '下がった'}",
                    detail=f"中央値 {fm(b[I['med']])}万円 → {fm(r[I['med']])}万円（{md2(base)}比・{r[I['n']]}台）",
                    mag=abs(ch),
                    ev=dict(facts=[['支払総額の中央値', f"{fm(r[I['med']])}万円（{md2(date)}）"],
                                   ['比べた日', f"{fm(b[I['med']])}万円（{md2(base)}）"],
                                   ['変化', f"{'+' if up else '−'}{fm(abs(r[I['med']] - b[I['med']]))}万円（{ch * 100:+.1f}%）"],
                                   ['25〜75%の範囲', f"{fm(r[I['p25']])}〜{fm(r[I['p75']])}万円"],
                                   ['掲載台数', f"{b[I['n']]}台 → {r[I['n']]}台"]],
                            chart=dict(title='支払総額の中央値', unit='万円', pts=series(key, I['med'])), tables=[],
                            how='掲載中の車の支払総額の中央値を、約1週間前と比べています。中央値は掲載車の入れ替わり（高い車・安い車の新着や売約）でも動くため、同じ条件の車の値動きとは限りません。')))
    # 在庫の増減
    if base != date:
        for key in gens:
            r, b = today[key], D[base].get(key)
            if not b or not b[I['n']]:
                continue
            dn = r[I['n']] - b[I['n']]
            rt = dn / b[I['n']]
            if abs(dn) >= 10 and abs(rt) >= 0.08:
                items.append(dict(kind='stock', level=2 if abs(rt) >= 0.20 else 1, model=key[0], gen=key[1],
                    title=f"{key[0]} {key[1]}の在庫が{abs(dn)}台{'増えた' if dn > 0 else '減った'}",
                    detail=f"{b[I['n']]}台 → {r[I['n']]}台（{md2(base)}比 {rt * 100:+.0f}%）", n=dn, mag=abs(rt),
                    ev=dict(facts=[['いまの在庫', f"{r[I['n']]}台"], ['比べた日', f"{b[I['n']]}台（{md2(base)}）"],
                                   ['直近の新規掲載', f"{sum(D[d][key][I['nw']] or 0 for d in win if key in D[d])}台"],
                                   ['直近の掲載終了', f"{sum(D[d][key][I['sd']] or 0 for d in win if key in D[d])}台"]],
                            chart=dict(title='掲載台数', unit='台', pts=series(key, I['n'])), tables=[],
                            how='カーセンサーに掲載中の台数を、約1週間前と比べています。')))
    # 売れ行き（前の7日が丸ごとそろってから）
    pstart = (dd - dt.timedelta(days=2 * WINDOW - 1)).isoformat()
    pwin = [d for d in ddates if pstart <= d < wstart]
    if len(pwin) >= WINDOW and len(win) >= WINDOW:
        for key in gens:
            a = sum(D[d][key][I['sd']] or 0 for d in win if key in D[d])
            b = sum(D[d][key][I['sd']] or 0 for d in pwin if key in D[d])
            if a - b >= 5 and a >= 1.5 * max(b, 1):
                items.append(dict(kind='sold', level=2 if a >= 2 * max(b, 1) else 1, model=key[0], gen=key[1],
                    title=f"{key[0]} {key[1]}の売れ行きが上がっている",
                    detail=f"直近7日で掲載終了{a}台（前の7日は{b}台）", n=a, mag=a / max(b, 1),
                    ev=dict(facts=[['直近7日の掲載終了', f"{a}台"], ['その前の7日', f"{b}台"], ['いまの在庫', f"{today[key][I['n']]}台"]],
                            chart=dict(title='日ごとの掲載終了', unit='台', pts=series(key, I['sd'])), tables=[],
                            how='2日続けて検索結果に出なかった車を掲載終了（売約推定）として数えています。掲載の取り下げも含みます。')))
    # 値下げ
    for key in gens:
        n = sum(D[d][key][I['cut']] or 0 for d in win if key in D[d])
        stock = today[key][I['n']] or 0
        if stock and n >= 10 and n / stock >= 0.10:
            r = today[key]
            items.append(dict(kind='cut', level=2 if n / stock >= 0.20 else 1, model=key[0], gen=key[1],
                title=f"{key[0]} {key[1]}で値下げが続いている",
                detail=f"直近{len(win)}日で値下げ{n}件（在庫{stock}台）", n=n, mag=n,
                ev=dict(facts=[['値下げ', f"{n}件（直近{len(win)}日）"], ['いまの在庫', f"{stock}台"], ['在庫に対する割合', f"{n / stock * 100:.0f}%"],
                               ['在庫の平均掲載日数（計測開始から数えた日数）', f"{r[I['age']]}日"],
                               ['掲載30日以上', f"{r[I['a30']] or 0}台"], ['掲載60日以上', f"{(r[I['a60']] if len(r) > I['a60'] else 0) or 0}台"]],
                        chart=dict(title='日ごとの値下げ件数', unit='件', pts=[[d, D[d][key][I['cut']] or 0] for d in win if key in D[d]]), tables=[],
                        how='毎朝の計測で、前日より支払総額が下がった車を値下げとして数えています。どの車が下げたかはまだ一覧に出していません。')))

    # 掲載車・相場モデル
    cars = parse_cars(load(cars_path or os.path.join(repo, 'cars.json')))
    M = load(model_path or os.path.join(repo, 'model.json'))['models']

    def near_table(model, gen, gr, y, km, exclude=None):
        same = [c for c in cars if c['model'] == model and c['gen'] == gen and c['gr'] == gr and c['id'] != exclude]
        same.sort(key=lambda c: (abs(c['y'] - y), abs(c['km'] - km)))
        same = same[:8]
        return dict(title='同じグレードの掲載中の車（年式・走行の近い順）', cols=['グレード', '年式', '走行', '価格', '色', '掲載日数'],
                    rows=[[c['gr'], f"{c['y']}年", man(c['km']), '応談' if c['p'] is None else f"{fm(c['p'])}万円", c['c'],
                           f"{c['days']}日{'以上' if c['pre'] else ''}"] for c in same], ids=[c['id'] for c in same])

    def grade_median(model, gen, gr):
        ps = [c['p'] for c in cars if c['model'] == model and c['gen'] == gen and c['gr'] == gr and c['p'] is not None]
        return (statistics.median(ps), len(ps)) if ps else (None, 0)

    # 相場より安い新着
    for c in cars:
        if c['days'] != 0 or c['pre'] or c['p'] is None:
            continue
        # 911の997・991・992は、前期・後期のフラグ（16=後期・32=前期）があればその期のモデルを使う
        B = {'997': 2009, '991': 2016, '992': 2025}.get(c['gen']) if c['model'] == '911' else None
        ph = '後期' if c['fl'] & 16 else '前期' if c['fl'] & 32 else ('後期' if c['y'] >= B else '前期') if B else ''
        mgen = c['gen'] + ph if ph and f"{c['model']}|{c['gen']}{ph}" in M else c['gen']
        md = M.get(f"{c['model']}|{mgen}")
        if not md:
            continue
        est, parts, _ = estimate(md, c)
        if not est:
            continue
        ch = c['p'] / est - 1
        if ch > -0.15:
            continue
        gm, gn = grade_median(c['model'], c['gen'], c['gr'])
        flags = [f for bit, f in FLAGS if c['fl'] & bit]
        bk = [[lab, round(v)] for lab, v in parts]
        bk = (bk + [['推定相場', round(est)]]) if len(parts) > 1 else None
        items.append(dict(kind='cheap', level=2 if ch <= -0.25 else 1, model=c['model'], gen=mgen,
            title=f"{c['model']} {c['gr']} {c['y']}年式が相場より{abs(ch) * 100:.0f}%安く新着",
            detail=f"{fm(c['p'])}万円（推定{fm(est)}万円）・{man(c['km'])}", id=c['id'], price=c['p'], est=round(est), mag=-ch,
            ev=dict(facts=[['掲載価格', f"{fm(c['p'])}万円"], ['推定相場', f"{fm(est)}万円"],
                           ['差', f"−{fm(est - c['p'])}万円（{ch * 100:.1f}%）"], ['グレード', c['gr']],
                           ['年式・走行', f"{c['y']}年・{man(c['km'])}"], ['色', c['c']],
                           ['オプション', '、'.join(c['ops']) if c['ops'] else 'なし（掲載文・写真から見つからず）'],
                           ['そのほか', '、'.join(flags) if flags else '—'],
                           ['このグレードの掲載中の中央値', f"{fm(gm)}万円（{gn}台）" if gm else '—']],
                    breakdown=bk, tables=[near_table(c['model'], c['gen'], c['gr'], c['y'], c['km'], c['id'])],
                    how=f"値付けタブと同じ計算で推定しています（{mgen}の掲載車・掲載終了車{md.get('n')}台から作った式・当てはまり R² {md['r2']}）。推定より15%以上安い新着を載せています。安い理由（修復歴・状態・記載漏れのオプションなど）は掲載ページで確かめてください。")))

    # 早く売れた高額車（その日の s/ に載った掲載終了車）
    sp = os.path.join(repo, 's', date + '.json')
    if os.path.exists(sp):
        for r in load(sp).get('rows', []):
            end, cid, model, gen, gr, y, km, price, days, _cuts, pref, pre = r[:12]
            if pre or price is None or price < 1500 or days > 14:
                continue
            g2 = gen
            gm, gn = grade_median(model, gen, gr)
            items.append(dict(kind='fast', level=2 if (days <= 7 and price >= 3000) else 1, model=model, gen=g2,
                title=f"{model} {gr} {y}年式が掲載{days}日で終了",
                detail=f"{fm(price)}万円・{man(km)}（{md2(end)}掲載終了）", id=cid, price=price, mag=price,
                ev=dict(facts=[['グレード', gr], ['年式・走行', f"{y}年・{man(km)}"], ['最後の掲載価格', f"{fm(price)}万円"],
                               ['掲載日数', f"{days}日"], ['掲載終了', md2(end)], ['地域', pref],
                               ['このグレードの掲載中の中央値', f"{fm(gm)}万円（{gn}台）" if gm else '—']],
                        tables=[near_table(model, gen, gr, y, km)],
                        how='1,500万円以上の車が、掲載から14日以内に掲載終了したものを載せています（売約推定）。計測を始める前から載っていた車は除いています。')))

    # 並べ方：重要度→種類→大きさ。安い新着は多すぎないよう8件まで
    items.sort(key=lambda it: (-it['level'], KIND_ORDER.index(it['kind']), -it.get('mag', 0)))
    cheap = [it for it in items if it['kind'] == 'cheap']
    drop = set(id(x) for x in cheap[8:])
    items = [it for it in items if id(it) not in drop]
    for it in items:
        it.pop('mag', None)
    day = dict(d=date, base=base, items=items, note='大きな変化だけを載せています（相場±5%以上、在庫±10台以上など）。')
    return day


def main():
    a = sys.argv[1:]
    opt = {}
    pos = []
    i = 0
    while i < len(a):
        if a[i].startswith('--'):
            opt[a[i][2:]] = a[i + 1]
            i += 2
        else:
            pos.append(a[i])
            i += 1
    repo = pos[0] if pos else '.'
    out = pos[1] if len(pos) > 1 else repo
    day = build(repo, opt.get('date'), opt.get('cars'), opt.get('model'))
    os.makedirs(os.path.join(out, 'n'), exist_ok=True)
    with open(os.path.join(out, 'n', day['d'] + '.json'), 'w', encoding='utf-8') as f:
        json.dump(day, f, ensure_ascii=False, separators=(',', ':'))
    # news.json：n/ の直近14日分（新しい日が先）
    days = []
    for p in sorted(glob.glob(os.path.join(out, 'n', '20??-??-??.json')), reverse=True)[:14]:
        days.append(load(p))
    with open(os.path.join(out, 'news.json'), 'w', encoding='utf-8') as f:
        json.dump(dict(d=days[0]['d'] if days else day['d'], days=days), f, ensure_ascii=False, separators=(',', ':'))
    its = day['items']
    top = its[0]['title'] if its else ''
    if its:
        lines = [f"・{it['title']}（{it['detail']}）" for it in its[:5]]
        if len(its) > 5:
            lines.append(f"ほか{len(its) - 5}件（アプリの「動向」タブで見られます）")
        text = '\n'.join(lines)
    else:
        text = '大きな変化はありませんでした'
    print(json.dumps(dict(date=day['d'], count=len(its), top=top, text=text), ensure_ascii=False))


if __name__ == '__main__':
    main()
