// 網頁版 3D 示意圖：同網域的 scene3d 頁面以 iframe 嵌入
import React from 'react';
import { View } from 'react-native';

// 舊版的 service worker 會把 iframe 的導覽換成 App 主頁。載入後檢查是不是 3D 頁面，
// 不是的話更新 service worker 並重新載入整頁（每個工作階段只做一次）。
function checkFrame(e: any) {
  try {
    const doc = e?.target?.contentDocument;
    if (!doc || doc.title.includes('3D')) return;
    const ss = (globalThis as any).sessionStorage;
    if (ss?.getItem('skyline-scene3d-fix')) return;
    ss?.setItem('skyline-scene3d-fix', '1');
    const sw = (globalThis as any).navigator?.serviceWorker;
    Promise.resolve(sw?.getRegistration?.()).then((r: any) => r?.update?.()).catch(() => {}).finally(() => (globalThis as any).location?.reload());
  } catch { /* 跨網域時讀不到，不處理 */ }
}

export function Scene3DView({ url, height }: { url: string; height: number }) {
  return (
    <View style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#090D18' }}>
      {React.createElement('iframe', { src: url, title: '3D 景色示意圖', loading: 'lazy', onLoad: checkFrame, style: { border: 0, width: '100%', height: '100%' } })}
    </View>
  );
}
