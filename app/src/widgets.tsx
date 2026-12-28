// UI Kit 第 1 階段新增的共用元件：天空背景、分數圓環、趨勢折線圖、推薦卡、狀態卡
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Image } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLG, RadialGradient, Stop, Rect, Path, Circle, Line, Text as SvgText, G } from 'react-native-svg';
import type { Forecast, Spot } from './lib/model';
import { T, ds, Card, GradePill, Icon, SkyStrip, evColor, evName, gradeColor, dayLabel, weekday, spotImage, type IconName } from './theme';
import { SVG_FONT } from './parts';
import { confidence } from './lib/confidence';
import { LinearGradient as LinearGradientRN } from 'expo-linear-gradient';

/** 首頁主視覺背景：示意插圖＋預測色調，底部淡出到背景色 */
export function HeroBackdrop({ image, colors, height = 460 }: { image: any; colors?: string[]; height?: number }) {
  const cs = colors && colors.length >= 2 ? colors : ['#4C4F8E', '#F2A04A'];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height, overflow: 'hidden' }}>
      <Image source={image} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
      <LinearGradientRN colors={[cs[0] + '40', cs[cs.length - 1] + '26']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={StyleSheet.absoluteFill} />
      <LinearGradientRN colors={['rgba(9,13,24,0.35)', 'rgba(9,13,24,0.55)', T.bg]} locations={[0, 0.55, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** 沉浸式天空背景：純向量繪製（UI Kit atmosphere），光暈顏色取自當天預測色調 */
export function Atmosphere({ colors, height = 420 }: { colors?: string[]; height?: number }) {
  const cs = colors && colors.length >= 2 ? colors : ['#4C4F8E', '#C77A6A', '#F2A04A', '#FFD38A'];
  const warm = cs[cs.length - 1], mid = cs[Math.max(0, cs.length - 2)], cool = cs[1] ?? cs[0];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height }}>
      <Svg width="100%" height={height} preserveAspectRatio="none" viewBox={`0 0 1000 ${height}`}>
        <Defs>
          <SvgLG id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#171831" />
            <Stop offset="0.45" stopColor="#11172B" />
            <Stop offset="1" stopColor={T.bg} />
          </SvgLG>
          <RadialGradient id="glowA" cx="0.76" cy="0.18" rx="0.42" ry="0.55">
            <Stop offset="0" stopColor={warm} stopOpacity="0.42" />
            <Stop offset="0.5" stopColor={mid} stopOpacity="0.16" />
            <Stop offset="1" stopColor={mid} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowB" cx="0.42" cy="0.28" rx="0.5" ry="0.6">
            <Stop offset="0" stopColor={cool} stopOpacity="0.26" />
            <Stop offset="1" stopColor={cool} stopOpacity="0" />
          </RadialGradient>
          <SvgLG id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={T.bg} stopOpacity="0" />
            <Stop offset="1" stopColor={T.bg} stopOpacity="1" />
          </SvgLG>
        </Defs>
        <Rect x="0" y="0" width="1000" height={height} fill="url(#sky)" />
        <Rect x="0" y="0" width="1000" height={height} fill="url(#glowB)" />
        <Rect x="0" y="0" width="1000" height={height} fill="url(#glowA)" />
        <Path d={`M0 ${height * 0.5} C120 ${height * 0.42} 220 ${height * 0.47} 330 ${height * 0.4} S560 ${height * 0.46} 690 ${height * 0.38} S900 ${height * 0.44} 1000 ${height * 0.4} L1000 ${height} L0 ${height} Z`} fill="#1A1C38" opacity={0.55} />
        <Path d={`M0 ${height * 0.62} C160 ${height * 0.54} 300 ${height * 0.6} 450 ${height * 0.53} S720 ${height * 0.6} 860 ${height * 0.52} S960 ${height * 0.56} 1000 ${height * 0.55} L1000 ${height} L0 ${height} Z`} fill="#121630" opacity={0.8} />
        <Rect x="0" y={height * 0.45} width="1000" height={height * 0.55} fill="url(#fade)" />
      </Svg>
    </View>
  );
}

/** 分數圓環 */
export function ScoreRing({ score, size = 128, stroke = 10 }: { score: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, col = gradeColor(score);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${score} 分`}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(170,190,235,0.14)" strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${(c * Math.max(0, Math.min(100, score))) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: T.fg, fontSize: size * 0.27, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{score}</Text>
      <Text style={{ color: T.muted, fontSize: 12 }}>/100</Text>
    </View>
  );
}

/** 趨勢折線圖：座標軸、數值標籤、點選或滑過顯示細節 */
export function TrendLine({ fs, today, height = 220, onOpen }: { fs: Forecast[]; today: string; height?: number; onOpen?: (f: Forecast) => void }) {
  const [W, setW] = useState(480);
  const [hi, setHi] = useState<number | null>(null);
  const padL = 34, padR = 22, top = 26, bottom = 42, inset = 18;
  const n = fs.length;
  const x = (i: number) => padL + inset + (n <= 1 ? (W - padL - padR - inset) / 2 : ((W - padL - padR - inset * 2) * i) / (n - 1));
  const y = (v: number) => top + (height - top - bottom) * (1 - v / 100);
  const line = fs.map((f, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(f.score).toFixed(1)}`).join(' ');
  const area = n ? `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z` : '';
  const col = fs[0] ? evColor(fs[0].event) : T.sunset;
  const sel = hi != null ? fs[hi] : null;
  const summary = fs.map((f) => `${f.date.slice(5)} ${f.score} 分`).join('、');
  return (
    <View onLayout={(e) => setW(Math.max(260, Math.round(e.nativeEvent.layout.width)))} accessibilityLabel={`趨勢：${summary}`}>
      <Svg width={W} height={height} fontFamily={SVG_FONT}>
        <Defs>
          <SvgLG id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={col} stopOpacity="0.38" />
            <Stop offset="1" stopColor={col} stopOpacity="0" />
          </SvgLG>
        </Defs>
        {[0, 25, 50, 75, 100].map((g) => (
          <G key={g}>
            <Line x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} stroke="rgba(170,190,235,0.12)" />
            <SvgText x={padL - 8} y={y(g) + 4} fill={T.dim} fontSize={12} textAnchor="end">{g}</SvgText>
          </G>
        ))}
        {[30, 60, 80].map((g) => <Line key={'g' + g} x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} stroke={gradeColor(g)} strokeOpacity={0.35} strokeDasharray="3 5" />)}
        {n > 0 && <Path d={area} fill="url(#area)" />}
        {n > 0 && <Path d={line} stroke={col} strokeWidth={2.5} fill="none" strokeLinejoin="round" />}
        {fs.map((f, i) => (
          <G key={f.date}>
            {hi === i && <Line x1={x(i)} x2={x(i)} y1={top - 6} y2={y(0)} stroke="rgba(245,247,255,0.25)" />}
            <Circle cx={x(i)} cy={y(f.score)} r={hi === i ? 7 : 5} fill={T.bg} stroke={gradeColor(f.score)} strokeWidth={3} />
            <SvgText x={x(i)} y={y(f.score) - 12} fill={T.fg} fontSize={12.5} fontWeight="700" textAnchor="middle">{f.score}</SvgText>
            <SvgText x={x(i)} y={height - 22} fill={f.date === today ? T.fg : T.muted} fontSize={12} textAnchor="middle">{f.date.slice(5).replace('-', '/')}</SvgText>
            <SvgText x={x(i)} y={height - 7} fill={T.dim} fontSize={12} textAnchor="middle">{f.date === today ? '今天' : weekday(f.date)}</SvgText>
            <Rect x={x(i) - (W - padL - padR) / Math.max(1, n) / 2} y={0} width={(W - padL - padR) / Math.max(1, n)} height={height} fill="transparent"
              onPressIn={() => setHi(i)} onPress={() => setHi(i)}
              {...(Platform.OS === 'web' ? ({ onMouseEnter: () => setHi(i), onMouseLeave: () => setHi((h) => (h === i ? null : h)) } as any) : {})} />
          </G>
        ))}
      </Svg>
      {sel ? (
        <Pressable onPress={onOpen ? () => onOpen(sel) : undefined} style={st.tip} accessibilityRole={onOpen ? 'button' : undefined}>
          <Text style={st.tipTxt}>
            <Text style={{ color: T.fg, fontWeight: '700' }}>{dayLabel(sel.date, today)} {evName(sel.event)} {sel.time}</Text>
            {'　'}{sel.score} 分 {sel.grade} · 很美 {sel.p_good ?? '—'}% · 火燒雲 {sel.p_fire ?? '—'}%
            {` · ${confidence(sel, today).label}`}
          </Text>
          {onOpen && <Icon name="chevron-forward" size={14} />}
        </Pressable>
      ) : (
        <Text style={[ds.small, { color: T.dim }]}>滑過或點選圓點看當天細節。虛線：30 不錯、60 很美、80 火燒雲</Text>
      )}
    </View>
  );
}

/** 排行預覽列：前三名用獎牌圖示 */
export function RankLine({ rank, x, f, onPress, fav, onFav, today, note, badge, brief }: { brief?: boolean; rank: number; x: Spot; f: Forecast; onPress: () => void; fav?: boolean; onFav?: () => void; today: string; note?: string; badge?: React.ReactNode }) {
  const medal = ['#F6BD77', '#C9D2E3', '#D9905E'][rank - 1];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`第 ${rank} 名 ${x.name} ${evName(f.event)} ${f.score} 分 ${f.grade}`}
      style={({ hovered }: any) => [st.rline, hovered && { backgroundColor: 'rgba(170,190,235,0.06)' }]}>
      <View style={{ width: 26, alignItems: 'center' }}>
        {medal ? <Icon name="ribbon" size={20} color={medal} /> : <Text style={st.rnum}>{rank}</Text>}
      </View>
      <View style={{ width: 58, height: 42, borderRadius: 10, overflow: 'hidden' }}>
        <Image source={spotImage(f.event, x).src} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
        <SkyStrip colors={f.colors} height={5} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 }} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.rname} numberOfLines={1}>{x.name}</Text>
        <Text style={ds.small} numberOfLines={1}>{x.region} · {brief ? '' : `${dayLabel(f.date, today, false)}${evName(f.event)} `}{f.time}{note ? ` · ${note}` : ''}</Text>
      </View>
      {badge}
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={[st.rscore, { color: gradeColor(f.score) }]}>{f.score}<Text style={{ fontSize: 12, color: T.muted }}> 分</Text></Text>
        <GradePill score={f.score} grade={f.grade} small />
      </View>
      {onFav && (
        <Pressable onPress={onFav} hitSlop={8} accessibilityRole="button" accessibilityLabel={fav ? `取消收藏 ${x.name}` : `收藏 ${x.name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginHorizontal: -6 }}>
          <Icon name={fav ? 'heart' : 'heart-outline'} size={20} color={fav ? T.danger : T.dim} />
        </Pressable>
      )}
      <Icon name="chevron-forward" size={16} color={T.dim} />
    </Pressable>
  );
}

/** 載入中／錯誤／無資料／離線 */
export function StateCard({ kind, text, onRetry }: { kind: 'loading' | 'error' | 'empty' | 'offline'; text: string; onRetry?: () => void }) {
  const icon: IconName = kind === 'loading' ? 'hourglass-outline' : kind === 'error' ? 'alert-circle-outline' : kind === 'offline' ? 'cloud-offline-outline' : 'file-tray-outline';
  const col = kind === 'error' ? T.danger : kind === 'offline' ? T.sunrise : T.muted;
  return (
    <View style={st.state} accessibilityLiveRegion="polite">
      <Icon name={icon} size={18} color={col} />
      <Text style={[ds.body, { flex: 1, color: kind === 'error' ? T.fg : T.muted }]}>{text}</Text>
      {onRetry && <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button" style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: T.sunrise, fontWeight: '700' }}>重試</Text></Pressable>}
    </View>
  );
}

/** 卡片標題列 */
export function CardHead({ icon, title, extra, right, color = T.sunrise }: { icon: IconName; title: string; extra?: string; right?: React.ReactNode; color?: string }) {
  return (
    <View style={st.head}>
      <Icon name={icon} size={19} color={color} />
      <Text style={st.headTxt}>{title}</Text>
      {extra && <Text style={[ds.small, { marginLeft: 2 }]}>{extra}</Text>}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

export function LinkBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 36 }}>
      <Text style={{ color: T.muted, fontSize: 13 }}>{label}</Text>
      <Icon name="chevron-forward" size={14} />
    </Pressable>
  );
}

export function Segment<K extends string>({ items, value, onChange }: { items: { key: K; label: string; color?: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={st.seg} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[st.segItem, on && { backgroundColor: it.color ?? T.sunset }]}>
            <Text style={[st.segTxt, on && { color: T.bg, fontWeight: '700' }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  tip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: T.card2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: T.line },
  tipTxt: { color: T.muted, fontSize: 12.5, flex: 1 },
  rline: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12 },
  rnum: { color: T.muted, fontWeight: '800', fontSize: 15 },
  rname: { color: T.fg, fontSize: 14.5, fontWeight: '700' },
  rscore: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  state: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.card, borderRadius: 16, borderWidth: 1, borderColor: T.line, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  headTxt: { color: T.fg, fontSize: 16.5, fontWeight: '700' },
  seg: { alignSelf: 'flex-start', flexDirection: 'row', backgroundColor: 'rgba(12,20,39,0.8)', borderRadius: 999, padding: 3, borderWidth: 1, borderColor: T.line },
  segItem: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999 },
  segTxt: { color: T.muted, fontSize: 13 },
});

