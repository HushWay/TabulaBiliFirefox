# Issue tracker: GitHub

目标仓库为 HushWay/TabulaBiliFirefox；使用 gh 操作 issue，命令显式指定 --repo HushWay/TabulaBiliFirefox。
发布规格时创建独立 issue，引用原需求。发布已确认的拆票时，每张票据创建独立 issue，并关联为规格的子 issue。
多行正文先写文件，再使用 --body-file。规格和待领取票据标记 ready-for-agent；缺失时创建该标签。
阻塞关系使用 GitHub 原生 issue dependencies；不可用时在正文列出 Blocked by 引用。只有全部阻塞票据完成，才开始被阻塞的工作。
读取票据时同时读取正文与评论；完成时附验证证据再关闭实施票据。父规格和原需求的状态由用户决定。
PRs as a request surface: no.
