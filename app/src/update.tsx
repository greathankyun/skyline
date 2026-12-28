// 新版本提示：比對網站上的 version.json 與目前執行的版本。
// 網頁版：按一下重新整理；Android App：連到最新 APK 下載；iOS 由 App Store 更新，不顯示。
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, Platform, Linking, AppState } from 'react-native';
import { T, Icon } from './theme';
import { useApp } from './data';

export const APP_VERSION = '0.10.0';
const VERSION_URL = 'https://greathankyun.github.io/skyline/version.json';
const APK_URL = 'https://github.com/greathankyun/skyline/releases/download/android-latest/Skyline.apk';
const newer = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

export function UpdateBanner() {
  const [latest, setLatest] = useState<string | null>(null);
  useEffect(() => {
    // 開著不關的分頁也要知道有新版：啟動時、每 10 分鐘、切回 App 時都檢查一次。
    // 網頁版偵測到新版就直接重新載入（使用者切回來時才做，避免打斷操作）；App 顯示下載提示。
    const web = Platform.OS === 'web';
    const check = (reload: boolean) => fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (!j?.version || !newer(j.version, APP_VERSION)) return;
      // 每個新版本只自動重新載入一次，避免 CDN 還沒更新完時無限重載
      const ss = (globalThis as any).sessionStorage;
      if (web && reload && ss?.getItem('skyline-reloaded') !== j.version) { ss?.setItem('skyline-reloaded', j.version); (globalThis as any).location?.reload(); }
      else setLatest(j.version);
    }).catch(() => {});
    check(true);
    const t = setInterval(() => check(false), 10 * 60e3);
    const doc = (globalThis as any).document;
    const onVis = () => { if (doc?.visibilityState === 'visible') check(true); };
    doc?.addEventListener?.('visibilitychange', onVis);
    const sub = web ? null : AppState.addEventListener('change', (st) => { if (st === 'active') check(false); });
    return () => { clearInterval(t); doc?.removeEventListener?.('visibilitychange', onVis); sub?.remove(); };
  }, []);
  if (!latest || Platform.OS === 'ios') return null;
  const web = Platform.OS === 'web';
  return (
    <Pressable onPress={() => (web ? (globalThis as any).location?.reload() : Linking.openURL(APK_URL))} accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: 'rgba(110,231,183,0.12)', borderWidth: 1, borderColor: T.quality, marginBottom: 12 }}>
      <Icon name="arrow-up-circle" size={20} color={T.quality} />
      <Text style={{ color: T.fg, flex: 1, fontSize: 14 }}>有新版本 v{latest}（目前 v{APP_VERSION}）</Text>
      <Text style={{ color: T.quality, fontWeight: '700' }}>{web ? '重新整理' : '下載更新'}</Text>
    </Pressable>
  );
}

/** 預測資料過期提示：自動更新每 6 小時一次，超過 9 小時沒更新就提醒；部分景點沿用舊預測也會說明 */
export function StaleBanner() {
  const { sp, now } = useApp();
  const d = sp.data;
  if (!d) return null;
  // generated_at 為台灣時間（+08:00），now 為台灣當地時間字串 YYYY-MM-DDTHH:MM
  const ageH = (Date.parse(now + ':00+08:00') - Date.parse(d.generated_at)) / 3600e3;
  const stale = d.spots.filter((x) => x.stale).map((x) => x.name);
  if (!(ageH > 9) && stale.length === 0) return null;
  const old = ageH > 9;
  const c = old ? T.sunrise : T.muted;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: old ? 'rgba(255,184,107,0.10)' : 'rgba(170,190,235,0.06)', borderWidth: 1, borderColor: c, marginBottom: 12 }}>
      <Icon name={old ? 'time-outline' : 'information-circle-outline'} size={20} color={c} />
      <Text style={{ color: T.fg, flex: 1, fontSize: 14 }}>
        {old ? `景點預測已經 ${Math.floor(ageH)} 小時沒有更新（上次 ${d.generated_at.slice(5, 16).replace('T', ' ').replace('-', '/')}），數字可能過時。` : ''}
        {stale.length ? `${old ? ' ' : ''}${stale.slice(0, 3).join('、')}${stale.length > 3 ? ` 等 ${stale.length} 個景點` : ''}這次沒抓到新資料，暫時沿用上一次的預測。` : ''}
      </Text>
    </View>
  );
}
