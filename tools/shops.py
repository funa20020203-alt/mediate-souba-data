#!/usr/bin/env python3
"""販売店ごとの集計 v1（Mediate Cars ポルシェ相場）

使い方: python3 tools/shops.py <repo> [<出力先フォルダ>]
  入力: <repo>/cars.json（掲載中。v7 以降は行の末尾に 販売店番号|地域番号）
        <repo>/s/*.json（掲載終了車。行の index 12 が販売店名）
        <repo>/model.json（相場モデル。news.py の estimate と同じ計算で値付けの高い・安いを出す）
        <repo>/d/*.json（日付の一覧だけ使う）
        <repo>/shops_hist.json（店ごとの実際の掲載台数。毎回その日の分を足して書き戻す）
  出力: <出力先>/shops.json、<repo>/shops_hist.json
  在庫の推移 h は、shops_hist.json にある日はその実数、無い日（記録を始める前）は
  掲載中の車の掲載日数と掲載終了車の終了日から逆算した台数。

shops.json の形:
  d: 日付, own: 自店名, dates: 在庫推移の日付, mkt: 市場全体の目安,
  shops: [{n 店名, pf 地域, pc ポルシェセンターか, a 掲載中, ms {車種: 台数}, nw7 直近7日の新規, sd7 直近7日の掲載終了,
           sd 計測開始からの掲載終了, sdd 掲載終了までの日数（中央値・計測前からの車を除く）, sdn その台数,
           r 値付け（相場モデルの推定に対する価格の中央値の比 − 1）, rn その台数, avg 平均価格, h [日ごとの掲載台数],
           c [[id, 車種, 世代, グレード, 年式, 走行km, 価格, 推定額, 掲載日数, 計測前から]],
           s [[終了日, id, 車種, 世代, グレード, 年式, 走行km, 価格, 掲載日数, 計測前から]]}]
  （掲載中も掲載終了も無い店は出さない。並びは掲載中の多い順）
"""
import datetime as dt
import glob
import json
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from news import estimate, load  # noqa: E402

OWN = 'ＭＥＤＩＡＴＥＣＡＲＳ メディエイトカーズ'
PHASE_B = {'997': 2009, '991': 2016, '992': 2025}


def parse_cars_shop(C):
    out = []
    for pt in C.get('parts', []):
        opts = pt.get('opts') or []
        shops, prefs = pt.get('shops') or [], pt.get('prefs') or []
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
                days=int(v[9] or 0), pre=int(v[10] or 0),
                sh=shops[int(v[11])] if len(v) > 11 and v[11] != '' and int(v[11]) >= 0 else '',
                pf=prefs[int(v[12])] if len(v) > 12 and v[12] != '' and int(v[12]) >= 0 else ''))
    return out


def model_for(M, c):
    B = PHASE_B.get(c['gen']) if c['model'] == '911' else None
    ph = '後期' if c['fl'] & 16 else '前期' if c['fl'] & 32 else ('後期' if c['y'] >= B else '前期') if B else ''
    mg = c['gen'] + ph if ph and f"{c['model']}|{c['gen']}{ph}" in M else c['gen']
    return M.get(f"{c['model']}|{mg}")


def build(repo):
    C = load(os.path.join(repo, 'cars.json'))
    date = C.get('d')
    cars = parse_cars_shop(C)
    M = load(os.path.join(repo, 'model.json'))['models']
    dates = sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(repo, 'd', '20??-??-??.json')))
    dates = [d for d in dates if d <= date]
    first = dates[0]
    D = lambda s: dt.date.fromisoformat(s)  # noqa: E731
    d0 = D(date)
    w7 = (d0 - dt.timedelta(days=6)).isoformat()

    # 掲載終了車（同じ車が複数日の s/ に出たら最後の1件）
    sold = {}
    for f in sorted(glob.glob(os.path.join(repo, 's', '20??-??-??.json'))):
        for r in load(f)['rows']:
            if r[0] <= date:
                sold[r[1]] = r
    S = {}
    def shop(n):
        if n not in S:
            S[n] = dict(n=n, pfs={}, c=[], s=[], fs=[])
        return S[n]

    ratios_all = []
    for c in cars:
        if not c['sh']:
            continue
        o = shop(c['sh'])
        o['pfs'][c['pf']] = o['pfs'].get(c['pf'], 0) + 1
        est = None
        md = model_for(M, c)
        if md and c['p'] is not None:
            e, _, _ = estimate(md, c)
            if e:
                est = round(e, 1)
                ratios_all.append(c['p'] / e)
        fs = (d0 - dt.timedelta(days=c['days'])).isoformat()
        o['c'].append([c['id'], c['model'], c['gen'], c['gr'], c['y'], c['km'], c['p'], est, c['days'], c['pre']])
        o['fs'].append((fs if not c['pre'] else '0000', '9999'))
    for r in sold.values():
        n = r[12] if len(r) > 12 else ''
        if not n:
            continue
        o = shop(n)
        if r[10]:
            o['pfs'][r[10]] = o['pfs'].get(r[10], 0) + 1
        o['s'].append([r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[11]])
        fs = (D(r[0]) - dt.timedelta(days=r[8] or 0)).isoformat()
        o['fs'].append((fs if not r[11] else '0000', r[0]))

    hp = os.path.join(repo, 'shops_hist.json')
    hist = load(hp) if os.path.exists(hp) else {}
    hist[date] = {o['n']: len(o['c']) for o in S.values() if o['c']}
    with open(hp, 'w', encoding='utf-8') as f:
        json.dump(hist, f, ensure_ascii=False, separators=(',', ':'))
    out = []
    for o in S.values():
        ms = {}
        for x in o['c']:
            ms[x[1]] = ms.get(x[1], 0) + 1
        rs = [x[6] / x[7] for x in o['c'] if x[6] is not None and x[7]]
        sdays = [x[8] for x in o['s'] if not x[9] and x[8] is not None]
        ps = [x[6] for x in o['c'] if x[6] is not None]
        h = [hist[d].get(o['n'], 0) if d in hist else sum(1 for a, b in o['fs'] if a <= d <= b) for d in dates]
        nw7 = sum(1 for x in o['c'] if not x[9] and x[8] <= 6) + sum(1 for x in o['s'] if not x[9] and (D(x[0]) - dt.timedelta(days=x[8] or 0)).isoformat() >= w7)
        pf = max(o['pfs'].items(), key=lambda kv: kv[1])[0] if o['pfs'] else ''
        o['c'].sort(key=lambda x: (x[1], x[2], -(x[6] or 0)))
        o['s'].sort(key=lambda x: x[0], reverse=True)
        out.append(dict(
            n=o['n'], pf=pf, pc=1 if 'ポルシェセンター' in o['n'] else 0, a=len(o['c']), ms=ms,
            nw7=nw7, sd7=sum(1 for x in o['s'] if x[0] >= w7), sd=len(o['s']),
            sdd=round(statistics.median(sdays), 1) if sdays else None, sdn=len(sdays),
            r=round(statistics.median(rs) - 1, 4) if rs else None, rn=len(rs),
            avg=round(statistics.mean(ps), 1) if ps else None, h=h, c=o['c'], s=o['s']))
    out.sort(key=lambda x: (-x['a'], -x['sd'], x['n']))
    sd_all = [x[8] for o in S.values() for x in o['s'] if not x[9] and x[8] is not None]
    mkt = dict(a=sum(o['a'] for o in out), shops=sum(1 for o in out if o['a']),
               r=round(statistics.median(ratios_all) - 1, 4) if ratios_all else None,
               sdd=round(statistics.median(sd_all), 1) if sd_all else None, sd=sum(o['sd'] for o in out),
               since=first, real=sorted(d for d in hist if d in dates))
    return dict(d=date, own=OWN, dates=dates, mkt=mkt, shops=out)


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else '.'
    dst = sys.argv[2] if len(sys.argv) > 2 else repo
    res = build(repo)
    p = os.path.join(dst, 'shops.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
    own = next((o for o in res['shops'] if o['n'] == OWN), None)
    print(json.dumps(dict(d=res['d'], shops=len(res['shops']), active=res['mkt']['a'], bytes=os.path.getsize(p),
                          own=None if not own else dict(a=own['a'], sd=own['sd'], r=own['r'], sdd=own['sdd'])),
                     ensure_ascii=False))


if __name__ == '__main__':
    main()
