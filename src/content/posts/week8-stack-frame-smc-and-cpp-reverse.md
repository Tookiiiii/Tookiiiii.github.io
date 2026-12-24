---
title: "开始刷攻防世界难度 2 了：初识栈帧、第一次 C++ 逆向、静态拆 SMC 和多线程消元"
shortTitle: "初识栈帧、SMC 与多线程逆向"
date: "2026-01-25 21:00:00"
category: "CTF / Basics"
order: 8
tags: ["Reverse", "C++", "反调试"]
description: "攻防世界难度 1 刷完正式进军难度 2：记下刚摸到的栈帧与 ESP/EBP 概念，以及三道风格迥异的实战题——首次 C++ 逆向 liniteMe、虚拟机坏掉被迫用 Python 静态拆 SMC 的 BABYRE，和用数学消元看穿干扰项的多线程题 parallel-comparator-200"
pinned: false
draft: false
---

攻防世界难度 1 的逆向题基本刷完了，这周开始顺着往下刷难度 2（不得不说攻防世界的难度标得还是挺迷惑的，有些难度 1 难得要死，有些难度 3 反而大概能做出来）

这周除了寒假实践和每日杂项，在逆向这块攒了三道特别有意思的题，顺手也补了一块栈帧和 Python 写二进制文件的新知识，把它们完整记下来

---

## 先立几个底层小概念：栈帧、`ESP`/`EBP` 与异或交换律

啃汇编开头顺手把一直听前辈提的“栈帧”先在脑子里画了个轮廓：

```text
高地址 ──────────────────────────
  │ 上一层函数的栈帧（含调用者压入的参数）
  │ 返回地址（x86: [EBP+4]，函数干完活要跳回哪儿）
  ├──────────────────────────── ◀── EBP（当前栈底锚点）
  │ saved EBP（上一层函数的旧 EBP，占 4 字节）
  │ 当前函数的局部变量区（[EBP-4]、[EBP-8]...）
  │ ...
  ├──────────────────────────── ◀── ESP（栈顶指针：push 向低地址↓，pop 向高地址↑）
低地址 ──────────────────────────
```

- **栈帧（Stack Frame）**就是活动记录：操作系统在调用栈上给每次函数调用划出来的临时工作区，函数被调起时在栈顶生成，执行完返回时销毁
- **`ESP`** 是栈顶指针，永远盯着最上面，`push` 入栈时向低地址（↓）移动，`pop` 出栈时向高地址（↑）回收；**`EBP`** 是栈底指针，在同一个函数里一般固定不动，用来当作标尺方便寻址参数和局部变量
- 顺带一下就听懂了 Pwn 里最经典的**栈溢出攻击**：如果输入写过界把栈上存着的“返回地址”给恶意覆盖了，函数本来该乖乖跳回上一层栈帧，结果一执行 `ret` 直接飞去了完全不认识的恶意代码区！
- **异或结合律与自反律小提醒**（`A ^ A = 0`、`0 ^ B = B`）：`A ^ B = C` $\implies$ `A ^ A ^ B = A ^ C` $\implies$ `B = A ^ C`，写逆向解密脚本时天天用得上

---

## `liniteMe`：第一次正经看 C++ 逆向

这是我第一次（？）正经碰 C++ 逆向，不过因为我连 C 逆向本来也看得不算特别透、主要还是靠抓逻辑骨架，所以换成 C++ 倒也没把我吓住

先看 `main` 函数（顺手把 C++ 那些看着吓人的 `sub_` 还原成了人话注释）：

```cpp
int __cdecl main(int argc, const char **argv, const char **envp)
{
  size_t i;
  char EIS__[8];    // 存储前缀 "EIS{"
  char Str[128];    // 用户输入缓冲区

  // 1. 相当于 std::cout << "Give me your flag:" << std::endl;
  sub_402B30(&unk_446360, "Give me your flag:");
  sub_4013F0(sub_403670);

  // 2. 相当于 std::cin >> Str
  sub_401440(Str, 127);

  // 3. 长度校验：总长必须在 5 ~ 29 之间
  if ( strlen(Str) < 0x1E && strlen(Str) > 4 )
  {
    strcpy(EIS__, "EIS{");

    // 4. 前缀校验：前 4 位必须是 "EIS{"
    for ( i = 0; i < strlen(EIS__); ++i )
    {
      if ( Str[i] != EIS__[i] )
        goto LABEL_7;
    }

    // 5. 后缀校验：Str[28]（第 29 个字符）必须是 '}' (ASCII 125)
    if ( Str[28] != 125 )
    {
LABEL_7:
      sub_402B30(&unk_446360, "Sorry, keep trying! ");
      sub_4013F0(sub_403670);
      return 0;
    }

    // 6. 核心校验：跟进 sub_4011C0
    if ( (unsigned __int8)sub_4011C0(Str) )
      sub_402B30(&unk_446360, "Congratulations! ");
    else
      sub_402B30(&unk_446360, "Sorry, keep trying! ");

    sub_4013F0(sub_403670);
    return 0;
  }
  ...
}
```

因为是第一次看 C++ 反编译，我老老实实把 `std::cout`、`std::cin` 那几个库函数也一个个点进去研究了一通，看完发现纯纯在浪费时间哈哈——以后认准熟悉的 `if (sub_xxx) Congratulations` 骨架，直接扎进真正的核心校验函数 `sub_4011C0` 就完事了：

```cpp
bool __cdecl sub_4011C0(char *Str)
{
  int v2;
  char Str2[32];
  int v4;
  int v5;
  size_t n4;
  char v7[128];

  if ( strlen(Str) <= 4 )
    return 0;

  // 提取 "EIS{xxxxx}" 括号中间的内容到 v7
  n4 = 4;
  v5 = 0;
  while ( n4 < strlen(Str) - 1 )
    v7[v5++] = Str[n4++];
  v7[v5] = 0;

  v4 = 0;
  v2 = 0;
  memset(Str2, 0, sizeof(Str2));

  for ( n4 = 0; n4 < strlen(v7); ++n4 )
  {
    // 大小写互换：'a'-'z'(97-122) 减 32 变大写；'A'-'Z'(65-90) 加 32 变小写
    // （因为 'Z'(90) 到 'a'(97) 中间夹了 6 个符号，所以大小写 ASCII 差值刚好是 32）
    if ( v7[n4] >= 97 && v7[n4] <= 122 )
    {
      v7[n4] -= 32;
      v2 = 1;
    }
    if ( !v2 && v7[n4] >= 65 && v7[n4] <= 90 )
      v7[n4] += 32;

    // 经 sub_4013C0 变换后再与硬编码数组 byte_4420B0 异或
    Str2[n4] = byte_4420B0[n4] ^ sub_4013C0(v7[n4]);
    v2 = 0;
  }

  // 与目标密文比对（== 0 是一种标准化，避免 strcmp 返回任意非零值被当成真值）
  return strcmp("GONDPHyGjPEKruv{{pj]X@rF", Str2) == 0;
}
```

*(顺手记一下这里函数返回类型显示的 `bool`：其实底层和普通返回 `0/1` 的 `int` 没区别，只是 IDA 根据调用上下文自动优化成 `bool` 方便人类阅读)*

再跟进 `sub_4013C0`，只有一行：

```cpp
int __cdecl sub_4013C0(int a1)
{
  return (a1 ^ 0x55) + 72;
}
```

用 `Shift + E` 把 `byte_4420B0` 提出来，感觉是我自己完全肘得动的解密流程，直接手写 Python 倒推脚本：

```python
key = [
    0x0D, 0x13, 0x17, 0x11, 0x02, 0x01, 0x20, 0x1D,
    0x0C, 0x02, 0x19, 0x2F, 0x17, 0x2B, 0x24, 0x1F,
    0x1E, 0x16, 0x09, 0x0F, 0x15, 0x27, 0x13, 0x26,
    0x0A, 0x2F, 0x1E, 0x1A, 0x2D, 0x0C, 0x22, 0x04,
]
cry = 'GONDPHyGjPEKruv{{pj]X@rF'
flag = ""

for i in range(len(cry)):
    # & 0xFF 处理减法可能出现的负数，模拟 C 的 8 位无符号截断
    val = ((ord(cry[i]) ^ key[i]) - 72) ^ 0x55
    c = chr(val & 0xFF)
    if 'A' <= c <= 'Z':
        flag += c.lower()
    elif 'a' <= c <= 'z':
        flag += c.upper()
    else:
        flag += c

# 在 f-string 里 {{ 和 }} 用来转义输出字面大括号，所以三层大括号就是外面包一对 {}
print(f"EIS{{{flag}}}")
```

一跑就出：`EIS{wadx_tdgk_aihc_ihkn_pjlm}`！

---

## `BABYRE`：第一次撞见 SMC 自修改代码，直接静态拆解落盘！

经典无后缀文件起手，查完类型和壳扔进 IDA，一看 `main` 特别短：

```c
int __fastcall main(int argc, const char **argv, const char **envp)
{
  char s[24]; // [rsp+0h] [rbp-20h] BYREF
  int n14; // [rsp+18h] [rbp-8h]
  int n181; // [rsp+1Ch] [rbp-4h]

  for ( n181 = 0; n181 <= 181; ++n181 )
    judge[n181] ^= 0xCu;
  printf("Please input flag:");
  __isoc99_scanf("%20s", s);
  n14 = strlen(s);
  if ( n14 == 14 && (*(unsigned int (__fastcall **)(char *))judge)(s) )
    puts("Right!");
  else
    puts("Wrong!");
  return 0;
}
```

前半段看着很简单，但后面这个 `(*(unsigned int (__fastcall **)(char *))judge)(s)` 怎么把一个数组 `judge` 当成函数给调用了？而且 `judge` 长度 182，跟输入长度 14 压根不沾边

一查才明白：**这就是大名鼎鼎的 SMC（Self-Modifying Code，自修改代码）！**

它的套路很直观：
- 静态躺在地上的 `judge` 数组其实是**被异或 `0x0C` 加密过的机器码**，所以 IDA 静态压根看不出它是个函数
- 等程序真正跑起来时，`main` 开头的 `for` 循环先当场把 `judge[0..181]` 全部异或 `0x0C` 解密成真正的 CPU 指令，再把 `judge` 强转成函数指针直接跳进去校验我们的输入 `s`！（前提是该 ELF 题目未开启代码段只读/W^X 限制，允许原地写入并执行）

### 虚拟机坏了，那就走静态解包落盘第二条路！
碰到 SMC 第一反应当然是动态调试，跑到循环后面直接看解密完的 `judge`——结果刚准备开调突然发现这是个 Linux ELF，得连虚拟机远程调试；偏偏我的 VMware 有 bug，装了 VMware Tools 也拖不进文件，而 VS Code 连虚拟机又有 bug、每次连都要重下服务端……烦得要死！

那还说啥了，直接走第二条路：**既然解密逻辑就是简简单单每个字节 `^ 0x0C`，我直接自己把 `judge` 提出来异或完、保存成原始二进制文件再拖回 IDA 分析不就行了？！**

我一开始试着用 010 Editor 直接折腾：

![最初尝试在 010 Editor 里处理 judge 字节](/media/20260125-week8-babyre-010.webp)

结果导出来的东西 IDA 认歪了，干脆老老实实写个 Python 脚本把异或完的字节直接落盘成 `jiami.bin`：

```python
judge = [
    0x59, 0x44, 0x85, 0xE9, 0x44, 0x85, 0x71, 0xD4, 0xCA, 0x49, 0xEC, 0x6A, 0xCA, 0x49, 0xED, 0x61,
    0xCA, 0x49, 0xEE, 0x6F, 0xCA, 0x49, 0xEF, 0x68, 0xCA, 0x49, 0xE8, 0x73, 0xCA, 0x49, 0xE9, 0x67,
    0xCA, 0x49, 0xEA, 0x3B, 0xCA, 0x49, 0xEB, 0x68, 0xCA, 0x49, 0xE4, 0x37, 0xCA, 0x49, 0xE5, 0x5A,
    0xCA, 0x49, 0xE6, 0x6C, 0xCA, 0x49, 0xE7, 0x37, 0xCA, 0x49, 0xE0, 0x62, 0xCA, 0x49, 0xE1, 0x7C,
    0xCB, 0x49, 0xF0, 0x0C, 0x0C, 0x0C, 0x0C, 0xE7, 0x24, 0x87, 0x49, 0xF0, 0x44, 0x6F, 0xDC, 0x44,
    0x87, 0x49, 0xD4, 0x44, 0x0D, 0xDC, 0x87, 0x59, 0xF0, 0x44, 0x6F, 0xC6, 0x44, 0x87, 0x59, 0xD4,
    0x44, 0x0D, 0xC6, 0x03, 0xBA, 0x1E, 0x87, 0x41, 0xF0, 0x3D, 0xC6, 0x84, 0x1C, 0x8F, 0x49, 0xF0,
    0x0D, 0x8F, 0x71, 0xF0, 0x01, 0x72, 0xDE, 0xCB, 0x49, 0xF0, 0x0C, 0x0C, 0x0C, 0x0C, 0xE7, 0x25,
    0x87, 0x49, 0xF0, 0x44, 0x6F, 0xDC, 0x44, 0x87, 0x49, 0xD4, 0x44, 0x0D, 0xDC, 0x03, 0xBA, 0x1C,
    0x87, 0x49, 0xF0, 0x44, 0x94, 0x03, 0xBA, 0x48, 0x09, 0xEC, 0x34, 0xCE, 0x78, 0x0B, 0xB4, 0x0C,
    0x0C, 0x0C, 0x0C, 0xE7, 0x03, 0x8F, 0x49, 0xF0, 0x0D, 0x8F, 0x71, 0xF0, 0x01, 0x72, 0xDD, 0xB4,
    0x0D, 0x0C, 0x0C, 0x0C, 0x51, 0xCF,
]

judge_decrypted = bytearray([b ^ 0x0C for b in judge])

output_file = "jiami.bin"
with open(output_file, "wb") as f:
    f.write(judge_decrypted)
```

### 顺手被迫补齐的知识点：Python 文件读写
写法其实和 C 的 `fopen` 很像，但依旧是经典的 Python 风格：
- `open(文件路径, 模式)` 打开文件
- `with ... as f:` 离开缩进块时自动帮你 `f.close()`，哪怕中间报错也能稳妥保存不泄漏句柄

把常用打开模式整理成一张小表备查：

| 模式 | 名称 | 说明 | 文件不存在时 | 是否清空原内容 |
| :--- | :--- | :--- | :--- | :---: |
| **`'r'`** | 只读 | 默认模式，只能读不能写 | 报错 `FileNotFoundError` | 否 |
| **`'w'`** | 只写 | 覆盖写入，新建或重写文件 | 自动新建 | **是** |
| **`'a'`** | 追加 | 在文件末尾续写，不覆盖原数据 | 自动新建 | 否 |
| **`'x'`** | 排他创建 | 仅当文件不存在时才新建写入 | 存在则报错 `FileExistsError` | 否 |
| **`'b'`** | 二进制 | 搭配上面使用（如 `'rb'`、`'wb'`），处理 `.bin`/图片/机器码 | 视主模式 | 视主模式 |
| **`'+'`** | 读写更新 | 同时具备读写能力（如 `'r+'`、`'w+'`） | 视主模式 | 视主模式 |

### 把 `jiami.bin` 拖回 IDA，真相大白！
把异或落盘的 `jiami.bin` 拖进 IDA（选 64 位二进制加载，按 `C` 转代码、`P` 建函数、`F5` 反编译），藏在里面的校验逻辑立刻清清楚楚蹦了出来：

![解密后的 jiami.bin 拖进 IDA 反编译出的核心校验函数](/media/20260125-week8-babyre-ida.webp)

一眼看穿：`v2` 和 `v3` 连起来就是 14 字节的目标串 ``['f', 'm', 'c', 'd', 0x7F, 'k', '7', 'd', ';', 'V', '`', ';', 'n', 'p']``，函数拿我们的输入 `a1[i]` 和下标 `i` 做自异或再去比对！五行 Python 直接收工：

```python
target = "fmcd" + chr(127) + "k7d;V`;np"
flag = ""
for i in range(len(target)):
    flag += chr(ord(target[i]) ^ i)
print(flag)
# flag{n1c3_j0b}
```

---

## `parallel-comparator-200`：满屏多线程里，靠数学消元看穿干扰项

下载下来直接是一个纯 C 源码文件，用 Dev-C++ 一打开看得我头皮发麻——好久没见过味这么正、还带着 `pthread` 多线程的 C 程序了！

莫慌莫慌，借用平时在 IDA 里分析程序的习惯：**先看 `main` 抓主干，再一层层拆它调用的函数**，我把关键推理直接注在代码旁边了：

```c
#include <stdlib.h>
#include <stdio.h>
#include <pthread.h>

#define FLAG_LEN 20

void *checking(void *arg) {
    char *result = malloc(sizeof(char));
    char *argument = (char *)arg;
    // 核心算式：(first_letter + differences[i]) ^ user_string[i]
    // 下面推出来 result 必须等于 0，意味着 user_string[i] == first_letter + differences[i]！
    *result = (argument[0] + argument[1]) ^ argument[2];
    return result;
}

int highly_optimized_parallel_comparsion(char *user_string)
{
    int initialization_number;
    int i;
    char generated_string[FLAG_LEN + 1];
    generated_string[FLAG_LEN] = '\0';

    while ((initialization_number = random()) >= 64);
    int first_letter;
    // 数学告诉我们：遇到随机数，先看它最后被限制在什么范围！
    // 对 26 取余必在 0~25，再加 97 就是 97~122，也就是小写字母 'a'~'z'（总共只有 26 种可能，闭眼爆破！）
    first_letter = (initialization_number % 26) + 97;

    pthread_t thread[FLAG_LEN];
    char differences[FLAG_LEN] = {0, 9, -9, -1, 13, -13, -4, -11, -9, -1, -7, 6, -13, 13, 3, 9, -13, -11, 6, -7};
    char *arguments[20];
    for (i = 0; i < FLAG_LEN; i++) {
        arguments[i] = (char *)malloc(3 * sizeof(char));
        arguments[i][0] = first_letter;
        arguments[i][1] = differences[i];
        arguments[i][2] = user_string[i];
        pthread_create((pthread_t*)(thread + i), NULL, checking, arguments[i]);
    }

    void *result;
    int just_a_string[FLAG_LEN] = {115, 116, 114, 97, 110, 103, 101, 95, 115, 116, 114, 105, 110, 103, 95, 105, 116, 95, 105, 115};
    for (i = 0; i < FLAG_LEN; i++) {
        pthread_join(*(thread + i), &result);
        generated_string[i] = *(char *)result + just_a_string[i];
        free(result);
        free(arguments[i]);
    }

    for (i = 0; i < FLAG_LEN; i++) {
        if (generated_string[i] != just_a_string[i])
            return 0;
    }
    // 破案关键！把上面的赋值代入获胜条件：
    //   result + just_a_string[i] == just_a_string[i]
    // 等式两边直接消掉 just_a_string[i] ──▶ result 必须等于 0！
    // 所以那个叫 "strange_string_it_is" 的数组完全是用来忽悠人的干扰项！
    return 1;
}

int main()
{
    char *user_string = (char *)calloc(FLAG_LEN + 1, sizeof(char));
    fgets(user_string, FLAG_LEN + 1, stdin);
    int is_ok = highly_optimized_parallel_comparsion(user_string);
    if (is_ok)
        printf("You win!\n");
    else
        printf("Wrong!\n");
    return 0;
}
```

看透这一步之后直接笑出声——既不用管多线程，也不用理那个忽悠人的 `just_a_string`，只要拿 Python 遍历 `first_letter` 从 `'a'` 到 `'z'`（97 到 122），依次加上 `differences` 数组看哪一行是人话就完了：

```python
differences = [0, 9, -9, -1, 13, -13, -4, -11, -9, -1, -7, 6, -13, 13, 3, 9, -13, -11, 6, -7]

for i in range(97, 123):
    flag = ""
    for d in differences:
        flag += chr(i + d)
    print("尝试字母", chr(i), ":", flag)
```

扫到首字母 `'l'` 的那一行，清清楚楚蹦出一句人话：`lucky_hacker_you_are`！

这道题真的挺有启发——逆向很多时候不只是跟代码硬刚，**数学里的消元、取模值域收窄和异或交换律全都能派上大用场**，先拿数学定律化简一刀，整道题直接轻松一大截！
