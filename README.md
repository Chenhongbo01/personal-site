# 个人网站：纯静态 + Decap CMS + Netlify

这是一个可以直接使用的个人网站项目，包含：

- **首页**：个人简介、头像、一句话介绍、邮箱和 GitHub 链接；
- **笔记**：自动读取仓库 `notes/` 里的 Markdown 文件并显示列表和详情；
- **项目**：自动读取仓库 `projects/` 里的 Markdown 文件并显示列表和详情；
- **关于页**：固定的个人介绍；
- **后台 `/admin/`**：Decap CMS，用 GitHub 账号登录，在线新增/编辑笔记和项目。

技术栈只有 **HTML + CSS + 原生 JavaScript**，没有框架、没有打包工具、没有 `npm install`，也不需要你在电脑上装 Node.js。内容保存在你自己的 GitHub 仓库里，网站由 Netlify 托管。

> 这份 README 里的 `<你的用户名>`、`<仓库名>`、`<你的邮箱>` 等都是**占位符**，需要你替换成自己的信息。README 本身可以不改。

---

## 0. 先了解它怎么工作（约 30 秒）

```
你 → 浏览器打开 /admin/ → Decap CMS（GitHub 登录）→ 写入 GitHub 仓库
                                                        │
                                                        ├─ notes/2026-12-19-标题.md
                                                        ├─ projects/2026-12-01-项目.md
                                                        └─ images/uploads/图片.jpg
                                                        │
                                                     自动触发
                                                        ▼
访客浏览器 ← 静态页面（Netlify）← 读取 GitHub 上的 Markdown ← Netlify 自动重新部署
```

- 页面文件是纯静态的；**列表和正文不是写死在 HTML 里**，而是访客打开页面时，由 `assets/js/content.js` 通过 GitHub 公开 API 和 `raw.githubusercontent.com` 读取 Markdown 文件后渲染。
- 所以你在后台发布内容后，**不需要改任何代码**，也不需要在本地重新上传页面；Netlify 会自动重新部署。
- 为了能在浏览器里直接读，**GitHub 仓库必须是 Public（公开）**。这是本方案的前提，详见第 8 节。

---

## 1. 目录结构

```text
personal-site/
├─ index.html                     # 首页（个人简介、头像、联系方式、最近笔记/项目预览）
├─ about.html                     # 关于页
├─ notes/
│  ├─ index.html                  # 笔记列表页（自动读取 notes/ 下的 .md）
│  └─ note.html                   # 笔记详情模板：note.html?file=文件名.md
├─ projects/
│  ├─ index.html                  # 项目列表页（自动读取 projects/ 下的 .md）
│  └─ project.html                # 项目详情模板：project.html?file=文件名.md
├─ admin/
│  ├─ index.html                  # Decap CMS 后台入口（CDN 引入，无构建）
│  └─ config.yml                  # Decap CMS 后台配置（collection、字段、媒体目录）
├─ assets/
│  ├─ css/
│  │  └─ style.css                # 全站公共样式（响应式，无 CSS 框架）
│  ├─ img/
│  │  ├─ avatar-placeholder.svg   # 头像占位图（可替换）
│  │  ├─ cover-placeholder.svg    # 项目封面占位图
│  │  └─ favicon.svg              # 浏览器标签页小图标
│  └─ js/
│     ├─ config.js                # ★ 站点配置：仓库信息 + 个人信息（你要改）
│     ├─ site.js                  # 全站公共脚本：填入姓名/邮箱/头像、页脚年份
│     ├─ content.js               # ★ 核心：读取 GitHub Markdown、解析 front matter、渲染 Markdown
│     └─ pages.js                 # 各页面入口：列表、详情、加载/空/错误状态
├─ images/
│  └─ uploads/
│     └─ .gitkeep                 # 让 Git 保留空的图片上传目录
├─ netlify.toml                   # Netlify 配置：不用构建命令，直接发布根目录
├─ .gitignore
└─ README.md                      # 本文件
```

以后通过后台新增的 `.md` 文件和图片会自动出现在 `notes/`、`projects/`、`images/uploads/` 中，不需要改文件名规则或页面代码。

**你主要需要改的只有：**

1. `assets/js/config.js`（仓库信息 + 个人信息）；
2. `admin/config.yml`（后台仓库地址）；
3. `index.html`、`about.html` 里的长段自我介绍；
4. 头像图片（可选）。

---

## 2. 上传前：填写占位符

建议按下面的表逐项改完，再上传到 GitHub。**所有用尖括号 `<...>` 包起来的内容都是占位符**，请换成你自己的信息。

| 文件 | 要改什么 | 说明 |
| --- | --- | --- |
| `assets/js/config.js` | `repo.owner`、`repo.name`、`repo.branch` | 你的 GitHub 用户名、仓库名、分支名。例如 `owner: "octocat"`、`name: "my-site"`。分支通常是 `"main"`，只有你改过默认分支名时才需要改。 |
| 同上 | `profile.name`、`profile.tagline`、`profile.email`、`profile.github` | 姓名、一句话介绍、邮箱、GitHub 用户名。`github` 只填用户名（如 `octocat`）或完整主页链接都可以。 |
| 同上 | `profile.avatar` | 头像。默认是占位图；换成自己的头像见第 7 节。 |
| 同上 | `home.notes`、`home.projects` | 首页分别显示几条最近笔记、几个项目，默认 3 和 2，可改。 |
| `admin/config.yml` | `backend.repo` | 改成 `"<你的用户名>/<仓库名>"`，例如 `"octocat/my-site"`。**必须和 `config.js` 里的 `repo.owner` / `repo.name` 是同一个仓库。** |
| 同上 | 其他配置 | `media_folder`、`public_folder`、`branch`、`base_url`、`auth_endpoint` 等已经按要求配好，通常不用动。 |
| `index.html` | 首屏里的 `<个人简介：...>` 那段文字 | 换成你自己的两三句话简介。可以用普通文字，也可以加 `<br>` 换行。 |
| `index.html` | `<meta name="description" ...>` | 可选：把占位符换成网站描述，会显示在搜索结果里。 |
| `about.html` | 两段 `<这里写一段自我介绍：...>`、`<这里可以补充你的经历：...>` | 换成你的固定个人介绍。想多加几段可以复制 `<p>...</p>`。 |
| `about.html` | `<meta name="description" ...>` | 可选：关于页的描述。 |

说明：

- 页面上的**姓名、一句话介绍、邮箱、GitHub 链接、头像**是由 `config.js` 自动填入的，不需要去每个 HTML 里逐个改；页面的 `<title>` 里的 `<你的名字>` 也会自动替换。
- 页面里的 `<你的邮箱>`、`<你的 GitHub 用户名>` 在 `config.js` 填好之前会显示为禁用状态，填好后自动变成可点击的邮件/主页链接。
- 修改时请保持代码里的英文引号 `"`、逗号 `,` 和花括号 `{}` 不动。建议用 **VS Code** 或记事本打开，保存为 UTF-8 编码。
- 如果你还不确定自己漏了哪些占位符，可以在 VS Code 里按 `Ctrl + Shift + F`，搜索 `你的`，逐个检查 `config.js`、`config.yml`、`index.html`、`about.html`；README 里的占位符是说明文字，不用改。

改完 `config.js` 后应该是类似这样的结构（只是示例，不要照抄示例里的用户名）：

```js
window.SITE_CONFIG = {
  repo: { owner: "octocat", name: "my-site", branch: "main" },
  profile: {
    name: "张小明",
    tagline: "记录学习，也记录创造。",
    email: "you@example.com",
    github: "octocat",
    avatar: "assets/img/avatar-placeholder.svg"
  },
  home: { notes: 3, projects: 2 }
};
```

---

## 3. 建 GitHub 仓库并上传文件（全程网页操作）

不需要安装 Git，也不需要命令行。

### 3.1 新建仓库

1. 登录 GitHub，点击右上角 `+` → **New repository**。
2. **Repository name** 填你的仓库名，例如 `<仓库名>`（只能包含字母、数字、`-`、`_`、`.`）。
3. 可见性选择 **Public（公开）** —— 必须公开，否则前端读不到内容。
4. **不要勾选** “Add a README file”、不要选 `.gitignore` 模板、不要选 license（我们已经有自己的文件，勾选后上传 README 可能冲突）。
5. 点击 **Create repository**。
6. 确认仓库默认分支是 `main`（页面左上角分支下拉框显示 `main`）。如果不是 `main`（比如旧账号默认是 `master`），可以点分支下拉框 → **View all branches** → 把默认分支改名为 `main`；或者把 `config.js` 和 `admin/config.yml` 里的 `branch` 都改成你实际的分支名。

### 3.2 把项目文件上传到仓库根目录

1. 在新建好的空仓库页面，点击 **uploading an existing file** 链接（或者 **Add file** → **Upload files**）。
2. 在 Windows 资源管理器里打开本地的 `personal-site` 文件夹。
3. 按 `Ctrl + A` **选中 `personal-site` 文件夹里面的所有内容**（`index.html`、`about.html`、`assets`、`notes`、`projects`、`admin`、`images`、`README.md`、`netlify.toml` 等），**不要选中 `personal-site` 文件夹本身**。把它们拖到 GitHub 的上传区域。
   - 上传完成后，仓库根目录应该直接能看到 `index.html`，而不是 `personal-site/index.html`。
   - 图片、CSS、JS 和子文件夹会一起上传；GitHub 网页上传支持拖入文件夹。
   - `images/uploads/.gitkeep` 这样的隐藏占位文件即使没上传成功也没关系；它只用于保留空目录。后台第一次上传图片时会自动创建目录。
4. 等待文件上传完，页面下方 **Commit changes** 的说明可以填 `Initial commit`，然后点击 **Commit changes**（绿色按钮）。
5. 回到仓库首页检查：根目录能看到 `index.html`、`README.md`、`admin`、`assets`、`notes`、`projects` 等；点进 `admin` 能看到 `config.yml`，点进 `assets/js` 能看到 `config.js`。

> 如果你在 3.1 不小心勾选了 “Add a README file”，仓库里会已有一个 README.md。最简单的处理：先删除 GitHub 上的那个 README（进入文件 → 右上角 `...` → Delete file → Commit），再按上面步骤上传；或者上传时跳过本地的 `README.md`（不影响网站功能）。

> **可选：如果你更习惯用 GitHub Desktop**  
> 安装并登录 GitHub Desktop → `File` → `Add local repository` → 选择 `personal-site` 文件夹 → 按提示创建仓库并 `Publish repository`（保持 Public）即可。之后每次修改代码，只需在 GitHub Desktop 里写说明、Commit、Push。

> 以后后台新增的笔记、项目和图片会直接提交到 GitHub，不需要再手动上传。

---

## 4. 连接 Netlify 并部署

1. 打开 <https://app.netlify.com/>，用 GitHub 账号登录（没有 Netlify 账号的话，用 GitHub 授权注册即可；套餐按 Netlify 当前页面选择）。
2. 点击 **Add new site** → **Import an existing project** → **Deploy with GitHub**。
3. 按提示授权 Netlify 访问你的 GitHub（可以选择只授权一个仓库，更安全），然后选择你在第 3 步创建的仓库。
4. 部署设置页：
   - **Branch to deploy**：`main`；
   - **Build command**：留空（本项目没有构建命令，也不需要 Node）；
   - **Publish directory**：填 `.`（仓库根目录）。如果 Netlify 已自动识别出 `netlify.toml`（内容就是 `publish = "."`），保持默认即可。
5. 点击 **Deploy site**，等待几十秒部署完成。
6. 部署完成后 Netlify 会给一个网址，例如 `https://<随机名字>.netlify.app`。你可以到 **Site configuration → Site details → Change site name** 改成好记的名字（例如 `https://<你的站点名>.netlify.app`）。**先记下这个网址，下一步要用。**
7. 打开这个网址检查：
   - 首页能显示你的名字、简介、头像、邮箱和 GitHub 链接；
   - “最近笔记”和“项目”区域会先显示“正在读取…”，然后显示内容，或显示“还没有笔记 / 还没有项目”（这时还没发布内容，正常）；
   - 如果显示“还差一步：填写仓库信息”或“找不到这个 GitHub 仓库”，说明 `config.js` 里的占位符还没替换、没上传最新文件，或仓库不是 Public，见第 9 节。

> Netlify 没有单独的 “Pages 开关”：**Import 成功即已发布**。以后每次 GitHub 有新提交，Netlify 都会自动重新部署（纯静态文件，速度很快）。你不需要、也**不要**另外去开 GitHub Pages。

---

## 5. 开通后台登录（GitHub OAuth + Netlify）

`/admin/` 使用 Decap CMS 的 **GitHub 后端**。GitHub 登录需要 OAuth 中转，Decap 官方推荐的方式是由 Netlify 提供 OAuth 认证服务（我们已经在 `admin/config.yml` 里写好了 `base_url: https://api.netlify.com` 和 `auth_endpoint: auth`）。

跟着做一次即可，全程在 GitHub 和 Netlify 网页上完成：

### 5.1 在 GitHub 创建 OAuth App

1. 登录 GitHub，打开 <https://github.com/settings/developers>（右上角头像 → **Settings** → 左侧最下方 **Developer settings** → **OAuth Apps**）。
2. 点击 **New OAuth App**（或 **Register a new application**）。
3. 填写：
   - **Application name**：随便起，例如 `个人网站 Decap CMS`；
   - **Homepage URL**：填你第 4 步得到的 Netlify 网址，例如 `https://<你的站点名>.netlify.app`；
   - **Authorization callback URL**：**必须严格填** `https://api.netlify.com/auth/done`（这是 Netlify 的固定回调地址，不是你的网站地址）。
4. 点击 **Register application**。
5. 在新应用的页面里：
   - 复制 **Client ID**；
   - 点击 **Generate a new client secret**，复制生成的 **Client Secret**（只显示一次，先粘到记事本里）。

> 如果仓库属于 GitHub 组织而不是你的个人账号，OAuth App 可能需要在组织里创建或由组织管理员批准；个人账号仓库按上面做即可。

### 5.2 在 Netlify 里安装 GitHub 认证提供方

1. 回到 Netlify，进入你的网站项目。
2. 找到 **Project configuration → Security → OAuth**（旧版或不同批次界面可能叫 **Site configuration → Access & security → OAuth**）。
3. 在 **Authentication providers / Authentication Providers** 下点击 **Install provider**。
4. 选择 **GitHub**，把刚才的 **Client ID** 和 **Client Secret** 粘进去，保存/安装。
5. 注意不要把 Client Secret 写进 `config.js`、`config.yml` 或任何仓库文件里；它只保存在 Netlify 的站点设置中。

> Netlify 的菜单文字偶尔会调整。如果找不到上面的入口，请先确认你登录的是这个站点所属的 Netlify 团队，并具有管理员权限，再参考第 10 节的 Netlify 官方文档；不同版本的入口名称可能是 `Security` 或 `Access & security`、`OAuth` 或 `Authentication providers`。

### 5.3 从 `/admin/` 登录

1. 在浏览器打开：

   ```text
   https://<你的 Netlify 域名>/admin/
   ```

2. 点击 **使用 GitHub 登录**（Decap 已设置为简体中文界面）。
3. 在弹出的 GitHub 授权页面里点击 **Authorize**。
4. 授权成功后应该进入 Decap 后台，左侧能看到 **笔记**、**项目** 两个 collection。

**权限说明：** 只有对该 GitHub 仓库有 push（写入）权限的 GitHub 账号才能通过后台编辑内容。你是仓库所有者，所以用你的账号登录即可；如果要让其他人一起编辑，需要先把对方加为仓库 Collaborator（Settings → Collaborators）。

> 如果后台显示空白、一直转圈，或登录后报错，先看第 9 节。后台登录**必须**在部署后的 Netlify 域名（或你后来绑定的自定义域名）下进行，直接双击本地 `admin/index.html` 不能完成 GitHub OAuth 登录。

---

## 6. 以后怎么新增、修改一篇笔记或一个项目

### 6.1 新增一篇笔记

1. 打开 `https://<你的 Netlify 域名>/admin/` 并登录。
2. 左侧点击 **笔记** → 点击 **New 笔记 / 新建笔记**。
3. 填写表单：
   - **标题**：必填；
   - **日期**：日期选择器，默认是今天（存储格式 `YYYY-MM-DD`，slug 也会用它）；
   - **正文**：Markdown 编辑器，支持标题、粗体、斜体、列表、引用、代码、链接、图片、表格等（见第 8 节的语法范围）；
   - **封面图**：可选。点上传选择图片；会保存到仓库 `images/uploads/`，并自动写入类似 `/images/uploads/封面.jpg` 的路径；
   - **标签**：可选。多个标签用英文逗号或中文逗号分隔，例如 `前端, CSS, 学习笔记`。
4. 点击 **Publish / 发布**（不同 Decap 版本或语言包可能显示为“发布”）。Decap 会立即在 GitHub 仓库的 `notes/` 下创建类似 `2026-12-19-我的笔记标题.md` 的文件，并触发 Netlify 重新部署。
5. 等 Netlify 部署完成（通常几十秒，可在 Netlify 的 **Deploys** 页面看到状态），刷新网站：首页“最近笔记”和“笔记”列表页会自动出现这篇笔记，不需要改任何代码。

小提示：

- 后台文件名由“日期-标题”生成（`2026-12-19-你的标题.md`）。**之后再修改标题或日期，不会自动重命名已经生成的文件**，但内容、排序和页面显示会按新值更新。
- 封面图是可选字段；不传封面时，列表里会显示带标题的纯文字条目（首页列表不受影响）。
- 标签用英文/中文逗号分隔即可，系统会自动去掉重复项和空格。
- 标题和正文里可以写中文、英文和标点，不需要手动处理 URL 编码。

### 6.2 修改或删除已有笔记

- **修改**：**笔记** → 点击要改的那一篇 → 修改字段 → **Publish / 发布**。GitHub 上会多一次提交，Netlify 自动重新部署。
- **删除**：进入要删除的条目，在编辑页右上角/条目菜单里选择 **Delete / 删除** 并按提示确认（文件会从 GitHub 删除）。如果误删，可以在 GitHub 的提交历史里恢复文件。
- 直接在 GitHub 网页上编辑 `notes/xxx.md` 也可以，但要注意保持 front matter 的格式；用后台编辑更省心。

### 6.3 新增或修改一个项目

1. 后台左侧点击 **项目** → **New 项目 / 新建项目**。
2. 填写：
   - **标题**；
   - **简介**：Markdown 编辑器；这段简介会显示在项目卡片上（自动截取前约 95 个字的纯文本）和项目详情页正文中；
   - **封面图**：必填，点击上传。上传后同样存到 `images/uploads/`；
   - **项目链接**：项目的访问地址，建议以 `https://` 开头；只写域名（如 `example.com/demo`）时前端会自动补上 `https://`；
   - **时间**：日期选择器，默认是今天。
3. 点击 **Publish / 发布**。新项目会在 `projects/` 下生成 `日期-标题.md`，Netlify 自动部署后出现在首页和项目列表页。

### 6.4 后台字段和 Markdown 文件是怎么对应的

后台保存出来的文件大致如下（具体顺序以 Decap 实际生成为准）：

**笔记 `notes/2026-12-19-示例笔记.md`**

```markdown
---
title: 示例笔记
date: 2026-12-19
cover: /images/uploads/cover.jpg
tags: 前端, 学习笔记
---

这里开始是“正文”字段的内容，也就是 Markdown 正文。
```

- 标题、日期、封面图、标签保存在 `---` 包围的 **front matter** 里；
- **正文**字段在 `admin/config.yml` 中的 `name` 是 `body`。`body` 是 Decap 的特殊字段名，它会被保存为 front matter 之后的正文；
- 标签字段是普通字符串，不是列表。多个标签用逗号分隔，前端会拆开显示。

**项目 `projects/2026-12-01-示例项目.md`**

```markdown
---
title: 示例项目
description: |-
  ## 项目简介

  这里是“简介”字段的内容（Markdown）。
cover: /images/uploads/project.jpg
link: https://example.com/demo
date: 2026-12-01
---
```

- “简介”字段的 `name` 是 `description`，它**不是**特殊字段 `body`，所以 Decap 会把它放在 front matter 里（通常用 `|-` 块文本保存多行 Markdown）；文件 `---` 之后通常没有正文。
- `assets/js/content.js` 已经专门处理了这两种情况：项目优先读取 front matter 里的 `description`（如果它为空，也会兼容读取 front matter 后面的正文）；笔记读取 front matter 后面的正文。
- 这也是为什么后台字段顺序/字段名不要随便改：前端根据 `title`、`date`、`cover`、`tags`、`description`、`link` 这些键名来显示内容。确实要改字段名时，需要同时改 `admin/config.yml` 和 `assets/js/content.js`。

### 6.5 内容文件、图片放在哪里

| 内容 | 仓库位置 |
| --- | --- |
| 笔记 Markdown | `notes/`（例如 `notes/2026-12-19-示例笔记.md`） |
| 项目 Markdown | `projects/`（例如 `projects/2026-12-01-示例项目.md`） |
| 后台/正文上传的图片 | `images/uploads/` |
| 页面里的图片引用路径 | `/images/uploads/文件名`（由 `public_folder` 决定；前端会转换为 GitHub 仓库里的实际图片） |

> **重要：后台修改的是 GitHub 仓库里的文件，不会自动改你电脑里的本地文件。** 如果你在后台发了新笔记，以后又在自己电脑上修改代码并通过 GitHub Desktop 推送，请先 `Pull` 再改，不要用旧的本地 `notes/`、`projects/` 覆盖远程内容。只修改 HTML/CSS/JS/配置文件时，一般不会碰到内容文件。直接在 GitHub 网页上改代码也一样，Netlify 会自动重新部署。

---

## 7. 个人信息、头像、关于页怎么改

### 7.1 姓名、一句话介绍、邮箱、GitHub、头像

打开 `assets/js/config.js`，修改 `profile` 里的字段并保存：

```js
profile: {
  name: "你的名字",
  tagline: "一句话介绍",
  email: "you@example.com",
  github: "你的 GitHub 用户名",   // 或完整主页链接 https://github.com/xxx
  avatar: "头像地址"
}
```

首页、关于页、每页顶部导航和页脚的姓名、邮箱、GitHub 链接、头像都会随 `config.js` 更新。改完后把 `config.js` 上传/提交到 GitHub（网页上点开文件 → 铅笔编辑 → Commit，或用 GitHub Desktop 推送），Netlify 会自动重新部署。

**头像 `avatar` 可以用：**

1. **GitHub 头像链接（最省事）**：填 `https://github.com/<你的 GitHub 用户名>.png`，页面会直接显示你 GitHub 的头像；
2. **自己的图片**：例如把头像上传到仓库的 `images/uploads/` 目录，然后填 `avatar: "images/uploads/avatar.jpg"`（路径相对于网站根目录，不要以 `/` 开头，这样本地双击预览也能显示）；
3. 如果暂时不换，保持默认的 `assets/img/avatar-placeholder.svg` 即可，页面上会显示带 `<你的头像>` 字样的占位图。

如果图片地址失效，`site.js` 会自动退回占位头像，不会出现破图。

> 在 GitHub 网页上上传自己的头像文件：进入仓库的 `images/uploads/` 文件夹（没有的话可以先用后台随便上传一张笔记封面图，文件夹就会自动出现），再点 **Add file → Upload files**。上传后用 `images/uploads/文件名.扩展名` 填到 `config.js` 的 `avatar` 中。

### 7.2 首页长简介和关于页文字

这些是固定页面文字，直接在文件里改：

- **首页**：`index.html` 中搜索 `个人简介`，替换 `<个人简介：...>` 那一段；
- **关于页**：`about.html` 中替换两段 `<这里...>` 占位文字；想增加段落就复制 `<p>...</p>` 并粘贴在下面；
- 每个 HTML 的 `<title>` 和 `<meta name="description">` 也可以在源文件里直接改；`<title>` 里的 `<你的名字>` 会自动被 `config.js` 中的名字替换，`meta description` 不会自动替换，建议改成自己的描述（可选，不影响页面功能）。

改完后上传对应的 HTML 文件到 GitHub 即可。HTML 里如果需要在正文中写 `<` 或 `>` 符号，请写成 `&lt;` 和 `&gt;`。

### 7.3 修改占位图、颜色等外观

- 想换占位头像图，可以替换 `assets/img/avatar-placeholder.svg`（或者在 `config.js` 的 `avatar` 里指向新图片）；
- 颜色、字体、间距、圆角等都在 `assets/css/style.css` 最上面的 `:root` 变量里（`--paper` 纸色、`--accent` 墨绿色、`--ochre` 赭石色、`--font-display` 标题字体等），改一处全站生效；
- 页面里没有使用任何第三方字体或图标库，全部是本机字体和少量内联 SVG/文字符号，不依赖外部资源（除后台的 Decap CMS CDN 外）。

---

## 8. 纯静态方案的能力边界（重要，请读）

这个项目**没有**偷偷引入打包工具或生成器：它用浏览器端 JavaScript 直接读 GitHub 上的内容文件，所以做到了“纯静态 + 自动读取”。但它有明确的边界：

### 8.1 当前方案的限制

| 限制 | 说明 |
| --- | --- |
| **仓库必须公开** | 浏览器直接读 GitHub 公开 API 和 raw 文件。私有仓库需要携带 Token（不能放在前端）或加服务端代理/构建步骤。 |
| **访客浏览器要能访问 GitHub** | 列表和正文来自 `api.github.com` 与 `raw.githubusercontent.com`。如果访客的网络无法访问 GitHub（例如部分受限网络环境），动态列表和图片可能加载失败；静态页面框架仍可显示，但会看到错误提示。 |
| **GitHub 匿名 API 限额** | 未登录的 GitHub API 每个 IP 每小时 60 次。本站：首页会请求 2 次列表接口（notes 和 projects 各一次）；笔记列表页 1 次；项目列表页 1 次；详情页不占用列表接口，只读取 raw 文件。个人网站 + 少量访客通常够用，但高访问量或多人共用出口 IP 时可能遇到限额提示。 |
| **内容是客户端渲染的** | 搜索引擎执行 JavaScript 的能力各不相同，单篇笔记的搜索结果收录、分享卡片预览不如预生成 HTML 稳定；关闭 JavaScript 的访客只能看到页面框架和提示。单页的 `<title>`、`<meta name="description">` 仍是静态 HTML。 |
| **一次加载全部条目** | 没有分页、没有全文搜索。笔记/项目很多时，列表页会一次读取整个文件夹下的所有 `.md` 文件，加载会变慢。 |
| **支持的 Markdown 有限** | 支持常用语法（见下），但不支持在 Markdown 里直接写原始 HTML（会被转义），不支持脚注、数学公式、HTML 块等。 |
| **没有内置评论、访问统计、站内搜索** | 本方案只做内容展示和后台编辑，保持简单。 |

**当前支持的 Markdown 语法：** 标题 `#`～`######`、段落、两个空格/反斜杠换行、粗体 `**`/`__`、斜体 `*`/`_`、删除线 `~~`、行内代码、围栏代码块 ```` ``` ````/`~~~`、引用 `>`、无序/有序列表（支持简单嵌套）、分隔线、链接、图片、表格（GFM 风格）、裸链接自动识别。图片和链接可以是 `https://...` 地址，也可以是仓库内路径（例如 `/images/uploads/x.png` 或相对路径）。

### 8.2 什么时候必须引入 Eleventy 之类的生成器？

如果下面任意一条对你很重要，纯浏览器读取的方案就不够了，**必须引入轻量生成器（如 Eleventy）或服务端方案**：

1. **仓库必须私有**（不能公开源码/内容）；
2. **需要稳定、完整的 SEO 收录**，或者不希望访客依赖 JavaScript 才能看到正文；
3. **内容会很多、访问量较大**，不想受 GitHub 匿名 API 限额和逐文件读取的性能影响；
4. 需要构建时生成 RSS、sitemap、搜索索引、分页，或在发布前做内容校验。

**采用 Eleventy 的代价（为什么本交付没有默认加入）：**

- 需要增加 `package.json`、Eleventy 配置、模板/布局文件（Nunjucks 等），页面数量多时模板也更多；
- Netlify 的构建命令要改成 `npx @11ty/eleventy`（或其他命令），发布目录改成生成目录（如 `_site`）；
- Decap CMS 仍然照常使用，字段不需要大改，但每次后台发布要触发一次完整构建，生效时间会变长；
- 如果要在本机预览，需要 Node.js；部署时则由 Netlify 在云端运行 Node（你本地仍然不用跑）；
- 换来的是：内容在构建时生成静态 HTML，不依赖访客浏览器的 GitHub 请求，SEO、速度和稳定性更好，API 限额问题消失（私有仓库也可配合 GitHub OAuth 在构建时读取）。

当前项目**没有**包含 Eleventy 或任何 npm 依赖；等你的内容量和需求真的到了这一步，再迁移会更合适。也可以用其他生成器（Hugo、Astro 等）达到同样目的，代价类似。

---

## 9. 常见问题排查

**1）首页/列表显示“还差一步：填写仓库信息”**

说明 `assets/js/config.js` 里的 `repo.owner` 或 `repo.name` 还是 `<...>` 占位符，或修改后的文件没有上传成功。改好后刷新页面（必要时 `Ctrl + F5` 强制刷新）。

**2）显示“找不到这个 GitHub 仓库”或“内容没能加载出来”**

- 仓库是不是 **Public**？
- `config.js` 里的 `owner`、`name`、`branch` 和 `admin/config.yml` 的 `backend.repo` 是否一致？仓库名区分大小写，请仔细核对；
- 仓库默认分支是不是 `main`？如果改过分支名，两处配置的 `branch` 都要同步；
- `admin/config.yml` 里的 `repo` 写成 `"用户名/仓库名"`，中间是斜杠，没有 `https://github.com/` 前缀。

**3）显示“GitHub 访问额度暂时用完了”**

未登录 GitHub API 限额为每个 IP 每小时 60 次。等一小时左右再试，或减少频繁刷新；如果经常遇到，考虑迁移到第 8 节的预生成方案。

**4）列表是空的（显示“还没有笔记/项目”）**

- 仓库的 `notes/` 或 `projects/` 里还没有 `.md` 文件。在后台发布一篇内容后，去 GitHub 确认文件已经提交；
- 确认文件扩展名是 `.md`（不是 `.markdown` 或 `.txt`），且直接位于 `notes/` / `projects/` 下；
- 确认 Netlify 本次部署已完成，刷新页面（`Ctrl + F5`）；
- 看 Netlify 的 **Deploys** 页面有没有部署失败。

**5）访问 `/admin/` 页面空白、一直转圈或没有样式**

- 后台从 CDN 加载 Decap CMS：<https://cdn.jsdelivr.net/npm/decap-cms@^3.0.0/dist/decap-cms.js>。如果 `cdn.jsdelivr.net` 在你的网络打不开，页面会空白；
- 可以打开 `admin/index.html`，把 `<script src="...">` 的地址换成官方备用 CDN：

  ```html
  <script src="https://unpkg.com/decap-cms@^3.0.0/dist/decap-cms.js"></script>
  ```

  保存并上传后重新部署；
- 确认浏览器没有禁用 JavaScript、没有扩展拦截 CDN；
- 按 `F12` 打开浏览器控制台，看是否有红色报错；`404`、Netlify 部署失败、CDN 被拦截都会在控制台体现。

**6）点击“使用 GitHub 登录”后报错 / 跳转失败 / 提示 redirect_uri 不匹配**

- GitHub OAuth App 的 **Authorization callback URL** 必须是 `https://api.netlify.com/auth/done`，不能填成你的网站地址；
- Netlify 的 OAuth Authentication providers 里安装的 GitHub provider，Client ID / Client Secret 必须和这个 GitHub OAuth App 一致；Secret 重新生成后要同步更新 Netlify；
- 访问 `/admin/` 时要使用部署后的 https 域名（如 `https://<你的站点名>.netlify.app/admin/`），不要在本地双击 HTML 登录；
- 如果仓库属于组织，检查组织是否限制了第三方 OAuth App，必要时让组织管理员批准；
- 改过 Netlify 站点名后，建议把 GitHub OAuth App 的 Homepage URL 也更新为新网址（回调地址不变）。

**7）登录 GitHub 后提示没有权限 / 404**

Decap 要求登录的 GitHub 账号对仓库有 push 权限。个人仓库用你自己的账号登录即可；协作者需要先在 GitHub 仓库 Settings → Collaborators 里添加。同时检查 `admin/config.yml` 的 `repo` 是否写对。

**8）Netlify 找不到 OAuth 入口**

不同时期/不同套餐下 Netlify 的界面文字可能变化：试着找 **Project configuration → Security → OAuth** 或 **Site configuration → Access & security → OAuth**，以及 **Authentication providers → Install provider**。确认你的账号是该站点的 Owner/管理员。若界面确实没有该入口，请以 Netlify 官方文档为准（见第 10 节）；还可以参考 Decap 官方列出的外部 OAuth 客户端（这需要把 `admin/config.yml` 里的 `base_url` / `auth_endpoint` 改成对应服务，不再使用 Netlify 认证，属于本 README 之外的扩展）。

**9）后台发布后，网站没有马上变化**

- 到 Netlify 的 **Deploys** 看看新部署是否完成；
- 到 GitHub 仓库对应的 `notes/` / `projects/` 目录确认新文件已经提交到 `main`；
- 稍等片刻后强制刷新浏览器（`Ctrl + F5`）；GitHub 的 raw 文件/CDN 可能有几分钟缓存；
- 确认不是在看本地旧文件，而是在看 Netlify 网址。

**10）图片不显示**

- 图片字段的值应该类似 `/images/uploads/xxx.jpg`，并确认仓库 `images/uploads/` 里确实有这个文件；
- 用后台重新上传一次最稳妥；上传后 Decap 会自动写对路径；
- 如果封面图加载失败，项目卡片会自动显示内置占位封面；笔记封面加载失败会自动隐藏。正文中的图片加载失败则不会显示，请检查 Markdown 里的路径/URL；
- 外部图片（`https://...`）需要访客网络能访问该图片域名。

**11）本地双击 `index.html` 为什么看不到内容？**

本地 `file://` 打开时，页面样式、布局和占位提示可以正常显示；但动态读取 GitHub 内容需要联网，并且部分浏览器会限制 `file://` 下的跨域请求。最可靠的方式是部署到 Netlify 后通过 https 网址检查。后台登录无法在本地 `file://` 下完成，必须使用部署后的域名。

**12）修改了 `config.js` / `admin/config.yml`，但网站没变化**

检查修改后的文件是否真的提交到了 GitHub（刷新仓库页面看最新内容），以及 Netlify 是否完成了新部署。直接修改本地文件不会自动同步到 GitHub。

---

## 10. 参考文档（官方）

- Decap CMS · GitHub 后端：<https://decapcms.org/docs/github-backend/>
- Decap CMS · 后端配置总览（`base_url`、`auth_endpoint`、`repo` 等）：<https://decapcms.org/docs/backends-overview/>
- Decap CMS · 配置项（`media_folder`、`public_folder`、`slug`、collection 等）：<https://decapcms.org/docs/configuration-options/>
- Decap CMS · Folder Collections：<https://decapcms.org/docs/collection-folder/>
- Decap CMS · 安装（CDN 引入方式）：<https://decapcms.org/docs/install-decap-cms/>
- Decap CMS · Datetime 字段：<https://decapcms.org/docs/widgets/datetime/>
- Decap CMS · 外部 OAuth 客户端（备选方案参考）：<https://decapcms.org/docs/external-oauth-clients/>
- Netlify Docs · Use OAuth provider tokens on your site（GitHub OAuth App + Netlify OAuth 安装步骤）：<https://docs.netlify.com/manage/security/secure-access-to-sites/oauth-provider-tokens/>

如果官方界面/菜单与本文描述有细微出入，以官方文档和实际界面为准。

---

## 11. 上线前快速检查清单

- [ ] 已在 `assets/js/config.js` 和 `admin/config.yml` 填好同一个仓库，所有 `<...>` 占位符已替换；
- [ ] 已替换 `index.html` 和 `about.html` 里的个人介绍占位文字；
- [ ] GitHub 仓库是 **Public**，默认分支是 `main`（或两处配置都改成了实际分支名）；
- [ ] 仓库根目录直接是 `index.html`，不是 `personal-site/index.html`；
- [ ] Netlify 已从该仓库成功部署，Build command 为空，Publish directory 为 `.`；
- [ ] 已创建 GitHub OAuth App，回调地址为 `https://api.netlify.com/auth/done`；
- [ ] 已在 Netlify 的 OAuth / Authentication providers 里安装 GitHub provider，并填入 Client ID / Secret；
- [ ] 打开 `https://<你的 Netlify 域名>/admin/` 能用 GitHub 登录；
- [ ] 在后台发布一篇测试笔记和一个测试项目，等待 Netlify 部署后刷新网站，列表和详情都能看到；
- [ ] 如需长期维护：记住 `config.js` 与 `admin/config.yml` 的仓库信息必须一致，后台内容是直接改 GitHub 仓库的。
---

## 12. 2026-12 新增功能与维护说明

### 12.1 一次性内容（改 `assets/js/config.js`）

- **技能区**：`skills` 数组，每组 `{ title, items: [...] }`，留空自动隐藏；
- **时间线**：`timeline` 数组，`{ date, title, detail }`，留空自动隐藏；
- **现在在做**：`now` 数组，显示在 `/now.html`；
- **简历下载**：`resumePdf` 填仓库内 PDF 路径（当前为 `files/uploads/resume.pdf`）；
  - 简历源文件是 `files/resume.typ`（Typst），改完后运行：
    `typst compile files/resume.typ files/uploads/resume.pdf`；
  - 也可以在后台或 GitHub 网页上传新的 PDF 覆盖 `files/uploads/resume.pdf`；
- **站点地址**：`siteUrl` 用于 Open Graph、RSS 等绝对链接，换成自己的域名时记得同步改；
- **GitHub 动态**：`githubWidget.limit` 控制仓库数量，`githubWidget.featured` 是固定在最前面的仓库名，`showContributions` 控制贡献热力图（图来自 ghchart.rshah.org，属于第三方服务）。

### 12.2 书架（后台新集合）

- `books/` 目录保存每本书的 Markdown，后台“书架”集合可以新建；
- 字段：书名、作者、评分（1–5 星）、日期、封面、标签、读后感；
- 列表页 `books/index.html` 直接展示封面、评分与读后感，支持搜索、标签筛选、日期排序。

### 12.3 笔记 / 项目列表

- **按学期分组**（笔记列表页）：按笔记「日期」自动归入 大一上 / 大一下 / 大二上 / 大二下 …，列表按学期分段显示，顶部有学期筛选按钮；
  - 学期分界：每年 9 月–次年 1 月算「上」学期，2 月–8 月算「下」学期；
  - 入学时间在 `assets/js/config.js` 的 `semesterStart` 里设置（当前 `"2025-09"`，即从大一上开始）；
  - 想手动调整某一篇的学期，可在后台笔记编辑页的「所属学期」里选择，留空则按日期自动算；
- **标签筛选**：笔记和项目都有；项目需在后台填写“标签”字段（英文逗号分隔）；
- **全文搜索**：搜索标题、正文（Markdown 原文）、摘要和标签；
- **排序**：最新在前 / 最早在前（学期分组顺序也会跟着变）；
- **上/下一篇**：笔记详情页自动根据日期排序生成；
- **分类**：笔记用「学期」+「标签」两个维度分类。

### 12.4 留言板与评论（Giscus）

当前状态：仓库的 **Discussions 已经开启**，`config.js` 的 `giscus` 已经填好 `repoId` / `categoryId`（Announcements 分类）。**还差最后一步：安装 Giscus App**（需要仓库管理员在 GitHub 网页上点一下）。

1. 打开 <https://github.com/apps/giscus>，点 **Install**；
2. 选择 **Only select repositories** → 选中 `Chenhongbo01/personal-site` → 点击 **Install**；
3. 安装完成后刷新 `/guestbook.html`，就能看到留言框；笔记详情页底部也会出现评论区（两者按页面路径区分讨论线程）。

如果以后想换分类或仓库，可到 <https://giscus.app> 重新生成 `repoId` / `categoryId` / `category` 填回 `config.js`。没配置或未安装 Giscus App 时，留言页会显示相应的提示。

### 12.5 RSS 自动更新

- `scripts/build-feed.mjs` 读取 `notes/*.md` 生成 `feed.xml`；
- `.github/workflows/update-feed.yml` 在 `main` 分支的 `notes/**` 变化后自动运行并提交 `feed.xml`；
- 本地手动生成：`node scripts/build-feed.mjs`。

### 12.6 SEO 与分享卡片

- 所有页面都有 `og:title` / `og:description` / `og:image` / `twitter:card`；
- 默认分享图是 `assets/img/og-default.png`（源文件 `files/og-default.typ`，1200×630）；
- 笔记/项目详情页会用文章标题、摘要和封面图动态更新这些 meta（`pages.js` 的 `applyEntryMeta`）。

### 12.7 通用交互

- 暗色模式（按钮在页头右侧，选择存在 localStorage，并同步 Giscus 配色）；
- 移动端菜单（≤640px 时导航收进右上角按钮）；
- 回到顶部按钮、图片懒加载、平滑滚动、404 页面、不蒜子统计、RSS 入口。

### 12.8 示例内容

仓库里附带了三条示例，方便看效果，可在后台直接修改或删除：

- `notes/2026-12-20-这个网站是怎么搭起来的.md`
- `projects/2026-12-20-personal-site.md`
- `books/2026-12-20-模拟电子技术基础.md`

### 12.9 视觉与头像

- 页面背景：CSS 极光渐变 + SVG 细颗粒（`assets/css/style.css` 的 `body::before` / `body::after`），暗色模式有对应配色；
- 头像：`images/uploads/avatar.jpg`，在 `config.js` 的 `profile.avatar` 指定；
- 分享图：`assets/img/og-default.png`，由 `files/og-default.typ` 生成（引用了头像）。
