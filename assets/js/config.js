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
  }
};
