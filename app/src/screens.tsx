// 五個主分頁 + 景點詳細頁
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Linking } from 'react-native';
import type { Forecast, Spot } from './lib/model';
import { useApp, isPast, isMountain, pickForecast, upcomingDates, MY_ID, areaOf } from './data';
import { RankLine, StateCard, CardHead, Segment, TrendLine } from './widgets';
import {
  T, ds, Card, SectionTitle, GradePill, Score, Chip, ChipRow, SkyScene, Button, Pending, Empty, Icon, H1,
  evColor, evName, gradeColor, dayLabel, sceneFor, spotImage,
} from './theme';
import { PHOTOS } from './photos';
import { LightCard, ShareRow, WeekBest, HeatMatrix, DeltaTag, untilText } from './extras';
import { offset } from './lib/model';
import { APP_VERSION } from './update';
import { Scene3DCard } from './scene3d';
import { NightCard, ViewRank, MeteorCard, LiveCamCard, seaGrade, HitRateCard, RiskCard, DriveCard, NowcastCard, PushCard } from './unique';
import { SmartMap } from './map';
import { EventCard, ProbTiles, Conditions, SpotRow, TrendChart, PathProfile, Reasons, PeakNote, evIcon } from './parts';

export type Route = { tab: Tab; kind?: 'sunrise' | 'sunset'; detail?: { id: string; event?: 'sunrise' | 'sunset'; date?: string } };
export type Tab = 'home' | 'rank' | 'map' | 'plan' | 'me';
export type Nav = { go: (r: Route) => void; openSpot: (id: string, event?: 'sunrise' | 'sunset', date?: string) => void; back: () => void };

function Grid({ wide, children, ratio = [1, 1] }: { wide: boolean; children: React.ReactNode[]; ratio?: [number, number] }) {
  if (!wide) return <View style={{ gap: 16 }}>{children}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      <View style={{ flex: ratio[0], gap: 16, minWidth: 0 }}>{children[0]}</View>
      <View style={{ flex: ratio[1], gap: 16, minWidth: 0 }}>{children[1]}</View>
    </View>
  );
}

function Loading({ text }: { text: string }) {
  return <Card><Text style={ds.body}>{text}</Text></Card>;
}

/** 每天 × 日出／夕陽的小格表 */
function MiniWeek({ fs, today, now, onPress }: { fs: Forecast[]; today: string; now: string; onPress: (f: Forecast) => void }) {
  const dates = [...new Set(fs.map((f) => f.date))].sort();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={{ width: 36 }} />
        {dates.map((d) => <Text key={d} style={[st.mwHead]}>{dayLabel(d, today, false)}</Text>)}
      </View>
      {(['sunrise', 'sunset'] as const).map((e) => (
        <View key={e} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Text style={{ width: 36, color: evColor(e), fontSize: 12, fontWeight: '700' }}>{evName(e)}</Text>
          {dates.map((d) => {
            const f = fs.find((g) => g.date === d && g.event === e);
            if (!f) return <View key={d} style={[st.mwCell, { backgroundColor: T.bg2 }]} />;
            const c = gradeColor(f.score);
            return (
              <Pressable key={d} onPress={() => onPress(f)} accessibilityLabel={`${dayLabel(d, today)} ${evName(e)} ${f.score} 分`}
                style={[st.mwCell, { backgroundColor: c + '26', borderColor: c + '55' }, isPast(f, now) && { opacity: 0.35 }]}>
                <Text style={{ color: c, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{f.score}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/* ---------------- 景點排行 ---------------- */
type Kind = 'all' | 'sunrise' | 'sunset' | 'clouds' | 'stars' | 'night' | 'meteor';
const VIEW_KIND: Partial<Record<Kind, 'sea' | 'star' | 'view' | 'meteor'>> = { clouds: 'sea', stars: 'star', night: 'view', meteor: 'meteor' };
type Sort = 'score' | 'p_good' | 'time' | 'dist';
function useRanking(date: string, kind: Kind, area: string, sort: Sort) {
  const { spots, now, distKm } = useApp();
  return useMemo(() => spots.filter((x) => area === '全部' || areaOf(x) === area).flatMap((x) => x.forecasts
    .filter((f) => f.date === date)
    .filter((f) => (kind === 'sunrise' || kind === 'sunset' ? f.event === kind : kind === 'clouds' ? isMountain(x) && f.event === 'sunrise' : true))
    .map((f) => ({ x, f, past: isPast(f, now) })))
    .sort((a, b) => Number(a.past) - Number(b.past)
      || (kind === 'clouds' ? Number(b.f.sea_of_clouds) - Number(a.f.sea_of_clouds) : 0)
      || (sort === 'p_good' ? (b.f.p_good ?? -1) - (a.f.p_good ?? -1) : sort === 'time' ? a.f.time.localeCompare(b.f.time) : sort === 'dist' ? (distKm(a.x) ?? 1e9) - (distKm(b.x) ?? 1e9) : 0)
      || b.f.score - a.f.score),
  [spots, date, kind, now, area, sort, distKm]);
}

const AREAS = ['全部', '北部', '中部', '南部', '東部', '離島'];

export function Rank({ nav, wide, initial }: { nav: Nav; wide: boolean; initial?: 'sunrise' | 'sunset' }) {
  const { spots, sp, today, favs, toggleFav, date: d, setDate, dates, distKm } = useApp();
  const hasLoc = spots.length > 0 && distKm(spots[0]) != null;
  const [kind, setKind] = useState<Kind>(initial ?? 'all');
  const [area, setArea] = useState('全部');
  const [sort, setSort] = useState<Sort>('score');
  const rows = useRanking(d, kind, area, sort);
  const best = rows.find((r) => !r.past);
  const areas = AREAS.filter((a) => a === '全部' || spots.some((x) => areaOf(x) === a));
  const filters = (
    <Card style={{ gap: 12 }}>
      <View style={st.fRow}><Text style={st.fLbl}>日期</Text><ChipRow>{dates.map((x) => <Chip key={x} label={dayLabel(x, today)} active={x === d} onPress={() => setDate(x)} />)}</ChipRow></View>
      <View style={st.fRow}><Text style={st.fLbl}>類型</Text><ChipRow>
        <Chip label="全部" active={kind === 'all'} onPress={() => setKind('all')} accent={T.quality} />
        <Chip label="日出" icon="sunny-outline" active={kind === 'sunrise'} onPress={() => setKind('sunrise')} accent={T.sunrise} />
        <Chip label="夕陽" icon="partly-sunny-outline" active={kind === 'sunset'} onPress={() => setKind('sunset')} accent={T.sunset} />
        <Chip label="雲海" icon="layers-outline" active={kind === 'clouds'} onPress={() => setKind('clouds')} accent={T.quality} />
        <Chip label="星空" icon="star-outline" active={kind === 'stars'} onPress={() => setKind('stars')} accent={T.accent} />
        <Chip label="夜景" icon="business-outline" active={kind === 'night'} onPress={() => setKind('night')} accent="#FFC86B" />
        <Chip label="流星雨" icon="sparkles-outline" active={kind === 'meteor'} onPress={() => setKind('meteor')} accent="#B49CFF" />
      </ChipRow></View>
      <View style={st.fRow}><Text style={st.fLbl}>地區</Text><ChipRow>{areas.map((a) => <Chip key={a} label={a} active={a === area} onPress={() => setArea(a)} accent={T.accent} />)}</ChipRow></View>
      {!VIEW_KIND[kind] && <View style={st.fRow}><Text style={st.fLbl}>排序</Text>
        <Segment items={[{ key: 'score' as Sort, label: '分數' }, { key: 'p_good' as Sort, label: '很美機率' }, { key: 'time' as Sort, label: '時間' }, ...(hasLoc ? [{ key: 'dist' as Sort, label: '離我最近' }] : [])]} value={sort} onChange={setSort} />
      </View>}
    </Card>
  );
  const list = (
    <Card style={{ padding: 10 }}>
      <CardHead icon="podium" title={`${dayLabel(d, today, false)}排行`} extra={`${rows.length} 筆`} />
      {!sp.data ? <StateCard kind={sp.err ? 'error' : 'loading'} text={sp.err ?? '載入景點預測中…'} onRetry={sp.err ? sp.reload : undefined} />
        : rows.length === 0 ? <StateCard kind="empty" text="這個條件沒有符合的景點，換個日期、類型或地區試試。" /> : null}
      {rows.map((r, i) => (
        <View key={r.x.id + r.f.event} style={r.past && { opacity: 0.45 }}>
          <RankLine rank={i + 1} x={r.x} f={r.f} today={today} fav={favs.includes(r.x.id)} onFav={() => toggleFav(r.x.id)} onPress={() => nav.openSpot(r.x.id, r.f.event, r.f.date)}
            note={distKm(r.x) != null ? `直線 ${Math.round(distKm(r.x)!)} 公里` : undefined} badge={<DeltaTag x={r.x} f={r.f} />} />
          {r.past && <Text style={[ds.small, { marginLeft: 46, marginTop: -6, marginBottom: 4, color: T.dim }]}>已過</Text>}
        </View>
      ))}
    </Card>
  );
  const side = best && wide ? (
    <>
      <Pressable onPress={() => nav.openSpot(best.x.id, best.f.event, best.f.date)} accessibilityRole="button">
        <SkyScene colors={best.f.colors} height={200} image={spotImage(best.f.event, best.x).src} photo={spotImage(best.f.event, best.x).photo}>
          <Text style={st.heroKicker}>{dayLabel(d, today)} 第一名 · {evName(best.f.event)} {best.f.time}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={st.heroTitle}>{best.x.name}</Text>
              <Text style={st.heroSub}>{best.x.region} · {best.f.palette}</Text>
            </View>
            <Score value={best.f.score} size={44} />
          </View>
        </SkyScene>
      </Pressable>
      <Card>
        <SectionTitle icon="analytics-outline" title="第一名機率與信心" />
        <ProbTiles f={best.f} mountain={isMountain(best.x)} today={today} />
      </Card>
      <GradeLegend />
    </>
  ) : <GradeLegend />;
  return (
    <View style={{ gap: 16 }}>
      {filters}
      <Grid wide={wide} ratio={[7, 5]}>{VIEW_KIND[kind]
        ? [<ViewRank mode={VIEW_KIND[kind]!} date={d} area={area} onOpen={(x) => nav.openSpot(x.id, undefined, d)} />,
           kind === 'stars' || kind === 'meteor' ? <MeteorCard onOpen={(x, dd) => nav.openSpot(x.id, undefined, dd)} /> : <GradeLegend />]
        : [list, side]}</Grid>
      {!VIEW_KIND[kind] && <HeatMatrix event={kind === 'sunrise' ? 'sunrise' : 'sunset'} onOpen={(x, f) => nav.openSpot(x.id, f.event, f.date)} />}
    </View>
  );
}

function GradeLegend() {
  const items: [string, string, number][] = [['普通', '0–29', 10], ['不錯', '30–59', 40], ['很美', '60–79', 70], ['火燒雲', '80+', 90]];
  return (
    <Card>
      <SectionTitle icon="information-circle-outline" title="分數等級" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map(([g, r, s]) => (
          <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <GradePill score={s} grade={g} small /><Text style={ds.small}>{r}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/* ---------------- 地圖探索 ---------------- */
export function MapScreen({ nav, wide }: { nav: Nav; wide: boolean }) {
  const { spots, today, now, favs, online, date: d, setDate, dates } = useApp();
  const [layer, setLayer] = useState<'sunset' | 'sunrise' | 'clouds'>('sunset');
  const [sel, setSel] = useState<string | null>(null);
  const pts = useMemo(() => spots.map((x) => {
    const f = layer === 'clouds' ? (isMountain(x) ? pickForecast(x, d, 'sunrise') : undefined) : pickForecast(x, d, layer);
    return { x, f };
  }), [spots, d, layer]);
  const cur = pts.find((p) => p.x.id === sel && p.f) ?? pts.filter((p) => p.f).sort((a, b) => b.f!.score - a.f!.score)[0];
  const map = (
    <Card padded={false} style={{ padding: 12, gap: 8 }}>
      <SmartMap points={pts} selected={cur?.x.id} onSelect={setSel} height={wide ? 560 : 420} online={online}
        ray={cur?.f ? { from: [cur.x.lat, cur.x.lon], to: offset(cur.x.lat, cur.x.lon, cur.f.azimuth, 300), dots: [25, 50, 100, 150, 200, 300].map((k) => offset(cur.x.lat, cur.x.lon, cur.f!.azimuth, k)), color: evColor(cur.f.event) } : undefined} />
      <Text style={[ds.small, { color: T.dim }]}>點標記看預測。選中景點的虛線是{cur?.f ? evName(cur.f.event) : '太陽'}方向（方位 {cur?.f?.azimuth ?? '—'}°），線上的點是模型檢查低雲的 25–300 公里取樣位置。灰點＝這個圖層沒有預測。</Text>
    </Card>
  );
  const info = cur?.f ? (
    <>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={st.cardTitle}>{cur.x.name}</Text>
            <Text style={ds.small}>{cur.x.region} · {cur.x.type}{cur.x.elev >= 500 ? ` · ${cur.x.elev} m` : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Score value={cur.f.score} size={32} color={gradeColor(cur.f.score)} />
            <GradePill score={cur.f.score} grade={cur.f.grade} small />
          </View>
        </View>
        <Text style={[ds.small, { color: evColor(cur.f.event) }]}>{dayLabel(cur.f.date, today)} {evName(cur.f.event)} {cur.f.time} · {cur.f.palette}{isPast(cur.f, now) ? ' · 已過' : ''}</Text>
        <ProbTiles f={cur.f} mountain={isMountain(cur.x)} today={today} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="看詳細" icon="arrow-forward" onPress={() => nav.openSpot(cur.x.id, cur.f!.event, cur.f!.date)} style={{ flex: 1 }} />
          <Button kind="ghost" label="導航" icon="navigate-outline" onPress={() => openMaps(cur.x)} style={{ flex: 1 }} />
        </View>
      </Card>
      {wide && (
        <Card padded={false} style={{ padding: 8 }}>
          {pts.filter((p) => p.f).sort((a, b) => b.f!.score - a.f!.score).map((p, i) => (
            <SpotRow key={p.x.id} rank={i + 1} x={p.x} f={p.f!} today={today} compact fav={favs.includes(p.x.id)} onPress={() => setSel(p.x.id)} />
          ))}
        </Card>
      )}
    </>
  ) : <Empty icon="map-outline" title="沒有預測" text="這一天這個圖層沒有景點預測。" />;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 10 }}>
        <ChipRow>{dates.map((x) => <Chip key={x} label={dayLabel(x, today)} active={x === d} onPress={() => setDate(x)} />)}</ChipRow>
        <ChipRow>
          <Chip label="夕陽" icon="partly-sunny-outline" active={layer === 'sunset'} onPress={() => { setLayer('sunset'); setSel(null); }} accent={T.sunset} />
          <Chip label="日出" icon="sunny-outline" active={layer === 'sunrise'} onPress={() => { setLayer('sunrise'); setSel(null); }} accent={T.sunrise} />
          <Chip label="雲海" icon="layers-outline" active={layer === 'clouds'} onPress={() => { setLayer('clouds'); setSel(null); }} accent={T.quality} />
        </ChipRow>
      </View>
      <Grid wide={wide} ratio={[6, 5]}>{[map, info]}</Grid>
    </View>
  );
}

function openMaps(x: Spot) {
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lon}`);
}

/* ---------------- 觀測計畫 ---------------- */
export function Plan({ nav, wide }: { nav: Nav; wide: boolean }) {
  const { favs, findSpot, prefs, today, now } = useApp();
  const items = favs.map((id) => findSpot(id)).filter(Boolean) as Spot[];
  // 依提醒門檻找出未來值得出門的時段（真實預測，非推播）
  const hits = items.flatMap((x) => x.forecasts.filter((f) => !isPast(f, now) && f.score >= prefs.threshold && prefs.events[f.event]).map((f) => ({ x, f })))
    .sort((a, b) => (a.f.date + a.f.time).localeCompare(b.f.date + b.f.time));
  const left = (
    <>
      <WeekBest onOpen={(x, f) => nav.openSpot(x.id, f.event, f.date)} />
      <Card>
        <SectionTitle icon="notifications-outline" title={`達到 ${prefs.threshold} 分的時段`} />
        {items.length === 0 ? <Text style={ds.body}>先收藏景點，這裡會列出它們預測期間內達到門檻的日出夕陽。</Text>
          : hits.length === 0 ? <Text style={ds.body}>收藏的景點在預測期間內都沒有達到 {prefs.threshold} 分。可以到「我的」調低門檻。</Text>
          : hits.map(({ x, f }) => <SpotRow key={x.id + f.date + f.event} x={x} f={f} today={today} onPress={() => nav.openSpot(x.id, f.event, f.date)} />)}
        <Text style={[ds.small, { marginTop: 10 }]}>想在分數變好時收到通知，可以到景點詳細頁或「我的」訂閱推播。</Text>
      </Card>
    </>
  );
  const right = (
    <>
      {items.length === 0 && (
        <Empty icon="bookmark-outline" title="還沒有收藏的景點" text="在景點詳細頁按「加入觀測計畫」，就能在這裡追蹤接下來幾天的預測。">
          <Button label="去看景點排行" icon="trophy-outline" onPress={() => nav.go({ tab: 'rank' })} style={{ marginTop: 6 }} />
        </Empty>
      )}
      {items.map((x) => (
        <Card key={x.id} onPress={() => nav.openSpot(x.id)} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="bookmark" size={16} color={T.sunrise} />
            <Text style={[st.cardTitle, { flex: 1 }]}>{x.name}</Text>
            <Text style={ds.small}>{x.region}</Text>
          </View>
          <MiniWeek fs={x.forecasts} today={today} now={now} onPress={(f) => nav.openSpot(x.id, f.event, f.date)} />
        </Card>
      ))}
    </>
  );
  return <Grid wide={wide} ratio={[5, 6]}>{[left, right]}</Grid>;
}

/* ---------------- 我的 ---------------- */
const HELP: [string, string][] = [
  ['分數', '0–100，代表預測的景色好不好。30 以上不錯、60 以上很美、80 以上火燒雲。'],
  ['很美機率', 'ECMWF 51 組系集預報裡，有幾成算出 60 分以上；火燒雲機率是 80 分以上。這是預報之間的比例，還沒有用實際觀測校正。'],
  ['信心', '這次預測有多可靠。看兩件事：是幾天後的預報，以及 51 組預報彼此一致不一致。信心低時分數只能當參考。'],
  ['被雲遮住', '系集成員裡，太陽方向低雲太厚、把光擋住的比例。'],
  ['光路低雲', '往太陽方向 25–300 公里的低雲，越低越好，太多會擋光。'],
  ['色調', '高雲多偏粉紫、中雲多偏橘紅、空氣混濁偏暗紅。畫面上的漸層就是預測色調。'],
  ['雲海', '高山景點腳下低雲夠厚、山頂在雲層之上時判斷為成立。'],
];

export function Me({ nav, wide }: { nav: Nav; wide: boolean }) {
  const { my, prefs, setPrefs, favs, sp, findSpot } = useApp();
  const left = (
    <>
      <Card style={{ gap: 14 }}>
        <SectionTitle icon="options-outline" title="偏好設定" />
        <Row label="預設位置" value={my.loc ? my.loc.label : '—'} action={<Pressable onPress={my.locate} hitSlop={8}><Text style={st.link}>重新定位</Text></Pressable>} />
        <View style={{ gap: 8 }}>
          <Text style={st.rowLbl}>提醒門檻</Text>
          <ChipRow>{[30, 60, 80].map((v) => <Chip key={v} label={`${v} 分以上`} active={prefs.threshold === v} onPress={() => setPrefs({ threshold: v })} accent={gradeColor(v)} />)}</ChipRow>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={st.rowLbl}>關心的事件</Text>
          <ChipRow>
            <Chip label="日出" icon="sunny-outline" active={prefs.events.sunrise} onPress={() => setPrefs({ events: { ...prefs.events, sunrise: !prefs.events.sunrise } })} accent={T.sunrise} />
            <Chip label="夕陽" icon="partly-sunny-outline" active={prefs.events.sunset} onPress={() => setPrefs({ events: { ...prefs.events, sunset: !prefs.events.sunset } })} accent={T.sunset} />
          </ChipRow>
        </View>
        <Text style={[ds.small, { color: T.dim }]}>設定只存在這台裝置上，用來篩選「觀測計畫」的時段。</Text>
      </Card>
      <PushCard />
      <Card style={{ gap: 12 }}>
        <SectionTitle icon="bookmark-outline" title="收藏" />
        <Row label="已收藏景點" value={`${favs.length} 個`} action={<Pressable onPress={() => nav.go({ tab: 'plan' })} hitSlop={8}><Text style={st.link}>前往觀測計畫</Text></Pressable>} />
        <Row label="帳號同步" value="尚未開放" />
        <Pending text="收藏目前只存在這台裝置，跨裝置同步需要帳號系統" />
      </Card>
    </>
  );
  const right = (
    <>
      <Card style={{ gap: 10 }}>
        <SectionTitle icon="help-circle-outline" title="怎麼看預測" />
        {HELP.map(([h, t]) => <Text key={h} style={ds.body}><Text style={{ color: T.fg, fontWeight: '700' }}>{h}　</Text>{t}</Text>)}
      </Card>
      <HitRateCard />
      <GradeLegend />
      <Card style={{ gap: 8 }}>
        <SectionTitle icon="server-outline" title="資料來源" />
        <Text style={ds.body}>Open-Meteo（ECMWF IFS 0.25°、ECMWF 51 成員系集、CAMS 空氣品質）。景點每 6 小時更新，你所在位置由裝置即時計算。</Text>
        {sp.data && <Text style={ds.small}>景點更新時間 {sp.data.generated_at.slice(0, 16).replace('T', ' ')} · 模型 {sp.data.model}{sp.data.model_version ? ` · 版本 ${sp.data.model_version}` : ''}</Text>}
        <Text style={ds.small}>標示「示意插圖」的景觀圖不是景點實景；圖片上疊的色調與色條才是當天的預測色調。地圖底圖 © OpenStreetMap 貢獻者。</Text>
        <Text style={ds.small}>景點實景照片（Wikimedia Commons，點擊查看原圖與授權）：</Text>
        {Object.entries(PHOTOS).map(([id, ph]) => (
          <Pressable key={id} accessibilityRole="link" onPress={() => Linking.openURL(ph.page)}>
            <Text style={[ds.small, { color: T.accent }]}>{findSpot(id)?.name ?? id}：{ph.title} · {ph.artist} · {ph.license}</Text>
          </Pressable>
        ))}
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://greathankyun.github.io/skyline/privacy.html')}>
            <Text style={[ds.small, { color: T.accent }]}>隱私權政策</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://greathankyun.github.io/skyline/support.html')}>
            <Text style={[ds.small, { color: T.accent }]}>支援與意見回報</Text>
          </Pressable>
        </View>
        <Text style={ds.small}>天際 Skyline v{APP_VERSION}</Text>
      </Card>
    </>
  );
  return <Grid wide={wide}>{[left, right]}</Grid>;
}

function Row({ label, value, action }: { label: string; value: string; action?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[st.rowLbl, { flex: 1 }]}>{label}</Text>
      <Text style={ds.small}>{value}</Text>
      {action}
    </View>
  );
}

/* ---------------- 景點詳細頁 ---------------- */
export function Detail({ id, event, date, nav, wide }: { id: string; event?: 'sunrise' | 'sunset'; date?: string; nav: Nav; wide: boolean }) {
  const { findSpot, favs, toggleFav, today, now } = useApp();
  const x = findSpot(id);
  const [ev, setEv] = useState<'sunrise' | 'sunset' | undefined>(event);
  const [d, setD] = useState<string | undefined>(date);
  const [tabSel, setTab] = useState<DTab>('today');
  if (!x) return <Empty icon="alert-circle-outline" title="找不到這個景點" text="資料可能還在載入，請稍後再試。"><Button label="返回" onPress={nav.back} /></Empty>;
  const events = x.events.filter((e) => x.forecasts.some((f) => f.event === e));
  const e = ev && events.includes(ev) ? ev : (x.forecasts.find((f) => !isPast(f, now))?.event ?? events[0]);
  const series = x.forecasts.filter((f) => f.event === e).sort((a, b) => a.date.localeCompare(b.date));
  const f = series.find((g) => g.date === d) ?? series.find((g) => !isPast(g, now)) ?? series[0];
  if (!f) return null;
  const fav = favs.includes(x.id);
  const mountain = isMountain(x);
  const hero = (
    <SkyScene colors={f.colors} height={wide ? 300 : 240} image={spotImage(f.event, x).src} photo={spotImage(f.event, x).photo}>
      <View style={{ gap: 6 }}>
        <Text style={st.heroKicker}>{x.region} · {x.type}{x.elev >= 500 ? ` · 海拔 ${x.elev} m` : ''}</Text>
        <Text style={[st.heroTitle, { fontSize: 28 }]}>{x.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.heroSub}>{dayLabel(f.date, today)} {evName(f.event)} {f.time} · 方位 {f.azimuth}°{untilText(f, now) ? ` · ${untilText(f, now)}` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
              <GradePill score={f.score} grade={f.grade} />
              <Text style={st.heroSub}>{f.palette}</Text>
            </View>
          </View>
          <Score value={f.score} size={52} />
        </View>
      </View>
    </SkyScene>
  );
  const actions = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button kind={fav ? 'ghost' : 'primary'} label={fav ? '已加入觀測計畫' : '加入觀測計畫'} icon={fav ? 'heart' : 'heart-outline'} onPress={() => toggleFav(x.id)} style={{ flex: 1 }} />
      <Button kind={fav ? 'primary' : 'ghost'} label="導航前往" icon="navigate" onPress={() => openMaps(x)} style={{ flex: 1 }} />
    </View>
  );
  const evChips = events.length > 1 ? (
    <ChipRow>{events.map((k) => <Chip key={k} label={evName(k)} icon={evIcon(k)} active={k === e} onPress={() => setEv(k)} accent={evColor(k)} />)}</ChipRow>
  ) : null;
  const summary = (
    <Card>
      <CardHead icon="checkmark-done-outline" title={`${dayLabel(f.date, today, false)}${evName(f.event)}預測重點`} />
      <Reasons f={f} />
    </Card>
  );
  const probs = (
    <Card>
      <CardHead icon="star" title="機率與信心" />
      <ProbTiles f={f} mountain={mountain} today={today} />
    </Card>
  );
  const trend = (
    <Card>
      <CardHead icon="bar-chart" title={`${series.length} 日${evName(e)}評分趨勢`} />
      <TrendLine fs={series} today={today} onOpen={(g) => setD(g.date)} />
      <View style={{ marginTop: 10 }}><ChipRow>{series.map((g) => <Chip key={g.date} label={dayLabel(g.date, today, false)} active={g.date === f.date} onPress={() => setD(g.date)} />)}</ChipRow></View>
    </Card>
  );
  const cond = (
    <Card>
      <CardHead icon="cloudy" title="觀賞條件" />
      <Conditions f={f} />
    </Card>
  );
  const path = (
    <Card>
      <CardHead icon="navigate-circle-outline" title="往太陽方向的低雲" />
      <PathProfile f={f} />
    </Card>
  );
  const shoot = <ShootTips f={f} x={x} />;
  const light = <LightCard x={x} f={f} />;
  const night = <NightCard x={x} date={f.date} />;
  const risk = <RiskCard x={x} date={f.date} />;
  const hitrate = x.id === MY_ID ? null : <HitRateCard x={x} />;
  const drive = x.id === MY_ID ? null : <DriveCard x={x} f={f} />;
  const nowcast = f.date === today ? <NowcastCard x={x} f={f} /> : null;
  const live = <LiveCamCard x={x} />;
  const scene3d = <Scene3DCard x={x} f={f} wide={wide} />;
  const push = x.id === MY_ID ? null : <PushCard spot={x} />;
  const shareRow = <ShareRow x={x} f={f} />;
  const history = (
    <Card>
      <CardHead icon="images-outline" title="歷史實況" />
      <StateCard kind="empty" text="尚未啟用：需要使用者回報實際天空的照片與評分，並有後端儲存，之後才能顯示這個景點過去的實況。" />
    </Card>
  );
  if (wide) {
    const left = <>{hero}{evChips}{scene3d}{actions}{shareRow}{live}{summary}{probs}{drive}{nowcast}{risk}{shoot}</>;
    const right = <>{trend}{light}{night}{hitrate}{cond}{path}{push}{history}</>;
    return <Grid wide ratio={[6, 5]}>{[left, right]}</Grid>;
  }
  const tabs: { key: DTab; label: string }[] = [
    { key: 'today', label: `${dayLabel(f.date, today, false)}預測` },
    { key: 'trend', label: `${series.length} 日趨勢` },
    { key: 'shoot', label: '光線與拍攝' },
    { key: 'night', label: '夜景星空' },
    { key: 'history', label: '歷史實況' },
  ];
  return (
    <View style={{ gap: 14 }}>
      {hero}
      {evChips}
      {scene3d}
      <Segment items={tabs.map((t) => ({ ...t, color: T.sunset }))} value={tabSel} onChange={setTab} />
      {tabSel === 'today' && <>{live}{probs}{summary}{drive}{nowcast}{risk}{cond}</>}
      {tabSel === 'trend' && <>{trend}{hitrate}{path}{push}</>}
      {tabSel === 'shoot' && <>{light}{shoot}</>}
      {tabSel === 'night' && night}
      {tabSel === 'history' && history}
      {actions}
      {shareRow}
    </View>
  );
}

type DTab = 'today' | 'trend' | 'shoot' | 'night' | 'history';
const DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
const addMin = (hhmm: string, m: number) => {
  const [h, mi] = hhmm.split(':').map(Number);
  const t = (h * 60 + mi + m + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** 拍攝建議：全部由既有預測欄位組成（時間、方位、最佳時段、色調、雲海、起霧） */
function ShootTips({ f, x }: { f: Forecast; x: Spot }) {
  const dir = DIRS[Math.round(f.azimuth / 45) % 8];
  const [a, b] = f.peak;
  const start = addMin(f.time, Math.min(a, b)), end = addMin(f.time, Math.max(a, b));
  const items: { icon: any; title: string; text: string }[] = [
    { icon: 'time-outline', title: '最佳時段', text: `${start}–${end}（${evName(f.event)} ${f.time}）。建議提前 30 分鐘到場架設。` },
    { icon: 'compass-outline', title: '拍攝方向', text: `太陽位在方位 ${f.azimuth}°，大約是${dir}方，鏡頭朝這個方向。` },
    { icon: 'color-palette-outline', title: '預期色調', text: `${f.palette}。${f.clouds.high > f.clouds.mid ? '高雲較多，容易出現粉紫色。' : f.clouds.mid >= 20 ? '中雲較多，容易出現橘紅色。' : '雲量少，多半是乾淨的漸層。'}` },
  ];
  if (f.sea_score != null) items.push({ icon: 'layers-outline', title: '雲海', text: `雲海指數 ${f.sea_score}（${seaGrade(f.sea_score)}）。${f.sea_score >= 45 ? '腳下低雲夠厚，可以準備廣角與長焦拍雲海、雲瀑。' : '低雲不足、上方有雲或山頂可能在雲裡。'}` });
  else if (isMountain(x)) items.push({ icon: 'layers-outline', title: '雲海', text: f.sea_of_clouds ? '腳下低雲夠厚，條件成立，可以準備廣角拍雲海。' : '低雲不足或可能起霧，雲海條件不成立。' });
  if (f.fog) items.push({ icon: 'water-outline', title: '起霧', text: '清晨可能起霧，前景能見度會變低。' });
  if (f.p_blocked != null && f.p_blocked >= 50) items.push({ icon: 'cloud-outline', title: '被雲遮住的風險', text: `有 ${f.p_blocked}% 的系集成員算出光線會被遠方低雲擋住，出發前再看一次預測。` });
  return (
    <Card>
      <CardHead icon="camera-outline" title="拍攝建議" />
      <View style={{ gap: 12 }}>
        {items.map((it) => (
          <View key={it.title} style={{ flexDirection: 'row', gap: 10 }}>
            <Icon name={it.icon} size={18} color={T.sunrise} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: T.fg, fontWeight: '700', fontSize: 14 }}>{it.title}</Text>
              <Text style={ds.body}>{it.text}</Text>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function PageTitle({ title, sub, onBack, right }: { title: string; sub?: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
      {onBack && (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="返回" style={st.back} hitSlop={8}>
          <Icon name="chevron-back" size={20} color={T.fg} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <H1 style={onBack ? { fontSize: 20 } : undefined}>{title}</H1>
        {sub && <Text style={[ds.small, { marginTop: 2 }]}>{sub}</Text>}
      </View>
      {right}
    </View>
  );
}

const st = StyleSheet.create({
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locTxt: { color: T.muted, fontSize: 13, flex: 1 },
  link: { color: T.sunrise, fontSize: 13, fontWeight: '600' },
  heroKicker: { color: 'rgba(238,242,248,0.8)', fontSize: 12.5, fontWeight: '600', marginBottom: 4 },
  heroTitle: { color: T.fg, fontSize: 22, fontWeight: '800' },
  heroSub: { color: 'rgba(238,242,248,0.78)', fontSize: 13 },
  cardTitle: { color: T.fg, fontSize: 17, fontWeight: '800' },
  rowLbl: { color: T.fg, fontSize: 14, fontWeight: '600' },
  mwHead: { flex: 1, textAlign: 'center', color: T.muted, fontSize: 12 },
  mwCell: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  fRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  fLbl: { color: T.muted, fontSize: 13, width: 32 },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: T.line },
});
