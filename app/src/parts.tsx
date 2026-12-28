// 各頁共用的預測元件：全部直接讀取模型輸出的欄位
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Image } from 'react-native';
import Svg, { Rect, Text as SvgText, Line } from 'react-native-svg';
import type { Forecast, Spot } from './lib/model';
import { ConfidencePill } from './confidence';
import { T, ds, Card, GradePill, Icon, Meter, SkyStrip, Score, evColor, evName, gradeColor, dayLabel, weekday, sceneFor, spotImage, type IconName } from './theme';

export const SVG_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif' : undefined;
export const evIcon = (e: string): IconName => (e === 'sunrise' ? 'sunny-outline' : 'partly-sunny-outline');
const pct = (v: number | null | undefined) => (v == null ? '—' : `${v}%`);

/** 日出／夕陽卡片（首頁雙卡、詳細頁事件切換共用） */
export function EventCard({ f, today, onPress, past }: { f?: Forecast; today: string; onPress?: () => void; past?: boolean }) {
  if (!f) return null;
  const c = evColor(f.event);
  return (
    <Card onPress={onPress} style={[{ flex: 1, minWidth: 150, gap: 10 }, past && { opacity: 0.55 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={evIcon(f.event)} size={18} color={c} />
          <Text style={{ color: c, fontSize: 14, fontWeight: '700' }}>{evName(f.event)}</Text>
        </View>
        <Text style={{ color: T.muted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{dayLabel(f.date, today, false)} {f.time}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <Score value={f.score} size={38} />
        <GradePill score={f.score} grade={f.grade} />
      </View>
      <SkyStrip colors={f.colors} height={8} />
      <Text style={ds.small} numberOfLines={1}>{f.palette} · 很美機率 {pct(f.p_good)}{past ? ' · 已過' : ''}</Text>
    </Card>
  );
}

/** 機率三格：很美、火燒雲、被遮住（ECMWF 51 成員系集） */
export function ProbTiles({ f, mountain, today }: { f: Forecast; mountain?: boolean; today?: string }) {
  const items: { icon: IconName; label: string; v: number | null; color: string }[] = [
    { icon: 'sparkles-outline', label: '很美機率', v: f.p_good, color: T.quality },
    { icon: 'flame-outline', label: '火燒雲機率', v: f.p_fire, color: T.sunset },
    { icon: 'cloud-outline', label: '被雲遮住', v: f.p_blocked, color: T.muted },
  ];
  return (
    <View style={{ gap: 10 }}>
      {today && <ConfidencePill f={f} today={today} withWhy />}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {items.map((it) => (
          <View key={it.label} style={st.tile}>
            <Icon name={it.icon} size={18} color={it.color} />
            <Text style={[st.tileVal, { color: it.v == null ? T.dim : T.fg }]}>{pct(it.v)}</Text>
            <Text style={ds.small}>{it.label}</Text>
          </View>
        ))}
      </View>
      {mountain && (
        <View style={st.flagRow}>
          <Icon name="layers-outline" size={16} color={f.sea_of_clouds ? T.quality : T.dim} />
          <Text style={[ds.small, { flex: 1 }]}>
            {f.sea_score != null ? `雲海指數 ${f.sea_score}／100` : f.sea_of_clouds ? '雲海：條件成立，腳下低雲夠厚、山頂在雲層之上' : '雲海：條件不足'}
            <Text style={{ color: T.dim }}>（依低雲量與山頂濕度估算，不是機率）</Text>
          </Text>
        </View>
      )}
      <Text style={[ds.small, { color: T.dim }]}>
        {f.members ? `機率＝ECMWF ${f.members} 組系集預報中達標的比例（很美 ≥60、火燒雲 ≥80、被遮住 <15 分），還沒有用實際觀測校正` : '系集資料暫缺，機率無法計算'}
      </Text>
    </View>
  );
}

/** 觀賞條件：雲層、能見度、空氣品質、濕度 */
export function Conditions({ f }: { f: Forecast }) {
  return (
    <View style={{ gap: 4 }}>
      <Meter icon="cloudy-outline" label="高雲" value={f.clouds.high} display={`${f.clouds.high}%`} color={T.good} />
      <Meter icon="cloud-outline" label="中雲" value={f.clouds.mid} display={`${f.clouds.mid}%`} color={T.good} />
      <Meter icon="cloud-outline" label="本地低雲" value={f.clouds.low} display={`${f.clouds.low}%`} color={T.muted} />
      <Meter icon="navigate-outline" label="光路低雲" value={f.clouds.path_low} display={`${f.clouds.path_low}%`} color={f.clouds.path_low >= 60 ? T.sunset : T.quality} />
      <View style={st.condGrid}>
        {f.visibility_km != null && <Cond icon="eye-outline" label="能見度" value={`${f.visibility_km} km`} />}
        <Cond icon="leaf-outline" label="氣膠 AOD" value={f.aod.toFixed(2)} />
        <Cond icon="water-outline" label="濕度" value={`${f.rh}%`} />
        <Cond icon="speedometer-outline" label="PM2.5" value={f.pm25 == null ? '—' : `${f.pm25}`} />
        {f.temp != null && <Cond icon="thermometer-outline" label="氣溫" value={`${f.temp}°C`} />}
      </View>
      {f.fog && <Text style={[ds.small, { color: T.sunrise, marginTop: 4 }]}>清晨可能起霧</Text>}
    </View>
  );
}
function Cond({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={st.cond}>
      <Icon name={icon} size={16} />
      <View>
        <Text style={ds.small}>{label}</Text>
        <Text style={{ color: T.fg, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
    </View>
  );
}

/** 排行列表的一列 */
export function SpotRow({ rank, x, f, today, onPress, fav, compact }: { rank?: number; x: Spot; f: Forecast; today: string; onPress: () => void; fav?: boolean; compact?: boolean }) {
  const c = gradeColor(f.score);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${x.name} ${evName(f.event)} ${f.score} 分 ${f.grade}`}
      style={({ hovered, pressed }: any) => [st.row, (hovered || pressed) && { backgroundColor: T.card2 }]}>
      {rank != null && <Text style={[st.rank, rank <= 3 && { color: T.sunrise }]}>{rank}</Text>}
      <View style={st.thumb}>
        <View style={{ height: compact ? 40 : 52, borderRadius: 12, overflow: 'hidden' }}>
          <Image source={spotImage(f.event, x).src} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
          <SkyStrip colors={f.colors} height={5} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 }} />
        </View>
        <View style={st.thumbIcon}><Icon name={evIcon(f.event)} size={14} color="#fff" /></View>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={st.rowName} numberOfLines={1}>{x.name}</Text>
          {fav && <Icon name="bookmark" size={13} color={T.sunrise} />}
        </View>
        <Text style={ds.small} numberOfLines={1}>{x.region} · {x.type}{x.elev >= 500 ? ` · ${x.elev} m` : ''}</Text>
        <Text style={[ds.small, { color: evColor(f.event) }]} numberOfLines={1}>{dayLabel(f.date, today, false)}{evName(f.event)} {f.time} · {f.palette}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={[st.rowScore, { color: c }]}>{f.score}</Text>
        <GradePill score={f.score} grade={f.grade} small />
      </View>
    </Pressable>
  );
}

/** 多日趨勢柱狀圖（同一事件） */
export function TrendChart({ fs, today, selected, onSelect }: { fs: Forecast[]; today: string; selected?: string; onSelect?: (d: string) => void }) {
  const [W, setW] = useState(320);
  const H = 170, top = 22, bottom = 36, n = Math.max(1, fs.length);
  const bw = Math.min(44, (W / n) * 0.46);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / 100);
  return (
    <View onLayout={(e) => setW(Math.max(200, Math.round(e.nativeEvent.layout.width)))}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fontFamily={SVG_FONT}>
        {[30, 60, 80].map((g) => (
          <Line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke="rgba(150,163,184,0.18)" strokeDasharray="3 4" />
        ))}
        {fs.map((f, i) => {
          const cx = (W / n) * (i + 0.5);
          const sel = f.date === selected;
          return (
            <React.Fragment key={f.date + f.event}>
              <Rect x={cx - bw / 2} y={y(f.score)} width={bw} height={Math.max(2, y(0) - y(f.score))} rx={6}
                fill={gradeColor(f.score)} opacity={sel || !selected ? 1 : 0.45} onPress={onSelect ? () => onSelect(f.date) : undefined} />
              <SvgText x={cx} y={y(f.score) - 6} fill={T.fg} fontSize={12} fontWeight="700" textAnchor="middle">{f.score}</SvgText>
              <SvgText x={cx} y={H - 18} fill={sel ? T.fg : T.muted} fontSize={12} textAnchor="middle">{f.date === today ? '今日' : weekday(f.date)}</SvgText>
              <SvgText x={cx} y={H - 4} fill={T.dim} fontSize={12} textAnchor="middle">{f.date.slice(5).replace('-', '/')}</SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      <Text style={[ds.small, { color: T.dim }]}>虛線：30 不錯、60 很美、80 火燒雲</Text>
    </View>
  );
}

/** 往太陽方向的低雲剖面 */
export function PathProfile({ f }: { f: Forecast }) {
  if (!f.path_profile) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 64 }}>
        {f.path_profile.map((v, i) => (
          <View key={i} style={{ flex: 1, height: `${Math.max(4, v)}%`, backgroundColor: v >= 60 ? T.sunset : v >= 30 ? T.sunrise : T.quality, borderRadius: 4, opacity: 0.85 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[25, 50, 100, 150, 200, 300].map((d) => <Text key={d} style={{ flex: 1, color: T.muted, fontSize: 12, textAlign: 'center' }}>{d}km</Text>)}
      </View>
      <Text style={[ds.small, { color: T.dim }]}>方位 {f.azimuth}° 方向的低雲量，越低光線越容易照進來</Text>
    </View>
  );
}

export function Reasons({ f }: { f: Forecast }) {
  if (!f.reasons.length) return <Text style={ds.body}>沒有特別的影響因素。</Text>;
  return (
    <View style={{ gap: 8 }}>
      {f.reasons.map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: T.sunrise, marginTop: 8 }} />
          <Text style={[ds.body, { flex: 1, color: T.fg }]}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

export function PeakNote({ f }: { f: Forecast }) {
  const [a, b] = f.peak;
  const rel = (m: number) => (m === 0 ? '當下' : m < 0 ? `前 ${-m} 分` : `後 ${m} 分`);
  return <Text style={ds.small}>最佳觀賞：{evName(f.event)}{rel(a)}到{rel(b)}</Text>;
}

const st = StyleSheet.create({
  tile: { flex: 1, backgroundColor: T.bg2, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10, gap: 4, borderWidth: 1, borderColor: T.line },
  tileVal: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.bg2, borderRadius: 12, padding: 10 },
  condGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  cond: { flexDirection: 'row', alignItems: 'center', gap: 8, flexBasis: '46%', flexGrow: 1, backgroundColor: T.bg2, borderRadius: 12, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 14 },
  rank: { width: 20, textAlign: 'center', color: T.muted, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  thumb: { width: 64 },
  thumbIcon: { position: 'absolute', left: 6, top: 6, backgroundColor: 'rgba(9,13,24,0.45)', borderRadius: 8, padding: 2 },
  rowName: { color: T.fg, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  rowScore: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
