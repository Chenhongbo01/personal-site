// 默认分享卡片（Open Graph 图片），1200×630
// 用法：typst compile --format png --ppi 72 files/og-default.typ assets/img/og-default.png
#set page(width: 1200pt, height: 630pt, margin: 0pt, fill: rgb("#f5f2ea"))
#set text(font: "Microsoft YaHei", fill: rgb("#1f2924"), lang: "zh")

#let accent = rgb("#2f5d50")
#let muted = rgb("#657069")

#place(dx: 90pt, dy: 100pt)[
  #text(size: 22pt, fill: accent, weight: "bold")[PERSONAL SITE · 个人网站]
]

#place(dx: 90pt, dy: 152pt)[
  #text(size: 82pt, weight: "bold")[Chen Hongbo]
]

#place(dx: 90pt, dy: 268pt)[
  #text(size: 34pt, fill: rgb("#4d5a53"))[记录学习，也记录创造。]
]

#place(dx: 90pt, dy: 346pt)[
  #text(size: 22pt, fill: muted)[学习笔记 · 项目作品 · 关于我]
]

#place(dx: 90pt, dy: 452pt)[
  #box(width: 110pt, height: 2pt, fill: accent)
]

#place(dx: 90pt, dy: 480pt)[
  #text(size: 22pt, fill: muted)[we-come.netlify.app]
]

// 右侧头像（圆形裁剪）
#place(dx: 770pt, dy: 100pt)[
  #block(
    width: 400pt,
    height: 400pt,
    radius: 50%,
    clip: true,
    image("../images/uploads/avatar.jpg", width: 400pt, height: 400pt, fit: "cover")
  )
]
#place(dx: 770pt, dy: 100pt)[
  #circle(radius: 200pt, stroke: 2pt + rgb("#1f2924"))
]

// 装饰
#place(dx: 973pt, dy: 470pt)[
  #circle(radius: 34pt, fill: rgb("#ac8145"))
]
