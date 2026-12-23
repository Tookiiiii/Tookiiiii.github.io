---
title: "Wireshark 抓包实战拆解：从 DNS 解析到 TCP 握手、HTTP 响应与四次挥手"
shortTitle: "Wireshark 与 TCP/HTTP 抓包拆解"
date: "2026-12-08 21:00:00"
description: "拿一份 13 帧完整真实抓包样本，从底层逐帧拆解一次普通 HTTP 访问的全生命周期：DNS A 记录解析、TCP 三次握手与 WScale 窗口缩放、Transfer-Encoding chunked 响应、四次挥手、IPv4 20 字节首部字段以及 Scapy 自动化解析脚本"
tags: ["Web", "Misc", "Python"]
category: "CTF / Web & Misc"
order: 4
draft: false
---

之前整理 Web 安全笔记时总停留在 HTTP 报文文字层面，真去抓一次最普通的明文 `GET http://example.com/`，把底层 13 帧以太网 / IPv4 / UDP / TCP 数据包摊开一帧帧核对，才真正把教科书上的“三次握手、序列号累加、滑动窗口缩放和四次挥手”和真实字节流严丝合缝对上了号

这篇拿实测抓到的 13 帧样本做一次逐帧拆解，顺手贴上用 Scapy 写的自动化解析脚本和几条平时查网络排障最常用的命令

---

## 一、13 帧全景：一次 `GET /` 在网络层到底跑了什么？

从客户端（内网 `10.111.119.151`）发出请求到彻底断开连接，一共只用了 **1.237 秒、13 个完整数据帧**：

| 帧号 | 相对时间 (s) | 方向 | 协议 | 关键标志与相对 Seq / Ack / Len | 这一帧在干嘛 |
| --- | --- | --- | --- | --- | --- |
| `#1` | `0.000000` | Client → `223.5.5.5:53` | DNS | `ID=0xbb42 Query A example.com` | 向公共 DNS 查域名 IP |
| `#2` | `0.182417` | `223.5.5.5:53` → Client | DNS | `Response A: 172.66.147.243, 104.20.23.154` | 返回两条 A 记录（TTL 287s） |
| `#3` | `0.484059` | Client:56567 → Server:80 | TCP | `[SYN] Seq=0 Win=65535 MSS=1460 WScale=8` | **三次握手第 1 步** |
| `#4` | `0.711339` | Server:80 → Client:56567 | TCP | `[SYN, ACK] Seq=0 Ack=1 Win=65535 MSS=1380 WScale=13` | **三次握手第 2 步** |
| `#5` | `0.711465` | Client → Server | TCP | `[ACK] Seq=1 Ack=1 Win=255 (Calc=65280)` | **三次握手第 3 步（连接就绪）** |
| `#6` | `0.711974` | Client → Server | HTTP | `[PSH, ACK] Seq=1 Ack=1 Len=201` | 发送 201 字节 `GET / HTTP/1.1` |
| `#7` | `0.948394` | Server → Client | TCP | `[ACK] Seq=1 Ack=202 Win=16 (Calc=131072)` | 服务端确认收到 201 字节（`1+201=202`） |
| `#8` | `0.955839` | Server → Client | HTTP | `[PSH, ACK] Seq=1 Ack=202 Len=923` | 返回 `HTTP/1.1 200 OK` + HTML 分块 |
| `#9` | `0.955839` | Server → Client | TCP | `[PSH, ACK] Seq=924 Ack=202 Len=5` | `chunked` 结束标记 `0\r\n\r\n`（`1+923=924`） |
| `#10` | `0.955839` | Server → Client | TCP | `[FIN, ACK] Seq=929 Ack=202` | **四次挥手第 1 步**（`924+5=929`，因 `Connection: close` 由服务端先关） |
| `#11` | `0.955914` | Client → Server | TCP | `[ACK] Seq=202 Ack=930` | **四次挥手第 2 步**（`FIN` 占 1 个虚拟序号，故 `Ack=930`） |
| `#12` | `0.956478` | Client → Server | TCP | `[FIN, ACK] Seq=202 Ack=930` | **四次挥手第 3 步**（客户端发关闭请求） |
| `#13` | `1.236689` | Server → Client | TCP | `[ACK] Seq=930 Ack=203` | **四次挥手第 4 步**（确认客户端 `FIN`，连接彻底释放） |

---

## 二、四个最容易在抓包里看懵的实战细节

### 2.1 为什么握手后的 `Window` 突然从 `65535` 跌成 `255` 和 `16`？

初看 Wireshark 时很容易被 `#5`（`Win=255`）和 `#7`（`Win=16`）吓一跳，以为**接收通告窗口（rwnd）**崩了——其实是因为 **TCP 窗口缩放选项（Window Scale）**！

TCP 首部里的 `Window` 字段只有 16 位（最大 65535 字节），现代高速网络完全不够用，于是双方在握手时各自报一个移位因子：
- 客户端在 `#3 [SYN]` 里声明了 **`WScale = 8`**（左移 8 位，即 `× 256`），所以 `#5` 里报的 `Win = 255` 实际可用接收窗口是 `255 << 8 = 65280` 字节
- 服务端在 `#4 [SYN, ACK]` 里声明了 **`WScale = 13`**（`× 8192`），所以 `#7` 里报的 `Win = 16` 实际窗口高达 **`16 << 13 = 131072` 字节（128 KB）**！
- 注意：`SYN` 报文自己的 `Window` 字段**不应用缩放**，且如果不从三次握手开始抓包，Wireshark 没见到 `WScale` 选项就会把缩放后的真实窗口算错

### 2.2 `SYN`、`FIN` 和数据长度怎么推动 `Seq` / `Ack`？

抓包做流量分析或写协议还原脚本时，死记这一条公式就能秒判有没有丢包或乱序：

```text
下一帧期望 Ack = 对方本帧 Seq + Payload 字节数 + (SYN 占 1) + (FIN 占 1)
```

拿这份真实抓包逐帧核对，分毫不差：
- `#3 [SYN]` 无数据但占 1 序号 → `#4` 回 `Ack = 0 + 1 = 1`
- `#6` 传了 `201` 字节 HTTP 请求 → `#7` 回 `Ack = 1 + 201 = 202`
- `#8` 传了 `923` 字节、`#9` 传了 `5` 字节（`0\r\n\r\n`） → `#10` 起点正好 `1 + 923 + 5 = 929`，携带 `[FIN]` 再占 1 序号 → `#11` 回 `Ack = 930`

### 2.3 为什么 `#8` 之后又单独冒出 5 字节的 `#9`（`0\r\n\r\n`）？

看 `#8` 响应头里的 **`Transfer-Encoding: chunked`** 就秒懂了：响应体采用分块传输编码，不用事先算 `Content-Length`，每块前面先写十六进制块长（这里首块是 `241\r\n`），最后以一块长度为 0 的终止块 **`0\r\n\r\n`**（刚好 5 字节）告诉客户端响应结束

### 2.4 从 IPv4 20 字节首部顺手看破操作系统指纹

把 `#8` 的 IPv4 首部拆开：

```text
Version = 4 | IHL = 20B | TOS = 0x48 | TotalLen = 963B | ID = 0x8ca5 (36005)
Flags = DF (禁止分片) | FragOffset = 0 | TTL = 48 | Protocol = 6 (TCP) | Checksum = 0xb893
```

光看两个字段就能做快速指纹推理：
- **TTL 指纹**：本地发出的包 `#3` 里 `TTL = 128`（典型 Windows 默认初始 TTL）；服务端回包 `#4/#8` 里 `TTL = 48`（大概率初始 `64` 的 Linux/Cloudflare 边缘节点经过约 16 跳路由到达本地）
- **本地发出包 Checksum 为 `0x0000`**：在抓包 `#1/#3/#5` 里你会看到本机发出帧的 IP 校验和全是 `0x0000`，这不是包坏了，而是现代网卡开启了 **Checksum Offloading（校验和硬件卸载）**——驱动先填 0 交由抓包驱动旁路捕获，真正发上网线前网卡芯片才自动把真实校验和算进去

---

## 三、用 Scapy 写一个可复现协议分析脚本

在 CTF 流量取证或日常排查大体积 `.pcap` 时，除了在 Wireshark 里用显示过滤器（如 `dns || (tcp.port == 80)`、`http.request.method == "POST"`、`tcp.stream eq 0`），直接用 Python 的 `scapy` 批量抽相对 `Seq/Ack`、缩放窗口和应用层明文往往更省事：

```python
from pathlib import Path
from scapy.all import rdpcap, IP, TCP, UDP, DNS, Raw

pkts = rdpcap("lab4_real_capture.pcap")
t0 = float(pkts[0].time)
isn_c = isn_s = None
ws_c = ws_s = 0
client_ip = None

for i, p in enumerate(pkts, 1):
    rt = float(p.time) - t0
    if DNS in p:
        d = p[DNS]
        tag = "Query" if d.qr == 0 else f"Resp({d.ancount})"
        print(f"#{i:02d} {rt:8.5f}s DNS  {tag} {d.qd.qname.decode(errors='ignore')}")
    elif TCP in p:
        t = p[TCP]
        pay = bytes(p[Raw].load) if Raw in p else b""
        flg = str(t.flags)
        if isn_c is None and flg == "S":
            isn_c, client_ip = t.seq, p[IP].src
            ws_c = next((v for k, v in t.options if k == "WScale"), 0)
        if isn_s is None and "S" in flg and "A" in flg:
            isn_s = t.seq
            ws_s = next((v for k, v in t.options if k == "WScale"), 0)
        is_c2s = (p[IP].src == client_ip)
        rseq = (t.seq - (isn_c if is_c2s else isn_s)) if (isn_c is not None and isn_s is not None) else 0
        rack = 0 if flg == "S" else (t.ack - (isn_s if is_c2s else isn_c) if (isn_c is not None and isn_s is not None) else t.ack)
        shift = 0 if "S" in flg else (ws_c if is_c2s else ws_s)
        print(f"#{i:02d} {rt:8.5f}s TCP  [{flg:2s}] Seq={rseq:<4d} Ack={rack:<4d} Win={t.window << shift:<6d} Len={len(pay)}")
```

---

## 四、常用本地网络排障命令小抄

抓包之前通常先用系统自带命令确认本机网卡、路由和端口状态：

- `ipconfig /all`（Linux `ip addr`）：查网卡 IP、子网掩码、默认网关和 DNS
- `arp -a`：查同网段 IP ↔ MAC 二层映射表
- `route print`（Linux `ip route`）：查本机路由表与跃点数，双网卡分流时必看
- `netstat -ano`（Linux `ss -tunlp`）：查谁监听了哪个端口及对应进程 PID
- `tracert`（Linux `traceroute`）：看数据包一路经过了哪几跳路由器

亲手把这 13 帧顺着时间线从 DNS 追到最后一个 `ACK` 之后，以后不管是做 CTF 的流量隐写/盲注还原，还是排查自己本机代理和路由抽风，看 Wireshark 面板终于不再像看天书了
