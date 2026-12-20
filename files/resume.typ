// 简历源文件（Typst）。改完运行：
// typst compile files/resume.typ files/uploads/resume.pdf
#set page(paper: "a4", margin: (x: 2cm, y: 1.8cm))
#set text(font: "Microsoft YaHei", size: 10.5pt, fill: luma(35), lang: "zh")
#set par(leading: 0.85em, justify: true)
#let accent = rgb("#3f7d5c")
#let ink = luma(30)
#let muted = luma(110)

#let section(title) = {
  v(14pt)
  text(weight: "bold", size: 12.5pt, fill: accent, title)
  v(-5pt)
  line(length: 100%, stroke: 0.6pt + luma(200))
  v(3pt)
}

#let entry(title, detail) = {
  grid(
    columns: (1fr, auto),
    [*#title*],
    text(fill: muted, detail)
  )
}

// ---------------- 页头 ----------------
#grid(
  columns: (1fr, auto),
  align: (left + bottom, right + bottom),
  [
    #text(size: 26pt, weight: "bold", fill: ink)[陈宏波]
    #h(6pt)
    #text(size: 13pt, fill: muted)[Chen Hongbo]
  ],
  [
    #text(size: 9.5pt)[电子信息 · 在校本科生]
  ]
)

#v(4pt)
#text(size: 9.5pt, fill: muted)[
  #link("mailto:3636694748@qq.com")[3636694748\@qq.com]　|　
  #link("https://github.com/Chenhongbo01")[github.com/Chenhongbo01]
]

#v(2pt)
#line(length: 100%, stroke: 1.2pt + accent)

// ---------------- 教育背景 ----------------
#section("教育背景")
#entry("广东工业大学", "2026.09 – 至今")
#v(-6pt)
本科在读，主修电子电路与编程相关课程。

// ---------------- 技能 ----------------
#section("技能")
#grid(
  columns: (80pt, 1fr),
  row-gutter: 6pt,
  [*电子与电路*], [模拟电子技术、电路分析、Multisim 仿真],
  [*编程语言*], [C、Python、JavaScript、HTML / CSS],
  [*工具*], [Git、VS Code、Typst],
  [*语言*], [英语（可阅读英文技术资料）],
)

// ---------------- 项目 ----------------
#section("项目")
#entry("个人网站 · personal-site", "2026.12 – 至今")
#v(-6pt)
纯静态个人站点，使用 HTML、CSS 和原生 JavaScript 搭建，无框架、无构建步骤。
内容通过 Decap CMS 在线编辑并保存在 GitHub，由 Netlify 自动部署；支持笔记、项目、
标签筛选、全文搜索、暗色模式与 RSS 订阅。
#v(-4pt)
#text(size: 9pt, fill: muted)[
  #link("https://github.com/Chenhongbo01/personal-site")[github.com/Chenhongbo01/personal-site]
]

// ---------------- 自我评价 ----------------
#section("自我评价")
在校大学生，正在系统学习模拟电子技术与电路，对编程和 AI 工具感兴趣。
习惯把学到的知识整理成笔记，喜欢动手搭建能实际运行的网站与工具。

#v(1fr)
#align(center)[
  #text(size: 8.5pt, fill: muted)[本简历由 Typst 排版 · 2026.12]
]
