// App 版 3D 示意圖：WebView 載入已部署的 scene3d 頁面
import React from 'react';
import { View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

// react-native-webview 的型別與目前 React 型別不相容，這裡放寬型別
const WebView = RNWebView as any;

export function Scene3DView({ url, height }: { url: string; height: number }) {
  return (
    <View style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#090D18' }}>
      <WebView source={{ uri: url }} style={{ flex: 1, backgroundColor: '#090D18' }} nestedScrollEnabled />
    </View>
  );
}
