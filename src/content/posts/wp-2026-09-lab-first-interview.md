---
title: "ZYPC-SEC 2026 招新「一面」完整官解与知识点讲解"
shortTitle: "ZYPC-SEC 2026 一面官解"
date: "2026-09-21 22:00:00"
description: "ZYPC-SEC 2026 秋季招新一面完整官解与知识点讲解：覆盖 0x01~0x09 九道 C/Linux 语义陷阱与 27 条隐藏追问、0x0A Check A~C 完整 C11 代码与 Base64URL 位运算、0x0B 五方向自选题（Pwn/Web/Crypto/Re/Misc）全解，以及 0x0C 十道计网与 OS 基础辨析"
tags: ["Writeup", "Reverse", "汇编", "Web", "Crypto", "Misc", "出题"]
category: "CTF / Official"
order: 3
draft: false
---

秋天轮到我们这一届给实验室（智邮普创 SEC 组）出 2026 招新「一面」卷子和面试官追问题库，整份 13 页题面加 18 页详版题库磨完之后，最深的一个体会是：**给大一新生出“看得懂又能筛出真功底”的基础题，其实比直接塞一道花里胡哨的高难 CTF 题更考验出题人自己对底层规则的把握**

写完正式卷之后，我当时还在文件夹里顺手把 `1.c`、`3.c`、`4.c` 改来改去验证隐藏追问的输出（结果留档里 `.exe` 还是正式题的输出、`.c` 源码却停在了某道追问变体上，差点自己把自己看乐了）

这篇直接按**新生复盘手册**的标准，把整套一面卷从头到尾每一道题——包括原代码、实测输出、隐藏追问、完整可编译 C 程序、五方向自选题和十道主观底层概念——全拆透记全，不管你是刚考完想对答案的新生，还是回头补 C 语言与计网/OS 地基的同学，顺着读一遍就能把这堆高频暗坑一次踩平

---

## 零、卷面结构与“防背答案”出题口径

整套卷子必做基础分 **`120` 分（含 `Check C` 选做加分 `+10` 共 `130` 分）**，显式限定 **C11 标准、ASCII 编码、8 位 `unsigned char`**（只有大小端主观题明确使用 32 位对象，其余固定答案不依赖特定平台 `int` 位宽）：

| 模块 | 题量与规则 | 分值 | 真正想考察的底层能力 |
| --- | --- | --- | --- |
| **简答题 `0x01~0x09`** | 9 题全做（C 语言 + Linux 命令） | 45 分 | 绝不是背输出，而是讲清内存布局、类型提升、作用域与控制流 |
| **编程题 `0x0A`** | Check A / B 必做，Check C 选做 | 30 分（+10 加分） | 负数边界、结构体指针整体交换、位运算手搓编码 |
| **自选题 `0x0B`** | Pwn / Web / Crypto / Re / Misc 五选一 | 20 分 | 安全直觉、代码审计、基础密码数学、汇编手算与编码取证 |
| **主观题 `0x0C`** | 10 题任选 5 题 | 25 分 | 计网协议栈、操作系统权限模型与数据存储基础 |

为了防止同学考前把 9 段 C 代码直接丢编译器跑一遍背结果，我们在面试官题库里给 `0x01 ~ 0x09` 每一题都配了**“3 道固定核验（各 1 分）+ 3 选 1 现场改题追问（2 分）”**——只改一个符号、一个初值或者一行位置，答案是自己推出来的还是背下来的，一问就露馅

---

## 一、简答题 `0x01 ~ 0x09`：九个专挑基本功裂缝的经典陷阱

### `0x01` 类型转换、整数除法与字符编码

```c
#include <stdio.h>
int main(void)
{
    int a = 7, b = 2;
    double x = a / b;
    double y = (double)a / b;
    char c = '4';
    printf("%.1f %.1f %d\n", x, y, c - '0');
    return 0;
}
```

**实测输出**：

```text
3.0 3.5 4
```

**底层原理解析**：
- **运算先于赋值**：计算 `double x = a / b;` 时，C 语言先看等号右侧表达式本身的类型——`a` 和 `b` 都是 `int`，执行**整数除法**得 `3`，等运算彻底结束了才把整数 `3` 隐式转换成 `double` 的 `3.0` 存进 `x`，接收变量的类型**绝不会回溯改变**已经发生的除法
- **强转触发通常算术转换**：`(double)a / b` 中，强制类型转换 `(double)` 的优先级高于 `/`，先把 `a` 转成 `7.0`，再触发 C11 的通常算术转换（Usual Arithmetic Conversions）把 `b` 提升成 `2.0`，得到浮点结果 `3.5`
- **ASCII 连续编码**：ASCII 表里 `'0'`～`'9'` 连续排布在 `0x30`～`0x39`（48～57），所以 `'4' - '0' == 52 - 48 == 4`，但实际写代码转换前必须先校验 `c >= '0' && c <= '9'`，否则遇到 `'A'` 之类字符就会算出莫名其妙的差值

**三道现场追问变体**：
1. 改成 `double y = (double)(a / b);` → 输出 `3.0 3.0 4`，括号里的 `a / b` 已经先完成整除得 `3`，事后强转救不回丢掉的小数部分
2. 把 `a` 改成 `-7` → 输出 `-3.0 -3.5 4`：**C11 明确规定整数除法向零截断**（`-7 / 2 == -3`），不是 Python 那种向负无穷向下取整（`-7 // 2 == -4`）
3. 不改 `a, b` 类型，写成 `double x = a / b * 1.0;` 行不行？→ **不行**！`/` 和 `*` 同优先级且左结合，会先算 `a / b == 3` 再乘 `1.0` 还是 `3.0`，正确写法应为 `1.0 * a / b` 或 `a / (double)b`

---

### `0x02` Linux 命令链、正则锚点与八进制权限

```bash
mkdir -p practice
printf 'red\nblue\nred\n' > practice/data.txt
grep -n '^red$' practice/data.txt > practice/result.txt
chmod 640 practice/result.txt
cat practice/result.txt
```

**实测输出**：

```text
1:red
3:red
```

**底层原理解析**：
- `mkdir -p`：父目录不存在时一并创建，**目录已存在时静默成功且不清空里面原有文件**
- `grep -n '^red$'`：`-n` 打印匹配行在**原始输入文件里的 1-based 行号**（所以是 `1` 和 `3`，不是输出后的第 1、2 行）；`^` 锚定行首、`$` 锚定行尾，整行严格等于 `red` 才会命中；如果不带锚点写 `red`，像 `redder`、`credit` 这种含子串的行也会混进来
- `chmod 640`：Linux 经典三组权限位对应 **所有者（User）/ 所属组（Group）/ 其他用户（Other）**，每组用 3 个比特表示 `r=4, w=2, x=1`：
  - `6 = 4 + 2` → `rw-`（所有者可读写）
  - `4` → `r--`（所属组只读）
  - `0` → `---`（其他用户无任何权限），合起来即 `rw-r-----`

**三道现场追问变体**：
1. 已执行过一次，第二次只把 `result.txt` 前面的 `>` 改成 `>>` 整组重跑 → 输出 4 行 `1:red / 3:red / 1:red / 3:red`（`data.txt` 依然是 `>` 覆盖重写，但 `result.txt` 改成了追加）
2. 数据末尾新增一行 `RED`，怎么同时忽略大小写匹配 → `grep -ni '^red$' practice/data.txt`，输出新增 `4:RED`
3. 换成模式 `'^green$'` 且保留 `>` → `result.txt` 会变成**空文件**！因为 Bash 是**先执行输出重定向截断目标文件，再启动 `grep` 进程**；且普通 `grep` 无匹配时退出码为 `1`（真正语法/文件报错才是 `2`）

---

### `0x03` 无符号回绕、整型提升与运算符优先级

```c
#include <stdio.h>
int main(void)
{
    unsigned char a = 250;
    unsigned int b = 13U;
    a += 10;
    printf("%u %u %u\n", (unsigned int)a, b & 3U, b >> 1);
    return 0;
}
```

**实测输出**：

```text
4 1 6
```

**底层原理解析**：
- **别误以为加法是在 8 位里直接算的**：执行 `a += 10`（等价于 `a = (unsigned char)(a + 10)`）时，比 `int` 窄的整数类型会先触发 **整型提升（Integer Promotion）**，把 `a` 提升为 `int` 算出 `250 + 10 = 260`，然后再截断写回 8 位 `unsigned char`，按无符号模运算规则 `260 mod 256 = 4`
- **位运算拆解**：`13U`（后缀 `U` 声明这是一个 `unsigned int` 字面量，不是变量）二进制低 4 位为 `1101`：
  - `13U & 3U` = `1101 & 0011` = `0001` = `1`（等价于无符号模 4）
  - `13U >> 1` = `0110` = `6`（无符号逻辑右移 1 位，高位补 0，等价于无符号除以 2）

**三道现场追问变体**：
1. `b & 1U == 0U` 能判断偶数吗？→ **大坑！不能！** C 语言里 `==` 的优先级高于 `&`，它会被编译器解析成 `b & (1U == 0U)` 即 `b & 0` 恒为 `0`（比如 `b = 2` 时 `b & 1U == 0U` 得 `0`，而正确的 `(b & 1U) == 0U` 才得 `1`）
2. 把 `a` 改成 `255`、增量改成 `1` → `a` 变成 `0`；核心边界在于 **无符号整数溢出在 C 标准里有明确定义的模 $2^N$ 回绕行为，而有符号整数算术溢出属于未定义行为（Undefined Behavior）**，编译器优化时完全有权假设它不会发生
3. 保留 `b` 的其他位，把最低位置 1 / 清 0 / 取反 → 分别写 `b |= 1U;`、`b &= ~1U;`、`b ^= 1U;`（对 `13` 独立执行分别得到 `13`、`12`、`12`）

---

### `0x04` 前后自增与逻辑短路求值

```c
#include <stdio.h>
int main(void)
{
    int a = 0, b = 2, c = 0;
    int x = a && ++b;
    int y = b++ || ++c;
    printf("%d %d %d %d\n", b, c, x, y);
    return 0;
}
```

**实测输出**：

```text
3 0 0 1
```

**底层原理解析**：
- `&&` 与 `||` 是 C 语言里自带**顺序点（Sequence Point）**和**短路求值**的运算符：严格先求值左侧，如果左侧已经足以决定逻辑真假，右侧表达式**根本不会执行**（其中的副作用自增也就不会发生）
  - `x = a && ++b;`：`a` 为 `0`（假），直接短路跳过 `++b`，`b` 保持 `2`，`x = 0`
  - `y = b++ || ++c;`：后缀自增 `b++` 拿**旧值 `2`**（非零即真）参与判断，同时把 `b` 变成 `3`；因为左侧已为真，直接短路跳过 `++c`，`c` 保持 `0`
- **逻辑运算符的结果永远只能是 `0` 或 `1`**，所以 `y` 是 `1` 而不是 `2`（别和 Python / JS 的 `2 || ...` 返回原操作数搞混！）

**三道现场追问变体**：
1. 只把 `b` 初值改为 `0` → `1 1 0 1`（第一行仍短路；第二行 `b++` 交出旧值 `0` 且 `b` 变 `1`，因左侧为假，继续执行 `++c` 使 `c` 变 `1`）
2. 把 `&&`、`||` 分别换成按位 `&`、`|` → 实测输出 **`4 1 0 3`**！按位运算符**不短路**，先算 `0 & 3 == 0`（`b` 变 `3`），再算 `3 | 1 == 3`（`b` 变 `4`、`c` 变 `1`）；但一定要牢记：`&` 和 `|` 并不保证左右操作数的求值先后顺序（这里没有对同一变量重复修改所以合法）
3. 只把 `a` 初值改为 `1` → `4 0 1 1`（`++b` 执行使 `b=3`，`x=1`；下一行 `b++` 拿 `3` 短路 `++c` 且 `b=4`）

---

### `0x05` `switch` 贯穿与 `continue` 的作用层级

```c
#include <stdio.h>
int main(void)
{
    int sum = 0;
    for (int i = 1; i <= 4; ++i) {
        switch (i) {
        case 2:
            continue;
        case 3:
            sum += 3;
        default:
            sum += i;
        }
    }
    printf("%d\n", sum);
    return 0;
}
```

**实测输出**：`11`

逐轮轨迹如下：

| 轮次 `i` | 命中的分支与实际动作 | 本轮结束后 `sum` |
| --- | --- | --- |
| `i = 1` | 无匹配 `case`，进入 `default`，执行 `sum += 1` | `1` |
| `i = 2` | 命中 `case 2`，执行 `continue` **直接跳过本轮 `for` 循环体剩余部分**，随后正常执行 `++i` | `1` |
| `i = 3` | 命中 `case 3` 执行 `sum += 3`（得 4）；因为**没写 `break`**，直接**贯穿（Fall-through）**进入 `default` 再执行 `sum += 3`（得 7） | `7` |
| `i = 4` | 进入 `default`，执行 `sum += 4` | `11` |

**底层视角补充**：在汇编里，`switch` 并不是一套互相隔离的 `if-else` 块，而是一张跳转表（Jump Table）或一串比较跳转，跳到某个标签之后 CPU 就会顺着指令地址一路往下跑，除非遇到 `break` 对应的 `jmp end_switch`，否则自然跌进下一个标签（不会重新比较标签值）

**三道现场追问变体**：
1. 在 `sum += 3;` 后加 `break;` → 输出 `8`（`i=3` 只加一次 `3`）
2. 在 `switch` 结束后、`for` 循环体末尾加一句 `sum += 10;` → 实测输出 **`41`**（`i=2` 的 `continue` 跳过了末尾的 `sum += 10`，其余三轮共加 `30`）
3. 只把 `case 2` 的 `continue` 改成 `break`，输出变不变？二者等价吗？→ 当前仍输出 `11`，**但这只是巧合**（因为 `switch` 后面没有其他语句）；一旦 `switch` 后还有代码，`break` 只跳出 `switch` 并继续执行后面语句，而 `continue` 直接结束本轮循环，二者本质绝不等价

---

### `0x06` 数组容量 `sizeof` 与字符串长度 `strlen`

```c
#include <stdio.h>
#include <string.h>
int main(void)
{
    char s[8] = "abcd";
    s[2] = '\0';
    printf("%zu %zu %s\n", sizeof(s), strlen(s), s + 3);
    s[2] = 'X';
    puts(s);
    return 0;
}
```

**实测输出**：

```text
8 2 d
abXd
```

**把内存画出来一秒就通透**：

```text
初始化 char s[8] = "abcd"（不足部分 C 规范保证自动补 0）:
索引:   [0]   [1]   [2]   [3]   [4]   [5]   [6]   [7]
字节:  'a'   'b'   'c'   'd'  '\0'  '\0'  '\0'  '\0'

执行 s[2] = '\0' 后（只改写 1 个字节，绝对不会清空后面）:
字节:  'a'   'b'  '\0'   'd'  '\0'  '\0'  '\0'  '\0'
        ^                 ^
        s (strlen=2)      s+3 (从 'd' 读到 [4] 的 '\0' -> "d")

执行 s[2] = 'X' 后:
字节:  'a'   'b'   'X'   'd'  '\0'  '\0'  '\0'  '\0'
```

- `sizeof(s)` 是**编译期运算符**，求的是数组类型 `char[8]` 占用的总字节数 `8`
- `strlen(s)` 是**运行期库函数**，从首地址往后逐字节扫描直到遇见第一个 `0x00`（`'\0'`）为止，不算 `'\0'` 本身，所以得 `2`

**三道现场追问变体**：
1. 把 `s[2] = '\0'` 改成 `s[2] = '0'` → 输出 `8 4 d` 和 `abXd`（字符 `'0'` 的 ASCII 码是 `0x30 = 48`，不是零字节 `0x00`，不会截断字符串）
2. 声明改成 `char s[] = "abcd";` → 输出 `5 2 d` 和 `abXd`（编译器自动推导长度为 4 个字符 + 1 个末尾 `'\0'` = `5`）
3. 在 `void show(char s[])` 函数里用 `sizeof(s)` 能得到原数组容量吗？→ **不能！** 数组作为函数形参会自动退化（Decay）为指针 `char *s`，`sizeof(s)` 只会返回指针大小（64 位下为 8 字节）；`strlen(s)` 也只给当前有效字符串长度而不是缓冲区容量，所以安全编程必须把容量 `size_t cap` 作为独立参数传入

---

### `0x07` 递归调用栈与局部 `static` 变量的存储期

```c
#include <stdio.h>
int f(int n)
{
    static int calls = 0;
    ++calls;
    if (n == 0) {
        return calls;
    }
    return f(n - 1);
}
int main(void)
{
    printf("%d\n", f(2));
    printf("%d\n", f(1));
    return 0;
}
```

**实测输出**：

```text
3
5
```

**底层原理解析**：
- 普通局部变量活在**栈帧（Stack Frame）**里，每次进函数新建一份、出函数就销毁；而 `static int calls = 0;` 具有**静态存储期**，放在可执行文件的 `.bss` / `.data` 段里，程序启动时只初始化一次，直到进程结束才销毁
- 它的名字 `calls` 虽然只有**局部作用域**（函数外不能直接按名字访问），但**所有递归层级和多次调用共享同一块内存地址**
- 第一次调用：`f(2)`（`calls=1`）→ `f(1)`（`calls=2`）→ `f(0)`（`calls=3`，命中终止条件返回 `3`），外层原路返回 `3`
- 第二次调用：`f(1)`（`calls=4`）→ `f(0)`（`calls=5`，返回 `5`）

**三道现场追问变体**：
1. 去掉 `static` → 两行都输出 `1`（每层栈帧各有一份独立的 `calls`，最内层 `f(0)` 从 `0` 加到 `1` 后原样返回）
2. 把 `++calls;` 挪到 `if (n == 0)` 之后 → 输出 `2` 和 `3`（终止层 `f(0)` 不再计数）
3. 把最后一行改成 `return f(n - 1) + 1;` → 输出 `5` 和 `6`（`f(0)` 仍返回 `3` 和 `5`，但回溯路径分别经过 2 层和 1 层递归，各加了一次 `1`）

---

### `0x08` 指针按值传参与解引用共享对象

```c
#include <stdio.h>
void change(int *p, int x)
{
    *p += x;
    p++;
    *p = 0;
}
int main(void)
{
    int a[] = {2, 4, 6, 8};
    int *p = a + 1;
    change(p, *p);
    printf("%d %d %d %d\n", a[0], a[1], a[2], a[3]);
    printf("%d\n", *p);
    return 0;
}
```

**实测输出**：

```text
2 8 0 8
8
```

**底层原理解析**：
- C 语言**一切函数传参都是按值传递（Pass-by-Value）**，指针也不例外！调用 `change(p, *p)` 时：
  - 形参 `x` 收到数值 `4` 的副本
  - 形参 `p` 收到地址 `&a[1]` 的副本（是两个独立的指针变量，只是刚好存着同一个内存地址）
- 函数里 `*p += x` 通过地址改了 `a[1]`（`4 -> 8`）；接着 `p++` **只挪动了形参自己的指针副本**指向 `&a[2]`，然后 `*p = 0` 把 `a[2]` 清零
- 回到 `main`，主函数里的 `p` 从头到尾纹丝不动，依然指向 `a[1]`，所以 `*p` 打印 `8`

**三道现场追问变体**：
1. 把 `p++` 改成 `(*p)++` → 输出 `2 0 6 8` 和 `0`（指针没挪，`a[1]` 先加 4 变 8、自增变 9，紧接着被 `*p = 0` 清零）
2. 把 `*p = 0` 改成 `p = NULL` → 输出 `2 8 6 8` 和 `8`（把形参置空既不改数组，也不影响主函数指针）
3. 把主函数 `p` 改成 `a + 3` → 首次修改 `a[3]` 合法；`p++` 生成指向 `a + 4` 的**尾后指针（One-past-the-end Pointer）**在 C 标准里也是合法的；但紧接着对尾后指针解引用写入 `*p = 0` 属于**数组越界写（Undefined Behavior）**，绝不能给出“保证输出”

---

### `0x09` 结构体按值拷贝与结构体指针步进

```c
#include <stdio.h>
struct Pair {
    int first;
    int second;
};
void add(struct Pair *p, int n)
{
    p->first += n;
}
int main(void)
{
    struct Pair a[2] = {{1, 2}, {3, 4}};
    struct Pair b = a[0];
    struct Pair *p = a;
    add(p, b.second);
    p++;
    p->second = b.first;
    b.first = 9;
    printf("%d %d\n", a[0].first, a[0].second);
    printf("%d %d\n", a[1].first, a[1].second);
    printf("%d %d\n", b.first, b.second);
    return 0;
}
```

**实测输出**：

```text
3 2
3 1
9 2
```

**底层原理解析**：
- `struct Pair b = a[0];` 会把整个结构体的所有成员按值完整复制出一份独立副本 `b = {1, 2}`，不是 Python/Java 那种引用别名，后续改 `b.first = 9` 绝不会回写 `a[0]`
- `p++` 对类型 `struct Pair *` 做指针算术时，地址前进的步长是 **`sizeof(struct Pair)`**（整个结构体元素，直接从 `&a[0]` 跳到 `&a[1]`），而不是前进一个 `int` 成员；且 `p->second` 与 `(*p).second` 完全等价
- `p->second = b.first;` 发生时 `b.first` 还是 `1`，所以 `a[1].second` 拿到的是当时的 `1`

**三道现场追问变体**：
1. `add(p, b.second)` 改成 `add(&b, b.second)` → `1 2`、`3 3`、`9 2`（`add` 改的是 `b.first` 变为 `3`，随后赋给 `a[1].second`）
2. 删掉 `p++` → `3 1`、`3 4`、`9 2`（两次通过 `p` 的写入全落在 `a[0]` 上）
3. 把 `b.first = 9;` 挪到 `p->second = b.first;` 之前 → `3 2`、`3 9`、`9 2`（赋值只看执行那一刻的即时值）

---

## 二、编程题 `0x0A`：从边界意识到手搓 Base64URL

### Check A：最大值与出现次数（必做）

**核心考点**：题面把数据范围定在 `[-1000, 1000]`、输入样例全放负数 `[-3, -1, -5, -1, -1, -4]`，专抓那些习惯写 `int max = 0;` 的经典 Bug——正确做法永远是以首元素 `a[0]` 作为最大值初值，两次线性扫描时间复杂度 $O(n)$，无需排序也不篡改原数组：

```c
#include <stdio.h>

int find_max(const int a[], int n)
{
    int max = a[0];
    for (int i = 1; i < n; ++i) {
        if (a[i] > max) {
            max = a[i];
        }
    }
    return max;
}

int main(void)
{
    int n, a[100];
    if (scanf("%d", &n) != 1 || n < 1 || n > 100) {
        return 1;
    }
    for (int i = 0; i < n; ++i) {
        if (scanf("%d", &a[i]) != 1) {
            return 1;
        }
    }
    int max = find_max(a, n);
    int count = 0;
    for (int i = 0; i < n; ++i) {
        if (a[i] == max) {
            ++count;
        }
    }
    printf("%d %d\n", max, count);
    return 0;
}
```

**必测边界用例**：`[-3,-1,-5,-1,-1,-4] -> -1 3`、`[-7] -> -7 1`（单元素负数）、`[5,5,5] -> 5 3`、`[-9,-2,-8] -> -2 1`（揪出 `max = 0` 错误）

---

### Check B：结构体数组双关键字排序（必做）

**核心考点**：按 `score` 降序、同分按 `id` 升序，禁用 `qsort` 且必须通过 `swap_record(struct Record *a, struct Record *b)` 交换完整结构体（防止手滑只交换了 `score` 却忘了换 `id`，把成绩和学号拆散错位）：

```c
#include <stdio.h>

struct Record {
    int id;
    int score;
};

void swap_record(struct Record *a, struct Record *b)
{
    struct Record tmp = *a;
    *a = *b;
    *b = tmp;
}

void sort_records(struct Record a[], int n)
{
    for (int i = 0; i < n - 1; ++i) {
        for (int j = 0; j < n - 1 - i; ++j) {
            if (a[j].score < a[j + 1].score ||
                (a[j].score == a[j + 1].score && a[j].id > a[j + 1].id)) {
                swap_record(&a[j], &a[j + 1]);
            }
        }
    }
}

int main(void)
{
    int n;
    struct Record a[100];
    if (scanf("%d", &n) != 1 || n < 1 || n > 100) {
        return 1;
    }
    for (int i = 0; i < n; ++i) {
        if (scanf("%d %d", &a[i].id, &a[i].score) != 2) {
            return 1;
        }
    }
    sort_records(a, n);
    for (int i = 0; i < n; ++i) {
        printf("%d %d\n", a[i].id, a[i].score);
    }
    return 0;
}
```

---

### Check C：手搓 Base64URL 编码（选做加分）

**底层比特对齐原理**：Base64 的本质就是把 **3 个 8 位字节（24 bit）重新按每 6 bit 切成 4 组**，每组取值范围 `0 ~ 63`，查 64 字符表（本题是 RFC 4648 URL-safe 字符集 `[A-Za-z0-9-_]`，把标准表里的 `+/` 换成了 `-_`）映射成可打印 ASCII：

```text
3 个输入字节:  | a7 a6 a5 a4 a3 a2 a1 a0 | b7 b6 b5 b4 b3 b2 b1 b0 | c7 c6 c5 c4 c3 c2 c1 c0 |
4 组 6bit 索引: |<-- i0 -->|<--- i1 ---->|<---- i2 --->|<-- i3 -->|

i0 =  a >> 2
i1 = ((a & 0x03) << 4) | (b >> 4)
i2 = ((b & 0x0F) << 2) | (c >> 6)
i3 =  c & 0x3F
```

- 不足 3 字节时，缺失字节按 `0` 参与位拼接：余 1 字节输出 2 字符 + `==`，余 2 字节输出 3 字符 + `=`，`=` 不是索引表字符，只作长度对齐标记
- 以样例 `zypc` 为例：前 3 字节 `z(0x7A) y(0x79) p(0x70)` 切出索引 `30, 39, 37, 48` → `enlw`；尾字节 `c(0x63)` 补零后切出前两个索引 `24, 48` → `Yw==`，合起来正好是 `enlwYw==`
- **关键工程细节**：核心块编码函数用 `const unsigned char` 并显式传入长度 `n`，绝不依赖 `strlen`，既避免了有符号 `char` 右移时的符号位扩展污染，也能无损处理包含 `0x00` 字节的原始二进制流

完整流式 C11 实现（实测编译零警告）：

```c
#include <stdio.h>

static const char alphabet[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

void encode_block(const unsigned char s[], int n, const char table[], char out[5])
{
    unsigned int a = s[0];
    unsigned int b = n > 1 ? s[1] : 0U;
    unsigned int c = n > 2 ? s[2] : 0U;

    out[0] = table[a >> 2];
    out[1] = table[((a & 3U) << 4) | (b >> 4)];
    out[2] = n > 1 ? table[((b & 15U) << 2) | (c >> 6)] : '=';
    out[3] = n > 2 ? table[c & 63U] : '=';
    out[4] = '\0';
}

int main(void)
{
    unsigned char block[3];
    char out[5];
    int ch, n = 0;

    while ((ch = getchar()) != EOF && ch != '\n') {
        block[n++] = (unsigned char)ch;
        if (n == 3) {
            encode_block(block, n, alphabet, out);
            fputs(out, stdout);
            n = 0;
        }
    }
    if (ferror(stdin)) {
        return 1;
    }
    if (n != 0) {
        encode_block(block, n, alphabet, out);
        fputs(out, stdout);
    }
    putchar('\n');
    return 0;
}
```

**亲手实测 6 组验证**：空输入 → 空行、`f` → `Zg==`、`fo` → `Zm8=`、`foo` → `Zm9v`、`zypc` → `enlwYw==`、原始非文本字节 `0xFB 0xFF 0xFF` → `-___`（精准命中索引 `62` 和 `63` 的 `-` 与 `_`，同时验证高比特 `>= 0x80` 无符号处理无误）

---

## 三、五方向自选题 `0x0B` 全拆解（Pwn / Web / Crypto / Re / Misc）

这一块原版追问题库里没单独展开详版，趁这次复盘我把五个方向一道不落全亲手做完、把每道题背后的底层机制也一并补齐

### 3.1 Pwn｜程序审计：整数截断 + Off-by-one 双重漏洞

原题核心代码如下：

```c
int copy_text(const char *src, size_t n)
{
    char buf[16];
    unsigned char len = (unsigned char)n;
    if (len > sizeof(buf)) {
        return 0;
    }
    for (size_t i = 0; i < n; ++i) {
        buf[i] = src[i];
    }
    buf[n] = '\0';
    puts(buf);
    return 1;
}
```

`main()` 读入最多 257 字符到 `char input[258]` 后调用 `copy_text(input, n)`，这段看似“做了长度检查”的代码其实埋着**两重经典内存安全漏洞**（外加一处输入边界隐患）：

1. **漏洞一：整数宽度截断绕过检查（Integer Truncation → Stack Buffer Overflow）**
   - `size_t n`（64 位下 8 字节）被强转塞进 1 字节的 `unsigned char len`，相当于丢掉高字节、只保留 `n mod 256`
   - 只要用户输入 **256 个字符**（`n = 256`），`len` 立刻回绕截断成 `0`，`0 > 16` 为假轻松绕过校验！但后面的 `for` 循环却拿原始的 `n = 256` 往 16 字节栈缓冲区 `buf` 里狂写 256 字节，直接冲毁栈帧上的局部数据、Saved RBP 乃至函数返回地址，这就是最典型的**由整数截断诱发的栈溢出**
2. **漏洞二：Off-by-one 单字节越界写零**
   - 就算把 `len` 删掉直接写成 `if (n > sizeof(buf))`，当 `n == 16` 时检查依然放行，循环填满 `buf[0..15]` 之后，紧接着 `buf[16] = '\0'` 会**精准越界覆盖栈上相邻变量或 Saved RBP 的最低 1 字节**（在 Pwn 实战里这叫 Off-by-null，经常能直接触发栈迁移或堆块 Overlapping！）
   - 因为 C 字符串必须留出 1 字节给终止符 `'\0'`，16 字节缓冲区最多容纳 **15 个有效字符**，正确判断条件必须是 **`n >= sizeof(buf)`**
3. **补充输入边界**：题面要求“修改后只接受能够完整保存的输入”，而 `fgets(input, sizeof(input), stdin)` 遇到超过 257 字节的输入行时不会读到 `'\n'`，会被静默截断成前 257 字节——严格版应在读完后确认是否遇到了 `'\n'` 或 `EOF`，超过单行缓冲的输入直接拒绝

**实测通过的完整修复版**（实测输入 15 个 `'A'` 返回 `0` 打印原串，输入 16 个 / 256 个 `'A'` 均干净拒绝返回 `1`）：

```c
#include <stdio.h>
#include <string.h>

int copy_text(const char *src, size_t n)
{
    char buf[16];
    if (src == NULL || n >= sizeof(buf)) {
        return 0;
    }
    memcpy(buf, src, n);
    buf[n] = '\0';
    puts(buf);
    return 1;
}

int main(void)
{
    char input[258];
    if (fgets(input, sizeof(input), stdin) == NULL) {
        return 1;
    }
    size_t n = strcspn(input, "\n");
    if (input[n] != '\n' && !feof(stdin)) {
        int ch = getchar();
        if (ch != '\n' && ch != EOF) {
            return 1;
        }
    }
    input[n] = '\0';
    return copy_text(input, n) ? 0 : 1;
}
```

---

### 3.2 Web｜文件包含伪协议与 RCE 关键词绕过

#### 第 1 问：文件包含漏洞（LFI/RFI）常用伪协议有哪些？

PHP 的 `include` / `require` 遇到本地 `.php` 文件时会直接当脚本执行而看不到源码，所以实战里靠**流包装器（Stream Wrapper / 伪协议）**改变读取或执行方式，面试重点是把**用途**和**依赖的 `php.ini` 开关**一起说清楚：

| 伪协议 | 典型写法 | 常见用途 | 关键配置依赖 |
| --- | --- | --- | --- |
| **`php://filter`** | `php://filter/read=convert.base64-encode/resource=flag.php` | **读任意源码最常用**：先转成 Base64 绕过 PHP 引擎执行，拿回明文后再解码；进阶还可链式构造 Filter Chain 直接 RCE | 默认开启（无需 `allow_url_include`） |
| **`php://input`** | `?file=php://input`（POST Body 放 `<?php system('id'); ?>`） | 把 HTTP POST 原始请求体当 PHP 文件包含执行 | 需 `allow_url_include = On` |
| **`data://`** | `data://text/plain;base64,PD9waHAgc3lzdGVtKCdpZCcpOyA/Pg==` | 直接把内联文本/Base64 数据流当作包含文件执行 | 需 `allow_url_fopen = On` 且 `allow_url_include = On` |
| **`file://`** | `file:///etc/passwd` | 按绝对路径直接访问本地文件系统 | 默认开启（受 `open_basedir` 约束） |
| **`phar://` / `zip://`** | `phar://upload/a.jpg/shell.php` 或 `zip://a.jpg%23shell.php` | 配合文件上传包含压缩包内脚本；`phar://` 还会自动反序列化元数据触发 POP 链 | 本地文件即可，无需 `allow_url_include` |

#### 第 2 问：Linux RCE 过滤了 `flag` 怎么绕过？

核心原理只有一句话：**过滤的是“字面字符串 `flag`”，而 Shell 在把参数交给命令之前，会先做通配符展开、引号剥离、变量替换与转义还原**，所以有五类通用绕过思路：

1. **Shell 通配符（Globbing）**：`cat /f???`、`cat /fl*`、`cat /fla[a-z]`、`cat /fla{g,x}`
2. **空引号 / 反斜杠打断字面量**：Shell 解析时会自动去掉成对引号和普通字符前的反斜杠，如 `cat /fl''ag`、`cat /fl""ag`、`cat /fl\ag`
3. **变量拼接与未定义空变量**：`a=fl;b=ag;cat /$a$b`，或者直接插入未定义的空变量 `cat /fl${x}ag` / `cat /fl$@ag`
4. **编码解码送进 `sh` 执行**：把整条命令先做 Base64 或十六进制编码，例如 `echo Y2F0IC9mbGFn | base64 -d | sh`（利用管道避开字面关键词）
5. **借助其他读取工具或命令替换**：如果连 `cat` 一起被禁，还能换 `tac`、`nl`、`more`、`less`、`head`、`tail`、`od -c`、`sort`、`paste`、`uniq` 或利用反引号 / `$(...)` 组合绕过

---

### 3.3 Crypto｜RSA 原理与欧几里得 / 扩展欧几里得算法

#### 第 1 问：RSA 的加解密原理

RSA 属于**非对称公钥密码体制**，安全性建立在“大合数质因数分解极其困难”的数论假设之上，完整闭环分三步：

1. **密钥生成**：
   - 随机选两个大素数 $p, q$，计算模数 $n = p \cdot q$ 与欧拉函数 $\varphi(n) = (p - 1)(q - 1)$
   - 选公钥指数 $e$，满足 $1 < e < \varphi(n)$ 且 $\gcd(e, \varphi(n)) = 1$（工程常用 $e = 65537 = 2^{16}+1$）
   - 计算私钥指数 $d$，满足模逆关系 $e \cdot d \equiv 1 \pmod{\varphi(n)}$
   - 公开 **公钥 $(n, e)$**，严格保密 **私钥 $(n, d)$**（以及 $p, q, \varphi(n)$）
2. **加密**：对明文整数 $0 \le m < n$，计算密文 $c \equiv m^e \pmod n$
3. **解密**：计算 $c^d \equiv (m^e)^d = m^{ed} \equiv m^{1 + k\varphi(n)} \equiv m \pmod n$（当 $\gcd(m, n) = 1$ 时由欧拉定理 $m^{\varphi(n)} \equiv 1 \pmod n$ 直接得证；一般情况对 $p, q$ 分别用费马小定理加中国剩余定理即可保证对所有 $0 \le m < n$ 恒成立）

#### 第 2 问：欧几里得算法与扩展欧几里得算法

- **欧几里得算法（辗转相除法）**：利用核心恒等式 $\gcd(a, b) = \gcd(b,\; a \bmod b)$（因为任意能同时整除 $a$ 和 $b$ 的公因子，必然也整除 $a - qb = a \bmod b$），不断缩小规模直到第二个数归零，此时剩下的非零数即为最大公约数，时间复杂度 $O(\log \min(a, b))$
- **扩展欧几里得算法（ExGCD）**：在递归回溯的过程中顺带维护一对整数系数 $(x, y)$，使其满足**贝祖等式（Bézout's Identity）**：
  $$ax + by = \gcd(a, b)$$
  递推关系非常优美：若下层已求得 $b x' + (a \bmod b) y' = g$，把 $a \bmod b = a - \lfloor a/b \rfloor b$ 代回整理，立刻得到当前层的解：
  $$x = y',\qquad y = x' - \left\lfloor \frac{a}{b} \right\rfloor y'$$
- **为什么 RSA 离不开它**：在 RSA 生成私钥时我们已知 $e$ 和 $\varphi(n)$ 且 $\gcd(e, \varphi(n)) = 1$，直接跑一遍扩展欧几里得求出 $e x + \varphi(n) y = 1$，两边同模 $\varphi(n)$ 即得 $e x \equiv 1 \pmod{\varphi(n)}$，把 $x \bmod \varphi(n)$ 调正就是私钥 $d$！

附 10 行 Python 直观感受一下：

```python
def exgcd(a, b):
    if b == 0:
        return a, 1, 0
    g, x1, y1 = exgcd(b, a % b)
    return g, y1, x1 - (a // b) * y1

# 示例：p=61, q=53 -> phi=3120, e=17
g, x, _ = exgcd(17, 3120)
d = x % 3120  # d = 2753，验证 (17 * 2753) % 3120 == 1
```

---

### 3.4 Reverse｜x86-64 四字节循环手推与寄存器位宽暗坑

原题给出一段 Intel 语法 x86-64 汇编，设 `input` 中依次存着 ASCII 字符 `Z Y P C`：

```asm
    lea     rsi, [rip+input]
    lea     rdi, [rip+output]
    xor     ecx, ecx

loop_start:
    movzx   eax, byte ptr [rsi+rcx]
    xor     eax, ecx
    rol     al, 3
    mov     byte ptr [rdi+rcx], al
    inc     ecx
    cmp     ecx, 4
    jl      loop_start
```

1. **寄存器分工与寻址方式**：
   - `[rip+input]` 是 x86-64 标志性的 **RIP 相对寻址**，`lea` 取的是有效地址本身（不是解引用读值），因此 **`rsi`** 指向源缓冲区 `input`，**`rdi`** 指向目的缓冲区 `output`
   - `xor ecx, ecx` 在 x86-64 下会**自动把 `rcx` 高 32 位一并清零**，用作循环下标 `i = 0, 1, 2, 3`；`movzx eax, byte ptr [rsi+rcx]` 零扩展取 1 字节到 `eax`（高位全清零，防止残留脏数据）

2. **逐比特手算 `output`（已用 `gcc` 内联 x86-64 汇编真机实测核验）**：

| 下标 `i` | 原字符 & Hex | `input[i] ^ i`（二进制） | 8 位循环左移 `rol al, 3` | 结果 Hex |
| --- | --- | --- | --- | --- |
| `0` | `'Z'` (`0x5A`) | `0x5A` (`0101_1010`) | `1101_0010` | **`0xD2`** |
| `1` | `'Y'` (`0x59`) | `0x58` (`0101_1000`) | `1100_0010` | **`0xC2`** |
| `2` | `'P'` (`0x50`) | `0x52` (`0101_0010`) | `1001_0010` | **`0x92`** |
| `3` | `'C'` (`0x43`) | `0x40` (`0100_0000`) | `0000_0010` | **`0x02`** |

3. **灵魂追问：为什么必须用 `rol al, 3` 而不是 `rol eax, 3`？**
   先看一眼 x86-64 通用寄存器 `RAX` 的嵌套切片结构：
   ```text
   |------------------ RAX (64 bit) ------------------|
                           |------- EAX (32 bit) -----|
                                       |--- AX (16) --|
                                       |- AH -|- AL --|
   bit63                 bit31       bit15   bit7   bit0
   ```
   - `rol al, 3` 只在 **`al` 的 8 位内部循环左移**：移出 bit7~bit5 的 3 个最高位会**无缝绕回到 bit2~bit0**，8 个比特一个没丢，是**单字节双射（完全可逆）**
   - 如果误写成 `rol eax, 3`，循环范围变成了整个 32 位 `eax`！前面 `movzx` 把高 24 位清成了全 0，所以左移 3 位后原本 `al` 的高 3 位被顶进了 `ah`（bit10~bit8），而 `al` 的低 3 位补进来的全是原来 `eax` 最高 3 位的 `0`（算出来变成 `0xD0, 0xC0, 0x90, 0x00`），紧接着 `mov byte ptr [rdi+rcx], al` 只把 `al` 写回内存，高 3 位信息直接被一刀截断、永久丢失，彻底不可逆！

4. **逆变换与还原脚本**：
   正向顺序是“先 `^ i` 再 `rol8(..., 3)`”，逆变换必须**完全反序撤销**——先把 `output[i]` 做 **8 位循环右移 3 位**（`ror8(v, 3)`），再异或下标 `i`：

```python
out = [0xD2, 0xC2, 0x92, 0x02]
ror8 = lambda v, k: ((v >> k) | (v << (8 - k))) & 0xFF
plain = bytes(ror8(v, 3) ^ i for i, v in enumerate(out))
print(plain)  # b'ZYPC'
```

---

### 3.5 Misc｜Unicode 不可见隐写：Tags vs Variation Selectors vs 零宽字符

原题文本在编辑器里只看得到 `ZYPC{normal_text}`，但 Python `repr()` 暴露出了末尾四个奇怪的码点：

```text
'ZYPC{normal_text}\U000e0066\U000e006c\U000e0061\U000e0067'
```

四问逐一拆解透彻：

1. **是什么字符？为什么看不见？**
   - `U+E0066, U+E006C, U+E0061, U+E0067` 属于 **Unicode Tags 区块（`U+E0000 ~ U+E007F`，Plane 14 特殊用途增补平面）**
   - 这块码点最早被设计用来给纯文本附带不可见的语言标签（如今也用于旗帜 Emoji 细分序列），绝大多数普通字体和编辑器不给它们分配可视字形，也不占显示宽度，所以肉眼根本看不出多出来的字符
2. **怎么还原隐藏内容？**
   - Unicode Tags 区块从 `U+E0020 ~ U+E007E` 与标准可见 ASCII（`0x20 ~ 0x7E`）正好是一一平移映射，直接把每个落在该区间的码点减去偏移量 `0xE0000` 即可：
     - `0xE0066 - 0xE0000 = 0x66 ('f')`
     - `0xE006C - 0xE0000 = 0x6C ('l')`
     - `0xE0061 - 0xE0000 = 0x61 ('a')`
     - `0xE0067 - 0xE0000 = 0x67 ('g')` → 还原出 **`flag`**
   ```python
   hidden = ''.join(chr(ord(c) - 0xE0000) for c in text if 0xE0000 <= ord(c) <= 0xE007F)
   ```
3. **三类高频 Unicode 不可见隐写怎么一眼区分？**（新生做 Misc 必背对照表！）

| 类别 | 常见码点区间 | UTF-8 字节指纹 | 常见隐写编码套路 |
| --- | --- | --- | --- |
| **Unicode Tags（标签字符）** | `U+E0000 ~ U+E007F` | 4 字节，开头固定 `F3 A0 80/81 xx` | 直接 1:1 映射 ASCII（`cp - 0xE0000`），几乎是最直白的“隐身英文” |
| **Variation Selectors（变体选择符）** | `U+FE00 ~ U+FE0F`（16 个，VS1~16）<br>`U+E0100 ~ U+E01EF`（240 个，VS17~256） | 3 字节 `EF B8 80..8F` 或 4 字节 `F3 A0 84..87 xx` | 原用于控制前一个汉字或 Emoji 的显示风格（文本态/彩色态）；隐写常把 16+240=256 个码点刚好拿来映射 **1 个完整任意字节 `0x00~0xFF`**，附着在普通文字或 Emoji 后 |
| **普通零宽字符（Zero-Width）** | `U+200B`（ZWSP）、`U+200C`（ZWNJ）、`U+200D`（ZWJ）、`U+FEFF`（BOM）等 | 多为 3 字节 `E2 80 8B/8C/8D`、`EF BB BF` | 码点数量少（通常 2~6 种），不能 1:1 映射 ASCII，通常把 2 种字符当 `0/1` 二进制位、或 3 种字符当摩斯电码 `.`/`-`/分隔符再分组转回字节 |

4. **如果文本经过了 URL 编码或 JSON 转义怎么办？**
   - **绝对不能直接对原始文本逐字符减 `0xE0000`！**
   - 原因很简单：经过 **URL 编码**后，一个 4 字节 UTF-8 字符 `U+E0066` 会被拆成 12 个普通 ASCII 字符 `%F3%A0%81%A6`；经过 **JSON 转义**后，超过 `U+FFFF` 的增补平面字符会被写成 UTF-16 代理对 `\udb40\udc66`（一串 ASCII 反斜杠和十六进制字母）——此时你拿到的全都是普通可见 ASCII 码点（`< 0x80`），直接相减要么得负数报错、要么彻底毁掉编码边界
   - **正确顺序永远是先剥外壳再解隐写**：按协议原路完整解码（`urllib.parse.unquote` / `json.loads`）恢复出真正的 Unicode 标量值（码点）序列之后，再去筛选 `0xE0000 ~ 0xE007F` 并减去 `0xE0000`

---

## 四、主观部分 `0x0C`：十道计网与 OS 底层概念辨析

这十道题每一道看起来都像教材基础概念，但我们在采分口径里专门埋了新生最容易滑坡的“认知边界”，十题逐一理清：

1. **CIA 三要素**：**机密性（Confidentiality）**防未授权泄露、**完整性（Integrity）**防未授权篡改破坏、**可用性（Availability）**保授权主体随时可靠访问；注意一次安全事件（比如勒索软件加密文件）往往同时打击多项，别死板地以为只能对应其中一条
2. **IPv4 私有地址段与回环地址**：RFC 1918 私有段仅三段——`10.0.0.0/8`、**`172.16.0.0/12`**（`172.16.0.0 ~ 172.31.255.255`，**绝不是整个 `172/8`！**）、`192.168.0.0/16`；而 `127.0.0.0/8`（常见 `127.0.0.1`）是**本机回环（Loopback）**，流量压根不出网卡，指向自己而非另一台内网主机，**不属于私有地址段**
3. **二层交换机 vs 三层路由器**：二层交换机在同一局域网（二层广播域）内依据**目的 MAC 地址**查 MAC 转发表转发以太网帧；路由器连接不同 IP 网段，依据**目的 IP 地址**查路由表决定下一跳与出接口（现实中三层交换机或家用无线路由可能集成多种功能，但底层转发逻辑分层清晰）
4. **HTTP 请求行与常见状态码**：HTTP/1.1 文本请求行由 **`请求方法` + `请求目标（URI）` + `HTTP 版本`** 空格分隔组成（如 `GET /a?x=1 HTTP/1.1`；注意 **HTTP/2 是二进制帧格式，没有这种文本请求行**）；状态码里 `200` 成功、`301` 永久重定向、`403` 理解请求但拒绝授权、`404` 未找到目标资源（**或服务端故意隐藏存在性，所以 `404` 不能反向证明资源客观不存在**）、`500` 服务端未预料内部错误
5. **Cookie 与 Session**：Cookie 是**浏览器侧**保存并自动随匹配请求携带的键值机制；Session 是**服务端侧**维护的会话状态模型——典型配合流程是登录成功后服务端创建 Session 并通过 `Set-Cookie` 下发随机 `SessionID`，后续浏览器带着 Cookie 请求、服务端查表核验身份；但也要明确：**浏览器里有 Cookie 绝不等于登录有效**（可能过期、被伪造或已在服务端注销），且现代架构也常用 JWT 等无状态令牌方案
6. **DHCP 与 DORA 四步**：DHCP 为主机自动下发 IPv4 地址、子网掩码、默认网关和 DNS；首次租用经典四步为 **Discover（客户端广播寻服务器）→ Offer（服务器提供候选地址）→ Request（客户端广播宣告选定配置）→ ACK（服务器最终确认租约）**；注意**租约续租（Renew）通常只单播走 Request → ACK 两步**，不会每次重跑全套 DORA
7. **NAT、SNAT 与 DNAT**：NAT 在报文经过网关时改写 IP 头（结合端口复用的 NAPT/PAT 还会同时改传输层端口并维护映射表）；**SNAT** 改源地址（典型场景：内网多台主机共享公网出口访问外网）、**DNAT** 改目的地址（典型场景：端口映射把公网访问转给内网服务器），回包按映射表逆向还原；**NAT 只是地址翻译，本身不提供加密也不等于应用层访问控制**
8. **编码 vs 加密 vs 哈希**：
   - **编码（如 Base64）**：按公开规则变换数据表示形式，**无密钥、可逆、不提供保密性**
   - **加密（如 AES）**：依赖密钥做保密变换，**有密钥方可解密还原**
   - **密码学哈希（如 SHA-256）**：将任意长度输入压缩为定长摘要，具单向性与抗碰撞性，**没有通用“解密”算法**（日常数据结构用的普通哈希如 CRC32 / DJB2 不能混充密码学哈希）
9. **用户态、内核态与系统调用**：CPU 硬件提供特权级隔离（如 x86 的 Ring 3 用户态 / Ring 0 内核态），普通进程受限运行，不能直接操作物理页表、硬件端口或别进程内存；需要读写文件、建套接字时必须通过**系统调用（`syscall` / `int 0x80`）**进入受控内核入口，由内核校验权限并代办——最常考的坑是：**Linux 里的 `root`（UID=0）是操作系统层面的用户身份权限，绝不等于 CPU 当前正运行在内核态！** `root` 跑的普通程序一样运行在 Ring 3 用户态
10. **大端序（Big-Endian）与小端序（Little-Endian）**：决定多字节整数在连续低地址到高地址内存里的摆放顺序（**只改存储排列，不改变整数本身的数值**）——**大端高字节在低地址**（顺着人眼习惯写，网络字节序即大端），**小端低字节在低地址**（x86 / x86-64 本机字节序），以 32 位整数 `0x12345678` 存放在 `0x1000 ~ 0x1003` 为例：

| 内存地址 | 大端序（Big-Endian） | 小端序（Little-Endian） |
| --- | --- | --- |
| `0x1000` | `12` | `78` |
| `0x1001` | `34` | `56` |
| `0x1002` | `56` | `34` |
| `0x1003` | `78` | `12` |

---

把一整套一面题和隐藏追问从头到尾重新编译、手推、写透之后，反而更深刻地感受到——安全方向里那些看似吓人的漏洞和逆向技巧，追到最底层其实全都长在这些最朴素的规则上：一个整数截断可以打穿栈帧，一条 `rol al` 与 `rol eax` 的位宽差就能决定算法可不可逆，一个没写 `break` 的 `switch` 或看反了的小端序就足以让脚本跑出一堆乱码

地基打瓷实了，往后的二面与实战场自然水到渠成
