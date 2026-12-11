# 烈日王城助手 mod 版 (Suncrown Helper Mod)

基于 [vectorisvector/suncrown-helper](https://github.com/vectorisvector/suncrown-helper) v7.3.4 的修改版，目标：冲级模式下产钻与卖钻最大化。

## 与原版的区别

### 卖钻
- 每单数量硬下限 1500~2000 颗（原版 300 封顶），溢出钻攒满 1500 才挂单
- 同时挂单 1 → 3 单，卖掉自动补挂
- 挂单间隔 180s → 60s；被压价后重挂等待 15min → 8min
- smart（全力升级）模式强制开启溢出自动变现、USDT 结算，升级留底约 900 颗

### 产钻
- smart 模式开启切图重置循环（harvestCycle），钻矿清光即切图，不再干等 200s 重生
- 切图冷却 55s → 12s
- 孤钻剪枝更果断（边际效率低于新图 85% 即放弃远角孤钻）
- 材料不缺或升级缺钻时自动切钻优先路线（smartGemFirst）

### 其他
- 关闭自动更新检查，不联网查新版，避免修改版被覆盖
- 面板版本显示 7.3.4-mod

## 安装

1. Chrome 打开 `chrome://extensions/`，开启开发者模式
2. 「加载未打包的扩展程序」，选择本仓库文件夹
3. 打开游戏 https://suncrown.tapegame.org/，右侧出现面板，按 F8 或 Alt+P 启动
4. 更新代码后在扩展页点刷新图标即可，游戏页无需刷新

原作者：vectorisvector，本仓库为个人修改版。
