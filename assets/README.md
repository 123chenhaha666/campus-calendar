# assets 静态资源目录

这个目录用于存放项目里的静态资源，**不放任何会被页面强制加载的文件**，删空也不影响运行。

## 建议放置

| 文件名 | 用途 |
| --- | --- |
| `screenshot-month.png` | 月历视图截图（README 顶部已引用） |
| `screenshot-week.png` | 课程表视图截图 |
| `favicon.svg` | 如果想换掉 `index.html` 里内联的图标，可以把 favicon 放这里再改 `<link rel="icon">` |

## 说明

- 图标目前是内联 SVG（写在 `index.html` 的 `<link rel="icon">` 里），不依赖本目录；
- 截图需要你自己截好放进本目录，文件名保持上表即可自动显示在 README 中；
- 所有资源都用相对路径引用，例如 `./assets/screenshot-month.png`。
