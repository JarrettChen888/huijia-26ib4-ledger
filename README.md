# 26IB-4 班费账本

北京市私立汇佳学校 26IB-4 班的班费公开账本。
纯静态页面，零依赖、零服务器，数据存在 `data.json` 里。

- `index.html` — 全班看的账本（只读）
- `admin.html` — 记账人用的记账台（密码 + GitHub Token 发布）
- `data.json` — 唯一数据源：同学名单、缴费、支出、班级说明

## 怎么记账

1. 打开 `admin.html`，输入密码（默认 `hj26ib4`，进去后到「账本设置」改）。
2. 加支出 / 改缴费状态，页面会实时算余额。
3. 点「发布到公网」，约 1 分钟后全班刷新就能看到。

第一次发布要一个 GitHub Token：GitHub → Settings → Developer settings →
Personal access tokens → **Fine-grained tokens** → 只给本仓库 `Contents: Read and write`。
Token 只存在你自己的浏览器里，不会写进任何文件。

## 数据口径

- 每位同学应缴 100 元，31 人，合计 3,100 元。
- 余额 = 已收 − 已支出。
- 「已缴」的判定：实缴 ≥ 应缴。

## 本地预览

```bash
python3 -m http.server 8899
# 打开 http://127.0.0.1:8899/
```

## 部署

见仓库根目录下的 `DEPLOY.md`。
