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
    avatar: "assets/img/avatar-placeholder.svg"
  },

  // ===== 首页动态区块显示条数 =====
  home: {
    notes: 3,
    projects: 2
  },

  // ===== 技能展示区（首页，留空则不显示）=====
  // 每组一个分类，title 是分类名，items 是技能词列表
  skills: [
    // { title: "编程语言", items: ["C", "Python", "JavaScript"] },
    // { title: "电子与硬件", items: ["模拟电路", "示波器", "Arduino"] }
  ],

  // ===== 简历 PDF 下载（先放按钮，PDF 以后再传）=====
  // resumePdf 填 PDF 在仓库里的路径，例如 "files/uploads/resume.pdf"；留空则按钮不显示
  resumePdf: "",

  // ===== 时间线（经历 / 获奖，留空则不显示）=====
  // date 填时间，title 填事件，detail 填说明
  timeline: [
    // { date: "2026.09", title: "进入广东工业大学", detail: "开始大学生活。" }
  ],

  // ===== /now 当前在做（留空则不显示）=====
  now: [
    // { title: "正在学习", detail: "模拟电子技术、固体物理。" }
  ],

  // ===== GitHub 动态（首页置顶仓库，留空或 false 则不显示）=====
  githubWidget: {
    enabled: true,
    limit: 3
  },

  // ===== Giscus 评论（需先在仓库开启 Discussions 并到 giscus.app 生成，留空则不显示）=====
  giscus: {
    enabled: false,
    repo: "",            // 例如 "Chenhongbo01/personal-site"
    repoId: "",          // giscus.app 生成的 data-repo-id
    category: "Announcements",
    categoryId: "",      // giscus.app 生成的 data-category-id
    theme: "preferred_color_scheme"
  },

  // ===== 访客统计（不蒜子，免注册；enabled=true 即开启）=====
  busuanzi: {
    enabled: true
  }
};
