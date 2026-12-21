---
title: "遇到一道去符号的题被震撼到了：靠代码骨架盲认常见函数，外加一道数独逆向"
shortTitle: "去符号函数识别与数独逆向"
date: "2025-11-23 22:30:00"
category: "CTF / Basics"
order: 4
tags: ["IDA", "去符号", "函数识别", "RC4", "Base64", "数独", "逆向"]
description: "一边复习 C 语言和摸汇编开头，一边啃了两道很有意思的逆向题：从完全去符号的 ereere 里靠大体形状和代码骨架认出 printf/strlen/strcmp/Base64/RC4，又复用上周迷宫脚本拿下了 moectf2021 的数独题"
pinned: false
draft: false
---

这周主要在复习 C 语言、跟着看了一点汇编开头，顺手做了两道挺有意思的逆向题

尤其是第一道 `ereere`，做完之后真给我震撼到了——它刚好把上周师傅 `hanafuda` 布置的 RC4 和 Base64 复习了一遍，还顺手把我领进了“去符号二进制怎么认函数”的新大门，趁热好好记一笔

---

## `ereere`：打开找不到 `main` 也全是 `sub_`，怎么下手？

这道题让我意识到一件事：**有时候题目里的已知信息根本不会乖乖直接呈现在你眼前，平时对常用库函数和常见题目的大体形状，心里必须得先有个轮廓**

刚把文件拖进 IDA 就吃了个闭门羹——函数列表里找不到 `main`，扫了一圈入口，那就只能先看 `start` 了：

```c
void __noreturn start()
{
  int p_sub_4015C8; // $v0
  int v1; // [sp-10h] [-20h] BYREF
  int v2; // [sp+10h] [+0h]
  char v3; // [sp+14h] [+4h] BYREF

  sub_400D30(
    (int (__fastcall *)(int, int, int))sub_400BC8,
    v2,
    (int)&v3,
    (void (__fastcall *)(int, int, int))init_proc_w,
    (int)sub_4015C8,
    p_sub_4015C8,
    (int)&v1);
}
```

好样的👍，原来是我找错地方了啊哈哈，打扰了打扰了

……集贸啊？！里面全是一排排 `sub_xxx`，挨个找更麻烦，没办法，只能顺着 `start` 传进去的第一个函数指针（以及字符串引用）往下翻，总算让我揪出来一个初具人形的 `sub_400BC8`：

```c
int sub_400BC8()
{
  int result; // $v0
  int v1; // [sp+18h] [+18h]
  int v2; // [sp+1Ch] [+1Ch]
  char v3[100]; // [sp+20h] [+20h] BYREF
  int v4; // [sp+84h] [+84h]

  v4 = dword_49E990;
  sub_408940("please input your flag:");
  sub_408A40("%s", v3);
  v1 = sub_41A6E0(v3);
  sub_4009DC(v3);
  v2 = sub_400550(v3, v1);
  if ( sub_41A1E0(v2, "ScDZC1cNDZaxnh/2eW1UdqaCiJ0ijRIExlvVEgP43rpxoxbYePBhpwHDPJ==") )
  {
    sub_4098B0("wrong!");
    result = -1;
  }
  else
  {
    sub_4098B0("correct!");
    result = 0;
  }
  if ( v4 != dword_49E990 )
    sub_420350();
  return result;
}
```

好吧其实乍一看也不咋像人，但 `"please input your flag:"`、`"wrong!"`、`"correct!"` 全在这儿摆着，这肯定就是真正的主干 `main` 函数了

刚开始我傻乎乎一个个点进去看，结果里面全是密密麻麻的底层操作，心里直打鼓：不可能是让我把这些标准库全逆一遍吧？

但退后一步看整个函数的大体形状，它其实长得非常模板！靠着猜测和跟大 d 老师（DeepSeek）的亲切交流，我总算把这几个 `sub_` 的真实身份全还原出来了：

```c
int main()
{
  int result; // $v0
  int v1; // [sp+18h] [+18h]
  int v2; // [sp+1Ch] [+1Ch]
  char v3[100]; // [sp+20h] [+20h] BYREF
  int v4; // [sp+84h] [+84h]

  v4 = dword_49E990;
  printf("please input your flag:");
  scanf("%s", v3);
  v1 = strlen(v3);
  RC4(v3);
  v2 = base64_encode(v3, v1);
  if ( strcmp(v2, "ScDZC1cNDZaxnh/2eW1UdqaCiJ0ijRIExlvVEgP43rpxoxbYePBhpwHDPJ==") )
  {
    puts("wrong!");
    result = -1;
  }
  else
  {
    puts("correct!");
    result = 0;
  }
  if ( v4 != dword_49E990 )
    sub_420350();
  return result;
}
```

我去，这下看懂了——恍然大悟、茅塞顿开、醍醐灌顶、如梦初醒、豁然开朗、大彻大悟、水落石出、幡然醒悟、金篦刮目、晨钟暮鼓、当头棒喝、发人深思！！

*(至于开头给 `v4` 赋了个 `dword_49E990`，结尾不相等就调 `sub_420350`，点进去发现是空的，现在还不知道是干啥用的，先不管它)*

主线瞬间明明白白：读入字符串 `v3` → 算长度 `v1` → 先过一遍 `RC4` 加密 → 再过一遍 `base64_encode` → 和那串长密文比较，相等就输出 `correct!`

那逆向思路就完全清楚了：把目标密文先 Base64 解码，再扔回 RC4 里解出来就是 flag！

### 找 Key 和码表，一步步解出 flag
1. **进 `RC4` 里找 Key**：顺着 `sub_4009DC` 里的初始化函数 `sub_400864` 一看，明晃晃躺着一串密钥：
   ```text
   flag{123321321123badbeef012}
   ```
   *(经典的假 flag 当 RC4 密钥哈哈)*
2. **解码前先瞅一眼 Base64 码表**：直接 `Shift + F12` 搜字符串，果然在 `.rodata` 段揪出一条魔改码表：
   ```text
   ZYXWVUTSRQPONMLKJIHGFEDCBAabcdefghijklmnopqrstuvwxyz/+9876543210
   ```
3. **变表解码遇到乱码怎么办**：拿魔改表解完 `ScDZC1cNDZaxnh/2eW1UdqaCiJ0ijRIExlvVEgP43rpxoxbYePBhpwHDPJ==` 之后，出来一串完全不是人话的神秘符文（因为它是 RC4 加密后的原始二进制字节，很多字节本来就不是可打印 ASCII！）

   啊啦啊啦，这可不能直接往 C 字符串里塞——直接交给赛博厨子（CyberChef），在换表 Base64 后面再挂一个 `To Hex`，瞬间拿到干干净净的 43 字节十六进制密文：

   ```text
   1d c5 80 5f e7 0c 58 06 b1 9e 1d 3d 78 3f 85 76 a6 97 89 0f e2 8c 84 55 c6 5b c4 56 02 bb f2 ba 71 a3 16 c1 78 a6 21 a7 04 96 29
   ```

4. **喂进 RC4 解密脚本**：加上 `0x` 放进上周从 `hanafuda` 博客里学来的 RC4 脚本一跑：

```c
#include <stdio.h>
#include <stdlib.h>

void swap(unsigned char* a, unsigned char* b) {
    unsigned char temp = *a;
    *a = *b;
    *b = temp;
}

void RC4_enc(unsigned char* plaintext, int length, const char* key) {
    int i, j;
    unsigned char* S;
    unsigned char k[256];
    int keylen = 0;

    while (key[keylen] != '\0') keylen++;
    for (i = 0; i < 256; i++) k[i] = key[i % keylen];

    S = (unsigned char*)malloc(256 * sizeof(unsigned char));
    for (i = 0; i < 256; i++) S[i] = i;

    j = 0;
    for (i = 0; i < 256; i++) {
        j = (j + S[i] + k[i]) % 256;
        swap(&S[i], &S[j]);
    }

    i = 0;
    j = 0;
    for (int n = 0; n < length; n++) {
        i = (i + 1) % 256;
        j = (j + S[i]) % 256;
        swap(&S[i], &S[j]);
        int t = (S[i] + S[j]) % 256;
        plaintext[n] ^= S[t];
    }
    free(S);
}

int main() {
    unsigned char plaintext[] = {
        0x1d,0xc5,0x80,0x5f,0xe7,0x0c,0x58,0x06,0xb1,0x9e,0x1d,0x3d,0x78,0x3f,0x85,0x76,
        0xa6,0x97,0x89,0x0f,0xe2,0x8c,0x84,0x55,0xc6,0x5b,0xc4,0x56,0x02,0xbb,0xf2,0xba,
        0x71,0xa3,0x16,0xc1,0x78,0xa6,0x21,0xa7,0x04,0x96,0x29
    };
    const char key[] = "flag{123321321123badbeef012}";
    RC4_enc(plaintext, sizeof(plaintext), key);

    for (int i = 0; i < sizeof(plaintext); i++)
        printf("%02X ", plaintext[i]);
    printf("\n");
    return 0;
}
```

输出 `66 6C 61 67 7B 52 43 5F ...`，再扔回 CyberChef `From Hex`，稳稳吐出：

```text
flag{RC_f0ur_And_Base_s1xty_f0ur_Encrypt_!}
```

圆满结束！完结撒花！

…………了吗？

---

## 真正让我震撼的部分：没有函数名时，怎么靠骨架认出它们？

上面只是粗略的解题过程，其实做完这道题之后我是真被震撼到了——世界上怎么会有这么量身打造的题？不仅把上周师傅 `hanafuda` 布置的 RC4 识别和使用全巩固了一遍，还顺带着塞进来一个往后走特别关键的新本领：**去符号程序里的函数识别**

当时我就觉得，这道题不能出完 flag 就扔，必须把这几个函数的长相好好拆开记牢

先把这回遇到的 6 类函数浓缩成一张“盲认速查表”，下次再撞见 `sub_xxx` 心里就有底了：

| 函数名 | 外部调用特征（看参数） | 内部代码骨架抓手 |
| :--- | :--- | :--- |
| **`printf`** | 传格式串（可带 `%s`、`%d`），不自动换行 | 遍历格式串 + 缓冲区刷新 + 系统调用写入 |
| **`puts`** | 只传一个普通字符串，自动补换行 | 同属输出骨架，但常用于单纯打印提示词 |
| **`strlen`** | 只传一个字符串指针，返回一个整数 | 找第一个 `0`（`\0`），返回 `当前指针 - 起始指针`，常带 `0x01010101` / `0x80808080` 四字节快查 |
| **`strcmp`** | 传两个字符串指针，返回值常放 `if (!sub(...))` 里 | 大段展开的逐字节比较，遇到不等或 `\0` 返回差值 `a - b` |
| **`Base64`** | 传明文指针和长度，返回一个新指针 | 申请 `4 * len / 3 + 1` 内存、`n -= 3` 循环、右移与 `& 0x3F`/`0x30`/`0x3C` 查 64 字符表、末尾补 `61`（`'='`） |
| **`RC4`** | 内部先调一个初始化函数，再按字符串长度循环 | 256（`0x100`）字节数组初始化 + 密钥打乱 + 滚动交换后与数据异或 `^=` |

下面把每个函数这次实际看到的反编译片段和辨认过程单独留个档：

### 1. 打印类函数（`printf` 与 `puts`）
这题里 `sub_408940` 是 `printf`（支持格式化字符串、不自动换行），`sub_4098B0` 是 `puts`（输出单个固定字符串、自动换行），静态链接进去之后里面虽然很长，但共有骨架大概都长这样：

```c
// 典型打印函数骨架
for (遍历数据) {
    if (缓冲区检查) { 刷新操作 }
    字符处理;
    *指针++ = 字符;
    if (终止条件) break;
}
系统调用写入;
return 计数;
```

### 2. `strlen`（指针差值 + 神奇的 4 字节查零）
一开始也是靠外部位置猜的，点进去看见中间那段指针步进和判零就彻底实锤了：

```c
if ( ((*(_DWORD *)a1 - 16843009) & ~*(_DWORD *)a1 & 0x80808080) != 0 )
{
  if ( !*a1 )
    return (char *)(a1 - v1);
  if ( !a1[1] )
    return (char *)(a1 - v1 + 1);
  if ( !a1[2] )
    return (char *)(a1 - v1 + 2);
  if ( !a1[3] )
    return (char *)(a1 - v1 + 3);
}
```

最关键的证据就是 `if ( !*a1 ) return (char *)(a1 - v1);`——检查字符是不是 `\0`（null 终止符），然后返回 **当前位置 - 起始位置**，这种“指针差值计算”正是 `strlen` 的经典实现（前面那个 `16843009` 换成十六进制其实就是 `0x01010101`，和 `0x80808080` 配合用来一次性测试 4 个字节里有没有出现 `0x00` 的优化技巧，以后看到这俩魔数就能直接秒认 `strlen`！）

### 3. `strcmp`（一眼万年的逐字节展开比较）
和 `scanf` 一样，一开始靠 `if (sub_41A1E0(v2, "ScDZC..."))` 的位置猜出来的，点进去看见通篇循环展开逐字节相减就太确信了：

```c
if ( (((unsigned __int8)a1 | (unsigned __int8)a2) & 3) != 0 )
{
  while ( 1 )
  {
    v9 = *a1;
    v10 = *a2;
    if ( !*a1 )
      return v9 - v10;
    v11 = a1[1];
    if ( v9 != v10 )
      return v9 - v10;
    v12 = a2[1];
    if ( !a1[1] )
      break;
    v9 = a1[2];
    if ( v11 != v12 )
      break;
    ...
```

通篇都是这种结构，完全就是在逐字节比对并在不等时返回 `v9 - v10`

### 4. `base64_encode`（`sub_400550`）
外面把数据和长度传进去，跟进来一看特征满屏都是：

```c
_DWORD *__fastcall sub_400550(unsigned __int8 *a1, int n2_1)
{
  ...
  v13 = sub_418210(4 * n2_1 / 3 + 1);
  v10 = 0;
  v8 = a1;
  for ( n2 = n2_1; n2 > 0; n2 -= 3 )
  {
    v2 = v10;
    v11 = v10 + 1;
    *((_BYTE *)v13 + v2) = aZyxwvutsrqponm[*v8 >> 2];
    if ( n2 < 2 )
    {
      *((_BYTE *)v13 + v11) = aZyxwvutsrqponm[(16 * *v8) & 0x30];
      *((_BYTE *)v13 + v11 + 1) = 61;
      v6 = v11 + 2;
      v10 = v11 + 3;
      *((_BYTE *)v13 + v6) = 61;
      break;
    }
    v3 = v11;
    v12 = v11 + 1;
    *((_BYTE *)v13 + v3) = aZyxwvutsrqponm[(16 * *v8) & 0x30 | (v8[1] >> 4)];
    if ( n2 < 3 )
    {
      *((_BYTE *)v13 + v12) = aZyxwvutsrqponm[(4 * v8[1]) & 0x3C];
      v5 = v12 + 1;
      v10 = v12 + 2;
      *((_BYTE *)v13 + v5) = 61;
      break;
    }
    *((_BYTE *)v13 + v12) = aZyxwvutsrqponm[(4 * v8[1]) & 0x3C | (v8[2] >> 6)];
    v4 = v12 + 1;
    v10 = v12 + 2;
    *((_BYTE *)v13 + v4) = aZyxwvutsrqponm[v8[2] & 0x3F];
    v8 += 3;
  }
  *((_BYTE *)v13 + v10) = 0;
  return v13;
}
```

又是申请 `4 * len / 3 + 1` 的空间、又是每轮 `n2 -= 3`（每 3 字节拆成 4 份）、又是大量移位和 `& 0x30` / `& 0x3C` / `& 0x3F` 去查 64 字符码表、不够 3 字节末尾还塞 ASCII `61`（就是 `'='`），这下就算函数名抹干净了我也能一眼把它揪出来

### 5. `RC4`（`sub_4009DC` + `sub_400864`）
实话说一开始我还真没立刻认出来，毕竟也没想到这么巧，上周刚学完这周就撞上了：

```c
BOOL __fastcall sub_4009DC(char *a1)
{
  BOOL result; // $v0
  unsigned int i; // [sp+1Ch] [+1Ch]
  int v3; // [sp+20h] [+20h]
  int v4; // [sp+24h] [+24h]
  unsigned __int8 v5; // [sp+2Bh] [+2Bh]

  sub_400864();
  v4 = 0;
  v3 = 0;
  for ( i = 0; ; ++i )
  {
    result = i < (unsigned int)sub_41A6E0(a1);
    if ( !result )
      break;
    v3 = (v3 + 1) % 256;
    v4 = (byte_4A0860[v3] + v4) % 256;
    v5 = byte_4A0860[v3];
    byte_4A0860[v3] = byte_4A0860[v4];
    byte_4A0860[v4] = v5;
    a1[i] ^= byte_4A0860[(unsigned __int8)(byte_4A0860[v3] + byte_4A0860[v4])];
  }
  return result;
}
```

拆的时候顺着这条线往下摸：
1. 刚进来就调了一个无参初始化函数 `sub_400864()`；
2. 循环条件里的 `sub_41A6E0(a1)` 看着贼眼熟，正是刚才认出来的 `strlen`，说明是在明文长度内逐字节处理；
3. 往下看见 `% 256`、两个下标交换数组元素、最后一步拿来和 `a1[i]` 异或——**怀疑在这一刻产生，马萨卡——？！**
4. 立马点进开头的 `sub_400864()` 验身：

```c
BOOL sub_400864()
{
  BOOL result;
  unsigned int n0x100;
  unsigned int n0x100_1;
  int _flag_123321321123badbeef012__;
  int v4;
  unsigned __int8 v5;

  for ( n0x100 = 0; n0x100 < 0x100; ++n0x100 )
    byte_4A0860[n0x100] = n0x100;
  v4 = 0;
  LOBYTE(_flag_123321321123badbeef012__) = 0;
  for ( n0x100_1 = 0; ; ++n0x100_1 )
  {
    result = n0x100_1 < 0x100;
    if ( n0x100_1 >= 0x100 )
      break;
    v5 = byte_4A0860[n0x100_1];
    _flag_123321321123badbeef012__ = (unsigned __int8)(v5 + _flag_123321321123badbeef012__ + aFlag1233213211[v4]);
    byte_4A0860[n0x100_1] = byte_4A0860[_flag_123321321123badbeef012__];
    byte_4A0860[_flag_123321321123badbeef012__] = v5;
    if ( ++v4 >= (unsigned int)sub_41A6E0(aFlag1233213211) )
      v4 = 0;
  }
  return result;
}
```

我终于释怀地笑了：`0x100 = 256`，先顺序填满 `S` 盒、再用 `flag{123321321123badbeef012}` 循环打乱，100% 是 RC4 的 KSA 初始化，彻底实锤！

---

## `chall`（`moectf2021`）：数独题也能拿迷宫脚本顺手解？

第二道题直奔 `main` 函数：

```c
int __fastcall main(int argc, const char **argv, const char **envp)
{
  int v3; // eax
  char Str[96]; // [rsp+20h] [rbp-80h] BYREF
  int v6; // [rsp+80h] [rbp-20h]
  int k; // [rsp+90h] [rbp-10h]
  int j; // [rsp+94h] [rbp-Ch]
  int i; // [rsp+98h] [rbp-8h]
  int v10; // [rsp+9Ch] [rbp-4h]

  _main(argc, argv, envp);
  puts("<---  moectf2021  --->");
  puts(" [A_game] Welcome to moectf2021.");
  puts("Let's play a game!");
  puts("Now input your answer, and if you are right, I will give you flag");
  printf("input : ");
  memset(Str, 0, sizeof(Str));
  v6 = 0;
  scanf("%s", Str);
  if ( strlen(Str) != 49 )
  {
    puts("It's not enough.");
    system("pause");
    exit(0);
  }
  v10 = 0;
  for ( i = 0; i <= 8; ++i )
  {
    for ( j = 0; j <= 8; ++j )
    {
      if ( !box[9 * i + j] )
      {
        v3 = v10++;
        box[9 * i + j] = Str[v3] - 48;
      }
    }
  }
  check1();
  check2();
  check3();
  puts("Congratulations!!!!");
  puts("Enjoy the beauty of reverse and sudoku!");
  printf("And here is your flag : moectf{");
  for ( k = 0; k < strlen(Str); ++k )
    putchar(Str[k] ^ magic[k]);
  putchar(125);
  return 0;
}
```

底下那句 `Enjoy the beauty of reverse and sudoku!` 直接把底牌亮了——`sudoku` 我正好上个月玩《学生时代》的时候见过（这么扯的吗？世界线是怎么回事？），拜此所赐一下就认出这是数独题

顺着把逻辑理一遍其实很清爽：
1. 读入 `Str`，长度必须是 `49`（也就是 9×9 数独盘里空着的 49 个格子）；
2. 两层 `0 ~ 8` 循环遍历二维数组 `box`（又见到一维拍平公式 **`一维索引 = 列数 × 行号 + 列号`**，这里是 `9 * i + j`，跟之前 15×15 迷宫的 `15 * i + j` 如出一辙！）；
3. 遇到 `box` 里为 `0` 的空格，就按顺序取 `Str[v3] - 48` 填进去（ASCII 里字符 `'0'` 到 `'9'` 连续排在 `48 ~ 57`，减 `48` 就是把数字字符转成真正的整数值）；
4. 接着跑 `check1()`、`check2()`、`check3()` 三轮数独检查（行、列、3×3 九宫格不重复，意思明白了就不用细啃）；
5. 检查全通过后，把我们输入的 49 位答案 `Str[k]` 逐位和 `magic[k]` 异或输出就是 flag！

跟进 `box` 一看——这哥们长得确实眼熟，不就是上周的迷宫数组吗？！`Shift + E` 提出来，直接请迷宫打印脚本出山，把换行条件从 `15` 改成 `9`：

```python
data = [
  0, 0, 5, 0, 0, 4, 3, 6, 0,
  0, 0, 0, 0, 5, 0, 0, 2, 4,
  0, 4, 9, 6, 7, 0, 0, 0, 0,
  1, 0, 6, 0, 2, 0, 0, 3, 0,
  9, 0, 0, 7, 0, 0, 1, 0, 8,
  0, 3, 0, 0, 0, 5, 0, 9, 0,
  2, 0, 0, 5, 0, 7, 0, 0, 9,
  7, 0, 4, 0, 0, 0, 8, 0, 0,
  0, 9, 0, 0, 4, 0, 0, 0, 6
]

for i in range(len(data)):
    print(data[i], end=' ')
    if (i + 1) % 9 == 0:
        print()
```

打出来摸鱼玩了会儿数独，把 49 个空按从左到右、从上到下的顺序填完拼起来：

```text
8291767138932581849755263447186268341129653538127
```

数一下刚好 49 位，完美匹配前文！再去把 `magic` 数组 `Shift + E` 拎出来，写个短脚本一异或就出 flag：

```python
ans = "8291767138932581849755263447186268341129653538127"
magic = [
  0x6B, 0x02, 0x66, 0x70, 0x44, 0x69, 0x7E, 0x6E, 0x43, 0x4A,
  0x78, 0x4A, 0x6D, 0x60, 0x56, 0x00, 0x51, 0x59, 0x50, 0x43,
  0x50, 0x51, 0x6D, 0x74, 0x02, 0x55, 0x50, 0x52, 0x6E, 0x6F,
  0x79, 0x40, 0x5D, 0x4B, 0x1E, 0x19, 0x1C, 0x74, 0x03, 0x54,
  0x07, 0x4C, 0x52, 0x6A, 0x60, 0x50, 0x58, 0x40, 0x58
]

flag = ''.join(chr(ord(ans[i]) ^ magic[i]) for i in range(len(ans)))
print(f"moectf{{{flag}}}")
```

运行、启动、成功、提交、拿金币！

这周主要还是巩固 C 语言加上看了点汇编开头，顺带把去符号函数识别给入门了，下周继续啃汇编和刷题去
