// 默认分享卡片（Open Graph 图片），1200×630
// 用法：typst compile --format png --ppi 72 files/og-default.typ assets/img/og-default.png
#set page(width: 1200pt, height: 630pt, margin: 0pt, fill: rgb("#f5f2ea"))
#set text(font: "Microsoft YaHei", fill: rgb("#1f2924"), lang: "zh")

#let accent = rgb("#2f5d50")
#let muted = rgb("#657069")

#place(dx: 90pt, dy: 96pt)[
  #text(size: 22pt, fill: accent, weight: "bold")[PERSONAL SITE · 个人网站]
]

#place(dx: 90pt, dy: 160pt)[
  #text(size: 104pt, weight: "bold")[Chen Hongbo]
]

#place(dx: 90pt, dy: 300pt)[
  #text(size: 40pt, fill: rgb("#4d5a53"))[记录学习，也记录创造。]
]

#place(dx: 90pt, dy: 392pt)[
  #text(size: 24pt, fill: muted)[学习笔记 · 项目作品 · 关于我]
]

#place(dx: 90pt, dy: 500pt)[
  #box(width: 120pt, height: 2pt, fill: accent)
]

#place(dx: 90pt, dy: 528pt)[
  #text(size: 22pt, fill: muted)[we-come.netlify.app]
]

// 右上角装饰圆
#place(dx: 950pt, dy: 90pt)[
  #circle(radius: 70pt, fill: rgb("#dce7df"))
]
#place(dx: 1050pt, dy: 330pt)[
  #circle(radius: 26pt, fill: rgb("#ac8145"))
]
