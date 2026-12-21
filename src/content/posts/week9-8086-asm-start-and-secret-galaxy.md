---
title: "正式开始啃 8086 汇编基础，外加 secret-galaxy-300 和三道每日杂项"
shortTitle: "8086 汇编起步与 secret-galaxy"
date: "2026-02-01 22:00:00"
category: "CTF / Basics"
order: 9
tags: ["8086", "汇编", "寄存器", "IDA", "交叉引用", "Misc"]
description: "一边忙完这周的寒假实践，一边正式起步啃王爽《汇编语言》前几章：理清 CPU 三件套、8086 为什么用 Segment*16+Offset 叠出 20 位寻址与 CS:IP 机制，并附一道靠交叉引用 X 破案的 secret-galaxy-300 和三道每日杂项"
pinned: false
draft: false
---

这周寒假实践忙得飞起（跑了网络溯源还旁听了线下流程，真实取证被顺延到下周），不过每天的 Misc、逆向练手和汇编还是挤时间啃下来了，把刚起步理清的 8086 汇编底层骨架和几道实战题趁热记一笔

---

## 汇编起步：先把 CPU、8086 寻址和段寄存器的形状立起来

往后看书的时候突然撞见 `ALU` 一时忘了是啥，赶紧去搜了一下才想起是运算器——顺手干脆把 CPU 的整体三件套先拎出来复习了一遍，不把总骨架立稳，后面看指令容易发飘

### 1. CPU 内部三大部件（按工厂分工记）
- **运算器（ALU，Arithmetic Logic Unit）**：加工车间，负责所有算术运算（加减乘除）和逻辑运算（`AND`/`OR`/`NOT`/`XOR`/比较），数据全要拉到这里过一遍出结果
- **控制器（CU，Control Unit）**：调度大脑，负责从内存里取指令、指挥运算器干什么、控制数据在各个寄存器之间怎么流动
- **寄存器（Registers）**：CPU 内部的临时工作台，因为内存（RAM）离 CPU 远、存取慢，CPU 自带少量极快但容量很小的寄存器，专门放眼下正在算的数据和指令地址

### 2. 为什么 16 位的 8086 要搞出个 `段地址 × 16 + 偏移地址`？
先分清一个词：**x86** 是基于 8086 之后整个处理器家族的统称，各种位数都有；而 **8086** 本身是典型的 **16 位结构**——内部通用寄存器（`AX/BX/CX/DX`）、段寄存器（`CS/DS/SS/ES`）、指针寄存器（`SP/IP`）和内部数据通路全都是 16 位宽，单次最多直接处理 16 位数据

那问题来了：16 位地址线最大只能寻址 $2^{16} = 64\text{ KB}$，在 1978 年已经快不够用了；Intel 想把外部地址总线扩到 **20 位（1 MB 空间）**，但又不想为了多出来的 4 位去造一堆奇怪的 20 位寄存器、更不想让老 16 位软件全废掉重来

于是他们想出了一个极其巧妙的硬件折中——**用两个 16 位寄存器叠在一起算物理地址**：

$$\text{Physical Address} = (\text{Segment} \times 16) + \text{Offset}$$

也就是把段地址左移 4 位（乘以 16）再加上偏移地址，硬件上只需要一个 20 位加法器，老程序改改段基址就能无缝吃下 1 MB 内存！（而且注意：因为段地址和偏移地址可以互相补偿，**同一个物理地址在 8086 里有非常多种不同的 `段:偏移` 写法**，以后看老式 DOS 程序或引导扇区 Bootloader 时千万别被这种重叠寻址绕晕）

### 3. 四大段寄存器与 `CS:IP` 的执行循环
为了让 CPU 区分内存里不同区域干啥用，8086 把内存分成了四个“职能部门”：

| 寄存器 | 全称 | 管什么 |
| :--- | :--- | :--- |
| **`CS`** | Code Segment（代码段） | 存放要执行的指令 |
| **`DS`** | Data Segment（数据段） | 存放变量和常数 |
| **`SS`** | Stack Segment（堆栈段） | 存放临时数据和返回地址（缓冲区溢出就盯着它） |
| **`ES`** | Extra Segment（附加段） | 字符串拷贝等需要额外内存段时的“备胎” |

其中最核心的一对是 **`CS:IP`**（代码段基址 + 指令指针偏移）：**任意时刻，CPU 都会把 `CS * 16 + IP` 指向的那片内存当成指令去执行**，死循环跑四步：

```text
1. CPU 从 CS:IP 指向的物理地址读取指令
2. 指令进入指令缓冲区
3. 关键：IP 自动增加，指向下一条紧邻的指令（IP += 本条指令长度）
4. 执行指令 ──▶ 回到第 1 步循环
```

程序员没法直接用 `mov` 去强改 `CS` 和 `IP`（没这个权限），想改变程序执行流得靠专门的转移指令，比如本章刚学的 **`jmp`**：
- `jmp 段地址:偏移地址`：同时改写 `CS` 和 `IP`
- `jmp ax`：只修改 `IP`（效果类似 `mov IP, ax`）

### 4. 代码段与“字”的概念
- **代码段**其实只是个逻辑定义：只要有一片地址连续、起始地址是 16 的倍数的内存单元，我们决定把它拿来放指令、把 `CS:IP` 指过去，它就是代码段
- **位 / 字节 / 字**：最小单位是位（0 或 1），8 个位凑成 1 个字节（Byte，内存寻址基本单位）；**字（Word）**由 CPU 字长决定——在 16 位 8086 里 1 个字等于 2 字节（16 位），刚好能装一个常规整数，到了现代 64 位架构里机器字长就是 64 位（8 字节）

---

## `secret-galaxy-300`：结构体遍历 + 用交叉引用 `X` 揪出隐藏星系

附件解压给了同一程序的三个编译版本（Windows 32 位 `.exe`、Linux 32 位和 64 位 ELF），先拿 Windows 版直接跑着看一眼——双击会立刻闪退，刚好用刚学熟的命令行在终端里运行：

![命令行运行 secret-galaxy-300 打印星系表](/media/20260201-week9-galaxy-cli.webp)

终端吐了一张星系表（仙女座星系、草帽星系、三角座星系之类），扔进 IDA 打开 `main` 特别干净：

```cpp
int __cdecl main(int argc, const char **argv, const char **envp)
{
  __main();
  fill_starbase(&starbase);
  print_starbase(&starbase);
  return 0;
}
```

一个填充、一个打印，分别跟进去看：

```cpp
int __cdecl print_starbase(_DWORD *p__starbase)
{
  int result;
  const char *p_IS_NOT_INHABITED;
  int n4;

  puts("--------------GALAXY DATABASE-------------");
  printf("%10s | %s | %s\n", "Galaxy name", "Existence of life", "Distance from Earth");
  result = puts("-------------------------------------------");
  for ( n4 = 0; n4 <= 4; ++n4 )
  {
    if ( p__starbase[6 * n4 + 2] == 1 )
      p_IS_NOT_INHABITED = "INHABITED";
    else
      p_IS_NOT_INHABITED = "IS NOT INHABITED";
    result = printf(
               "%11s | %17s | %d\n",
               (const char *)p__starbase[6 * n4],
               p_IS_NOT_INHABITED,
               p__starbase[6 * n4 + 1]);
  }
  return result;
}
```

```cpp
void __cdecl fill_starbase(_DWORD *p__starbase)
{
  int n4;
  _DWORD *v2 = 0;
  for ( n4 = 0; n4 <= 4; ++n4 )
  {
    p__starbase[6 * n4] = galaxy_name[n4];
    p__starbase[6 * n4 + 1] = rand();
    p__starbase[6 * n4 + 2] = 0;
    p__starbase[6 * n4 + 3] = 0;
    p__starbase[6 * n4 + 4] = &p__starbase[6 * n4 + 6];
    p__starbase[6 * n4 + 5] = v2; // 双向链表指针，记录上一个节点地址
    v2 = &p__starbase[6 * n4];
  }
}
```

看循环边界 `n4 = 0 .. 4`，程序最多只填充和打印了 **5 个** 星系，点进 `galaxy_name` 瞄一眼：

![galaxy_name 数组里多出来一个隐藏星系 DARK SECRET GALAXY](/media/20260201-week9-galaxy-names.webp)

破案线索就在这儿！数组里居然悄悄藏了第 6 个没被打印出来的星系：**`"DARK SECRET GALAXY"`**！

直接光标放上去敲 **`X`** 查交叉引用，看看谁在偷偷用这个字符串：

![对 DARK SECRET GALAXY 按 X 查到隐藏函数 __libc_csu_gala](/media/20260201-week9-galaxy-xref.webp)

一下子揪出藏在角落里的初始化函数 `__libc_csu_gala`！点进去一看，flag 居然是从四个星系名字的指定下标里一个字母一个字母抠出来拼的：

```cpp
int __libc_csu_gala()
{
  sc = sc_0; // "DARK SECRET GALAXY"
  unk_40DAA4 = &byte_40DAC0;
  n31337 = 31337;
  unk_40DAA0 = 1;
  byte_40DAC0 = off_409004[0][8];  // "Andromeda"[8]
  byte_40DAC1 = off_409010[0][7];  // "Triangulum"[7]
  byte_40DAC2 = off_409008[0][4];  // "Messier"[4]
  ...
  byte_40DAD3 = off_409008[0][3];  // "Messier"[3]
  byte_40DAD4 = 0;
  return result;
}
```

oh no，这下只能老老实实照着下标把 20 个字符抄进 Python 拼出来（记住下标从 `0` 开始）：

```python
andromeda = "Andromeda"
triangulum = "Triangulum"
messier = "Messier"
sombrero = "Sombrero"

flag_chars = [
    andromeda[8],   # a
    triangulum[7],  # m -> 注意原索引依次拼接
    messier[4],
    andromeda[6],
    andromeda[1],
    messier[2],
    chr(95),        # '_'
    andromeda[8],
    andromeda[3],
    sombrero[5],
    chr(95),
    andromeda[8],
    andromeda[3],
    andromeda[4],
    triangulum[6],
    triangulum[4],
    andromeda[2],
    chr(95),
    triangulum[6],
    messier[3],
]
print(f"flag: {''.join(flag_chars)}")
# aliens_are_around_us
```

*(这题挺经典的：有时候 `main` 故意装得人畜无害，真正藏货的函数可能挂在初始化数组 `.init_array` 里，平时多逛字符串表顺手按 `X` 查引用，经常能一眼逮住隐藏彩蛋)*

---

## 本周三道每日杂项小记

### 1. `Banmabanma`：打开真是一只斑马！
![题目附件真就画了一只条形码斑马](/media/20260201-week9-banma.webp)

这斑马身上的黑白条纹压根就是条形码！扔进在线条码识别工具（`online-barcode-reader.inliteresearch.com`）直接秒扫出结果：

![条形码在线扫描识别结果](/media/20260201-week9-barcode.webp)

### 2. `Aesop_secret`：GIF 拆帧 + 文件尾 AES 密文
拿到一个 GIF 动图，照例先拆帧，果然在中间几帧里显形出了关键词 **`ISCC`**：

![GIF 拆帧后显现的关键词 ISCC](/media/20260201-week9-aesop-gif.webp)

再用 010 Editor 拉到文件最底部，翻出一段以 `U2FsdGVkX1` 开头的密文：

```text
U2FsdGVkX19QwGkcgD0fTjZxgijRzQOGbCWALh4sRDec2w6xsY/ux53Vuj/AMZBDJ87qyZL5kAf1fmAH4Oe13Iu435bfRBuZgHpnRjTBn5+xsDHONiR3t0+Oa8yG/tOKJMNUauedvMyN4v4QKiFunw==
```

乍一看像 Base64，但直接解会报错——看到 `U2FsdGVkX1`（其实就是 `"Salted__"` 的 Base64！）再结合题目名字 `Aesop_secret` 里的提示 `Aes`，马上反应过来是 OpenSSL 格式的 AES 加密，拿 `ISCC` 当密钥连解两次直接出 `flag{DugUpADiamondADeepDarkMine}`

### 3. `Ditf`：PNG 改高度 + RAR 压缩包 + pcapng 流量追踪
老熟人三连套娃：PNG 和加密 RAR 起手 → PNG 丢随波逐流秒修高度，图片底藏着 RAR 密码 `StRe1izia` → 解压出 `.pcapng` → 搜关键词定位 `kiss.png`，追踪 HTTP 流揪出 Base64 `ZmxhZ3tPel80bmRfSGlyMF9sb3YzX0ZvcjN2ZXJ9` → 解出 `flag{Oz_4nd_Hir0_lov3_For3ver}`！

下周继续把汇编往内存访问、寻址方式和栈机制往下推，彻底把底子打牢！
