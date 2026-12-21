---
title: "一次真实的逆向排查：Princess Synergy 整合包卡密验证层的启动链溯源"
shortTitle: "NW.js 整合包卡密验证分析"
date: "2026-04-27 22:00:00"
description: "一次从“误以为是外层 MTool 壳”到靠“单开 PS.exe 仍弹验证”关键反证、最终揪出 NW.js 根插件 JsScript190Set.js 前 30 行注入联网校验层的真实静态排查记录"
tags: ["Writeup", "Reverse", "NW.js", "JavaScript", "启动链分析", "静态取证"]
category: "CTF / Writeup"
order: 2
draft: false
---

前段时间帮自己研究一个 RPG Maker / NW.js 小游戏汉化整合包（`Princess Synergy`）里莫名其妙弹出来的第三方“卡密验证”窗口，意外走完了一整套特别标准的**真实世界启动链逆向排查**

最有意思的地方不在于验证算法有多难，而在于**第一轮直觉差点把我带偏到外层 `MTool` 工具链上**，直到一个很朴素的对照实验——“不走批处理，单独双击 `PS.exe` 照样弹卡密”——才让我瞬间掉头，揪出了真正藏在根游戏插件最前 30 行的第三方注入层

---

## 一、先摸清整合包最外层的装配链

第一轮静态排查先看分发者给的启动批处理 `与工具一同启动.bat`，很快发现这根本不是一个“只启动游戏”的干净目录，而是一整条第三方挂载链：

- `与工具一同启动.bat` 第 18 行调用 `Tool\loaders\inject.exe` 把 `Tool\loaders\mzHook32.dll` 注入到 `PS.exe`
- 第 19 行紧接着拉起 `Tool\MTool.exe`
- `Tool/package.json` 把这套外壳标识为 `MToolClient`，`Tool/serverURI` 指向本地 `127.0.0.1:11799`
- `Tool/www/rawres/LangTL.json` 里直接能搜到一堆支持者卡密文案：`applySupportsKey`、`pleaseInputSupportsKey`、`supportExpired`、`cantUseThisKey`
- `Tool/www/loader.bin.*` 里还藏着 `HelloMtool`、`hiMtool`、`trsdev.mtool.app`、`cntrs.mtool.app:1300`

顺手拿哈希验了一下 `Tool/MTool.exe` 的真身，发现它压根不是自己编译的原生 C++ 启动器，而就是**改了名字的同目录 `nw.exe`（NW.js 运行时）**，两个文件 SHA-256 一字不差：

```text
MTool.exe SHA256: d48ae12a7b8bea18ec76770f08c2d0098b4d036bc2ba905526c1705e291f6827
nw.exe    SHA256: d48ae12a7b8bea18ec76770f08c2d0098b4d036bc2ba905526c1705e291f6827
```

换句话说，外层 `Tool/` 确实打包了一整套基于 NW.js 二次封装的 `MTool` 生态

---

## 二、关键转折点：单开 `PS.exe` 怎么还是弹卡密？

如果到这里就急着下结论“卡密验证是 `MTool` 搞的”，那就彻底翻车了

做逆向最怕只看表面假设——我顺手做了个最小控制变量实验：**彻底绕开批处理和 `Tool/` 目录，直接双击根目录的 `PS.exe`**

结果屏幕一闪，卡密验证界面照弹不误！

这一现象瞬间推翻了第一轮猜想：外层工具链虽然存在，但**此刻真正拦住启动流程的拦截点绝对不在 `Tool/` 里，而在 `PS.exe` 自己加载的根目录游戏资源里**

立刻把火力切回根目录的 `www/`：

1. `PS.exe` 本身是标准 NW.js 启动器，启动后会加载根 `www/index.html`
2. 根 `www/index.html` 尾部已经被改过，多插了一段会在根目录落地论坛标记文件的脚本
3. 查看 RPG Maker 插件清单 `www/js/plugins.js`，确认 `JsScript190Set` 处于 `status: true` 启用状态
4. 点开 `www/js/plugins/JsScript190Set.js` 一看，彻底破案了：
   - **第 1 ~ 30 行**：一整段压缩混淆过的自执行校验器（`Powered by Key Vault`）
   - **第 31 行往后**：才是原本干干净净的 RPG Maker / Live2D 正常插件正文！

原来整合包作者为了防止别人删掉 `Tool` 单独开游戏，直接把一段独立的第三方联网校验器**“借壳前插”**进了游戏原本必加载的 Live2D 根插件头部

---

## 三、拆解根插件前 30 行的 `Key Vault` 校验流程

把 `JsScript190Set.js` 头部这 30 行摊开理顺，整套验证逻辑其实非常清晰：

### 3.1 配置常量与本地缓存状态机

- `_a = 'https://keqing.us.ci/api/verify'`：联网校验接口
- `_b = '_runtime.dat'`：本地许可缓存文件
- `_d = '__kv_rt'`：浏览器侧 `localStorage` 键名
- `_e = 30`：默认许可有效期 30 天

启动时先跑本地状态流：
- `_ld()` 读取 `_runtime.dat` 或 `localStorage['__kv_rt']` 并解码
- `_vl()` 检查缓存是否存在、是否过期、时间戳是否合法——**只要 `_vl()` 返回真，脚本直接 `return` 放行，根本不构造遮罩**
- 校验通过后由 `_sv()` 把到期时间、key 哈希和当前时间戳写回缓存

### 3.2 四路兜底的联网传输层 `_send()`

为了让卡密校验在各种稀奇古怪的 Windows 环境下尽可能连上接口，脚本同时写了四条传输回退路径：

1. Node.js 原生 `https.request`
2. 直接拉起系统 `curl.exe`
3. 调用 `powershell.exe` + `Invoke-WebRequest`
4. 浏览器侧 `XMLHttpRequest`

只要四条路里有一条拿到合法 JSON 就继续，全部失败就循环重试最长 60 秒，超时就弹出写死的提示文案：`"你的网络环境无法校验，请私信 up 主来帮你解决"`

### 3.3 全屏 DOM 遮罩拦截 `_build()`

本地无有效缓存时，`_build()` 在页面最顶层插入一个全屏遮罩 `kv-block-overlay`（标题“卡密验证”，输入框占位符 `KV-XXXXX-XXXXX-XXXXX-XXXXX`），根据接口返回展示 `invalid_key`、`key_used`、`key_expired`、`key_revoked` 等错误提示

---

## 四、一键静态取证脚本

为了把整条证据链固化下来，写了一段纯只读的 Python 取证脚本，一次性核对 `MTool` 外壳哈希和根插件头部注入痕迹：

```python
from pathlib import Path
from hashlib import sha256

game = Path("./Princess_Synergy")
tool = game / "Tool"
root_plugins = game / "www" / "js"
target_plugin = root_plugins / "plugins" / "JsScript190Set.js"

def sha256_file(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()

def hit_lines(path: Path, needles):
    text = path.read_text(encoding="utf-8", errors="ignore")
    return [
        (idx, line.strip())
        for idx, line in enumerate(text.splitlines(), 1)
        if any(n in line for n in needles)
    ]

print("[1] 外层启动链")
for idx, line in hit_lines(game / "与工具一同启动.bat", ["inject.exe", "mzHook32.dll", "MTool.exe"]):
    print(f"{idx}: {line}")

print("\n[2] MTool 运行时身份")
mtool, nw = tool / "MTool.exe", tool / "nw.exe"
print("same hash:", sha256_file(mtool) == sha256_file(nw))

print("\n[3] 根插件启用状态")
for idx, line in hit_lines(root_plugins / "plugins.js", ["JsScript190Set"]):
    print(f"{idx}: {line}")

print("\n[4] 根插件前 30 行 Key Vault 注入痕迹")
head = target_plugin.read_text(encoding="utf-8", errors="ignore").splitlines()[:30]
markers = ["keqing.us.ci", "_runtime.dat", "__kv_rt", "curl.exe", "Invoke-WebRequest", "卡密验证", "Key Vault"]
for idx, line in enumerate(head, 1):
    if any(m in line for m in markers):
        print(f"{idx}: {line.strip()}")
```

---

## 五、从安全分析视角回头看

这次排查让我对“客户端纯前端保护”的边界有了极其直观的认识：

1. **找准真拦截点靠的是控制变量，不是盲猜**：如果不是顺手试了“单开 `PS.exe`”，很可能在 `Tool/MTool` 和 `mzHook32.dll` 里白白浪费一下午
2. **客户端纯明文 JS 注入几乎没有防护深度**：整段 `Key Vault` 自执行校验器既没有做资源加密解耦，也没有对核心脚本做完整性签名校验，只是孤零零地贴在 `JsScript190Set.js` 最前面——一旦定位到入口函数，第一行直接提前 `return;` 整套遮罩就瞬间成了摆设（顺便也提醒自己：以后如果给应用做鉴权，关键业务和状态校验绝对不能只留在客户端一层遮罩上）
