---
title: "Python 学习：和 C 对比领悟到的一点小看法和这周的进度"
shortTitle: "Python 入门与 C 对比小记"
date: "2025-11-04 22:30:00"
category: "CTF / Basics"
order: 1
tags: ["Python", "C语言", "TEA", "Base64", "逆向入门", "脚本"]
description: "刚转来学逆向的第一周记录：啃完 Python 前五章语法、对比 C 语言琢磨出的一点小规律，顺手把面试那道 TEA 和几段入门解密代码给写了出来"
pinned: false
draft: false
---

虽然一直想着要学逆向，但之前大把时间都在搞 Web 和 Misc，也没像好多同学那样出厂自带 Python 技能，这周才算老老实实从头开始学

本周时间比较短，马上又要期中了，学的东西确实不算多，不过我还是把 Python 第五章之前的全部内容过了一遍，而且每一节都进行了反复测试演练（其实主要是各种瞎尝试），顺手还学了 Markdown、找了几个好网站，复盘解出了面试时的那道 TEA，还用刚学会的这点 Python 写了几个挺有意思的小东西，下面慢慢记

---

## 对 Python 大规律的一点小发现

把 Python 学了两个晚上之后，我在某一次写代码时陷入了迷茫——我发现我居然不会写 Python 代码了

但不应该啊，我明明已经会 Python 语法了，并且也有基本的编程思维，为什么离开一个短小的练习任务之后就不会独自写了呢？

于是我想到了 C 语言，PTA 上的题目写得那么得心应手，我应该没那么菜才对，所以 Python 和 C 语言之间应该是存在本质上、或者说是结构上的区别的

停下来琢磨了半天，还真是——

> **简单来说，C 语言是以「操作」为中心进行编写的，而 Python 是以「数据」为中心进行编写的**

有一个很有力的论证：C 的第一步是 `int a;`，而 Python 的第一步是 `a =`，写 C 时脑子里想的是“我要进行什么什么操作”，而写 Python 时应该想“对这个数据我要怎样处理”

这个道理简直处处都有印证：Python 里的数组叫列表，自带一堆方法，Python 里的函数也总是作为 `.xx()` 放在数据后面（比如 `s.strip()`、`arr.append()`、`arr.sort()`），主角永远是前面那个数据

我自己随手列了张小对照，刚从 C 切过来脑袋转不过弯的时候看一眼能顺不少：

| 想干的事 | C 语言习惯（先想格子和操作） | Python 习惯（先把数据拎手里） |
| :--- | :--- | :--- |
| 建个变量 | `int a = 10;` 先定类型再赋值 | `a = 10` 直接把标签贴给数据 |
| 处理字符串 | `char s[32];` 再调 `strlen(s)` 这类外部函数 | `s = "abc"` 直接往后接 `s.upper()` / `s.strip()` |
| 往数组里塞东西 | 自己记下标 `arr[cnt++] = x;` | `arr.append(x)` 让列表自己往后接 |
| 遍历一串元素 | `for (int i = 0; i < n; i++)` 靠下标硬走 | `for item in arr:` 直接把数据挨个拎出来 |

抓住这一点之后，在看懂别人代码和自己前期编写流畅度上，我确实感受到了很大的提升

---

## 前五章语法实测整理

书上的细碎东西挺多的，光看容易忘，我基本每条都敲进终端测了一遍，按块理一理方便以后自己翻

### 运行与输出
- 既可以在终端对话里直接启用 Python 试一行行代码，也可以直接在对应文件夹内部用 `python 文件名.py` 执行程序
- `print()` 里若有 `""` 就内部直接输出、不作处理，不带 `""` 则作为变量处理、输出其内容
- 拼接输出常用两种：`print(f".....{变量}...")` 和 `print("......", 变量)`
- 逗号不在 `""` 内时用来拼接分隔变量和字符，在 `""` 内就正常当逗号输出
- `""` 和 `''` 作用完全相同，只在多重包含中用于区分；`#` 是注释符

### 字符串与数字
- `xx.title()` 标题化变量，经我测试发现是每段单词首字母大写、其他小写，与原文大小写无关；`xx.upper()` 全大写，`xx.lower()` 全小写
- `xx.rstrip()` / `xx.lstrip()` / `xx.strip()` 删除右/左/两侧空白符
  - 记不住的时候可以想 **`right side trip`** —— 某侧旅行，就是把那一侧空白顺走，协助记忆（后面复制密文时顺手 `.strip()` 去掉尾巴上的换行符也挺好用）
- `+ - * /` 和 C 差不多，`**` 表乘方；但注意 `/` **默认直接改为浮点运算**（要整数相除得用 `//`，取余还是 `%`）
- 浮点数只需要在使用时写 `x.x` 就行；经我测试发现强制类型转换仍然有效，比如 `int(2.99999999)`，结果直接截断是 `2`
- 大数内部加下划线 `_` 分组解释器不识别（自动忽略，方便人看）；全大写变量名用来指出某个量约定为常量

### 列表、切片与元组
- `xx[x]` 指定列表项，依旧从 `0` 开始计数，带 `-` 就是倒数（从 `-1` 开始），同样可以用 `xx[x] = 新值` 来改元素
- `.append()` 在列表末尾增加元素，`.insert()` 在内部增加元素，经测试位置规律大概像这样：
  `[0, a, 1, b, 2, c ...]` —— 数字是插入缝隙的位置，字母是原本的元素（所以 `insert(0, x)` 永远插在最开头）
- 三种删除方法的区别：

| 写法 | 怎么用 | 能不能把删掉的值接出来 |
| :--- | :--- | :---: |
| `del xx[i]` | 知道位置，直接删掉 | 不能 |
| `val = xx.pop(i)` | 从 `xx` 弹出元素给 `val`（不写位置默认弹最后一个） | 能 |
| `xx.remove('值')` | 只知道值、不知道下标时的删除方法（删第一个匹配项） | 不能 |

- `.sort()` 按字母或数值顺序排序（会改原列表），逆序加 `(reverse=True)`；不想改原列表可以用前置的 `sorted(xx)`
- `len()` 算的是列表元素数，不是字节数；`*xx` 是对 `xx` 解包，可以避免输出带着列表的中括号，但不能直接在 `f""` 中使用
- 列表切片 `xx[a:b]` 从下标 `a` 切到 `b - 1`，某侧留空自动拓展到那一端的最大位置（再加第三个参数 `xx[a:b:step]` 还能指定步长，写成 `xx[::-1]` 就能直接倒序）
- 元组 `(a, b)` 是不可变列表，想修改就只能重新定义整个元组

### `for` 循环与缩进
- `for a in b:` 意思就是让 `a` 依次由 `b` 得来，然后执行冒号底下的内容；搭配 `range(x, y, z)` 从 `x` 到 `y - 1` 按步长 `z` 生成数字
- 缩进在编辑器里打一个 Tab，直接手打是四个空格为一个单位，而且第一句不能不在首位——比如第一句打了一个空格，后一句不能补 5 个空格来硬进循环
- 值得一提的是，虽然缩进会嵌套层级，但其实多个同一层级并不是真的“同级同时执行”，而是要在退出当前最高层级之后才会往下执行，并重新判断下一个层级，所以不能被名字误导

---

## 刚学完循环试着写了两段小代码

### 1. 转化面试时的负数 Key
这是学完 `for` 之后我立刻写的用来转化那个 Key 的代码，数值就是当时面试里的原版 Key：

```python
key = [-1869584495, 268539025, 1080072337, 831522705]

for i, num in enumerate(key):
    rkey = hex(num & 0xFFFFFFFF)
    print(f"key[{i}] = {num} -> {rkey}")
```

当时 `enc`、`key`、加密方式我都找到了，结果卡在这个有符号负数 `key` 上，不用工具死活转化不过来，简直是最绝望的死法

弄明白其实很简单：IDA 把 32 位补码按有符号整数显示成了负数，而 Python 的整数没有位数上限，直接 `hex(num)` 只会吐出带负号的十六进制，拿它和 `0xFFFFFFFF`（32 个连续的二进制 `1`）按位与一下，就能把底下的 32 位无符号值原样截出来，一下就变回规规矩矩的 `0x90906791` 了

不过现在我会写了！二百三十三！！！

### 2. 简单的异或解密程序
里面的数值是一道 NSS 新生赛的题目，曾经连这种我也好像要靠 AI 完成……（虽然说当时 AI 还写不出来）

```python
enc = [
    0x34, 0x29, 0x29, 0x39, 0x2E, 0x3C, 0x01, 0x22,
    0x15, 0x08, 0x25, 0x13, 0x09, 0x25, 0x18, 0x1B,
    0x09, 0x13, 0x19, 0x25, 0x08, 0x1F, 0x0C, 0x1F,
    0x08, 0x09, 0x1F, 0x07,
]
key = 0x7A
result = ""
for a in enc:
    b = a ^ key
    result += chr(b)
print("解密结果:", result)
```

异或的好处就是加密解密完全对称，拿密文再异或一遍 `key`，用 `chr()` 把 ASCII 码转回字符拼起来就完事了

---

## 面试那道 TEA 总算大概搞懂了

虽然略显抽象，但我现在才大概把 TEA 完全搞懂

之前只是大概能乱点找到那三个关键块——`enc`、`key`、加密方式，然后发给 AI 大人摇尾乞怜；而现在我已经今非昔比，也是成功进化成脚本小子，能大概对数据处理、对代码进行修改和理解了

先把 TEA 整个架子理一遍，看着就不晕了：

```text
密文每 8 字节分一块 ──▶ 拆成两个 32 位整数 (v6, v5)
密钥 16 字节        ──▶ 拆成四个 32 位整数 (key0, key1, key2, key3)
魔数 delta          ──▶ 标准是 0x9E3779B9，这题改成了 0x11451419，跑 32 轮

加密顺序（每轮）：sum += delta  ->  先改 v6  ->  再改 v5
解密顺序（倒放）：先算 sum = (delta * 32) & 0xFFFFFFFF
                 每轮先还原 v5 -> 再还原 v6 -> 最后 sum -= delta
```

本来想着继续用 C 语言的，毕竟可以直接从伪 C 里复制加密方式然后修改，省下很多时间（虽然 Python 是刚好要学的有点可惜），但是我仔细一看，我去！怎么 Python 好像也能直接复制嘞？？？

那还说啥了，瞌睡了就有人递枕头啊，直接转成 Python 写顺便把函数定义 `def` 和字节编码一块温习了，注意 Python 里没有 C 那种 32 位无符号整型自动溢出截断，所以每一步加减运算外面都要记得套一个 `& 0xFFFFFFFF`，不然跑几轮数字就飞没边了

```python
def tea_decrypt_correct(ciphertext_blocks, key):
    delta = 0x11451419
    key0, key1, key2, key3 = key
    n = 32

    results = []

    for ciphertext in ciphertext_blocks:
        v6, v5 = ciphertext

        # 计算总 sum 值
        sum_val = (delta * n) & 0xFFFFFFFF

        # 逆向解密（与加密顺序相反）
        for i in range(n):
            # 先解密 v5（加密时后处理）
            v5 = (v5 - ((sum_val + v6) ^ (16 * v6 + key2) ^ ((v6 >> 5) + key3))) & 0xFFFFFFFF
            # 再解密 v6（加密时先处理）
            v6 = (v6 - ((sum_val + v5) ^ (16 * v5 + key0) ^ ((v5 >> 5) + key1))) & 0xFFFFFFFF
            sum_val = (sum_val - delta) & 0xFFFFFFFF

        results.append((v6, v5))

    return results


# 密文
ciphertext_blocks = [
    (0x2D9793AF, 0x271AB059),
    (0x3166EDC7, 0xD92DDA9A),
    (0x16E38F5B, 0x49F0A29A),
    (0x5F4B3FF3, 0xB83D1A71),
]
# 刚才转出来的 key
key = (0x90906791, 0x10019491, 0x40609891, 0x31900791)

plaintext_blocks = tea_decrypt_correct(ciphertext_blocks, key)

def to_ascii(v0, v1):
    result = b""
    for value in [v0, v1]:
        # 小端序每次右移 8 位，把 32 位整数拆回 4 个字节
        for j in range(4):
            result += bytes([(value >> (j * 8)) & 0xFF])
    try:
        return result.decode('utf-8', errors='ignore')
    except Exception:
        return result.decode('latin-1', errors='ignore')

print("解密结果:")
for i, (v6, v5) in enumerate(plaintext_blocks):
    print(f"块{i + 1}: {hex(v6)}, {hex(v5)}")
    print(f"  ASCII: {to_ascii(v6, v5)}")

# 合并所有结果
print("\n合并后的flag:")
all_bytes = b""
for v6, v5 in plaintext_blocks:
    for value in [v6, v5]:
        for j in range(4):
            all_bytes += bytes([(value >> (j * 8)) & 0xFF])

print(f"完整字节: {all_bytes}")
print(f"十六进制: {all_bytes.hex()}")
print(f"最终flag: {all_bytes.decode('latin-1', errors='ignore')}")
```

因为解出来的每个 `v6`、`v5` 都是 32 位整数，最后用 `(value >> (j * 8)) & 0xFF` 让 `j` 从 `0` 跑到 `3`，把低字节到高字节逐个拆出来拼成 `bytes`，再 decode 一下就能直接看见明文 flag 了

---

## 其实我还写了一个好玩的小东西(bushi

学会一点 Python 之后我就迫不及待地去搞抽象了，这就是那天晚上让我写完就忍不住唐笑起来了的抽象小代码——为什么想笑？快去运行一下吧~

```python
shenmi = []
liebiao = ['da', 'fu', 'na', 'fu', 'da', 'fu', 'na', 'ha']
for liebiaos in liebiao:
    shenmi.insert(0, liebiaos)

import base64

hahaha = "5L2g55+l6YGTaGFuYWZ1ZGHnmoTmiJDliIbmmK/ku4DkuYjlkJc/"

print(base64.b64decode(hahaha.encode()).decode())

for chengfen in shenmi:
    print(chengfen)
    if chengfen == 'fu':
        print("发现fufu!!")
    print('-----------')
print("o(*≧▽≦)ツ┏━┓")
```

写这段恶搞 `hanafuda` 的小脚本时还真不是纯摸鱼：
- 上面把 `liebiao` 倒着放，再用 `shenmi.insert(0, liebiaos)` 每次插在最前面，跑完一圈刚好把整串列表翻正过来；
- 为了伪装一下那句灵魂发问不被一眼看穿，还临时稍微学了点 `base64` 和 `.encode()` / `.decode()` 的编码转换（字符串先编码成字节再解码，解完再转回中文），结果马上在上面写 TEA 解密的时候又碰上了，也算是顺路多懂了点东西👍

这周大概就先记到这，下一周估计还得被期中考试按着打，尽量挤时间接着学吧
