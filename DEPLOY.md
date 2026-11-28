# 运维手册

## 现状

| 项 | 值 |
| --- | --- |
| 域名 | `hj26ib4.cn`（阿里云注册，2026-11-28 购） |
| 解析 | 阿里云云解析，A 记录指向 GitHub Pages 四个 IP，`www` CNAME 到 `jarrettchen888.github.io` |
| 托管 | GitHub Pages（仓库 `JarrettChen888/huijia-26ib4-ledger`） |
| 证书 | Let's Encrypt，GitHub 自动签发和续期，已强制 HTTPS |
| 备案 | 不需要（托管在境外） |

旧的 `jarrettchen888.github.io/huijia-26ib4-ledger/` 会 301 跳到新域名，不用管。

## 日常

**出纳（王浩涵）**：打开 `/cashier.html` → 填金额、用途 → 拍/选付款截图 → 加入待提交 → 提交给记账人。

**记账人（陈锐豪）**：打开 `/admin.html` → 上面出现「待确认」→ 看一眼凭证 → 确认入账。改任何东西都会自动同步，底部显示「已同步 · 15:40」。

**老师（赵建芳）**：`/teacher.html` 随时查，只读。

## 第一次用要连一次 GitHub

每个能写的页面（记账台、出纳台）右下角「设置」里填一个 Token，只存那台设备，之后不再问。

拿 Token：GitHub → Settings → Developer settings → Personal access tokens →
**Fine-grained tokens** → Generate new token：

- Repository access：只选 `huijia-26ib4-ledger`
- Permissions → Contents：**Read and write**
- 生成后复制 `github_pat_…`，粘进去保存

## 改密码

- 出纳密码：`/admin.html` → 账本设置 → 改出纳密码 → 保存即生效。
- 记账密码：改 `data.json` 里的 `adminPasswordHash`（SHA-256）。
  算一行：`printf '%s' 新密码 | shasum -a 256`
- 老师密码：同样改 `teacherPasswordHash`。

密码只是防误入的软闸，真正拦住乱改的是 Token——只有记账人和出纳的手机上有。

## 加人 / 退费

- 加人：记账台「+ 加一个同学」，填应缴。
- 谁还没交：把「实缴」改成 0，他在全班页面上会变成红色「待缴」。
- 退班费：把这笔记成一条支出，类别「退费」，负数金额不支持，就记正数支出。

## 出问题

| 现象 | 怎么弄 |
| --- | --- |
| 底部一直「没同步上」 | 检查网络；Token 过期或权限不够就重新生成一个填进去 |
| 页面打开是旧数据 | 等 1 分钟（Pages 要构建）；硬刷新 |
| 老师看到的是昨天的 | 同上，或让他下拉刷新 |
| 国内打不开 / 很慢 | GitHub 的 IP 在国内不稳。要彻底解决就套 Cloudflare 免费 CDN |
| 想回到某一版账目 | 每次同步都是一个 git commit，在 GitHub 的提交历史里能翻回来 |

## 以后真的想换托管

站点是纯静态的，任何静态托管都能放（Cloudflare Pages、Vercel、对象存储）。换的时候：

1. 新平台导入这个仓库，构建命令留空，输出目录 `/`
2. 绑 `hj26ib4.cn`
3. 解析改成新平台给的地址

代码不用改一行。
