// 網頁版 3D 示意圖：同網域的 scene3d 頁面以 iframe 嵌入
import React from 'react';
import { View } from 'react-native';

export function Scene3DView({ url, height }: { url: string; height: number }) {
  return (
    <View style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#090D18' }}>
      {React.createElement('iframe', { src: url, title: '3D 景色示意圖', loading: 'lazy', style: { border: 0, width: '100%', height: '100%' } })}
    </View>
  );
}
