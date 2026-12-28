import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Platform, RefreshControl, TextInput, Image, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StoreProvider, useApp, MY_ID, isPast } from './src/data';
import { T, Icon, dayLabel, evName, gradeColor, sceneFor, spotImage, type IconName } from './src/theme';
import { Rank, MapScreen, Plan, Me, Detail, PageTitle, type Route, type Tab, type Nav } from './src/screens';
import { Home, type Size } from './src/home';
import { HeroBackdrop } from './src/widgets';
import { UpdateBanner, StaleBanner } from './src/update';

const TABS: { key: Tab; label: string; icon: IconName; on: IconName; title: string }[] = [
  { key: 'home', label: '首頁', icon: 'home-outline', on: 'home', title: '今日預測' },
  { key: 'rank', label: '景點排行', icon: 'trophy-outline', on: 'trophy', title: '景點排行' },
  { key: 'map', label: '地圖探索', icon: 'location-outline', on: 'location', title: '地圖探索' },
  { key: 'plan', label: '觀測計畫', icon: 'calendar-outline', on: 'calendar', title: '觀測計畫' },
  { key: 'me', label: '我的', icon: 'person-outline', on: 'person', title: '我的' },
];

function Logo({ size = 40 }: { size?: number }) {
  return <Image source={require('./assets/logo.png')} style={{ width: size, height: size, borderRadius: size * 0.24 }} accessibilityLabel="Skyline 標誌" />;
}

type Menu = 'place' | 'date' | 'bell' | 'search' | null;

function TopBar({ nav, menu, setMenu, compact, roomy }: { nav: Nav; menu: Menu; setMenu: (m: Menu) => void; compact: boolean; roomy: boolean }) {
  const app = useApp();
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const places = [...(app.mySpot ? [app.mySpot] : []), ...app.spots];
  const cur = app.placeSpot;
  const results = q.trim() ? app.spots.filter((x) => (x.name + x.region + x.type).includes(q.trim())) : [];
  const toggle = (m: Menu) => setMenu(menu === m ? null : m);

  const placeBtn = (
    <View style={{ zIndex: menu === 'place' ? 30 : 1 }}>
      <Pressable onPress={() => toggle('place')} style={st.pill} accessibilityRole="button" accessibilityLabel="選擇地點" accessibilityState={{ expanded: menu === 'place' }}>
        <Icon name="location" size={17} color={T.fg} />
        <Text style={st.pillTxt} numberOfLines={1}>{cur ? cur.name : app.my.loc ? (app.my.loc.label === '目前位置' ? '我的位置' : app.my.loc.label) : '取得位置中'}</Text>
        <Icon name="chevron-down" size={15} />
      </Pressable>
      {menu === 'place' && (
        <View style={[st.drop, { minWidth: 240 }]}>
          {places.map((x) => (
            <Pressable key={x.id} onPress={() => { app.setPlace(x.id); setMenu(null); }} style={({ hovered }: any) => [st.dropItem, (hovered || x.id === app.place) && st.dropOn]} accessibilityRole="menuitem">
              <Icon name={x.id === MY_ID ? 'navigate' : 'location-outline'} size={15} color={x.id === app.place ? T.sunrise : T.muted} />
              <Text style={st.dropTxt}>{x.name}</Text>
              <Text style={st.dropSub}>{x.id === MY_ID ? '裝置定位' : x.region}</Text>
            </Pressable>
          ))}
          {app.my.loc?.label !== '目前位置' && (
            <Pressable onPress={() => { app.my.locate(); app.setPlace(MY_ID); setMenu(null); }} style={st.dropItem} accessibilityRole="menuitem">
              <Icon name="locate" size={15} color={T.sunrise} /><Text style={[st.dropTxt, { color: T.sunrise }]}>改用目前位置</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
  const dateBtn = (
    <View style={{ zIndex: menu === 'date' ? 30 : 1 }}>
      <Pressable onPress={() => toggle('date')} style={[st.pill, st.pillOutline]} accessibilityRole="button" accessibilityLabel="選擇日期" accessibilityState={{ expanded: menu === 'date' }}>
        <Icon name="calendar-outline" size={16} color={T.fg} />
        <Text style={st.pillTxt}>{app.date.replace(/-/g, '/')}（{dayLabel(app.date, app.today, false).replace('週', '')}）</Text>
      </Pressable>
      {menu === 'date' && (
        <View style={[st.drop, { minWidth: 200 }]}>
          {app.dates.map((d) => (
            <Pressable key={d} onPress={() => { app.setDate(d); setMenu(null); }} style={({ hovered }: any) => [st.dropItem, (hovered || d === app.date) && st.dropOn]} accessibilityRole="menuitem">
              <Text style={st.dropTxt}>{dayLabel(d, app.today)}</Text>
            </Pressable>
          ))}
          <Text style={[st.dropSub, { padding: 10 }]}>目前提供 {app.dates.length} 天預測</Text>
        </View>
      )}
    </View>
  );
  const search = (
    <View style={{ zIndex: menu === 'search' ? 30 : 1, flex: compact ? 1 : undefined }}>
      <View style={[st.search, compact && { width: '100%' }, !compact && !roomy && { width: 200 }, focused && { borderColor: T.sunrise }]}>
        <Icon name="search" size={17} />
        <TextInput value={q} onChangeText={(t) => { setQ(t); setMenu(t ? 'search' : null); }} onFocus={() => { setFocused(true); if (q) setMenu('search'); }} onBlur={() => setFocused(false)}
          placeholder="搜尋景點、地區…" placeholderTextColor="#6B7891" style={st.searchInput} accessibilityLabel="搜尋景點" />
      </View>
      {menu === 'search' && q.trim() !== '' && (
        <View style={[st.drop, { right: 0, left: compact ? 0 : undefined, minWidth: 260 }]}>
          {results.length === 0 ? <Text style={[st.dropSub, { padding: 12 }]}>找不到「{q}」</Text> : results.map((x) => {
            const f = x.forecasts.find((g) => g.date === app.date);
            return (
              <Pressable key={x.id} onPress={() => { setQ(''); setMenu(null); nav.openSpot(x.id, f?.event, f?.date); }} style={({ hovered }: any) => [st.dropItem, hovered && st.dropOn]} accessibilityRole="menuitem">
                <Text style={st.dropTxt}>{x.name}</Text>
                <Text style={st.dropSub}>{x.region} · {x.type}</Text>
                {f && <Text style={{ color: gradeColor(f.score), fontWeight: '800', marginLeft: 'auto' }}>{f.score}</Text>}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
  const bell = (
    <View style={{ zIndex: menu === 'bell' ? 30 : 1 }}>
      <Pressable onPress={() => toggle('bell')} style={st.iconBtn} accessibilityRole="button" accessibilityLabel="通知">
        <Icon name="notifications-outline" size={20} color={T.fg} />
      </Pressable>
      {menu === 'bell' && (
        <View style={[st.drop, { right: 0, width: 260, padding: 14, gap: 6 }]}>
          <Text style={st.dropTxt}>推播通知尚未啟用</Text>
          <Text style={st.dropSub}>需要推播服務與通知權限。目前可以在「觀測計畫」看收藏景點達到門檻的時段。</Text>
          <Pressable onPress={() => { setMenu(null); nav.go({ tab: 'plan' }); }}><Text style={{ color: T.sunrise, fontWeight: '700', marginTop: 4 }}>前往觀測計畫</Text></Pressable>
        </View>
      )}
    </View>
  );
  const avatar = (
    <Pressable onPress={() => nav.go({ tab: 'me' })} style={st.avatar} accessibilityRole="button" accessibilityLabel="我的設定">
      <Icon name="person" size={18} color={T.bg} />
    </Pressable>
  );
  if (compact) {
    return (
      <View style={{ gap: 10, zIndex: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Logo size={32} />
          <Text style={st.brand}>天際 Skyline</Text>
          <View style={{ flex: 1 }} />
          {bell}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', zIndex: 20 }}>{placeBtn}{dateBtn}</View>
        <View style={{ flexDirection: 'row', zIndex: 19 }}>{search}</View>
      </View>
    );
  }
  return (
    <View style={st.top}>
      {placeBtn}{dateBtn}
      <View style={{ flex: 1 }} />
      {search}{bell}{avatar}
    </View>
  );
}

function Shell() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sidebar = width >= T.bp.tablet;
  const size: Size = width >= T.bp.desktop ? 'xl' : width >= T.bp.tablet ? 'lg' : width >= T.bp.mobile ? 'md' : 'sm';
  const wide = width >= T.bp.tablet;
  const app = useApp();
  const [stack, setStack] = useState<Route[]>([{ tab: 'home' }]);
  const [menu, setMenu] = useState<Menu>(null);
  const route = stack[stack.length - 1];
  const scroller = useRef<any>(null);
  const toTop = () => scroller.current?.scrollTo({ y: 0, animated: false });
  const nav: Nav = {
    go: useCallback((r: Route) => { setStack([r]); setMenu(null); toTop(); }, []),
    openSpot: useCallback((id, event, date) => { setStack((s) => [...s, { tab: s[s.length - 1].tab, kind: s[s.length - 1].kind, detail: { id, event, date } }]); setMenu(null); toTop(); }, []),
    back: useCallback(() => { setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); toTop(); }, []),
  };
  const tab = TABS.find((t) => t.key === route.tab)!;
  const spot = route.detail ? app.findSpot(route.detail.id) : null;
  const focus = app.placeSpot?.forecasts.find((f) => f.date === app.date && !isPast(f, app.now)) ?? app.placeSpot?.forecasts.find((f) => f.date === app.date);
  const heroColors = route.detail && spot ? (spot.forecasts.find((f) => f.date === (route.detail!.date ?? app.date) && (!route.detail!.event || f.event === route.detail!.event)) ?? spot.forecasts[0])?.colors : focus?.colors;

  const heroEvent = route.detail?.event ?? focus?.event;
  const heroImage = spotImage(heroEvent, route.detail ? spot : app.placeSpot).src;
  const body = route.detail
    ? <Detail key={JSON.stringify(route.detail)} {...route.detail} nav={nav} wide={wide} />
    : route.tab === 'home' ? <Home nav={nav} size={size} />
    : route.tab === 'rank' ? <Rank key={route.kind ?? 'all'} nav={nav} wide={wide} initial={route.kind} />
    : route.tab === 'map' ? <MapScreen nav={nav} wide={wide} />
    : route.tab === 'plan' ? <Plan nav={nav} wide={wide} />
    : <Me nav={nav} wide={wide} />;

  const sub = route.tab === 'rank' || route.tab === 'map' ? (app.sp.data ? `景點預測更新 ${app.sp.data.generated_at.slice(5, 16).replace('T', ' ').replace('-', '/')}` : undefined) : undefined;
  const pad = size === 'xl' ? 24 : size === 'sm' ? 16 : 20;

  return (
    <View style={[st.root, { paddingTop: insets.top }, sidebar && { flexDirection: 'row' }]}>
      {sidebar && (
        <View style={st.side}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Logo size={46} />
            <Text style={[st.brand, { fontSize: 19 }]}>天際 Skyline</Text>
            <Text style={st.brandSub}>自然景觀預測平台</Text>
          </View>
          <View style={{ gap: 6, marginTop: 30 }} accessibilityRole="tablist">
            {TABS.map((t) => {
              const on = t.key === route.tab;
              return (
                <Pressable key={t.key} onPress={() => nav.go({ tab: t.key })} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={({ hovered }: any) => [st.sideItem, on && st.sideOn, hovered && !on && { backgroundColor: 'rgba(170,190,235,0.07)' }]}>
                  <Icon name={on ? t.on : t.icon} size={20} color={on ? T.fg : T.muted} />
                  <Text style={[st.sideTxt, on && { color: T.fg, fontWeight: '700' }]}>{t.label}</Text>
                </Pressable>
              );
            })}
            <View style={[st.sideItem, { gap: 8 }]} accessibilityState={{ disabled: true }}>
              <Icon name="images-outline" size={20} color={T.dim} />
              <Text style={[st.sideTxt, { color: T.dim }]} numberOfLines={1}>觀測紀錄</Text>
              <Text style={st.soon}>尚未啟用</Text>
            </View>
          </View>
          <View style={{ flex: 1 }} />
          <Text style={st.tagline}>追尋世界{'\n'}最美的天空</Text>
          <Text style={st.sideFoot}>資料：Open-Meteo · ECMWF{'\n'}景點每 6 小時更新</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: sidebar ? 40 : 96 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={app.my.busy} tintColor={T.muted} onRefresh={app.refresh} />}>
          {(route.tab !== 'home' || route.detail) && <HeroBackdrop image={heroImage} colors={heroColors} height={300} />}
          <View style={[st.wrap, { maxWidth: sidebar ? T.contentMax : 680, paddingHorizontal: pad, paddingTop: sidebar ? 18 : 14 }]}>
            {menu && <Pressable style={[StyleSheet.absoluteFill, { zIndex: 15 }]} onPress={() => setMenu(null)} accessibilityLabel="關閉選單" />}
            <View style={{ zIndex: 20, marginBottom: sidebar ? 22 : 16 }}>
              <TopBar nav={nav} menu={menu} setMenu={setMenu} compact={!sidebar} roomy={size === 'xl'} />
            </View>
            {route.detail
              ? <PageTitle title={spot?.name ?? '景點'} sub="景點詳細" onBack={nav.back} />
              : route.tab !== 'home' && <PageTitle title={tab.title} sub={sub} />}
            <UpdateBanner /><StaleBanner />{body}
          </View>
        </ScrollView>
        {!sidebar && (
          <View style={[st.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
            {TABS.map((t) => {
              const on = t.key === route.tab;
              return (
                <Pressable key={t.key} onPress={() => nav.go({ tab: t.key })} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} style={st.tabItem}>
                  <Icon name={on ? t.on : t.icon} size={22} color={on ? T.sunset : T.dim} />
                  <Text style={[st.tabTxt, on && { color: T.sunset, fontWeight: '700' }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg, ...(Platform.OS === 'web' ? { height: '100%' as any } : {}) },
  wrap: { width: '100%', alignSelf: 'center' },
  brand: { color: T.fg, fontSize: 17, fontWeight: '800', letterSpacing: 0.3 },
  brandSub: { color: T.muted, fontSize: 12.5, letterSpacing: 1 },
  side: { width: T.sidebarW, paddingHorizontal: 16, paddingVertical: 26, borderRightWidth: 1, borderRightColor: T.line, backgroundColor: T.sidebar },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  sideOn: { backgroundColor: 'rgba(99,220,198,0.10)', borderColor: 'rgba(99,220,198,0.45)' },
  sideTxt: { color: T.muted, fontSize: 15 },
  soon: { marginLeft: 'auto', flexShrink: 0, color: T.dim, fontSize: 12, borderWidth: 1, borderColor: T.line, borderRadius: 6, paddingHorizontal: 4 },
  tagline: { color: 'rgba(245,247,255,0.7)', fontSize: 15, fontStyle: 'italic', textAlign: 'center', lineHeight: 24, marginBottom: 18 },
  sideFoot: { color: T.dim, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 40, borderRadius: 999, maxWidth: 260 },
  pillOutline: { borderWidth: 1, borderColor: 'rgba(170,190,235,0.3)', backgroundColor: 'rgba(12,20,39,0.55)' },
  pillTxt: { color: T.fg, fontSize: 14.5, fontWeight: '600' },
  drop: { position: 'absolute', top: 46, left: 0, backgroundColor: '#121B30', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(170,190,235,0.24)', paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  dropItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  dropOn: { backgroundColor: 'rgba(170,190,235,0.08)' },
  dropTxt: { color: T.fg, fontSize: 14, fontWeight: '600' },
  dropSub: { color: T.muted, fontSize: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, width: 280, borderRadius: 999, paddingHorizontal: 14, backgroundColor: 'rgba(12,20,39,0.6)', borderWidth: 1, borderColor: 'rgba(170,190,235,0.28)' },
  searchInput: { flex: 1, color: T.fg, fontSize: 14, height: 40, ...(Platform.OS === 'web' ? { outlineStyle: 'none' as any } : {}) },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(12,20,39,0.55)', borderWidth: 1, borderColor: 'rgba(170,190,235,0.22)' },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D9E1F2' },
  tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: 'rgba(12,20,39,0.97)', borderTopWidth: 1, borderTopColor: T.line, paddingTop: 8 },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48, justifyContent: 'center' },
  tabTxt: { color: T.dim, fontSize: 12 },
});
