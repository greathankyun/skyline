// 景點即時畫面：只收公開、可用 YouTube 官方播放器嵌入的直播。
// 嵌入與否由影片擁有者在 YouTube 設定；若擁有者關閉嵌入或直播重開換了網址，畫面會顯示無法播放，
// 所以每支都附上原始頁面連結作為備援。
// 新增或更換前，先到該頻道的 /streams 頁確認標示「直播」：同頻道常有名稱相近的縮時或歷史影片。沒有真直播的景點就不放。
export type Cam = { title: string; by: string; embed: string; page: string; place?: string };

const XIANGSHAN: Cam = {
  place: '象山', title: '象山看台北 4K 即時影像', by: '台北市政府觀光傳播局',
  embed: 'https://www.youtube.com/embed/z_fY1pj1VBw', page: 'https://www.youtube.com/watch?v=z_fY1pj1VBw',
};

export const LIVECAMS: Record<string, Cam[]> = {
  xiangshan: [XIANGSHAN],
  taipei101: [{ ...XIANGSHAN, title: '象山看台北（畫面中可看到 101）' }],
  tamsui: [{
    title: '淡水漁人碼頭即時影像', by: 'YouTube 公開直播',
    embed: 'https://www.youtube.com/embed/xwAWSh35uuw', page: 'https://www.youtube.com/watch?v=xwAWSh35uuw',
  }],
  alishan: [
    { title: '小笠原平台觀日出直播', by: '林業及自然保育署 阿里山國家森林遊樂區',
      embed: 'https://www.youtube.com/embed/6Y97q9KrhwA', page: 'https://www.forest.gov.tw/0010156' },
    { place: '阿里山風景區', title: '阿里山即時影像（官方播放清單）', by: 'YouTube「【官方】阿里山即時影像」',
      embed: 'https://www.youtube.com/embed/videoseries?list=PLMB4gvCri2K490D_Vwx9ZKAoFnBhtYK50',
      page: 'https://www.youtube.com/playlist?list=PLMB4gvCri2K490D_Vwx9ZKAoFnBhtYK50' },
  ],
  hehuan: [{
    title: '合歡山武嶺即時影像（播放清單）', by: 'YouTube 公開直播',
    embed: 'https://www.youtube.com/embed/videoseries?list=PLM1_nyY9qtD0hVUrbq-bog9L_6PZvnQIv',
    page: 'https://www.youtube.com/playlist?list=PLM1_nyY9qtD0hVUrbq-bog9L_6PZvnQIv',
  }],
};
export const embedUrl = (c: Cam) => `${c.embed}${c.embed.includes('?') ? '&' : '?'}autoplay=1&mute=1&playsinline=1&rel=0`;
