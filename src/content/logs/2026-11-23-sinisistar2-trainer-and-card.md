---
title: "游戏太折磨怎么办？写个 IL2CPP 通用修改器，顺手搓张酒馆角色卡"
date: "2026-11-23 22:30:00"
kind: "rant"
mood: "⚔️ 逆向自救"
tags: ["Reverse", "C#", "SillyTavern"]
summary: "被《SiNiSistar 2》的难度折磨到怀疑人生，索性发挥逆向专业传统艺能手搓零偏移自动适配修改器开挂自救，顺便还折腾了对应的酒馆角色卡蓝图"
pinned: false
photos:
  - src: "/media/log-sinisistar2-trainer.webp"
    caption: "SiNiSistar 2 · Sanctum Trainer 暗紫界面实拍"
    position: "50% 15%"
---
本来只是想打会儿《SiNiSistar 2》放松一下，结果被里面的数值和难度按在地上反复折磨，打到一半突然悟了：我好歹也是学逆向的，受这委屈干嘛，直接自己写挂不就完了吗

说干就干，扒开 `GameAssembly.dll` 干脆绕过那种一更新就废的写死偏移写法，直接用 **IL2CPP 运行时反射**按 C# 字段名动态解析 30 多项字段，顺手做了个暗紫配色、支持 Steam 正版和老版本自动适配的单文件修改器 [`SiNiSistar2-Trainer`](https://github.com/Tookiiiii/SiNiSistar2-Trainer)

锁血、锁蓝、污秽一键净化、武器倍率缩放、一击必杀全接在引擎原生机制上，还顺手塞了个「偏移诊断」小窗口——开着自己亲手逆向出来的面板回头清图，那一刻的爽感比硬凹通关高出十倍不止

一边折腾游戏还一边犯了老毛病，顺手给它琢磨了一套 SillyTavern 角色卡蓝图和设定稿（后来还专门翻出来结合写作风格重写润色了一版），主打一个戏里能开挂、戏外能续写，把一款游戏的电子榨菜价值榨得干干净净
