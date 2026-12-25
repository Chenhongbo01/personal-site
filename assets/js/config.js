/*
 * 个人网站配置
 * ------------------------------------------------------------------
 * 这个文件只做两件事：
 *   1. 告诉前端页面去哪个 GitHub 仓库读取笔记和项目；
 *   2. 保存姓名、邮箱、头像等个人信息。
 *
 * 改完这个文件后，还要把 admin/config.yml 里的 repo 改成同一个仓库。
 * 后台登录不需要在这个文件里放任何密码或 Token，请不要把密钥写进来。
 */
window.SITE_CONFIG = {
  // 站点公开访问地址（用于 Open Graph / RSS 等需要绝对链接的地方，末尾不要加斜杠）
  siteUrl: "https://chenhongbo01.github.io/personal-site",

  // ===== GitHub 仓库信息（和 admin/config.yml 里的 repo 保持一致）=====
  repo: {
    owner: "Chenhongbo01",
    name: "personal-site",
    branch: "main"
  },

  // ===== 个人信息 =====
  profile: {
    name: "Chen Hongbo",
    tagline: "记录学习，也记录创造。",
    email: "3636694748@qq.com",

    // 这里只填 GitHub 用户名即可；也可以填完整的 https://github.com/xxx 链接
    github: "Chenhongbo01",

    // 头像图片路径。默认是占位图；换成自己的头像时，改成例如 "images/uploads/avatar.jpg"
    avatar: "images/uploads/avatar.jpg"
  },

  // ===== 首页动态区块显示条数 =====
  home: {
    notes: 3,
    projects: 2
  },

  // ===== 笔记按学期分类 =====
  // 入学时间（年-月）。页面会按日期把笔记自动归到「大一上 / 大一下 / 大二上 / 大二下 …」：
  // 每年 9 月–次年 1 月算「上」学期，2 月–8 月算「下」学期。
  // 例如 2025-09 入学：2025-09 ~ 2026-01 是 大一上，2026-02 ~ 2026-08 是 大一下，以此类推。
  semesterStart: "2025-09",

  // ===== 技能展示区（首页，留空则不显示）=====
  // 每组一个分类，title 是分类名，items 是技能词列表
  skills: [
    { title: "电子与电路", items: ["模拟电子技术", "电路分析", "Multisim"] },
    { title: "编程与工具", items: ["C", "Python", "JavaScript", "Git"] },
    { title: "语言", items: ["英语"] }
  ],

  // ===== 简历 PDF 下载 =====
  // resumePdf 填 PDF 在仓库里的路径，例如 "files/uploads/resume.pdf"；留空则按钮不显示
  resumePdf: "files/uploads/resume.pdf",

  // ===== 时间线（经历 / 获奖，留空则不显示）=====
  // date 填时间，title 填事件，detail 填说明
  timeline: [
    { date: "2026.12", title: "搭建个人网站", detail: "用纯 HTML / CSS / JavaScript 搭建并上线，开始持续记录学习和项目。" },
    { date: "2025.09.06", title: "进入广东工业大学", detail: "2025年9月6日入学，开始大学生活，学习电子电路、物理等工科课程。" }
  ],

  // ===== /now 当前在做（留空则不显示）=====
  now: [
    { title: "学习模拟电子技术", detail: "配合《模拟电子技术基础（第六版）》学习半导体器件与放大电路。" },
    { title: "搭建个人网站", detail: "持续完善这个网站，把笔记和项目整理进来。" }
  ],

  // ===== GitHub 动态（公开仓库 + 语言分布 + 贡献热力图，关闭则隐藏）=====
  githubWidget: {
    enabled: true,
    limit: 3,
    featured: ["personal-site"],   // 固定在首页最前面的仓库名；留空则按最近更新排序
    showContributions: true        // 贡献热力图来自 ghchart.rshah.org
  },

  // ===== Giscus 评论 / 留言板（基于 GitHub Discussions，需安装 giscus App）=====
  giscus: {
    enabled: true,
    repo: "Chenhongbo01/personal-site",
    repoId: "R_kgDOWZldUQ",
    category: "Announcements",
    categoryId: "DIC_kwDOWZldUc4DN5J4",
    theme: "preferred_color_scheme"
  },

  // ===== 访客统计（不蒜子，免注册；enabled=true 即开启）=====
  busuanzi: {
    enabled: true
  }
};
