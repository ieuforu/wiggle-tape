# Wiggle Tape

**画一条线，让它唱歌，再传给下一个人。**

[在线玩](https://wiggle.selena.ink/) · [给小猫加一段贝斯](https://wiggle.selena.ink/t/a000000000000001) · [English](README.md) · [下载离线版](https://github.com/ieuforu/wiggle-tape/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush)

![画出小猫的旋律，拉动青蛙的曲线，四个声部一起合唱](docs/wiggle-tape.gif)

登录 GitHub，打开最近一次成功的 main 构建，在 Artifacts 中下载 wiggle-tape。解压后用 Chrome 打开 index.html 即可离线玩。

## 在线接力 v0.4

点开 [First meow](https://wiggle.selena.ink/t/a000000000000001)，按播放听猫咪的旋律，沿虚线给青蛙画一段贝斯。点 Share 选择下一位角色，点 Post public remix 后，把短链接发给朋友。点 Tree 可以从第一轮开始听。

- Wall 的 Latest 展示最近 60 条，Daily jam 展示同一天的作品，My posts 展示当前浏览器发布的作品。
- 发布会公开曲谱、可选署名、封面、接力关系和下一位角色。署名未经验证。管理权限随浏览器 Cookie 保存，清除后无法自行删除。点 ••• 可以删除自己的作品或举报并隐藏别人的作品。原曲被删除后，已有改编仍保留。
- Copy unlisted link 只把曲谱编码进链接，不发布到作品墙。拿到链接的人可以继续转发。

## 本地运行

推荐 Node.js 24 或更高版本。当前版本用 Node.js 26.15 验证。

```sh
git clone https://github.com/ieuforu/wiggle-tape.git
cd wiggle-tape
npm ci
npm run build
npm test
npm start
```

打开 http://127.0.0.1:5173/ 。项目带两种运行方式。

- 完整版本通过 npm start 在本机运行。作品墙使用 Node.js 内置 SQLite，保存在 .tapes/wall.sqlite。可通过 PORT 和 TAPE_DIR 指定端口和数据目录。重启服务会保留数据。同步备份时请先停服。
- 独立版直接用 Chrome 打开 dist/index.html。适合离线创作、导出和传递文件，没有服务器作品墙。npm run dev 只预览前端，开发服务器不提供单文件导出。

## 从一条线开始

首次打开时沿虚线给缺席的角色画一段旋律。也可以直接打开 [Daily jam](http://127.0.0.1:5173/?jam=today)，每天按本机日期提供同一首起始曲，今日草稿与 My studio 分开保存。

1. **听和画**。选中声部，在空白处按住拖动，位置越高音调越高。松开自动合奏。点击角色或线条只试听，拖动已有线条只改变附近的一段。Esc 放弃本次笔画。按 1–4 选轨，画布获得焦点后按 Enter 开始、方向键移动、Enter 完成。
2. **编曲**。Choir 是本地合成的角色拟声，Synth 切回传统电子乐器。Groove 可以切换三种音阶、三种节奏、和声和房间回响。支持静音、60–180 BPM、撤销、重做。每段循环八拍。
3. **保存**。My tapes 保留浏览器内的草稿与收藏。清除站点数据会移除这些本地记录。重要作品可以用 Share 导出独立 HTML。旧版编码仍可在新版打开。
4. **接力**。Wall 保留三个起始作品，另有一组标为 Studio demo 的接力示例。点 Remix 打开、补上你的一轨，再用 Share 选下一位的声部，点 Add remix to local wall。Tree 展示来源和各个分支，可以点节点试听，选中末端后点 Play lineage 听从原曲到这一版的变化。作品页默认显示原版，同一浏览器若有改动可以点 My draft 恢复，再用 Hear original 比较。
5. **离线传递**。Share 导出的 HTML 和曲谱码可在另一台设备离线接力，附带最新一轮和目标声部。离线文件不包含作者资料或在线作品树。选声部是邀请，接力者可以自由修改其他轨道。
6. **导出**。动画为 1440 × 810、30 fps，支持 H.264 和 AAC 的浏览器输出 MP4，其次尝试 WebM。WAV 是 48 kHz 单声道，一个完整循环。只改一条线时，还可导出原版和改编对照短片。
7. **回放**。点 Replay 预览或导出带声音的创作短片。最近 8 次画线和弯曲会按乐曲节奏重演，结尾播放完整合奏。浏览器最多为最近 16 个曲谱版本保留回放记录。没有笔迹记录时，Voice by voice 按声部演示。分享文件和作品墙只带最终曲谱。

## Node 本地模式的数据边界

作品墙仅监听本机。作品页地址仅供本机使用，不能发给外网用户直接打开。只有显式点作品墙保存按钮时才写入曲谱、署名、封面、邀请声部与父作品编号。署名未经验证。最近作品列表展示 60 条，单棵树展示前 250 条，接力最多 100 层。

管理菜单允许在创建作品的浏览器中删除新版作品，后续改编会保留。清除 Cookie 会失去管理权限。其他作品可在本机标记并隐藏。每个浏览器标识每分钟最多可写入 12 次。当前未提供账号、公共审核和公网防滥用措施。不要把本地服务直接暴露到公网。

## 自托管公共墙

安装 Go 1.26 或更高版本，运行 npm ci 和 npm run social，在 http://127.0.0.1:5174/ 体验公共版。先运行 npm run build 再运行 go test ./... 和 go build -o wiggle-tape . 可生成独立程序。公共版数据单独保存在 .tapes/social.sqlite。线上配置、备份和举报处理见 [部署说明](README.md#host-a-shared-wall)。

## 代码

- src/gesture.ts、src/art.ts 负责曲线拾取、局部弯曲和角色互动。
- src/score.ts 负责轨迹、版本兼容与接力码，src/music.ts 负责节奏偏移和调式。
- src/choir.ts、src/instruments.ts、src/sound.ts 负责分轨合成、实时变调及播放时钟。
- src/jam.ts 负责每日曲目与引导，src/replay.ts 和 src/preview.ts 负责笔迹记录与回放。
- src/export.ts 实现逐帧编码，src/tree.ts、src/wall.ts 与 server.mjs 提供本地作品墙和接力关系。
- 安装 FFmpeg 后，在项目根目录运行 node scripts/trailer.mjs preview.mp4 可重新生成 16 秒演示短片。

## 依赖与声明

本项目采用 [MIT 许可证](LICENSE)。Mediabunny 1.66.8 使用 MPL 2.0，原始源码见 https://github.com/Vanilagy/mediabunny/tree/v1.66.8 。Fredoka 与 Nunito 使用 SIL OFL 1.1。构建时从依赖包嵌入授权文本。服务端使用 @napi-rs/canvas 渲染封面，不随单文件分发。
