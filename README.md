# 26IB-4 班费账本

北京市私立汇佳学校 26IB-4 班的班费公开账本。
纯静态页面，零依赖、零服务器：数据就是仓库里的两个 JSON 文件。

**线上地址**：https://jarrettchen888.github.io/huijia-26ib4-ledger/

## 三个后台，三种权限

| 页面 | 谁 | 干什么 | 密码 |
| --- | --- | --- | --- |
| `index.html` | 全班 | 看余额、流水、名单 | — |
| `admin.html` | 记账人 | 名单 / 收支 / 确认 / 设置 / 发布 | 4 位数字，私发 |
| `cashier.html` | 出纳 | 记支出（**必须传付款截图**）、记收款 | 4 位数字，私发 |
| `teacher.html` | 老师 | 只读监督：全貌、明细、名单、待确认 | 4 位数字，私发 |

密码不写进这个仓库。要改：`admin.html` → 账本设置（改出纳密码），发布一次生效；
记账人自己的密码直接改 `data.json` 里的 `adminPasswordHash`（SHA-256），
算一行 `printf '%s' 新密码 | shasum -a 256` 把结果填进去。

## 数据怎么流

```
出纳 cashier.html ──提交──▶ inbox.json ──确认入账──▶ data.json ──▶ index.html
                                  ▲                      ▲
                             记账人 admin.html ──────────┘
```

- 出纳只能写 `inbox.json`（提交单子），写不进正式账本。
- 每笔支出必须带一张付款截图，截图存 `receipts/<单据id>.jpg`，随账目一起公开。
- 记账人确认后，单子才会进 `data.json`。
- 老师只有读权限。
- 每个人写自己的文件，不会互相覆盖。

## 文件

```
index.html      全班看的账本
app.js          账本渲染
admin.html/.js  记账台
cashier.html/js 出纳台
teacher.html/js 老师监督页
data.json       正式账本：名单、收支、班级说明
inbox.json      待确认：出纳提交、还没确认的单子
style.css       全部样式
assets/         校徽、校名标准字、校园照片
DEPLOY.md       域名与部署
```

## 本地预览

```bash
cd huijia-26ib4-ledger
python3 -m http.server 8899
# http://127.0.0.1:8899/
```

## 数字口径

- 每人 100 元 × 31 人 = 3,100 元。
- 余额 = 已收 − 已支出。
- 「已缴」判定：实缴 ≥ 应缴。
- 待确认的单子不计入余额，在流水里用虚线和「待确认」标出。
