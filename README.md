# VideoMind · 多模态长视频理解与证据溯源 Agent

上传一段长视频，告诉 VideoMind 你需要学习笔记、会议纪要还是操作手册。它把语音、画面文字和时间戳对齐，让你能从报告中的一句结论回到对应的原片片段，继续追问。

**Java 21 · Spring Boot · LangChain4j · Vue 3 · MySQL · Redis · RocketMQ · MinIO · Qdrant**

[界面预览](#界面预览)　/　[执行流程](#执行流程)　/　[部署与验证](#部署与验证)　/　[本地运行](#本地运行)

![VideoMind 首页，可上传本地视频或输入视频链接](docs/images/videomind.png)

## 界面预览

**“前序遍历的顺序是什么？老师在哪儿讲了这一步？”**

在内置的二叉树课程样例中，**02:05** 的语音转写标出讲解起点，**02:08** 的课件文字给出“根节点 → 左子树 → 右子树”。两条证据分别回答了“从哪里开始听”和“课件具体写了什么”。

![VideoMind 分析工作台，包含课程结论、带时间戳的 ASR 和 OCR 证据及学习建议](docs/images/workspace.png)

截图来自前端内置的 [演示数据](client/src/demoData.js)。本地预览不需要模型密钥，处理自己的视频和播放原片需要完整后端。

## 执行流程

| 阶段 | 系统如何处理 | 源码入口 |
| --- | --- | --- |
| 文件接入 | 分片上传、记录进度、恢复未完成上传，合并后将媒体交给后续任务。 | [ChunkUploadService](server/src/main/java/com/example/server/service/ChunkUploadService.java) |
| 多模态解析 | 提取音频与关键帧，将 ASR 语音转写和 OCR 画面文字按时间轴组织。 | [VideoContextService](server/src/main/java/com/example/server/service/VideoContextService.java) |
| 长视频检索 | 对长内容分块，结合摘要、关键词和向量检索，按分析目标选取证据。 | [LongVideoContextService](server/src/main/java/com/example/server/service/LongVideoContextService.java) · [检索](server/src/main/java/com/example/server/service/VideoEvidenceRetrievalService.java) |
| 报告生成 | Planner 拆解目标，Executor 生成草稿，Critic 逐条检查结论，证据不足时补充检索或修订。 | [AgentLoopService](server/src/main/java/com/example/server/service/AgentLoopService.java) · [证据校验](server/src/main/java/com/example/server/service/EvidenceVerificationService.java) |
| 异步执行 | RocketMQ 调度任务，SSE 推送执行进度。草稿已保存时，重试可从 Critic 阶段继续。 | [任务调度](server/src/main/java/com/example/server/service/AnalysisDispatchService.java) · [检查点](server/src/main/java/com/example/server/service/AgentCheckpointService.java) |
| 回看与追问 | 查看引用片段、在同一视频下继续提问，复制或导出 Markdown 报告。 | [分析工作台](client/src/useAnalysisWorkspace.js) · [浏览器扩展](extension/README.md) |

## 部署与验证

我的工作集中在模型接入、云端部署、异步任务排障和报告核验。

- **模型接入**　使用 DeepSeek、TeleSpeechASR 和 BGE-M3，验证分段语音转写和 1024 维向量写入。跟踪 Agent 执行记录，定位推理耗尽输出额度导致的空响应。
- **消息恢复**　在 2 核 8 GB 云服务器排查消息投递失败，定位到 RocketMQ Broker 触及容器线程上限。调整配额后，验证消息重投、消费恢复及 SSE 进度推送。
- **证据核验**　另选一段 **80 秒**视频，逐条核对报告中的 **11 条事实**。该样本的引用匹配率和时间戳覆盖率均为 **100%**。复核时仍发现时间戳有效但证据不足以支撑结论的情况，这两个指标只衡量该样本的引用和时间定位。

[查看分析质量与故障恢复说明](docs/analysis-reliability.md)

## 本地运行

### 仅预览工作台

需要 Node.js 22.12+。在项目根目录运行以下命令。

~~~sh
cd client
npm ci
npm run dev
~~~

打开 [http://localhost:5173/?demo](http://localhost:5173/?demo) 查看示例报告。若 5173 端口已被占用，在 Vite 输出的地址后加上 `?demo`。

### 处理自己的视频

准备 JDK 21、Docker Compose v2、FFmpeg、ffprobe 和 Tesseract（中文简体与英文语言包）。在线链接解析另需 yt-dlp。以下命令适用于 Bash。

1. 在仓库根目录运行 `cp .env.example .env`，替换全部 `change-*` 占位值，配置 `SILICONFLOW_API_KEY`。新库的 `DB_USERNAME` 与 `MYSQL_APP_USER` 需一致。不要提交真实密钥。
2. 运行 `bash scripts/dev-up.sh` 启动中间件。首次构建 MinIO 需要网络访问。
3. 在根目录打开另一个终端，加载配置并启动 Spring Boot。

~~~sh
set -a
source .env
set +a
cd server
./mvnw spring-boot:run
~~~

4. 检查 [本地健康接口](http://localhost:9090/health)，启动前端并打开不带 `?demo` 的首页。真实分析会调用外部模型服务，请仅上传有权处理的视频。

已有部署升级时，保留原数据库和对象存储账号。新版本使用 `videomind` 前缀，需同步更新消息订阅、监控规则与客户端配置。浏览器里旧版未提交的分析草稿不会自动迁移。

### 测试

~~~sh
(cd client && npm test && npm run build)
(cd extension && node --test)
(cd server && ./mvnw test)
python3 scripts/test_evaluate_claims.py
~~~

## 来源与许可

VideoMind 基于 [Xiaoc7r 的上游开源项目](https://github.com/Xiaoc7r/DOVideo-AI) 进行适配和部署，保留原作者 Majst 的版权声明与 [MIT 许可证](LICENSE)。
