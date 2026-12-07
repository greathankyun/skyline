// 景點詳細頁的「3D 景色示意」卡片：按下才載入（地形約 3 MB）
import React, { useState } from 'react';
import { View, Text, Pressable, Platform, Linking, StyleSheet } from 'react-native';
import type { Forecast, Spot } from './lib/model';
import { T, ds, Card, Icon } from './theme';
import { CardHead } from './widgets';
import { Scene3DView } from './scene3dview';

const SITE = 'https://greathankyun.github.io/skyline/';

function base() {
  if (Platform.OS === 'web' && typeof location !== 'undefined') return location.origin + location.pathname.replace(/[^/]*$/, '');
  return SITE;
}

export function scene3dModes(x: Spot) {
  const v = new Set([...(x.views ?? []), ...x.events]);
  const m: string[] = [];
  if (v.has('sunrise')) m.push('sunrise');
  if (v.has('sunset')) m.push('sunset');
  if (v.has('cloudsea') || x.elev >= 1500) m.push('cloudsea');
  if (v.has('stars') || v.has('nightview')) m.push('night');
  return m;
}

export function scene3dUrl(x: Spot, f: Forecast) {
  const sr = x.forecasts.find((g) => g.date === f.date && g.event === 'sunrise');
  const p: Record<string, string | number> = {
    embed: 1,
    name: x.name, lat: x.lat, lon: x.lon, elev: x.elev, date: f.date, mode: f.event,
    modes: scene3dModes(x).join(','), views: (x.views ?? []).join(','),
    ch: f.clouds.high, cm: f.clouds.mid, cl: f.clouds.low, aod: f.aod, bortle: x.bortle ?? 5,
  };
  if (f.visibility_km != null) p.vis = f.visibility_km;
  const sea = f.sea_score ?? sr?.sea_score;
  if (sea != null) p.sea = sea;
  const qs = Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return `${base()}scene3d/index.html?${qs}`;
}

export function Scene3DCard({ x, f, wide }: { x: Spot; f: Forecast; wide: boolean }) {
  const [on, setOn] = useState(false);
  const url = scene3dUrl(x, f);
  return (
    <Card>
      <CardHead icon="cube-outline" title="3D 景色示意" extra="真實地形" color={T.accent} />
      {on ? <Scene3DView url={url} height={wide ? 460 : 420} /> : (
        <Pressable onPress={() => setOn(true)} accessibilityRole="button" accessibilityLabel="載入 3D 景色示意圖" style={st.cover}>
          <Icon name="cube-outline" size={44} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '700', marginTop: 6 }}>看 3D 景色示意</Text>
          <Text style={[ds.small, { color: 'rgba(255,255,255,0.7)', textAlign: 'center', paddingHorizontal: 16 }]}>從景點望出去的山形、太陽位置與雲海，可拖曳轉頭、拉時間軸。按下才載入（約 3 MB）</Text>
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <Text style={[ds.small, { flex: 1, minWidth: 160, color: T.dim }]}>示意圖，非實景：地形是真實高程，雲量依預報粗估。</Text>
        <Pressable onPress={() => Linking.openURL(url.replace('embed=1&', ''))} accessibilityRole="link"><Text style={[ds.small, { color: T.accent }]}>全螢幕開啟 ›</Text></Pressable>
      </View>
    </Card>
  );
}

const st = StyleSheet.create({
  cover: { width: '100%', height: 200, borderRadius: 12, backgroundColor: '#0B1020', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: T.border, gap: 4 },
});
