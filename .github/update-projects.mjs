import { readFileSync, writeFileSync } from 'node:fs';

const owner = 'kannagi0303';
const files = ['README.md', 'README.zh-TW.md', 'README.ja.md'];
const labels = [
  ['Total downloads', 'Apps', 'Libraries', 'Other repositories', 'No longer maintained', 'Latest', 'downloads', 'total', 'Fork'],
  ['總下載次數', '應用程式', '程式庫', '其他倉庫', '停止維護', '最新版', '次下載', '累計', 'Fork'],
  ['総ダウンロード数', 'アプリ', 'ライブラリ', 'その他のリポジトリ', 'メンテナンス終了', '最新版', '件のダウンロード', '累計', 'フォーク'],
];
const projects = new Map([
  ['yt-dlp-gui-v2', [1, 'A portable video downloader for Windows.', 'Windows 可攜式影片下載工具。', 'Windows 用のポータブル動画ダウンローダー。']],
  ['Sunohozen', [1, 'Back up and play your Suno songs on Windows.', '在 Windows 上備份和播放 Suno 歌曲。', 'Windows で Suno の曲をバックアップして再生できます。']],
  ['MPC-VR-Edition', [1, 'Improve video quality and motion on Windows.', '提升 Windows 影片畫質與播放流暢度。', 'Windows で動画の画質と動きの滑らかさを向上させます。']],
  ['RelayGate', [1, 'A Windows proxy for filtering and routing web traffic.', '用於過濾和轉送網路流量的 Windows 代理伺服器。', 'Web 通信のフィルタリングと転送を行う Windows 用プロキシ。']],
  ['yt-dlp-gui', [1, 'The original Windows GUI for yt-dlp.', '最初為 yt-dlp 製作的 Windows 圖形介面。', 'yt-dlp 向けの初代 Windows 用 GUI。']],
  ['SharedYAML', [2, 'Share YAML data across apps and watch for changes.', '讓多個應用程式共用 YAML 資料，並即時接收變更通知。', '複数のアプリで YAML データを共有し、変更を監視できます。']],
  ['LocaleYAML', [2, 'Translate Rust apps with YAML and reload translations live.', '用 YAML 翻譯 Rust 應用程式，儲存後即時更新。', 'Rust アプリの翻訳を YAML で管理し、変更をすぐに反映します。']],
  ['egui_rell', [2, 'A XAML-like layout library for egui.', '適用於 egui 的類 XAML 排版程式庫。', 'egui 向けの XAML 風レイアウトライブラリ。']],
  [owner, [3, 'My GitHub profile and project statistics.', '我的 GitHub 個人首頁與專案統計。', 'GitHub のプロフィールとプロジェクト統計。']],
]);

async function api(path, optional = false) {
  const headers = { 'User-Agent': 'kannagi0303-profile' };
  if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
  const response = await fetch('https://api.github.com/' + path, { headers });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  return response.json();
}

async function pages(path) {
  const results = [];
  for (let page = 1; ; page++) {
    const batch = await api(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page);
    results.push(...batch);
    if (batch.length < 100) return results;
  }
}

const count = release => release.assets.reduce((n, file) => n + file.download_count, 0);
const number = n => n.toLocaleString('en-US');
const repos = (await pages('users/' + owner + '/repos?type=owner'))
  .filter(repo => repo.owner.login === owner && !repo.private && repo.visibility === 'public');
if (!repos.some(repo => repo.name === owner)) throw new Error('Incomplete repository list');
const order = [...projects.keys()];
const rank = repo => projects.has(repo.name) ? order.indexOf(repo.name) : order.length;
repos.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
let total = 0;
for (const repo of repos) {
  const path = 'repos/' + owner + '/' + repo.name + '/releases';
  const releases = (await pages(path)).filter(r => !r.draft);
  const latest = releases.some(r => !r.prerelease) ? await api(path + '/latest', true) : null;
  repo.latest = latest && !latest.draft && !latest.prerelease ? latest : null;
  repo.downloads = releases.reduce((n, r) => n + count(r), 0);
  total += repo.downloads;
  console.log(repo.name, repo.latest?.tag_name ?? '-', repo.latest ? count(repo.latest) : '-', repo.downloads);
}

function render(i) {
  const t = labels[i];
  const lines = ['**' + t[0] + (i ? '：' : ': ') + number(total) + '**'];
  for (const group of [1, 2, 3]) {
    const items = repos.filter(repo => (projects.get(repo.name)?.[0] ?? 3) === group);
    if (!items.length) continue;
    lines.push('', '### ' + t[group], '');
    for (const repo of items) {
      const url = 'https://github.com/' + owner + '/' + repo.name;
      const desc = projects.get(repo.name)?.[i + 1];
      const info = [];
      if (repo.archived || repo.name === 'yt-dlp-gui') info.push(t[4]);
      if (repo.fork) info.push(t[8]);
      if (repo.latest) {
        const tag = repo.latest.tag_name.replace(/[^A-Za-z0-9.\-]/gu, c => '&#' + c.codePointAt(0) + ';');
        const link = '[' + tag + '](' + url + '/releases/tag/' + encodeURIComponent(repo.latest.tag_name) + ')';
        info.push(t[5] + ' ' + link + ' → ' + number(count(repo.latest)) + ' ' + t[6]);
      }
      if (repo.latest || repo.downloads) info.push(i ? t[7] + ' ' + number(repo.downloads) + ' ' + t[6] : number(repo.downloads) + ' total');
      if (repo.stargazers_count) info.push('★ ' + number(repo.stargazers_count));
      lines.push('- **[' + repo.name + '](' + url + ')**' + (desc ? ' — ' + desc : '') + (info.length ? '<br>\n  ' + info.join(' · ') : ''));
    }
  }
  return lines.join('\n');
}

const updates = files.map((file, i) => {
  const original = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  const start = '<!-- downloads:start -->', end = '<!-- downloads:end -->';
  if (original.split(start).length !== 2 || original.split(end).length !== 2 || original.indexOf(start) >= original.indexOf(end)) throw new Error(file);
  const content = original.slice(0, original.indexOf(start) + start.length) + '\n' + render(i) + '\n' + original.slice(original.indexOf(end));
  return [file, content];
});
for (const [file, content] of updates) writeFileSync(file, content);
