---
title: "ZYPC × ADCTF 2026 新生赛 Misc 与音频隐写官解与格式讲解"
shortTitle: "ZYPC×ADCTF 新生赛 Misc & 音频"
date: "2026-09-18 22:00:00"
description: "ZYPC × ADCTF 新生赛全部 7 道 Misc 题（签到二维码、JPEG 尾附加、三层套娃 ZIP 与残缺 QR 修复、PNG 魔数修复与 4K 暗部藏字、PCAPNG 三协议交错隐写、Minecraft 日志审计与 MOTD 协议、Office 加密掩码爆破与自定义 TCP 流 SYNCP 重组）外加立体声 Mid/Side 摩斯音频题《礎の花冠》的官解与格式原理讲解"
tags: ["Writeup", "Misc", "Crypto", "Python", "出题"]
category: "CTF / Official"
order: 2
draft: false
---

上一篇把新生赛的 Reverse 和 Mobile 7 道题沿着 PE / ELF / PyInstaller / APK 四种可执行容器架构拆完了，这一篇把同场题库里剩下的 **7 道 Misc 题** 和 **1 道压箱底的音频隐写题《礎の花冠》** 也一道不落全部亲手做通、复盘写透

很多新生觉得 Misc 是“全靠猜脑洞”，其实真正靠谱的 Misc 做题习惯跟逆向一模一样——**先看懂文件格式或网络协议的“正常长相”，再一眼揪出哪里多了一截字节、哪个魔数不对、哪条流行为反常**

---

## 零、Misc 底层格式魔数与容器架构速查

开拆之前，先把这次 8 道题涉及的全部二进制容器“身份证”贴在桌角：

| 格式 | 开头魔数（Hex） | 结尾标记 / 核心结构 | Misc 高频出题落点 |
| --- | --- | --- | --- |
| **JPEG** | `FF D8 FF`（SOI） | **`FF D9`（EOI）**；中间按 `FF xx + 2B长度` 切分各标记段 | `FF D9` 之后的文件尾附加文本/图片（图种）、EXIF 元数据 |
| **PNG** | **`89 50 4E 47 0D 0A 1A 0A`** | 连续 **Chunk 块链**：`4B长度 + 4B类型 + 数据 + 4B CRC32`，必须以 `IHDR` 开篇、`IEND`（完整 12 字节块 `00 00 00 00 49 45 4E 44 AE 42 60 82`，末尾 `AE 42 60 82` 是其 4B CRC32）收尾 | 破坏前 8 字节文件头、篡改 `IHDR` 宽高导致 CRC32 校验失败、LSB / 暗部亮度藏字 |
| **ZIP** | `50 4B 03 04`（本地文件头） | 末尾有 **EOCD（`50 4B 05 06`）目录结束区**，其最后字段专门存放**压缩包注释（Comment）** | 伪加密、ZIP 注释藏谜题、传统 ZipCrypto 短密码爆破、已知明文攻击 |
| **加密 `.docx`** | **`D0 CF 11 E0 A1 B1 1A E1`**（OLE2） | 未加密 `.docx` 本质是 ZIP (`50 4B`)，一旦设密码会被封装进微软 **OLE2 复合文档**，内含 `EncryptionInfo` 与 `EncryptedPackage` | 用 `office2john.py` 提 `$office$*...` 哈希后交 Hashcat GPU 掩码攻击 |
| **PCAP / PCAPNG** | PCAP：`D4 C3 B2 A1`（小端）<br>PCAPNG：**`0A 0D 0D 0A`**（SHB） | PCAP：24B 全局头 + 每包 16B 包头；PCAPNG：按块存 SHB / IDB / EPB（`type=6`） | 别急着全局 `strings`！先用 `tshark` 协议分级（`io,phs`）+ 会话统计（`conv,tcp`），**TCP 必须按原始序列号重组字节流** |
| **WAV / MP3 立体声** | WAV：`RIFF....WAVE`<br>MP3：`ID3` 或 `FF FB` 帧同步 | 48 kHz 采样、16-bit 量化双声道 PCM（左声道 `L` + 右声道 `R`） | 频谱图画字、**Mid/Side（中/侧声道差分 `L - R`）隐写**、窄带滤出特定频率摩斯载波 |

---

## 一、图片与压缩包底层容器实战（`misc1` ~ `misc4`）

### 1.1 `misc1` 签到（`欢迎.png`）

标准 400×400 PNG（魔数 `89 50 4E 47 0D 0A 1A 0A` 完好），直接扫二维码拿到签到 Flag：

```text
ZYPC{misc?musc?music!!!}
```

### 1.2 `misc2 (第一回)`《首窥妖言，照片深处藏魅影》（`风景秀丽的小岛.jpg`）

作为章回体六部曲的开篇第一回，这道题考的是最经典的 **JPEG 文件尾（EOI）附加数据**：
- 标准 JPEG 图像以 `FF D8`（SOI）开头，经过若干 `APP0/DQT/DHT/SOF/SOS` 段后，在 **`FF D9`（EOI，End of Image）** 处严格结束，所有看图软件读到 `FF D9` 就会停止渲染，后面的字节哪怕塞进整本书也不会影响照片正常显示
- 实测解析 `风景秀丽的小岛.jpg`（174,536 字节），在偏移 **`0x2A6FF`** 处遇到 `FF D9`，后面竟然多出了 **711 字节** 纯文本——是一段关于“登岛暗号”的英文对话，末尾藏着 Base64 字符串 `WllQQ3tEM3YxbF9AbTBuZ191NX0=`
- 直接 Base64 解码拿到登岛暗号：**`ZYPC{D3v1l_@m0ng_u5}`**

### 1.3 `misc3`《连环计》（`first_one.zip`）

这道题把压缩包注释、短密码爆破、文件拼接分离与二维码结构修复四件套全连成了一条环环相扣的锁链：

1. **第一层 & 第二层：读取 ZIP EOCD 文件注释**
   - 很多人用资源管理器双击 ZIP 压根看不到注释，但用 7-Zip / WinRAR 或 Python `zipfile.ZipFile(...).comment` 就能立刻看到每层自带的谜题：
     - `first_one.zip` 注释：`请问一二三四五用阿拉伯数字怎么写` → 密码 **`12345`**，解出 `second_one.zip`
     - `second_one.zip` 注释：`图灵的名字叫什么(以防你不知道是四字小写英文)` → 密码 **`alan`**，解出 `the_last_one.zip`
2. **第三层：5 位纯数字 ZipCrypto 爆破**
   - `the_last_one.zip` 注释：`我想了一个5位数字你猜猜是什么`，搜索空间只有 $10^5 = 100{,}000$，用 `ARCHPR`、`John` 或几行 Python 几秒就能爆出密码 **`46732`**
3. **文件尾分离（Binwalk / 魔数搜寻）**：
   - 解出的 `flag.jpg`（140,051 字节）点开是一张嘲讽图“你被骗了哦，这里没有 flag 嘻嘻嘻嘻嘻”，可千万别信它的鬼话！搜索二进制魔数立刻在偏移 **`0x1F593`**（JPEG 尾后）抓到一张完整的 **11,648 字节 PNG 图片**，切出来一看是张 400×400 的**残缺二维码**——左上、右上、左下三个角的定位符全被挖空了！
4. **QR 码几何架构与定位符手修**：
   - 标准二维码（QR Code）由固定规律的黑白正方形模块组成（尺寸恒为 $21 + 4 \times (V - 1)$，这里黑点外接框 `31..369` 宽 `339 px`，单模块约 `10.27 px`，算出来正是 **Version 4 的 `33 × 33` 网格**！）
   - 只要在左上 `(0,0)`、右上 `(0,26)`、左下 `(26,0)` 三个角落按标准补齐 **`7 × 7` 定位符**（外圈 7×7 黑框、内圈 5×5 白框、中心 3×3 黑块，外围留 1 模块宽白隔离带），再加一圈白色静区（Quiet Zone），任意扫码器立刻识别出真 Flag：

```text
ADCTF{Why_Y0u_D0_N0t_tru5t_m3555}
```

### 1.4 `misc4`《ptwo 大师》（`wallpaper.png`）

双击打不开的 4K 极客壁纸（688,819 字节），先用十六进制工具看前 32 字节做 PNG 结构体检：

```text
偏移 0x00: 30 30 30 30 0d 0a 1a 0a   ← 抓现行！前 4 字节被改成了 "0000"，破坏了 89 50 4E 47！
偏移 0x08: 00 00 00 0d 49 48 44 52   ← IHDR 块 (长 13 字节)
偏移 0x10: 00 00 0f 00 00 00 08 70   ← 宽 0x0F00=3840，高 0x0870=2160 (4K RGBA)
```

实测逐块校验了 `IHDR`（`0x90BECB72`）、`pHYs`（`0x009A9C18`）、`IDAT`（`0xF96DEAE7`）、`IEND`（`0xAE426082`）四个 Chunk 的 CRC32——**全部校验通过**，说明只需要把前 4 字节改回 `89 50 4E 47` 就能无损修好整张 4K 原图！

修好后直接肉眼看还是一片极暗的黑底红绿字符壁纸，把图像 RGB 亮度拉高 10 倍（或用 Stegsolve / PS 拉色阶与曲线），两段藏在极低亮度里的文字立刻清晰浮现：
- 左下角暗红大号 ASCII 艺术字：**`ADCTF{YoU_cAn`**
- 中上方暗绿小字（`To boldly go where no shell has gone before` 下面一行）：**`_SEe_ThRough_ME}`**
- 按题面介绍把前缀替换为实验室前缀即可得 **`ZYPC{YoU_cAn_SEe_ThRough_ME}`**

---

## 二、网络流量与协议栈深度取证（`misc5` & `misc7`）

### 2.1 `misc5 (第六回)`《走马观花，流量池中捉细作》（`island_nightmare.pcapng`）

这道题剧情直承第五回 `re5` 的 `normal_end`，给出一份 1,222 帧的 `island_nightmare.pcapng`（101,380 字节），先理解一下 **PCAPNG 文件结构**：它由一个个 TLV 块拼成——`0x0A0D0D0A`（Section Header Block）、`0x00000001`（Interface Description Block，本题链路类型为 `101 = Raw IP`，所以没有 14 字节以太网头，直接从 IPv4 头开始！）、以及每条抓包记录 `0x00000006`（Enhanced Packet Block）

先跑 `tshark -r island_nightmare.pcapng -q -z io,phs` 看协议分布，发现混杂了 408 帧 ICMP、407 帧 DNS、407 帧 TCP——其中 **1,200 帧全是高度仿真的干扰包**（同主机、同端口、甚至同样带着 `mirror-v2|` 或 `mirror.island` 假标签！），绝不能只靠 `icmp` 或 `dns` 粗筛，必须结合协议头字段里的精确指纹把三路真包精准捞出来：

| 隐写通道 | 精准过滤条件与真包指纹 | 密文与编号提取规则 | 解密密钥 `k` |
| --- | --- | --- | --- |
| **通道 0（ICMP）** | `ip.dst == 10.0.0.81`，Echo Request (`type=8`)，payload 前缀 `mirror-v2\|`，且 **`icmp.id >> 8 == 0x39`** | `mirror-v2\|` 后紧跟的 2 字节即为 `(idx, cipher)` | `(icmp.id >> 8) ^ idx` |
| **通道 1（DNS）** | `ip.dst == 8.8.8.8` UDP 53，域名形如 `<hex_idx>.<b32>.mirror.island`，且 **事务 ID `dns.id >> 8 == 0xC3`** | 第 1 段为 16 进制 `idx`，第 2 段补 `=` 做 Base32 解出 1 字节 `cipher` | `(dns.id >> 8) ^ idx` |
| **通道 2（TCP SYN）** | `ip.dst == 10.0.0.81:31337`，纯 SYN (`flags == 0x02`)，**原始序列号高 16 位 `seq_raw >> 16 == 0xA11C`** 且 **`window >> 8 == 0x5A`** | `idx = window & 0xFF`，`cipher = (seq_raw >> 8) & 0xFF` | `(window >> 8) ^ idx` |

> **给新生的 Wireshark 必避大坑**：Wireshark 默认会把 TCP 序列号显示成从 `0` 开始的**相对序列号（Relative Sequence Number）**，如果直接看 `tcp.seq` 会永远看不到 `0xA11Cxxxx`！必须关闭相对序列号设置，或在脚本/过滤器里明确读 **`tcp.seq_raw`**（原始 32 位大端序列号）

三路包在抓包里的顺序被刻意打乱了，各自按 `idx` 升序排好、逐字节 `cipher ^ k` 解密后，再把三路按列交错（`ICMP = flag[0::3]`、`DNS = flag[1::3]`、`TCP = flag[2::3]`）拼成完整字符串，实测跑通复现脚本立刻吐出：

```text
[+] recovered: ZYPC{Ju5t1c3_D3sc3nd5}
```

---

### 2.2 `misc7`《一封求救信》（v1 掩码爆破版 & v2 流量重组升级版）

这道题留档里保留了最初的 **v1** 和后来强化流量前置关的 **v2** 两个版本，串在一起学刚好把 **Office 加密容器 + GPU 掩码攻击 + 自定义协议 TCP 字节流重组** 三项实战硬技能全打包学会！

#### 底层原理：为什么加密后的 `.docx` 不再是 ZIP？

很多同学都知道把普通 `.docx` 后缀改成 `.zip` 就能解压看里面的 XML，但实测看一眼本题 `flag.docx` 的前 8 字节，你会发现它不是 `50 4B 03 04`，而是 **`D0 CF 11 E0 A1 B1 1A E1`**——这是微软 **OLE2 复合文档（Compound File Binary Format）** 的魔数！一旦给 Office 文档设置打开密码，Word 会把原来的 OOXML ZIP 整体用 AES 加密后塞进 OLE2 容器的 `EncryptedPackage` 流，再把盐值、迭代次数（Office 2007 为 50,000 轮 SHA-1）和校验块写进 `EncryptionInfo` 流

#### v1 流程：邮件社工提线索 + `office2john` + Hashcat GPU 掩码攻击

1. **提取线索**：读完 `email.txt` 的三封往来邮件，抓出三条把爆破空间压缩到极致的约束——长度不超过 10 位、字符集为小写十六进制 `0-9a-f`、文件元数据暴露已知前缀 **`prefix=3df5`**
2. **提取加密哈希**：
   ```bash
   python office2john.py flag.docx > hash.txt
   ```
   去掉开头的 `flag.docx:` 文件名前缀后得到标准 Hashcat `-m 9400`（MS Office 2007）格式哈希：
   ```text
   $office$*2007*20*128*16*d43821661965cd0e8a5dfb7516bd46ba*ac87ae54bcca367255c16d48416082c6*1625b493a5a68a8340f9d639bb080721c2a212e1
   ```
3. **增量掩码攻击（Mask Attack）**：`-a 3` 指定掩码模式，`?h` 代表小写十六进制 `0-9a-f`，配合 `--increment --increment-min=4` 从短到长扫描：
   ```bash
   hashcat -m 9400 -a 3 hash.txt 3df5?h?h?h?h?h?h --increment --increment-min=4
   ```
   扫到 8 位长度（候选数仅 $16^4 = 65{,}536$，独立显卡不到 1 秒、普通 CPU 约 9 秒）立刻出密码 **`3df5434d`**（换算成十进制是 `1039483725`，和协会群号 `1039197005` 只差了 `0x46000` 个数字，估计是当年随手敲偏移留的小彩蛋），打开 `flag.docx` 拿到 **`ZYPC{U_R_4_Rea1_M45k_4++ack_Mas+er}`**

#### v2 升级版：从 1,136 帧 PCAP 里重组自定义 `SYNCP` 字节流抢出前缀

v2 把邮件里直接白给的 `prefix=3df5` 拿掉了，换成附带一份 1,136 帧的标准 PCAP（`traffic.pcap`，240,691 字节），要求选手先完成真正的流量取证再进掩码爆破：

1. **先分流定位异常会话**：跑 `tshark -r traffic.pcap -q -z conv,tcp` 会发现，几十条普通 HTTP/8080 干扰流全是 0.03 秒的短连接，唯独 **`10.13.37.77:49152 <-> 203.0.113.77:41772`** 持续了近 900 秒、传输 9.4 KB 未被 Wireshark 识别的原始 TCP 数据，开头 5 字节是自定义协议魔数 **`SYNCP`**（`53 59 4E 43 50`）
2. **为什么绝对不能直接对 PCAP 做 `strings`？**：因为 **TCP 是面向字节流的传输层协议，不是一个个孤立的报文**！出题脚本故意把 6 条 `artifact-note\0 + ordinal(u32) + \0opaque\0 + 17B噪声 + value\0 + 1B真实字符` 的有效字节精准切在 TCP Segment 分片边界上，单包搜索必丢边界
3. **按 `tcp.seq_raw` 重组服务器响应流**：过滤 `ip.src == 203.0.113.77 && tcp.dstport == 49152 && tcp.len > 0`，实测抽出 **47 个 TCP 段**、按原始序列号排序拼接为 **9,456 字节**完整 `SYNCP` 响应流，顺序解析 6 条 `artifact-note` 记录：

```python
import struct, subprocess

r = subprocess.run(
    ["tshark", "-r", "traffic.pcap",
     "-Y", "ip.src == 203.0.113.77 && tcp.dstport == 49152 && tcp.len > 0",
     "-T", "fields", "-e", "tcp.seq_raw", "-e", "tcp.payload"],
    capture_output=True, text=True, check=True,
)
# 题目为合成纯净流量，无 TCP 重传与分段重叠，可直接按 seq_raw 排序拼接
segs = sorted(
    (int(a), bytes.fromhex(b))
    for ln in r.stdout.splitlines() if "\t" in ln
    for a, b in [ln.split("\t", 1)] if b
)
stream = b"".join(p for _, p in segs)

recs, off, marker = [], 0, b"artifact-note\x00"
while (st := stream.find(marker, off)) != -1:
    ordinal = struct.unpack_from("<I", stream, st + len(marker))[0]
    vm = stream.find(b"value\x00", st + len(marker))
    recs.append((ordinal, stream[vm + 6]))
    off = vm + 7

prefix = bytes(v for _, v in sorted(recs)).decode()
print("prefix =", prefix)  # '9fe92-'
```

拿到前缀 `9fe92-` 后，结合邮件提示“小写十六进制加短横线 `0123456789abcdef-`，总长不超过 12 位”，用自定义字符集 `-1 0123456789abcdef-` 跑掩码 `9fe92-?1?1?1?1?1?1` 即可爆出 v2 新密码 **`9fe92-88-2a4`** 解开文档！（若需同时覆盖不足 12 位的候选口令，可补 `--increment --increment-min=6`）

---

## 三、海量日志审计与 Minecraft 协议 OSINT（`misc6`）

`mc-osint-纯文字` 给出一份 `2026-3-27.log`（总大小 **239,495 字节 ≈ 233 KiB**，共 2,087 行——这个 233 KiB 其实是出题人特意塞了 **1,571 行 WARN/ERROR 报错** 凑出来的整活彩蛋哈哈）

- **日志审计第一原则：先按级别降噪**——面对两千行日志绝不要从第 1 行肉眼往下滑，直接用 `rg` 筛掉 `WARN`/`ERROR`、只看 `Async Chat Thread` 聊天线程或匹配 `IP:Port` 正则 `\b\d{1,3}(\.\d{1,3}){3}:\d+\b`，瞬间在末尾定位 `<LHM056>` 和 `<Tookiiiii>` 的公屏对话，捞出三个公网 Minecraft 服务器地址：
  `110.42.9.71:23109`、`43.226.61.34:55368`、`103.40.14.32:61222`
- **底层协议知识点（Minecraft Server List Ping / MOTD）**：客户端在多人游戏列表里不需要登录账号就能看到服务器简介（MOTD），靠的是基于 TCP 的 **SLP（Server List Ping）** 轻量握手协议——客户端连上目标端口后先发一个带 `Next State = 1 (Status)` 的 Handshake 包（VarInt 长度前缀 + 协议号 + 地址 + 端口），再发一个 `0x00` Status Request 包，服务端就会直接返回一段 UTF-8 JSON（含版本号、在线人数和 `description` 即 MOTD 文本），无论用游戏客户端、Python `mcstatus` 还是在线探测站 `mcsrvstat.us` 都能读出藏在 MOTD 里的 Flag：**`ZYPC{T0_B3_Th3_M1n3Craft_G@oSh0u}`**

---

## 四、数字音频 PCM 与立体声 Mid/Side 隐写（`morse_song`《礎の花冠》）

压轴的是一道带着浓浓邦多利情怀的音频隐写题——载体直接选了 Roselia 的《礎の花冠》（48 kHz、立体声双声道、320 kbps MP3，还用心用 `ffmpeg` 的 `-disposition:v:0 attached_pic` 嵌入了 MJPEG 专辑封面与 ID3v2.3 标签）

### 4.1 亲手实测两版迭代：为什么 `L - R` 侧声道隐写这么巧妙？

把文件夹里的源码和两份音频实测对比一遍，刚好能给新生讲透音频隐写从入门到进阶的跨越：

1. **普通直混版（`create_morse_song.py` → `challenge.mp3`）**：
   - 把摩斯音频 `flag.mp3` 连续切成三段（每段约 6.47 秒），直接**左右同相**（`L = L0 + m, R = R0 + m`）混进三个纯音乐间奏 `0:00`、`2:19`、`3:56`，并顺手把原曲在这三个区间的音量压低到 `0.28`（Ducking）
   - 实测它的 **Mid 中声道 `(L+R)/2`** 在 781 Hz 处的能量高达 `0.0633` RMS，而 `Side (L-R)/2` 几乎归零（`0.001` RMS）——直接听歌就能听见间奏里有滴答声，截三段拼起来即可解摩斯
2. **立体声 Mid/Side 差分隐写版（`create_morse_side_song.py` → `morse_side_challenge.wav`）**：
   - 正常流行/摇滚歌曲里，主唱人声、底鼓、贝斯和大部分主奏乐器都是居中摆位（即左声道 ≈ 右声道，集中在 **Mid 中声道 $M = \frac{L + R}{2}$**）
   - 出题脚本**完全不压低原曲音量**，而是在 `0:03`、`2:20`、`3:57` 三个间奏窗口，把摩斯波形 $m(t)$ 以**左右反相**的形式偷偷加进立体声：
     $$L'(t) = L_0(t) + g \cdot m(t), \qquad R'(t) = R_0(t) - g \cdot m(t)$$
   - 这招太妙了！直接播放或在单声道外放设备把左右声道相加时，$(L' + R')/2 = (L_0 + R_0)/2$，**`+m` 和 `-m` 正负相消彻底归零**，正常听歌几乎毫无违和感；而一旦你把右声道反相再与左声道相加（即提取 **Side 侧声道**）：
     $$S(t) = \frac{L'(t) - R'(t)}{2} = \frac{L_0(t) - R_0(t)}{2} + g \cdot m(t)$$
     中置的主唱与乐器瞬间大幅抵消，隐藏的摩斯信号反而成倍凸显出来！（实测 `morse_side_challenge.wav` 的 `Side` 在 781 Hz RMS 飙升到 **`0.0545`**，接近 `Mid`（`0.006`）的一个数量级（约 9 倍）！）

### 4.2 实操提取与自动解码闭环

- **Audacity 图形化操作**（新手最直观）：打开音频 → 音轨下拉菜单选 **拆分立体声到单声道** → 单独选中下方右声道 → 顶部菜单 **效果器 → 反相（Invert）** → 全选两条轨道 → **轨道 → 混音并渲染为单声道** → 若有残余伴奏，用滤波器/均衡器只保留 **700 ~ 900 Hz**（实测摩斯载波中心主频精准在 **781 Hz**）
- **FFmpeg 一行流提取侧声道**（免开软件，3 秒出片）：
  ```bash
  ffmpeg -i morse_side_challenge.wav -af "pan=mono|c0=0.5*c0-0.5*c1" side.wav
  ```
- **截取拼接三段并解摩斯**：截取 `0:03.000 ~ 0:09.470`、`2:20.000 ~ 2:26.470`、`3:57.000 ~ 4:03.470` 按顺序首尾拼接（不变速不变调），在 781 Hz 附近做窄带带通滤波 + 12 ms 滑动 RMS 包络检测，亲手跑出清晰的点划序列（实测点长 `54.4 ms`、划长 `175.3 ms`，精准符合标准 `1:3` 节奏比）：

```text
--.. -.-- .--. -.-.  -.-- -.- .-.. ... ..--.- -... ..- ..--.- .--. .---- -. ..--.- -... ..- ..--.- -..- .---- -. --.
```

结合大小写与花括号格式，还原出最终 Flag（邦 u 看了直接笑出声的那种）：

```text
ZYPC{Ykls_Bu_P1n_Bu_X1ng}
```

> **顺手避个坑**：这道题不需要搬出 MSST / Demucs 跑 AI 人声分离！MSST 擅长分人声与伴奏，但纯靠立体声物理相位的差分信号只需要最朴素的 `L - R` 加减法——遇到立体声音频题时，先在脑子里默念一遍 **“看频谱、看波形、算 `L+R` 和 `L-R`”** 三板斧，很多时候一秒就能破案

---

整套新生赛 15 道题（7 道 RE/Mobile + 8 道 Misc/音频）到这里就全部亲手实测、从底层结构讲透收官了，回头看，其实每一道题都在用一种很温柔的方式告诉新手同一件事：**计算机世界里没有凭空变出来的魔法，无论是 `.rdata` 里的魔改码表、PE 尾巴上挂着的 5 MB PyInstaller 压缩包、`FF D9` 后多出来的 711 个字节，还是立体声左右声道里一正一负抵消掉的 781 Hz 脉冲，只要你愿意沉下心去读懂它的结构规范，真相永远安安静静地摆在那里等你揭开**
