---
title: "这周开了不少新地图：安卓初见、UPX、Base64、TEA 倒灌和 RC4 动态调试"
shortTitle: "安卓初见、Base64、TEA 与 RC4 动调"
date: "2025-11-18 22:45:00"
category: "CTF / Basics"
order: 3
tags: ["Reverse", "Crypto", "脱壳", "Android"]
description: "这周刷了不少新题型：拿 CE 过 1000Click、第一次用 jadx 拆安卓 APK、理顺 UPX 与变表 Base64、用“倒灌”想通 TEA 解密，写完 RC4 拼好本后突然开窍什么是动态调试"
pinned: false
draft: false
---

这周一边刷了不少新题型，一边把师傅布置的几道基础算法题和课后问题也顺手磕完了（还有好多题来不及全写进笔记里），碰到了好几个以前完全没见过的方向：安卓 APK、加壳、变表 Base64、还有经典加密算法 TEA 和 RC4

把这一周踩过的新地图和师傅留的几道问答一并整理下来，顺便纪念一下这周终于把我心心念念了好久的虚拟机搭好还连到了 VS Code 上

---

## `1000Click`：玩神秘小 RPG 的外挂也能用来打 CTF？

开胃小菜是一道要求把按钮硬点一千下的题

盯着屏幕点了一会儿突然脑洞大开：我平时玩神秘小 RPG 用的 CE 修改器（Cheat Engine）是不是也能拿来扫内存改计数啊？启动试了一下——我去，还真行啊！

细想其实也不奇怪，游戏外挂和逆向本来就是一家人，程序运行起来后计数器无非就是内存里的一个变量，找到对应地址直接动手脚，比真拿鼠标点一千下省心太多了

---

## `easyEZbaby_app`：第一次碰安卓逆向，先把框架套成我认识的样子

接触到安卓逆向了，之前新生赛的移动模块我基本都做过，就剩压轴题没看，所以我一直天真地以为 IDA 应该什么都能直接反编译——结果把 APK 拖进去根本没法解析

还记得最开始我还不知道 IDA 弹出来那个报错界面是什么意思，现在总算明白了：一般遇到解析不了，要么就是文件本身损坏了，要么就是没有对应的反编译器

换上 **`jadx`** 下载打开一解析，才发现真正的安卓逆向和普通 PE/ELF 逆向看着差别还挺大的，但冷静想了想，好像又没有差得那么离谱——本质上更像是软件解析完后对文件和函数的分块方式不同，导致咱们找入口的套路不太一样，底下的分析逻辑还是相通的

### 先补一下安卓整体骨架
安卓题目前偏向于杂项和逆向两块考察（我去，怎么刚好两个我都学？那这安卓也太适合我了）：
- 杂项偏重根据安卓系统特性找隐藏资源或数据，考验对系统结构的熟悉程度
- 逆向偏重对 Java 代码和底层 C/C++（`.so` 库）逻辑的分析

为了方便记，我直接把**安卓四大组件**对应成了平时在 IDA 里看普通程序的习惯：

| 安卓四大组件 | 它的职责 | 类比 IDA 里的熟悉角色 |
| :--- | :--- | :--- |
| **`Activity`** | 面向用户的可视化交互界面，由 `ActivityManager` 统一管理，也负责应用内或应用间的 `Intent` 消息 | 安卓界的 **`main` 函数**，找入口和按钮事件首选它 |
| **`Service`** | 在后台默默处理耗时逻辑的组件 | 常常用来把核心加密算法藏进去（类似各种 **`sub_xxx`**） |
| **`BroadcastReceiver`** | 接收并过滤广播消息的组件 | 作为广播组件有时候会直接负责吐出 flag |
| **`ContentProvider`** | 应用程序间共享数据的组件 | 遇到数据库查询或跨应用数据题时重点看 |

这么一看其实就顺眼多了，主要还是先盯紧那个当 `main` 用的 `Activity`，再去翻藏着逻辑的 `Service`

### 看题拆逻辑
直接进 `MainActivity` 找到按钮点击事件 `onClick` 和两个校验函数：

```java
    @Override // android.view.View.OnClickListener
    public void onClick(View view) {
        String string = this.username.getText().toString();
        String string2 = this.password.getText().toString();
        if (checkUsername(string) && checkPass(string2)) {
            Toast.makeText(this, "登录成功", 0).show();
            Toast.makeText(this, "flag{" + string + string2 + "}", 0).show();
            return;
        }
        Toast.makeText(this, "登录失败", 0).show();
    }

    public boolean checkUsername(String str1) throws NoSuchAlgorithmException {
        if (str1 != null) {
            try {
                if (str1.length() != 0 && str1 != null) {
                    MessageDigest messageDigest = MessageDigest.getInstance("MD5");
                    messageDigest.reset();
                    messageDigest.update("zhishixuebao".getBytes());
                    String hexString = toHexString(messageDigest.digest(), "");
                    StringBuilder sb = new StringBuilder();
                    for (int i = 0; i < hexString.length(); i += 2) {
                        sb.append(hexString.charAt(i));
                    }
                    return (sb.toString()).equals(str1);
                }
                return false;
            } catch (NoSuchAlgorithmException e) {
                e.printStackTrace();
            }
        }
        return false;
    }

    public boolean checkPass(String str) {
        if (str == null) {
            return false;
        }
        char[] charArray = str.toCharArray();
        if (charArray.length != 15) {
            return false;
        }
        for (int i = 0; i < charArray.length; i++) {
            charArray[i] = (char) ((((255 - i) + 2) - 98) - charArray[i]);
            if (charArray[i] != '0' || i >= 15) {
                return false;
            }
        }
        return true;
    }
```

又到了算法环节，不过这里看着代码长，实际逻辑意外地清清爽爽（大概是因为没有奇奇怪怪的指针和底层调用？也有可能是 Java 本来就长这么工整）

顺手把第一次在 Java 代码里碰到的几个常见写法记一下：
- `String` 是字符串类型，后面的 `string` 是变量名（Java 对大小写敏感）
- `messageDigest.digest()` 就是计算并取出哈希摘要值
- `View` 是 Android 里所有 UI 组件的基类（`Button`、`TextView`、`EditText` 都是它的子类），相当于网页里的 DOM 交互元素
- `Toast.makeText(this, "xxx", 0).show()` 用于在屏幕上弹出短暂提示，`this` 是当前界面上下文，`0` 代表短显示时长

读清楚之后 flag 就是 `username + password` 拼起来的：
1. **用户名**：对 `"zhishixuebao"` 做 MD5 摘要，再步长为 2 取所有偶数位字符，用 MD5 哈希计算工具算出摘要就能直接拎出来（MD5 是单向哈希而非可逆编码）
2. **密码**：要求长度 15，每一位经过 `(((255 - i) + 2) - 98) - charArray[i]` 后结果等于 `'0'`，直接把式子反着打进 Python 跑一遍就出结果：

```python
str2 = ''
for i in range(15):
    str2 += chr((((255 - i) + 2) - 98) - ord('0'))
print(str2)
```

---

## 两道 Base64：什么时候直接用工具，什么时候盯码表？

### 1. `贝斯是什么乐器啊？`
（我去，原来是贝斯啊，我还以为是 base 呢，你看这事闹的哈哈）

点进 `main` 一看，好久没见过这么慈祥的代码了：

```c
  _main();
  puts("please input your flag:");
  scanf("%s", Str);
  for ( i = 0; i < strlen(Str); ++i )
    Str[i] -= i;
  base64_encode(Str2, Str);
  if ( !strcmp(enc, Str2) )
    printf("yes!");
  else
    printf("error");
  return 0;
```

流程清晰得一目了然：读入输入 → 每位减去自己对应的下标 `i` 得到 `Str` → 扔进 `base64_encode` 算出 `Str2` → 和 `enc` 做 `strcmp`

写到这儿突然有点小感慨：
- 如果是**几周之前的我**，肯定直接把整段代码喂给 AI，然后“哦哦哦”地启动工具一通乱解
- 如果是**几天之前的我**，肯定又会傻不愣登地点进 `base64_encode` 里“啊啊啊？”地逐行研究位运算实现
- 但是现在不一样了，看了几集逆向视频教学、积累了一点手感之后才反应过来：**这些标准算法不一定非要从头到尾全看懂，很多时候只要认出它是在干啥就好了，真正要花心思研究的只有关键的、卡住我们的那部分**

一看函数名就是标准 Base64 编码，那还研究集贸，直接掏工具把 `enc` 解出来得到 `NRQ@PAu;8j[+(R:2806.i`，再写个几行的小脚本把每位减掉的下标 `i` 加回去，这种简单脚本哥们现在还是信手拈来的：

```python
enc = "NRQ@PAu;8j[+(R:2806.i"
result = []
for i in range(len(enc)):
    a = enc[i]
    result.append(chr(ord(a) + i))
print(''.join(result))
```

### 2. `base2`：魔改码表
题目一上来就善意提示“看看码表呢”，那肯定得多留个心眼，进 IDA 直奔 `main`：

```c
__int64 __fastcall main(int a1, char **a2, char **a3)
{
  char *s1; // [rsp+18h] [rbp-8h]

  s1 = (char *)sub_124C(a2[1], a2, a3);
  if ( !strcmp(s1, s2) )
    printf("This is flag!!");
  else
    printf("This is wrong");
  free(s1);
  return 0LL;
}
```

又见面了啊，`sub_`！先不急着钻进去，一眼锁定老朋友 `if (!strcmp(s1, s2))`，不用想都知道 `s1` 是加密后的输入、`s2` 就是目标密文，跟进 `s2` 用刚学会的 `Shift + E` 提取成 C variable：

```text
GyAGD1ETr3AcGKNkZ19PLKAyAwEsAIELHx1nFSH2IwyGsD==
```

再回头跟进 `sub_124C`，果然是个 Base64 编码流程；敲一下 `Tab` 切到汇编形态顺着数据引用一看，立刻在数据区揪出一条被打乱的 64 字符魔改码表：

```text
NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm0123456789+/
```

直接启动 CyberChef 把自定义 Alphabet 填进去，一秒解出！

---

## `ezUPX`：查壳、脱壳与一点小悬念

拖进查壳工具一看，明晃晃写着 UPX，命令行 `upx -d` 脱完壳直接扔进 IDA Pro

伪代码里最显眼的辅助函数是 `qmemcpy`（Hex-Rays 对 `memcpy` 内存拷贝的内置标记，并非独立 CPU 指令），把一段密文拷进 `v6`，然后循环让 `v6` 每一位异或 `2` 去和 `v4` 对应位置比较，一样就对了：

```python
enc = "LQQAVDyWRZ]3q]zmpf]uc{]vm]glap{rv]dnce"
flag = ""
for i in range(0, len(enc)):
    flag += chr(ord(enc[i]) ^ 2)
print(flag)
```

*(吐槽一下：不知道为啥我怎么抄 `enc` 都老少最后一个 `}`，八成是 IDA 里最后一位字节是个不好直接复制的字符被漏掉了，有点抽象哈哈)*

---

## `ezTEA`：用“倒灌”把 TEA 解密在脑子里想通

aaa 脑汁要爆炸嘞，5 个月没动过纯 C 写代码了岂可修！但这回查脚本不管用，只能老老实实照着原代码自己动手改一份 C 语言解密（虽然说白了大半也是把加密函数复制过来改的）

把魔数 `delta = 0xd33b470` 和密钥 `k = {1, 2, 3, 4}` 从题里拎出来之后，先看最核心的解密函数：

```c
#include <stdio.h>
#include <stdint.h>

void decrypt(uint32_t* v, uint32_t* k) {
    uint32_t v0 = v[0], v1 = v[1];
    uint32_t delta = 0xd33b470;
    uint32_t sum = delta * 32; // 与加密不同，这里开头就要算总和，所以 delta 必须先定义在 sum 之前

    for (int i = 0; i < 32; i++) {
        v1 -= ((v0 << 4) + k[2]) ^ (v0 + sum) ^ ((v0 >> 5) + k[3]);
        v0 -= ((v1 << 4) + k[0]) ^ (v1 + sum) ^ ((v1 >> 5) + k[1]);
        sum -= delta;
    }
    v[0] = v0;
    v[1] = v1;
}
```

我自己琢磨逆向 TEA 时想了个特别直观的画面：**想象一个末尾产出的密文数据，沿着原本加密的管道“倒着灌回去”**
- 加密最后一轮是用当时已经定下来的 `v0` 和 `sum` 算出那一坨值加到 `v1` 身上，所以倒灌的第一步，就是拿末尾的 `v1` 把当时加上的那一坨原封不动减掉——**括号里面的东西全都是当时那组没动过的状态，这就奠定了括号内部算式完全不用改的特性**
- 还原出来的 `v1` 再带着它真正的上一轮值，倒回去还原 `v0`，最后把 `sum` 减掉一个 `delta`，一轮一轮把 32 层全退干净

再看主函数里怎么喂数据、怎么吐结果：

```c
int main() {
    uint32_t k[4] = {1, 2, 3, 4};
    uint8_t input[32] = {
        0x17, 0x65, 0x54, 0x89, 0xed, 0x65, 0x46, 0x32,
        0x3d, 0x58, 0xa9, 0xfd, 0xe2, 0x5e, 0x61, 0x97,
        0xe4, 0x60, 0xf1, 0x91, 0x73, 0xe9, 0xe9, 0xa2,
        0x59, 0xcb, 0x9a, 0x99, 0xec, 0xb1, 0xe1, 0x7d
    };

    // 每次取 8 字节，拆成 2 个 32 位整数作为 v[0] 和 v[1]
    for (int i = 0; i < 32; i += 8) {
        // 注：直接强转 uint32_t* 在标准 C 里有严格别名（strict aliasing）UB，严谨工程写法建议用 memcpy
        uint32_t v[2] = {*(uint32_t *)&input[i], *(uint32_t *)&input[i + 4]};
        decrypt(v, k);

        // 按小端序逐字节剥出字符打印（低字节在低位，每次 & 0xFF 取低 8 位再右移 8 位）
        for (int j = 0; j < 2; j++) {
            uint32_t temp = v[j];
            for (int b = 0; b < 4; b++) {
                printf("%c", temp & 0xFF);
                temp >>= 8;
            }
        }
    }
    return 0;
}
```

---

## `ezRC4`：写完“纯纯拼好本”之后，我突然懂了什么是动态调试

工欲善其事必先利其器，动手之前我先跑去翻了 `hanafuda` 博客里那篇超精彩的 RC4 笔记学了一下原理

### 1. 先立 RC4 的两步骨架
RC4 是一种经典的流加密算法（这集我好像以前在 Misc 的压缩包密码里见过），整个工作原理就分两大块：
1. **KSA（密钥调度算法）**：先初始化一个 256 字节的数组 `S[i] = i`，再根据密钥循环交换、把 `S` 盒彻底打乱
2. **PRGA（伪随机生成算法）**：继续滚动更新并交换打乱后的 `S` 盒元素，每一步吐出一个伪随机字节，直接和明文做**异或**得到密文

### 2. 顺着 IDA 拆出全部三段函数
看懂原理再看题，简直像开了透视一样，先看 `main`：

```c
int __fastcall main(int argc, const char **argv, const char **envp)
{
  unsigned __int8 data[27]; // [rsp+20h] [rbp-40h] BYREF
  unsigned __int8 key[17];  // [rsp+40h] [rbp-20h] BYREF
  unsigned int key_len;     // [rsp+5Ch] [rbp-4h]
  // 创建数据数组、密钥数组和密钥长度整数（写解密接口时这个长度我还差点写错）

  _main();
  strcpy((char *)key, "wanyuanshenwande");
  key_len = 16;
  puts("what is this?");
  data[0] = -21;  data[1] = 13;   data[2] = 97;   data[3] = 41;
  data[4] = -65;  data[5] = -101; data[6] = 5;    data[7] = 34;
  data[8] = -13;  data[9] = 50;   data[10] = 40;  data[11] = -105;
  data[12] = -29; data[13] = -122;data[14] = 77;  data[15] = 45;
  data[16] = 90;  data[17] = 42;  data[18] = -93; data[19] = 85;
  data[20] = -86; data[21] = -43; data[22] = -76; data[23] = 108;
  data[24] = -117;data[25] = 81;  data[26] = -79;

  rc4_crypt(data, 0x1Bu, key, 0x10u); // 填完数据直接丢进加密函数，跟进！
  putchar(10); // 输出单个 ASCII 码为 10 的字符，其实就是换了个行
  return 0;
}
```

直接跟进 `rc4_crypt`：

```c
void __cdecl rc4_crypt(unsigned __int8 *Data, unsigned int Len_D, unsigned __int8 *key, unsigned int Len_k)
{
  __int64 v4; // [rsp+0h] [rbp-80h] BYREF
  unsigned __int8 s[256]; // [rsp+20h] [rbp-60h]
  unsigned __int8 tmp;
  int t;
  unsigned int k;
  int j;
  int i;

  rc4_init((unsigned __int8 *)&v4 + 32, key, Len_k); // 上面这个可疑函数多半就是打乱环节，继续跟进
  i = 0;
  j = 0;
  t = 0;
  for ( k = 0; k < Len_D; ++k )
  {
    i = (i + 1) % 256;
    j = (j + s[i]) % 256;
    tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
    t = (unsigned __int8)(s[i] + s[j]);
    Data[k] ^= s[t]; // 标准的 PRGA 异或输出
  }
}
```

再进 `rc4_init` 一看，实锤就是 KSA 初始化 + 打乱 `S` 盒：

```c
void __cdecl rc4_init(unsigned __int8 *s, unsigned __int8 *key, unsigned int Len_k)
{
  char k[256];
  unsigned __int8 tmp;
  int j = 0;
  int i;

  memset(k, 0, sizeof(k));
  tmp = 0;
  for ( i = 0; i <= 255; ++i ) // 1. 初始化 S 盒与循环密钥表
  {
    s[i] = i;
    k[i] = key[i % Len_k];
  }
  for ( i = 0; i <= 255; ++i ) // 2. 用密钥把 S 盒打乱
  {
    j = (k[i] + j + s[i]) % 256;
    tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
  }
}
```

### 3. 拼在一起跑个“纯纯拼好本”
既然所有函数都找齐了，而且 RC4 是异或流密码、加密和解密完全是同一个函数，我直接把 IDA 里的两个函数拷进本地 C 文件，把 `data` 里的负数全转成对应的 8 位无符号十六进制（比如 `-21 -> 0xEB`），拼成脚本一跑就出了 flag：

```c
#include <stdio.h>
#include <string.h>

void rc4_init(unsigned char *s, unsigned char *key, unsigned int Len_k) {
    unsigned char k[256]; // 务必用 unsigned char，否则有符号 char 遇 >=0x80 字节会算出负下标 j 越界！
    unsigned char tmp = 0;
    int j = 0;
    memset(k, 0, sizeof(k));
    for (int i = 0; i <= 255; ++i) {
        s[i] = i;
        k[i] = key[i % Len_k];
    }
    for (int i = 0; i <= 255; ++i) {
        j = (k[i] + j + s[i]) % 256;
        tmp = s[i];
        s[i] = s[j];
        s[j] = tmp;
    }
}

void rc4_crypt(unsigned char *Data, unsigned int Len_D, unsigned char *key, unsigned int Len_k) {
    unsigned char s[256];
    unsigned char tmp;
    int t = 0, j = 0, i = 0;
    rc4_init(s, key, Len_k);
    for (unsigned int k = 0; k < Len_D; ++k) {
        i = (i + 1) % 256;
        j = (j + s[i]) % 256;
        tmp = s[i];
        s[i] = s[j];
        s[j] = tmp;
        t = (unsigned char)(s[i] + s[j]);
        Data[k] ^= s[t];
    }
}

int main() {
    unsigned char key[17];
    strcpy((char *)key, "wanyuanshenwande");
    unsigned char data[27] = {
        0xEB, 0x0D, 0x61, 0x29, 0xBF, 0x9B, 0x05, 0x22, 0xF3,
        0x32, 0x28, 0x97, 0xE3, 0x86, 0x4D, 0x2D, 0x5A, 0x2A,
        0xA3, 0x55, 0xAA, 0xD5, 0xB4, 0x6C, 0x8B, 0x51, 0xB1
    };
    rc4_crypt(data, 0x1B, key, 0x10);
    for (int i = 0; i < 27; i++) {
        printf("%c", data[i]);
    }
    return 0;
}
```

纯纯拼好本，给我自己都写笑了

### 4. 但事情到这里还没完：我突然悟透了动态调试
写完上面那一长串拼好本之后，我突然想起之前遇到过一道迷宫题，开头对迷宫做了巨复杂的变换，我都快看绝望了，去请教前辈时他回了我一句：“这时候就该考虑动态调试了”

我盯着刚才这题愣了一下，瞬间开窍了：
- **动态调试根本不是一种特定的题型，而是在可执行文件运行过程中直接抓中间数据的通用手段**（只不过有些题故意把程序弄坏了跑不起来，才逼着你静态分析）
- 可我刚刚把 `ezRC4` 拷出来直接拼好本都能跑，说明原程序代码压根就没坏！那我为什么非要只拿中间数据、而不直接去拿它算完后的**末数据**呢？
- 再加上 RC4 有完全的自反性，这题又恰好是个正向加密流程，连数据位置都不用改——**那我还抄半天代码写集贸脚本啊？！**

我直接启动 IDA 动态调试，在 `rc4_crypt` 执行完的位置下个断点跑过去，抬头一看内存里的 `data` 数组，flag 自己就明晃晃躺在那儿了——吼吼哈哈！！

---

## 师傅留的课后问答（顺手记成速查）

最后是师傅这周留的几个基础问答题，顺手整理一下省得下回再忘：

### Q1：UPX 如何识别？如何脱壳？如何加壳？
- **识别**：直接扔进查壳工具包里看看实力（通常能直接看到 `UPX0`/`UPX1` 区段名）
- **脱壳**：把目标放进 UPX 目录，`cd` 进去敲 `upx -d 文件名.后缀`
- **加壳**：把 `-d` 去掉直接 `upx 文件名.后缀`

### Q2：Base64 编码的特征？不用在线工具怎么解？逆向里怎么认？有什么变体？
- **外观特征**：只出现码表字符 `A-Za-z0-9+/`，长度通常是 `4` 的倍数，末尾常用 `=` 或 `==` 补位，不包含其他奇怪符号
- **不用专门解码网站怎么解**：
  1. 一个优秀的脚本小子不能失去他的工具🤯
  2. 就算真失去了，Python 里两行直接一键输出，别想让我花时间手算：
     ```python
     import base64
     enc = 'aGFuYWZ1ZGE='
     print(base64.b64decode(enc).decode())
     ```
  3. 实在连 Python 都没有，在浏览器地址栏里直接敲 `data:text/plain;base64,aGFuYWZ1ZGE=` 照样能出！
- **逆向怎么认**：直接搜字符串找 64 字符码表，顺藤摸瓜定位加密函数重命名成 `base64_encode`
- **常见变体**：变表 Base64（比如前面 `base2` 那种）、其他 Base 家族（Base16 / Base32 / Base58 / Base85）、URL 安全 Base64（把 `+/` 换成 `-_`，RFC 4648 §5 允许保留 `=`，但在 JWT 等场景常省略）

### Q3：RC4、TEA 在逆向里怎么一眼认出来？
- **RC4**：盯紧三大要素——**`256`（`0x100`）字节 `S` 盒 + 两层结构（`init` 打乱套在 `crypt` 里）+ 末尾异或 `^=`**，要素齐全基本就是它没跑了
- **TEA**：**8 字节一分为二互相搓 + 黄金分割魔数 `0x9E3779B9`（或魔改常量）+ `<< 4` / `>> 5` 成对移位 + 4 组 Key**——我们识别算法其实就是盯“多种特征同时出现”，除非遇到某个独门特征（怎么感觉像在玩恐鬼症根据三条证据判鬼啊，这下彻底看懂了哈哈）

*(下周打算正式开始啃汇编、顺便把 C 语言复习一下，有空再接着刷题和练练 Misc！)*
