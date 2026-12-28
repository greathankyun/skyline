// 資料層：沿用既有的 forecastFor / fetchSpots，只負責快取、收藏與偏好設定
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forecastFor, fetchSpots, nowTaipei, type Forecast, type Spot, type SpotsData } from './lib/model';

export const DEFAULT_LOC = { lat: 25.0339, lon: 121.5645, label: '台北（預設位置）' };
export const MY_ID = '__me__';

async function cacheGet<T>(k: string): Promise<{ at: number; v: T } | null> {
  try { const raw = await AsyncStorage.getItem(k); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
async function cacheSet(k: string, v: unknown) {
  try { await AsyncStorage.setItem(k, JSON.stringify({ at: Date.now(), v })); } catch { /* ignore */ }
}
async function kvGet<T>(k: string, d: T): Promise<T> {
  try { const raw = await AsyncStorage.getItem(k); return raw ? JSON.parse(raw) : d; } catch { return d; }
}
async function kvSet(k: string, v: unknown) {
  try { await AsyncStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ }
}

export const isPast = (f: Forecast, now: string) => f.date + 'T' + f.time < now;
export const isMountain = (x: Spot) => x.elev >= 1500;

function useMyForecast() {
  const [loc, setLoc] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [fcs, setFcs] = useState<Forecast[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locate = useCallback(async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setLoc(DEFAULT_LOC); return; }
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLoc({ lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), label: '目前位置' });
    } catch { setLoc(DEFAULT_LOC); }
  }, []);
  const load = useCallback(async (l: { lat: number; lon: number }, force = false) => {
    setBusy(true); setErr(null);
    const key = `fc:${l.lat.toFixed(2)},${l.lon.toFixed(2)}`;
    const cached = await cacheGet<Forecast[]>(key);
    if (cached) setFcs(cached.v);
    if (cached && !force && Date.now() - cached.at < 30 * 60e3) { setBusy(false); return; }
    try { const r = await forecastFor(l.lat, l.lon); setFcs(r); cacheSet(key, r); }
    catch { if (!cached) setErr('連不到天氣資料，請稍後再試。'); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { locate(); }, [locate]);
  useEffect(() => { if (loc) load(loc); }, [loc, load]);
  const reload = useCallback(() => { if (loc) load(loc, true); }, [loc, load]);
  return { loc, fcs, err, busy, locate, reload };
}

function useSpots() {
  const [data, setData] = useState<SpotsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setErr(null);
    const cached = await cacheGet<SpotsData>('spots');
    if (cached) setData(cached.v);
    for (let i = 0; i < 3; i++) {
      try { const d = await fetchSpots(); setData(d); cacheSet('spots', d); return; }
      catch { await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
    }
    if (!cached) setErr('景點預測暫時無法下載。');
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, err, reload: load };
}

export type Prefs = { threshold: number; events: { sunrise: boolean; sunset: boolean }; notify: boolean };
const DEFAULT_PREFS: Prefs = { threshold: 60, events: { sunrise: true, sunset: true }, notify: false };

function useStore() {
  const my = useMyForecast();
  const sp = useSpots();
  const [favs, setFavs] = useState<string[]>([]);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => {
    kvGet<string[]>('favs', []).then(setFavs);
    kvGet<Prefs>('prefs', DEFAULT_PREFS).then((p) => setPrefsState({ ...DEFAULT_PREFS, ...p }));
  }, []);
  const toggleFav = useCallback((id: string) => {
    setFavs((cur) => { const n = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]; kvSet('favs', n); return n; });
  }, []);
  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((cur) => { const n = { ...cur, ...p }; kvSet('prefs', n); return n; });
  }, []);
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60e3); return () => clearInterval(t); }, []);
  const now = useMemo(() => nowTaipei(), [tick]);
  /** 「我的位置」包裝成和景點同樣的結構，方便詳細頁共用 */
  const mySpot: Spot | null = my.loc && my.fcs ? {
    id: MY_ID, name: my.loc.label === '目前位置' ? '我的位置' : my.loc.label, region: `${my.loc.lat.toFixed(2)}, ${my.loc.lon.toFixed(2)}`,
    lat: my.loc.lat, lon: my.loc.lon, elev: 0, type: '目前位置', events: ['sunrise', 'sunset'], forecasts: my.fcs,
  } : null;
  const spots = sp.data?.spots ?? [];
  const findSpot = useCallback((id: string) => (id === MY_ID ? mySpot : spots.find((x) => x.id === id) ?? null), [mySpot, spots]);
  const refresh = useCallback(() => { my.reload(); sp.reload(); }, [my.reload, sp.reload]);
  // 介面狀態：頂部列選的地點與日期（只影響顯示，不改資料）
  const [place, setPlace] = useState<string>(MY_ID);
  const [dateSel, setDate] = useState<string | null>(null);
  const today = now.slice(0, 10);
  const dates = upcomingDates(mySpot ? [mySpot, ...spots] : spots, today);
  const placeSpot = findSpot(place) ?? mySpot;
  // 今天的日出、夕陽都過了就預設看明天，不要一打開是兩張「已結束」
  const todayFs = (placeSpot ? [placeSpot] : spots).flatMap((x) => x.forecasts.filter((f) => f.date === today));
  const over = todayFs.length > 0 && todayFs.every((f) => isPast(f, now));
  const date = dateSel && dates.includes(dateSel) ? dateSel : (over && dates.find((d) => d > today)) || dates[0] || today;
  const online = useOnline();
  const delta = useDelta(sp.data);
  /** 目前位置到景點的直線距離（公里）；沒有定位時為 null */
  const distKm = useCallback((x: Spot) => (my.loc && my.loc.label !== DEFAULT_LOC.label ? haversine(my.loc.lat, my.loc.lon, x.lat, x.lon) : null), [my.loc]);
  return { my, sp, spots, mySpot, findSpot, favs, toggleFav, prefs, setPrefs, now, today, refresh, place, setPlace, placeSpot, date, setDate, dates, online, delta, distKm };
}

export function haversine(a: number, b: number, c: number, d: number) {
  const r = Math.PI / 180, dLat = (c - a) * r, dLon = (d - b) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

type ScoreMap = Record<string, number>;
const scoreKey = (id: string, date: string, ev: string) => `${id}|${date}|${ev}`;
/**
 * 預測變化：記住這台裝置上一次看到的景點預測版本，和最新一版比較分數差。
 * 只在預測更新（generated_at 改變）時才換版本，資料都是真實的歷次預測。
 */
function useDelta(data: SpotsData | null) {
  const [prev, setPrev] = useState<{ at: string; scores: ScoreMap } | null>(null);
  useEffect(() => {
    if (!data) return;
    (async () => {
      const cur: ScoreMap = {};
      for (const x of data.spots) for (const f of x.forecasts) cur[scoreKey(x.id, f.date, f.event)] = f.score;
      const last = await kvGet<{ at: string; scores: ScoreMap } | null>('scores:last', null);
      const before = await kvGet<{ at: string; scores: ScoreMap } | null>('scores:prev', null);
      if (!last || last.at === data.generated_at) {
        if (!last) kvSet('scores:last', { at: data.generated_at, scores: cur });
        setPrev(before);
      } else {
        kvSet('scores:prev', last); kvSet('scores:last', { at: data.generated_at, scores: cur });
        setPrev(last);
      }
    })();
  }, [data?.generated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  return useCallback((id: string, f: Forecast): { diff: number; since: string } | null => {
    const v = prev?.scores[scoreKey(id, f.date, f.event)];
    return v == null || !prev ? null : { diff: f.score - v, since: prev.at };
  }, [prev]);
}

function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener || typeof navigator === 'undefined') return;
    const up = () => setOn(navigator.onLine !== false);
    up();
    window.addEventListener('online', up); window.addEventListener('offline', up);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', up); };
  }, []);
  return on;
}

/** 地區分組：依景點資料的 region 欄位對應 */
export const AREA: Record<string, string> = { 新北: '北部', 台北: '北部', 基隆: '北部', 桃園: '北部', 新竹: '北部', 苗栗: '中部', 台中: '中部', 彰化: '中部', 南投: '中部', 雲林: '中部', 嘉義: '南部', 台南: '南部', 高雄: '南部', 屏東: '南部', 宜蘭: '東部', 花蓮: '東部', 台東: '東部', 澎湖: '離島', 金門: '離島', 馬祖: '離島', 綠島: '離島', 蘭嶼: '離島' };
export const areaOf = (x: Spot) => AREA[x.region] ?? '其他';

export type Store = ReturnType<typeof useStore>;
const Ctx = createContext<Store | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const s = useStore();
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}
export function useApp() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/** 景點在某日某事件的預測；未指定事件時取當日分數最高者 */
export function pickForecast(x: Spot, date: string, event?: 'sunrise' | 'sunset') {
  const fs = x.forecasts.filter((f) => f.date === date && (!event || f.event === event));
  return fs.sort((a, b) => b.score - a.score)[0];
}

export function upcomingDates(spots: Spot[], today: string, n = 7) {
  return [...new Set(spots.flatMap((x) => x.forecasts.map((f) => f.date)))].filter((d) => d >= today).sort().slice(0, n);
}
