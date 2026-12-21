---
title: "寒假每日杂项与流量分析记：Apache 浏览器指纹、Brainfuck、图片修复和 SSRF 时间盲注"
shortTitle: "日志指纹与 SSRF 流量分析实战"
date: "2026-01-25 23:00:00"
category: "CTF / Web & Misc"
order: 1
tags: ["Misc", "日志分析", "PowerShell", "Wireshark", "SSRF", "Gopher", "SQL盲注"]
description: "践行 ISCTF 后立下的寒假每日 Misc 计划：记下从 Apache 轮转日志里用 PowerShell 管道捞浏览器指纹、在 Wireshark 里顺着 http.time>=3.0 拆穿 SSRF + Gopher + SQL 时间盲注攻击链，以及 Brainfuck、改 PNG 高度和 GIF 拼图等小杂项"
pinned: false
draft: false
---

打完 ISCTF 立过 flag 说寒假每天刷几道 Misc 补短板，这周老老实实刷了一波日志取证、流量分析和图片隐写，顺便把这周实习里查网络、看日志的手感也一起练了

挑几道含金量高或者挺有意思的整理成一篇，尤其是那道日志指纹和那道 SSRF 流量分析，拆完感觉把 Web 和取证的思路串通了一大截

---

## `茉莉molly`：Linux 日志排查与 PowerShell 管道捞浏览器指纹

刚研究完浏览器指纹没两天就撞上了一道浏览器指纹分析题，巧得离谱——题干说攻击者的某个浏览器指纹在多次入侵事件里频繁出现了上千次，要求把这串指纹做 32 位小写 MD5 提交

先看给的 Linux `/var` 目录结构（直接一图流展示）：

![Molly 题目解压出的目录结构](/media/20260125-week8-molly-dirs.webp)

### 1. 先按目录职能排除无关干扰项
- `/var/backups`：系统备份文件（除非管理员脑抽把攻击日志也备份进去了哈哈，否则通常不是第一目标）
- `/var/lib`：程序运行依赖的状态和库文件
- `/var/opt`：可选第三方软件包的数据
- **`/var/log`**：日志文件，直奔这里！

进了 `/var/log` 继续按日志类型快速筛选：
- `auth.log` / `wtmp` / `btmp`：管用户登录、SSH 连接，跟浏览器指纹无关
- `syslog` / `kern.log` / `messages`：系统内核和通用运行消息
- `dpkg.log` / `apt`：装卸载软件的记录
- **`apache2/`**：Apache 是最常见的 Web 服务器之一，访问记录和浏览器 `User-Agent` 全躺在这里！

### 2. 别被 `0` 字节的 `access.log` 骗了：认识日志轮转（Log Rotation）
切进 `apache2/` 列一下文件：

```text
Mode                 LastWriteTime         Length Name
----                 -------------         ------ ----
-a----          2025/7/2     16:11              0 access.log
-a----         2025/9/15     23:47        1355381 access.log.1
-a----          2025/7/2     16:11              0 error.log
-a----          2025/7/2     16:11          88794 error.log.1
-a----          2023/8/2      9:39              0 other_vhosts_access.log
```

`access.log` 是空的，真正装满 1.35 MB 记录的是 **`access.log.1`**——Linux 服务器通常会定期做**日志轮转（Log Rotation）**，把旧日志归档重命名为 `.1`、`.2`，新开一个空的 `access.log` 接着记

### 3. 上周刚夸完 PowerShell，今天立刻派上大用场！
Apache 标准访问日志每一行大概长这样：

```text
IP地址 - - [时间] "请求方法 路径 协议" 状态码 大小 "Referer" "User-Agent"
```

用双引号 `"` 切割每一行，索引 `[5]` 刚好就是 `User-Agent`（浏览器指纹），直接甩一条 PowerShell 管道按出现次数倒序排前五：

```powershell
Get-Content .\access.log.1 |
  ForEach-Object { $_.Split('"')[5] } |
  Group-Object |
  Sort-Object Count -Descending |
  Select-Object -First 5
```

- `Get-Content`：逐行读日志
- `Split('"')[5]`：按双引号切开取第 6 段（User-Agent）
- `Group-Object`：把相同的指纹归成一组统计次数
- `Sort-Object Count -Descending`：按次数从高到低排
- `Select-Object -First 5`：只看前 5 名

回车一敲结果直接跳出来：

```text
Count Name                      Group
----- ----                      -----
 6543 Mozilla/5.0 (Windows N... {Mozilla/5.0 (Windows NT 10.0; Win64; x64) ...}
   29 Apache/2.4.38 (Debian)... {Apache/2.4.38 (Debian) ...}
   12 Mozilla/5.0 (Macintosh... {Mozilla/5.0 (Macintosh; Intel Mac OS X ...}
    5 curl/7.29.0               {curl/7.29.0, ...}
    1 curl/7.68.0               {curl/7.68.0}
```

榜一夸张地出现了 **6543 次**！因为默认表格显示带省略号，加一个 `-ExpandProperty Name` 把完整字符串吐出来：

```powershell
Get-Content .\access.log.1 |
  ForEach-Object { $_.Split('"')[5] } |
  Group-Object |
  Sort-Object Count -Descending |
  Select-Object -First 1 |
  Select-Object -ExpandProperty Name
```

拿到完整指纹：

```text
Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.88 Safari/537.36
```

拿去算个 32 位小写 MD5，直接一发入魂！

---

## 流量分析：拆穿一条经典的 `SSRF + Gopher + SQL 时间盲注` 攻击链

经典 `.pcapng` 流量包起手，题干啥提示也没给，只问能不能把 flag 找出来，打开 Wireshark 先扫一眼开屏包列表：

![Wireshark 中抓到的 SSRF + Gopher 异常请求包](/media/20260125-week8-pcap-ssrf.webp)

一眼盯住第 4、11、22 等包的 Info 栏，全是密密麻麻的 `/index.php?url=gopher://127.0.0.1:80/_POST%20...`

把其中一条完整 URL 拎出来做**两次 URL 解码**（为什么是两次？下面复盘说），藏在里面的真实 HTTP 报文立刻现原形：

```http
POST /admin.php HTTP/1.1
Host: localhost:80
Connection: close
Content-Type: application/x-www-form-urlencoded
Content-Length: 78

id=1) and if((ascii(substr((select flag from flag),1,1))='40'),sleep(3),0) -- 
```

看到 `if(..., sleep(3), 0)` 我瞬间秒懂了！这是典型的 **SQL 时间盲注**：
- `substr((select flag from flag), 1, 1)` 每次只抠出 flag 的第 `k` 个字符；
- `ascii(...)='40'` 猜它的 ASCII 码是不是 `40`；
- **如果猜中了，数据库就执行 `sleep(3)` 故意卡住 3 秒再回包；猜错了就立刻秒回！**

也就是说，回包内容本身一模一样看不出任何端倪，真正的信号全藏在 **响应耗时（`Time`）** 里！

那还说啥了，直接在 Wireshark 顶部过滤栏敲上：

```text
http.time>=3.0
```

![按 http.time>=3.0 过滤出所有猜中 flag 字符的延迟回包](/media/20260125-week8-pcap-time.webp)

所有延迟超过 3 秒的包瞬间整整齐齐列了出来！把每一个命中包对应的请求参数二次 URL 解码，按字符位次把 ASCII 码一个一个翻译出来，连成一串套上 `flag{}`，直接 bingo！

### 复盘这条“晶碘牢饭”三段式攻击链
把这道题背后串起来的三个 Web 安全经典知识点捋成一条线，记下来以后打 Web 和流量都能用：

```text
[1] 入口漏洞：SSRF（服务端请求伪造）
    /index.php?url=... 让服务器替攻击者访问外部无法直连的内网 127.0.0.1:80/admin.php
            │
            ▼
[2] 协议载体：Gopher 协议 + 双重 URL 编码
    Gopher 能直接构造原始 TCP 字节流，从而通过 SSRF 打出完整的 HTTP POST 请求
    • 第一层编码：让 Gopher 正确传达报文里的回车换行（%0d%0a）
    • 第二层编码：让整条 gopher:// 串能安稳放进 PHP 的 url=... 参数里不截断
            │
            ▼
[3] 数据窃取：SQL 时间盲注（sleep(3)）
    SSRF 回显不可见，干脆用“猜对就睡 3 秒”的时间侧信道逐位把 flag 挤出来
```

不得不佩服想出这套组合拳的人，既要懂协议编码又得有耐心，确实挺有想象力的

---

## 顺手记几道好玩的小杂项

这周还顺手刷了五道画风各异的小杂项，简单记下核心思路和工具收获：

### 1. `can_has_stdio?`：撞见几个月前在 B 站看过的 Brainfuck 语言
打开是个无后缀文件，里面排成一颗大星星形状的 `> < + - . , [ ]`：

```brainfuck
++++++[>++>+++>++++>+++++>++++++>+++++++>++++++++>+++++++++...
```

你说扯不扯，几个月前在 B 站刷科普视频刚看过这门就为了“fuck brain”设计的奇葩语言 **Brainfuck**（一共就 8 个符号，靠一个指针在内存数组上左右移、加减当前格子、循环和读写），今天居然真在题里碰上了！直接扔在线解释器（顺手在本地也留了份 Python 解释器脚本），秒出 `flag{esolangs_for_fun_and_profit}`

### 2. `2017_Dating_in_Singapore`：日历描点脑洞
给了一串用 `-` 分隔的数字：`01081522291516170310172431-050607132027262728-...`，数了一下刚好 **12 组**！

![2017_Dating_in_Singapore 题目提示图](/media/20260125-week8-singapore.webp)

每组拆成两位数字（如 `01 08 15 22 29 ...`），照着当年 12 个月的日历把对应日期涂黑，居然一个个描出了英文字母，拼起来是 `HITB{CTFFUN}`，脑洞真大

### 3. `normal_png` & `glance-50` & `Let_god_knows`：图片隐写三连
- **`normal_png`（改 PNG 高度）**：虽然拿到图习惯先扔随波逐流一把梭，还是把正经原理记一下——图片看着像 9:16 却被截矮了（宽 `620`，高 `875`，按比例高应该在 `1102` 左右），拖进 010 Editor 把 IHDR 里的高度 `03 6B` 改成 `04 6B`，藏在底下的半截 flag 立马现形
- **`glance-50`（GIF 拆帧拼图）**：先把 GIF 用工具按帧拆成一堆按序号排好的细条碎图，再用之前写好的碎纸机横向拼接脚本一把拼合：

![用脚本把 GIF 拆出的碎条拼接还原](/media/20260125-week8-glance-script.webp)

![拼接还原出来的完整 flag 图片](/media/20260125-week8-glance-flag.webp)

- **`Let_god_knows`（LSB 隐写二维码）**：逆天注意力测试，在黑白 LSB 通道里揪出一个糊成炭的二维码，顺手装了个 **`QR Research`** 拿来修补扫码，又给工具箱添了个实用小工具

下周继续一边练逆向和每日 Misc，一边正式开始系统啃王爽《汇编语言》！
