# 5月小组PK擂台赛战报

这是一个高科技风的小组 PK 擂台赛战报测试版。

## 数据口径

- 业绩数据：`0530.csv`
- PK 分组：`工作簿14.xlsx`
- 擂台成员按 xlsx 中的 `成员*_小组长` 匹配 CSV 的 `小组长_来自人员架构表`
- 仓库默认不提交原始 CSV/XLSX，只提交生成后的 `data/report-data.js`

## 安装依赖

```bash
python3 -m pip install -r requirements.txt
```

## 更新数据

```bash
python3 scripts/build-arena-data.py input/0530.csv input/工作簿14.xlsx
```

也可以用环境变量：

```bash
PK_CSV_PATH=input/0530.csv PK_GROUPING_PATH=input/工作簿14.xlsx python3 scripts/build-arena-data.py
```

## 本地预览

```bash
python3 -m http.server 4173
```

然后访问：

```text
http://127.0.0.1:4173/index.html
```

## 文件结构

- `index.html`：擂台赛战报页面入口
- `assets/styles.css`：科技风视觉、响应式布局
- `assets/app.js`：冠军擂主、榜单、筛选、图表渲染
- `scripts/build-arena-data.py`：CSV + xlsx 清洗与擂台赛聚合脚本
- `data/report-data.js`：生成后的前端数据
