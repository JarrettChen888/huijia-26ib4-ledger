# 上线与域名

## 现在已经上线

**https://jarrettchen888.github.io/huijia-26ib4-ledger/**

GitHub Pages，免费、HTTPS、没有服务器要管。推送 `main` 分支后 1 分钟左右自动更新。

## 三个后台

| 页面 | 谁用 | 能做什么 | 密码 |
| --- | --- | --- | --- |
| `index.html` | 全班 | 看账 | — |
| `admin.html` | 记账人 | 全部：名单、收支、确认、设置、发布 | 4 位数字，私发 |
| `cashier.html` | 出纳 | 记支出、记收款、提交凭证；改不了历史账 | 4 位数字，私发 |
| `teacher.html` | 老师 | 只看：全貌、明细、名单、待确认，可导出 CSV / 打印 | 4 位数字，私发 |

密码不写进仓库。改密码：`admin.html` → 账本设置；记账人自己的改 `data.json` 的 `adminPasswordHash`。

出纳提交的单子先进 `inbox.json`，记账人在记账台点「确认入账」才进 `data.json`。
钱和账分开，谁都改不了对方那一段。

每个能写的后台，第一次发布都要填一次 GitHub Token（只存在自己手机/电脑上）：

> GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens**
> → 只授权 `huijia-26ib4-ledger` 这个仓库 → Permissions 里给 **Contents: Read and write** → 生成后复制。

## 国内访问

`*.github.io` 在国内时通时不通（有时被 DNS 污染）。班里同学都在国内，所以建议加一层
**Cloudflare**（免费）或者干脆把域名解析到 Cloudflare Pages，走 CF 的节点。

## 买域名（越便宜越好）

最省的做法：**只买一年，用完不续**。

| 后缀 | 首年参考价 | 续费参考价 | 说明 |
| --- | --- | --- | --- |
| `.top` | ¥1–9 | ≈¥29/年 | 常年有 1 元档，最便宜 |
| `.xyz` | ¥8–25 | ≈¥75/年 | 首年便宜，续费贵 |
| `.com` | ¥55–85 | ≈¥75/年 | 最稳，但不便宜 |

> 价格以注册页结算为准，各家活动一直在变。买之前把「首年价 / 续费价」都看清楚。

**在哪买**：阿里云（万网）、腾讯云（DNSPod）、Spaceship。三家都能实名认证，学生可用身份证。

1. 打开 [阿里云域名注册](https://wanwang.aliyun.com/domain/) 或 [腾讯云域名](https://buy.cloud.tencent.com/domain)
2. 搜 `hj26ib4.top`（或 `huijia26ib4.top`、`26ib4.top`，这几个 2026-11-28 查都是空的）
3. 下单 → 实名认证（1 个工作日内）→ 解析生效

## 把域名接到站点上

### 方案 A：Cloudflare（推荐，免费，国内也能开）

1. 注册 [Cloudflare](https://dash.cloudflare.com/sign-up)（免费）
2. **Add a site** → 填你的域名 → 选 Free 计划
3. Cloudflare 给你两条 NS（形如 `xxx.ns.cloudflare.com`），去域名注册商那把它改成这两条
4. 等 10 分钟–24 小时生效，Cloudflare 显示 Active
5. **Workers & Pages → Create → Pages → Connect to Git** → 选 `huijia-26ib4-ledger` 仓库
   - Framework preset：`None`
   - Build command：留空
   - Build output directory：`/`
6. 部署完，在 Pages 项目里 **Custom domains → Set up a domain** → 填 `hj26ib4.top`
7. 完事：`https://hj26ib4.top` 就是班费账本，全球 CDN，不用备案

### 方案 B：直接指向 GitHub Pages

1. 仓库根目录放一个 `CNAME` 文件，内容一行：`hj26ib4.top`
2. DNS 里加一条 `CNAME`：`www` → `jarrettchen888.github.io`
   （根域名要加 4 条 A 记录指向 `185.199.108.153` `.109.153` `.110.153` `.111.153`）
3. 仓库 Settings → Pages → Custom domain 填 `hj26ib4.top` → 勾上 Enforce HTTPS

代价：GitHub 的 IP 在国内经常连不上，不如方案 A 稳。

## 每天怎么用

- **出纳**：`cashier.html` → 记支出 / 记收款 → 提交给记账人。1 分钟。
- **记账人**：`admin.html` → 看待确认 → 确认入账 → 自动发布。全班 1 分钟后看到。
- **老师**：`teacher.html` → 随时查，需要留档就点「下载 CSV」。
