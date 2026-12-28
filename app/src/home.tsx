// 首頁：先看日出／夕陽兩個入口，再看推薦景點與趨勢，其餘收在「更多探索」
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Forecast, Spot } from './lib/model';
import { useApp, isPast, pickForecast, MY_ID } from './data';
import { T, ds, Card, GradePill, Icon, evColor, evName, dayLabel, spotImage, type IconName } from './theme';
import { TrendLine, RankLine, StateCard, CardHead, LinkBtn, Segment } from './widgets';
import { untilText } from './extras';
import { TonightCard, SeasonCard, LiveHubCard } from './unique';
import { confidence } from './lib/confidence';
import type { Nav } from './screens';

export type Size = 'xl' | 'lg' | 'md' | 'sm';
type Ev = 'sunrise' | 'sunset';
/** 資料還沒到（載入中）、載入失敗、或真的沒有：三種情況分開顯示，不要一律寫「資料不足」 */
type Load = { loading: boolean; err: string | null; retry?: () => void };
function Missing({ load, empty }: { load: Load; empty: string }) {
  if (load.loading) return <StateCard kind="loading" text="載入預測中…" />;
  // 錯誤訊息與重試鈕已在頁首顯示一次，卡片內只簡短說明，避免整頁重複
  if (load.err) return <Text style={[ds.body, { color: T.dim }]}>暫時取不到資料，可按上方「重試」。</Text>;
  return <Text style={[ds.body, { color: T.dim }]}>{empty}</Text>;
}

/** 依日期取各景點某事件的排行；已結束的場次不推薦 */
function useDayRanking(date: string, event?: Ev) {
  const { spots, now } = useApp();
  return useMemo(() => spots
    .map((x) => ({ x, f: pickForecast(x, date, event) }))
    .filter((r): r is { x: Spot; f: Forecast } => !!r.f && !isPast(r.f, now))
    .sort((a, b) => b.f.score - a.f.score), [spots, date, event, now]);
}

/** 日出／夕陽入口卡：分數、機率、信心分開標示，底部固定一顆實心按鈕 */
function SunCard({ f, event, spot, today, past, pick, onPress, small, row, load }: { row?: boolean; load: Load; f?: Forecast; event: Ev; spot: Spot | null; today: string; past?: boolean; pick?: string; onPress?: () => void; small?: boolean }) {
  const { now } = useApp();
  const c = evColor(event), name = evName(event);
  const soon = f && !past && !(small && row) ? untilText(f, now) : null;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={f ? `查看${name}預測：${f.time}，${f.score} 分，${f.grade}${f.p_good != null ? `，很美機率 ${f.p_good}%` : ''}，預報${confidence(f, today).label}${past ? '，已結束' : pick ? `，${pick}` : ''}` : `${name}預測`}
      style={({ hovered, pressed }: any) => [st.sun, row && { flexBasis: 0 }, { borderColor: c + '59' }, (hovered || pressed) && !!onPress && { borderColor: c, backgroundColor: T.card2 }]}>
      <View style={[st.sunTop, small && { height: 64, paddingHorizontal: 14 }]}>
        <Image source={spotImage(event, spot).src} style={{ position: 'absolute', top: 0, left: '-4%', width: '104%', height: '100%' }} resizeMode="cover" />
        <LinearGradient colors={['rgba(9,13,24,0.82)', 'rgba(9,13,24,0.25)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        <Icon name={event === 'sunrise' ? 'sunny' : 'partly-sunny'} size={small ? 24 : 30} color={c} />
        <Text style={[st.sunName, { color: c }, small && { fontSize: 21 }]}>{name}</Text>
        {f && <Text style={[st.sunTime, small && { fontSize: 24 }]}>{f.time}</Text>}
        <View style={{ flex: 1 }} />
        {(past || pick || soon) && (
          <Text style={[st.sunTag, pick && !past ? { backgroundColor: c, color: T.bg, fontWeight: '700' } : null]} numberOfLines={1}>{past ? '已結束' : pick ?? soon}</Text>
        )}
      </View>
      <View style={[st.sunBody, small && { padding: 14, gap: 12 }]}>
        {!f ? (
          spot && !spot.events.includes(event)
            ? <Text style={ds.body}>{`${spot.name}不在${name}觀賞方向，沒有這項預測。`}</Text>
            : <Missing load={load} empty={`這一天還沒有${name}預測，可以換一天看看。`} />
        ) : (
          <>
            <View style={st.facts}>
              <View style={{ flex: 1.3, gap: 2 }}>
                <Text style={ds.small}>分數</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[st.sunScore, small && { fontSize: 32, lineHeight: 38 }]}>{f.score}</Text>
                  <View><GradePill score={f.score} grade={f.grade} /></View>
                </View>
              </View>
              {f.p_good != null && (
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={ds.small}>很美機率</Text>
                  <Text style={[st.fact, small && { lineHeight: 38 }]}>{f.p_good}%</Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ds.small}>預報信心</Text>
                <Text style={[st.fact, small && { lineHeight: 38 }]}>{confidence(f, today).label.replace('信心', '')}</Text>
              </View>
            </View>
            <View style={[st.cta, past ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: c + '80' } : { backgroundColor: c }]}>
              <Text style={[st.ctaTxt, past && { color: c }]}>查看{name}預測</Text>
              <Icon name="arrow-forward" size={18} color={past ? c : T.bg} />
            </View>
          </>
        )}
      </View>
    </Pressable>
  );
}

/** 頁首一句話結論：直接講日出還是夕陽，取代原本的「最高分」卡 */
function verdict(day: string, rise: Forecast | undefined, set: Forecast | undefined, now: string): { title: string; sub?: string; pick?: Ev } {
  const all = [rise, set].filter((f): f is Forecast => !!f);
  if (!all.length) return { title: `${day}日出與夕陽` };
  const left = all.filter((f) => !isPast(f, now));
  if (!left.length) return { title: `${day}的${all.map((f) => evName(f.event)).join('、')}已結束`, sub: '可以從上方日期改看其他天' };
  if (left.length === 1) {
    const f = left[0];
    return { title: `${day}${all.length > 1 ? '接下來是' : ''}${evName(f.event)} ${f.time}`, sub: `${f.score} 分，${f.grade}` };
  }
  const [a, b] = [...left].sort((x, y) => y.score - x.score);
  const cmp = `${evName(a.event)} ${a.score} 分，${evName(b.event)} ${b.score} 分`;
  if (a.score < 30) return { title: `${day}日出、夕陽都普通`, sub: cmp };
  if (a.score === b.score) return { title: `${day}日出、夕陽同分`, sub: cmp };
  return { title: `${day}較推薦${evName(a.event)}`, sub: cmp, pick: a.event as Ev };
}

type Panel = 'live' | 'views' | 'season';
/** 更多探索：次要內容預設收起，點了才展開 */
function Explore({ nav, date, cols }: { nav: Nav; date: string; cols: 2 | 4 }) {
  const [on, setOn] = useState<Panel | null>(null);
  const openView = (x: Spot, d: string) => nav.openSpot(x.id, undefined, d);
  const items: { key: Panel | 'map'; icon: IconName; label: string; sub: string; color: string }[] = [
    { key: 'live', icon: 'videocam', label: '即時畫面', sub: '景點公開直播', color: T.danger },
    { key: 'views', icon: 'moon', label: '夜間與雲海', sub: '星空、雲海', color: T.accent },
    { key: 'season', icon: 'leaf', label: '季節景觀', sub: '花季、楓紅', color: T.quality },
    { key: 'map', icon: 'map', label: '景點地圖', sub: '在地圖上看分數', color: T.sunrise },
  ];
  return (
    <View style={{ gap: 12 }}>
      <Text style={st.secTitle}>更多探索</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {items.map((it) => {
          const open = it.key === on;
          return (
            <Pressable key={it.key} onPress={() => (it.key === 'map' ? nav.go({ tab: 'map' }) : setOn(open ? null : it.key))} accessibilityRole="button" accessibilityState={it.key === 'map' ? undefined : { expanded: open }}
              style={({ hovered }: any) => [st.tile, { flexBasis: cols === 4 ? '22%' : '45%' }, (open || hovered) && { borderColor: it.color }]}>
              <Icon name={it.icon} size={22} color={it.color} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.tileTxt} numberOfLines={1}>{it.label}</Text>
                <Text style={ds.small} numberOfLines={1}>{it.sub}</Text>
              </View>
              <Icon name={it.key === 'map' ? 'chevron-forward' : open ? 'chevron-up' : 'chevron-down'} size={16} />
            </Pressable>
          );
        })}
      </View>
      {on === 'live' && <LiveHubCard onOpen={(x) => nav.openSpot(x.id, undefined, date)} />}
      {on === 'views' && <TonightCard onOpen={openView} />}
      {on === 'season' && <SeasonCard onOpen={openView} />}
    </View>
  );
}

function TrendCard({ spot, today, onOpen, load, wide, first }: { first: Ev; load: Load; spot: Spot | null; today: string; onOpen: (f: Forecast) => void; wide: boolean }) {
  const evs = (spot?.events ?? ['sunset', 'sunrise']) as Ev[];
  const [ev, setEv] = useState<Ev | null>(null);
  const want = ev ?? first;
  const e = evs.includes(want) ? want : evs[0];
  const fs = (spot?.forecasts ?? []).filter((f) => f.event === e).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <Card style={wide ? { flex: 1, minWidth: 0 } : undefined}>
      <CardHead icon="bar-chart" title={fs.length ? `未來 ${fs.length} 日預測趨勢` : "預測趨勢"} right={evs.length > 1 ? (
        <Segment items={[{ key: 'sunrise' as Ev, label: '日出', color: T.sunrise }, { key: 'sunset' as Ev, label: '夕陽', color: T.sunset }]} value={e} onChange={setEv} />
      ) : undefined} />
      {fs.length === 0 ? <Missing load={load} empty="目前沒有這個地點的趨勢資料。" /> : <TrendLine fs={fs} today={today} onOpen={onOpen} />}
    </Card>
  );
}

export function Home({ nav, size }: { nav: Nav; size: Size }) {
  const app = useApp();
  const { placeSpot: spot, date, today, now, my, sp, favs, toggleFav } = app;
  const fs = spot?.forecasts ?? [];
  const rise = fs.find((f) => f.date === date && f.event === 'sunrise');
  const set = fs.find((f) => f.date === date && f.event === 'sunset');
  const day = dayLabel(date, today, false);
  const v = verdict(day, rise, set, now);
  const [rankPick, setRankPick] = useState<Ev | null>(null);
  // 沒手動選過時，排行跟著接下來還看得到、分數較高的那一場
  const next = [set, rise].filter((f): f is Forecast => !!f && !isPast(f, now)).sort((a, b) => b.score - a.score)[0];
  const rankEv: Ev = rankPick ?? (next?.event as Ev | undefined) ?? 'sunset';
  const tomorrow = app.dates.find((d) => d > today);
  const ranking = useDayRanking(date, rankEv).slice(0, 3);
  const open = (f: Forecast) => nav.openSpot(spot?.id ?? MY_ID, f.event, f.date);

  const loading = !spot && (app.place === MY_ID ? !my.err : !sp.err);
  const errorTxt = !spot ? (app.place === MY_ID ? my.err : sp.err) : null;
  const load: Load = { loading: loading || (app.place === MY_ID && my.busy && !spot), err: errorTxt ?? null, retry: app.place === MY_ID ? my.reload : sp.reload };
  const small = size === 'sm', wide = size === 'xl' || size === 'lg';
  const G = size === 'xl' ? 20 : small ? 12 : 16;

  const card = (event: Ev, f?: Forecast) => (
    <SunCard f={f} event={event} spot={spot} today={today} past={!!f && isPast(f, now)} pick={v.pick === event ? `${day}較推薦` : undefined} onPress={f ? () => open(f) : undefined} small={!wide} row={!small} load={load} />
  );
  const reco = (
    <Card style={wide ? { flex: 1.25, minWidth: 0 } : undefined}>
      <CardHead icon="trophy" title={`${day}推薦景點`} right={<LinkBtn label="完整排行" onPress={() => nav.go({ tab: 'rank', kind: rankEv })} />} />
      <View style={{ marginBottom: 8 }}>
        <Segment items={[{ key: 'sunrise' as Ev, label: '日出', color: T.sunrise }, { key: 'sunset' as Ev, label: '夕陽', color: T.sunset }]} value={rankEv} onChange={setRankPick} />
      </View>
      {!sp.data ? <StateCard kind={sp.err ? 'error' : 'loading'} text={sp.err ?? '載入景點預測中…'} onRetry={sp.err ? sp.reload : undefined} /> :
        ranking.length === 0 ? (
          <View style={{ gap: 8 }}>
            <StateCard kind="empty" text={date === today ? `今天的${evName(rankEv)}都已結束。` : '這一天沒有景點預測。'} />
            {date === today && tomorrow && <LinkBtn label={`看明天的${evName(rankEv)}`} onPress={() => { setRankPick(rankEv); app.setDate(tomorrow); }} />}
          </View>
        ) :
        ranking.map((r, i) => (
          <RankLine key={r.x.id} rank={i + 1} x={r.x} f={r.f} today={today} brief fav={favs.includes(r.x.id)} onFav={() => toggleFav(r.x.id)} onPress={() => nav.openSpot(r.x.id, r.f.event, r.f.date)} />
        ))}
    </Card>
  );
  // 位置名稱：已經知道位置（含拒絕定位時的「台北（預設位置）」）就直接顯示，不要停在「取得位置中」
  const placeName = spot ? `${spot.name}${spot.id === MY_ID ? '' : ` · ${spot.region}`}`
    : app.place === MY_ID ? (my.loc ? (my.loc.label === '目前位置' ? '我的位置' : my.loc.label) : '取得位置中') : '景點';

  return (
    <View style={{ gap: G }}>
      <View>
        <Text style={[st.title, small && { fontSize: 24 }]}>{v.title}</Text>
        <Text style={st.subtitle}>{placeName}{v.sub ? ` · ${v.sub}` : ''}</Text>
      </View>
      {!app.online && <StateCard kind="offline" text="目前離線，顯示的是上次下載的預測。" />}
      {errorTxt && <StateCard kind="error" text={errorTxt} onRetry={app.refresh} />}
      {/* 這個地點載入失敗時不留空卡片，只保留不依賴這個地點的內容 */}
      {!(!spot && errorTxt) && (
        <View style={{ flexDirection: small ? 'column' : 'row', gap: G }}>{card('sunrise', rise)}{card('sunset', set)}</View>
      )}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: G }}>
        {reco}
        {spot && <TrendCard key={spot.id} spot={spot} today={today} onOpen={open} load={load} wide={wide} first={(next?.event as Ev | undefined) ?? 'sunset'} />}
      </View>
      <Explore nav={nav} date={date} cols={wide ? 4 : 2} />
    </View>
  );
}

const st = StyleSheet.create({
  title: { color: T.fg, fontSize: 30, fontWeight: '800', letterSpacing: 0.3 },
  subtitle: { color: T.muted, fontSize: 15, marginTop: 4 },
  secTitle: { color: T.fg, fontSize: 16.5, fontWeight: '700' },
  sun: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, borderRadius: T.r.lg, overflow: 'hidden', borderWidth: 1.5, backgroundColor: T.cardSolid },
  sunTop: { height: 92, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, overflow: 'hidden' },
  sunName: { fontSize: 26, fontWeight: '800' },
  sunTime: { color: T.fg, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sunTag: { color: T.fg, fontSize: 13, backgroundColor: 'rgba(9,13,24,0.72)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  sunBody: { padding: 20, gap: 18, flexGrow: 1, justifyContent: 'space-between' },
  facts: { flexDirection: 'row', gap: 12 },
  sunScore: { color: T.fg, fontSize: 42, lineHeight: 50, fontWeight: '800', fontVariant: ['tabular-nums'] },
  fact: { color: T.fg, fontSize: 21, lineHeight: 50, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cta: { minHeight: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaTxt: { color: T.bg, fontSize: 16.5, fontWeight: '800' },
  tile: { flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: T.line, backgroundColor: T.cardSolid },
  tileTxt: { color: T.fg, fontSize: 15, fontWeight: '700' },
});
