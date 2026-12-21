---
title: "2026 实验室招新二面逆向三题 WP：UPX + Z3、魔改 TEA 与动调 SMC"
shortTitle: "2026 招新二面逆向三题 WP"
date: "2026-10-18 22:00:00"
description: "ZYPC-SEC 2026 招新二面三道逆向题（01_upx_z3、02_tea、03_debug）的完整拆解、设计考点说明与可复现 EXP：覆盖 UPX 脱壳与 Z3 位向量精确建模、sum 递增错位型 TEA 逆推、IsDebuggerPresent 绕过与 SMC 运行期参数提取"
tags: ["Writeup", "Reverse", "UPX", "Z3", "TEA", "SMC", "反调试", "招新"]
category: "CTF / Writeup"
order: 4
draft: false
---

实验室 2026 招新二面的三道逆向题（`01_upx_z3.exe`、`02_tea.exe`、`03_debug.exe`）告一段落，趁着刚收尾把三道题的完整 WP、易踩的坑和可直接跑通的 EXP 一并整理归档

三道题梯度拉得很清楚：第一题考脱壳和 Z3 位向量精确建模，第二题考识别魔改分组密码时不瞎套模板的定力，第三题考绕过反调试、跳过静态硬刚直接用动调顺着信息流截答案——其实都是逆向入门阶段最绕不开的三块基本功

---

## 一、`01_upx_z3`：UPX 脱壳与 Z3 位向量建模

### 1.1 先试跑再脱壳

程序是 Windows x64 控制台程序，先随手试两下摸摸脾气：

```text
key: 123
wrong length
```

换成 20 个 `A` 后提示变成 `nope`，说明输入长度卡死在 20 字节，剩下就是纯内容校验

题名已经把提示写脸上了，直接用 UPX 验壳并脱壳：

```bash
upx -l 01_upx_z3.exe
upx -d -o 01_plain.exe 01_upx_z3.exe
```

脱壳后拖进 IDA，这一版保留了 `main` 符号，不用去 CRT 启动函数里考古

### 1.2 看懂核心校验

反编译后的核心校验很干净：

```c
for (i = 0; i < 5; i++) {
    w[i] = load32(key + 4 * i);
    t[i] = mix32(w[i], SALT[i]);
    if (t[i] != TARGET[i])
        reject();
}
```

20 字节输入被拆成 5 个小端序 32 位无符号整数，每一组送进很短的 `mix32`：

```c
x ^= salt;
x += 0x6D2B79F5u;
x = (x << 5) | (x >> 27);
x ^= x >> 11;
```

起初还想把每一步手动倒推回去，回头一看题名里的 `z3`，再继续手搓多少有点不识抬举——这题考的就是**把 C 位运算语义一比一翻译成 Z3 约束**，不是算法竞赛

### 1.3 从 C 语义到 Z3 建模的三个关键点

虽然逻辑不长，但 EXP 写不对往往全栽在三个细节里：

1. **必须用 32 位 `BitVec`，不能用 Python `int` 或 Z3 `Int`**：C 里 `uint32_t` 的加法溢出会自动截断保留低 32 位（模 `2^32`），`BitVec(32)` 天然自带固定位宽回绕语义
2. **区分逻辑右移与算术右移**：C 里变量是无符号 `uint32_t`，所以 `x >> 11` 高位补零，在 Z3 里一定要用 **`LShR(x, 11)`** 明确表达逻辑右移（不要直接写 `>>` 触发算术右移）；`(x << 5) | (x >> 27)` 直接对应 `RotateLeft(x, 5)`
3. **小端序字节还原**：`load32` 把 `key[4*i]` 放在低 8 位、`key[4*i+3]` 放在高 8 位，拿到模型整数 `w_i` 后必须用 `to_bytes(4, "little")` 还原（例如 `0x44332211` 对应字节序列 `11 22 33 44`）

### 1.4 完整 EXP 与唯一性验证

```python
#!/usr/bin/env python3
from z3 import BitVec, BitVecVal, Solver, LShR, RotateLeft
from z3 import sat, unsat, Or

SALT = [
    0x13579BDF, 0x2468ACE0, 0x0F1E2D3C,
    0x89ABCDEF, 0x55AA33CC,
]
TARGET = [
    0xA67343A6, 0x90FC0FD2, 0xAD86B2FC,
    0x7DE9C6A7, 0xC3A3C6A4,
]

def mix32(x, salt):
    x = x ^ BitVecVal(salt, 32)
    x = x + BitVecVal(0x6D2B79F5, 32)
    x = RotateLeft(x, 5)
    return x ^ LShR(x, 11)

# 每个 32 位 BitVec 对应输入的连续 4 字节
w = [BitVec("w%d" % i, 32) for i in range(5)]
solver = Solver()
for i in range(5):
    solver.add(mix32(w[i], SALT[i]) == BitVecVal(TARGET[i], 32))

if solver.check() != sat:
    raise SystemExit("no solution")

model = solver.model()
key = b"".join(model[x].as_long().to_bytes(4, "little") for x in w)
print("key =", key.decode("latin-1"))
print("hex =", key.hex())

# 加入阻塞子句检验唯一解
solver.add(Or(*[x != model[x] for x in w]))
print("UNIQUE (unsat)" if solver.check() == unsat else "multiple solutions")
```

解出唯一答案并喂给原始加壳程序闭环验证：

```text
key: ZYPC{Z3333_w1th_UPX}
accepted
```

---

## 二、`02_tea`：别瞎套模板，盯紧 `sum += DELTA` 的位置

### 2.1 确定分组结构与特征常量

照例先测长度：短输入回 `wrong length`，输入 48 个 `A` 变成 `nope`

IDA 里的外层循环非常直白：把 48 字节切成 6 个独立的 8 字节分组（无 IV、无链式依赖，纯 ECB），每组按小端读出两个 32 位整数送进 `enc_block(&v0, &v1)`，最后和内置 48 字节密文逐字节比对

点进 `enc_block`，满眼都是 `v << 4`、`v >> 5`、三段异或和累加变量 `s`，味道非常 TEA：

```c
for (r = 0; r < 24; r++) {
    v0 += ((v1 << 4) + KEY[0]) ^ (v1 + s) ^ ((v1 >> 5) + KEY[1]);
    s += DELTA;
    v1 += ((v0 << 4) + KEY[2]) ^ (v0 + s) ^ ((v0 >> 5) + KEY[3]);
}
```

提出来的魔改常量如下：

```text
DELTA  = 0x7F4A7C15
ROUNDS = 24
KEY    = [0x6C1F83A5, 0xDA47B290, 0x1E5C9F34, 0xB83A60D7]
```

> 小坑提醒：反汇编里编译器经常会把 `+ 0xDA47B290` 编译成等价的 `sub 0x25B84D70`（32 位模运算下 `0x100000000 - 0xDA47B290 = 0x25B84D70`），抄常量时千万别眼花抄成另一把密钥

### 2.2 为什么套标准 TEA 模板会解出一坨乱码？

如果认出 TEA 就急着直接抄标准模板（先同时减 `v1`、`v0`，再在轮尾减 `s`），跑出来一定是一堆乱码

回头把正向一轮写成严格的状态转移，问题立刻现形：

```text
old_v0, old_v1, old_sum
  1) new_v0  = old_v0 + F(old_v1, KEY[0], KEY[1], old_sum)
  2) new_sum = old_sum + DELTA
  3) new_v1  = old_v1 + F(new_v0, KEY[2], KEY[3], new_sum)
```

**`s += DELTA` 夹在了更新 `v0` 和更新 `v1` 正中间！**

所以倒着拆每一轮时，顺序绝对不能换——必须严格按正向的**完全逆序**一步步撤销：

1. 初始 `summation = (DELTA * 24) & 0xffffffff`（因为 24 轮正向结束后总共加了 24 次 `DELTA`）
2. 先用当前 `new_sum` 撤销第 3 步：`v1 -= F(v0, KEY[2], KEY[3], summation)`，恢复出 `old_v1`
3. 再撤销第 2 步：`summation -= DELTA`，恢复出 `old_sum`
4. 最后用已经恢复好的 `old_v1` 和 `old_sum` 撤销第 1 步：`v0 -= F(v1, KEY[0], KEY[1], summation)`

认出 TEA 只是开始，**`s += DELTA` 到底放在哪一行，才决定你写出来的到底是哪一个算法**

### 2.3 完整 EXP

```python
#!/usr/bin/env python3
import struct

MASK = 0xffffffff
DELTA = 0x7F4A7C15
ROUNDS = 24
BLOCKS = 6
KEY = [0x6C1F83A5, 0xDA47B290, 0x1E5C9F34, 0xB83A60D7]

TARGET = bytes.fromhex(
    "8b8155392f536122540cbd96a76131e4c007eb249570951d"
    "aa0fb0cc57f8aed0f4be13cc5f8c0cc4a31bbad7a29d6aab"
)

def F(v, ka, kb, summation):
    a = (((v << 4) & MASK) + ka) & MASK
    b = (v + summation) & MASK
    c = ((v >> 5) + kb) & MASK
    return a ^ b ^ c

def decrypt_block(v0, v1):
    # 加密结束时 sum 共递增了 ROUNDS 次
    summation = (DELTA * ROUNDS) & MASK
    for _ in range(ROUNDS):
        # 1. 撤销最后一步 v1 更新
        v1 = (v1 - F(v0, KEY[2], KEY[3], summation)) & MASK
        # 2. 撤销中间的 sum += DELTA
        summation = (summation - DELTA) & MASK
        # 3. 用恢复后的 v1 与 sum 撤销 v0 更新
        v0 = (v0 - F(v1, KEY[0], KEY[1], summation)) & MASK
    return v0, v1

buf = bytearray(TARGET)
for block in range(BLOCKS):
    offset = 8 * block
    v0, v1 = struct.unpack_from("<II", buf, offset)
    v0, v1 = decrypt_block(v0, v1)
    struct.pack_into("<II", buf, offset, v0, v1)

print(bytes(buf).decode("ascii"))
```

输出并回原程序实测通过：

```text
flag: ZYPC{Red_TEA_is_More_delicious_than_binghongcha}
accepted
```

---

## 三、`03_debug`：反调试绕过、SMC 与顺着信息流截胡

### 3.1 干掉唯一的反调试

直接把 `03_debug.exe` 挂进调试器运行，立刻报错退出：

```text
[-] debugger detected
```

在 IDA 的 Imports 或字符串交叉引用里定位 `IsDebuggerPresent`，逻辑干脆利落：

```asm
call    IsDebuggerPresent
test    eax, eax
jne     debugger_detected
```

这里没有藏 PEB 检测也没有第二道暗桩，直接把 `jne` NOP 掉（或者动态改零 `EAX`/翻转标志位）就能放行，输入 33 个 `A` 看到程序输出 `nope`，说明已经顺畅进入正常校验流程

### 3.2 看清动态 SMC 架构，别做“逆向式自我惩罚”

如果按老习惯直接去 `.rdata` 找明文目标串，肯定一无所获，回到 `main` 梳理调用流程就会明白怎么回事：

1. `build_expected()` 先对编码数据做滚动 XOR，再跑一段小型 VM 字节码，在栈上动态拼出完整的 `expected` 字符串
2. 紧接着程序走了一套标准的运行时自解密代码（SMC）：

```text
VirtualAlloc(PAGE_READWRITE)
  -> 拷贝 29 字节加密机器码
  -> 逐字节 XOR 0xA5 解出真实机器码
VirtualProtect(PAGE_EXECUTE_READ)
  -> 间接 call rbx
```

那 29 字节解出来的机器码其实就是个极其朴素的逐字节比较循环：

```asm
movzx r8d, byte ptr [rcx+rax]
cmp   r8b, byte ptr [rdx+rax]
jne   fail
```

换句话说，它的逻辑签名就是 `int check(const char *input, const char *expected)`

这里就是整道题最想传递的动调思维：**我完全可以硬着头皮去静态复刻那套滚动 XOR + 小 VM，甚至把 29 字节 shellcode 单步走完，但那纯属逆向式自我惩罚**——既然在 `call rbx` 的那一瞬间，答案已经由程序自己替我们算好摆在参数寄存器里了，信息流早就把路铺好了！

### 3.3 在 `call rbx` 处断下：直读 `RDX` 或注入验证

根据 Windows x64 调用约定，前两个指针参数固定放在 `RCX` 和 `RDX`：

```text
RCX = 用户输入的 buffer
RDX = build_expected() 运行期算出来的正确 expected
```

直接在 `call rbx` 下断点运行到此处，转到 `RDX` 指向的内存地址，33 字节明文答案直接躺在那儿：

```text
ZYPC{Running_to_slove_everything}
```

如果想顺手玩一下运行时状态修改，也可以在断点处直接把寄存器改写成 `RCX := RDX` 再继续放行——比较函数自己比自己，程序当场打印 `accepted`，完美印证两个参数的含义

最后千万别忘了去掉所有调试器补丁，拿原始程序实测输入：

```text
flag: ZYPC{Running_to_slove_everything}
accepted
```

输入错误字符返回 `nope`，长度不对返回 `wrong length`，三题全部闭环验收完毕

---

把这三道招新题整理完，突然觉得时间过得真快——去年秋天刚进实验室的时候，连 `upx -d`、IDA 按 `F5` 和 Z3 的 `BitVec` 都要一边翻笔记一边磕磕绊绊地摸索，没想到转眼间已经轮到自己给新一届学弟学妹出二面题、写官方 WP 了，希望做完这三道题的同学，也能体会到“看着信息流自己把路铺开”的那种畅快感吧
