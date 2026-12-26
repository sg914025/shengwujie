# 声无界 · 让声音被看见

[查看图文介绍与三分钟体验指南](docs/overview.md)

面向听障用户、聋人及静音观看者的多模态网页应用。通过浏览器声音识别、可修正的交流草稿和房间级事件提示，让用户选择自己需要的反馈方式。网页是主入口，安卓应用用于同一局域网中的采集与提醒。

## 先体验网页

推荐 Windows 10/11 x64、CPython 3.12 x64 和新版 Edge 或 Chrome。在仓库根目录打开 PowerShell。源码版使用虚拟环境，无需 Node 构建。首次安装 Python 包时需联网。若遇到 DLL 缺失，请检查 Microsoft Visual C++ x64 运行库。

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe 声无界\manage.py check
.\.venv\Scripts\python.exe 声无界\service.py
~~~

启动后进入 [本机主控](http://127.0.0.1:18763/)。再次使用时，在仓库根目录执行上面的最后一条命令即可。在终端按 Ctrl+C 停止服务。请不要直接打开 index.html。配置见 [.env.example](.env.example)，应用读取进程环境变量，无需填写云端密钥。Windows 路径若有中文，请使用 UTF-8 终端。

| 入口 | 免登录体验 | 进一步使用 |
| --- | --- | --- |
| [感知](http://127.0.0.1:18763/#live) | 启动雷达示例，点事件设重点 | 浏览器授权麦克风后可分析环境声，语音转写另需 SenseVoice |
| [交流](http://127.0.0.1:18763/#talk) | 试播一句、预览 HUD、输入大字回复 | 摄像头可启用有限手势练习。整段视频候选另需对应词典与模型 |
| [家庭](http://127.0.0.1:18763/#home) | 选择演示，点「下一条」，切换房间 | 局域网配对需可信 WiFi，环拍重建另需室内深度模型 |
| [影音](http://127.0.0.1:18763/#demo) | 拖动示例声景的时间线 | 导入短片与字幕，修改时间，导出 SRT、VTT 或合成视频 |
| [我的](http://127.0.0.1:18763/#me) | 体验模拟手表与日记示例 | 可以本机注册并授权手机。记录默认关闭，模拟手表不连接真实硬件 |

## 全屋消息

在「家庭 → 演示」点「下一条」，搜“开饭”，点消息查看说话的房间。可以上翻历史、只看对话、筛选本房间，或导出当前筛选的记录。

实际使用时，在电脑上打开「家庭 → 连接设备」，手机与电脑连上同一 WiFi 后扫码，选择所在房间。默认只同步设备状态和声音事件。征得在场人同意后，在采集手机开启「对话转写」并保持前台收音，手机将短语音通过局域网 HTTPS 发给配对电脑。电脑需要安装 SenseVoice，识别后会显示时间、房间、原话和语气提示。语气只供参考。

电脑内存保留最近 200 条转写和 100 条声音事件。手机只取回本机最近 30 条转写。清空记录或关闭家庭连接前，可先导出需要的消息。

## 技术架构与代码入口

- 声无界/main.js 与 index.html 由 Vue 3 管理导航和共享状态。Three.js 渲染户型与数字人。预置浏览器资源位于 vendor，示例素材位于 assets。
- listen.js、sound.js、sign-engine.js 和 sign-avatar.js 实现事件提示、动作分析与播放。浏览器使用 TensorFlow.js / YAMNet 和 MediaPipe。23 个基础识别规则、37 项数字人示范、2,000 项实验识别词表的用途不同。
- service.py 通过 Waitress 运行 Django。views.py 处理本机媒体接口。房间融合见 house.py，视频处理见 scan_api.py 和 reconstruct.py，整段手语候选见 csl_runtime.py。
- 本机主控固定在 127.0.0.1:18763，开启连接后局域网服务使用 18764。保持单进程，配对会话依赖内存。主控限定来源，请勿直接做公网端口转发。
- 游客数据保存在当前浏览器。本机账号数据库位于声无界/data。个人动作、声音特征与户型为本机数据，切换账号不能隔离这些信息。账号授权、日记清理及模型边界见[网页说明](声无界/README.md)。

## 可选模型与硬件

下表中的大模型文件未随 Git 仓库分发。项目根目录的 [models.sha256.json](models.sha256.json) 列出了这一版的相对路径和 SHA-256。取得合法使用权并准备好对应版本的本地资源后，可将文件按清单放置，或执行以下命令。恢复工具仅复制匹配清单的缺失文件，已有文件不会被覆盖。未安装的可选项会报告缺失，不影响上表的基础体验。

~~~powershell
.\.venv\Scripts\python.exe restore_models.py --from-dir "D:\已授权资源根目录"
.\.venv\Scripts\python.exe restore_models.py
~~~

| 功能 | 文件或服务 | 来源与约束 |
| --- | --- | --- |
| 中文转写及语气 | 声无界/models/model.int8.onnx 与 tokens.txt | [sherpa-onnx 模型发布](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models)，使用 SenseVoice 量化版，见 models/LICENSE |
| 深度重建 | 声无界/models/indoor.onnx | [室内 Hypersim Small ONNX](https://huggingface.co/k-okada/depth-anything-v2-metric-small-onnx)，见 models/DEPTH.md 和 LICENSE-Depth.txt |
| 手语词序 | 声无界/models/csl.onnx、csl.json 和 m2etp 子目录 | [CorrNet、M2ETP 来源与评估](声无界/models/CSL.md)。需要转换版本，原始训练检查点不能直接替换。注意原权重与词典授权 |
| 回复、摘要、词序整理 | 本机 Ollama 服务 127.0.0.1:11434，模型 qwen3:4b | 可按需执行 ollama pull qwen3:4b，模型另行获取。无服务时手动输入 |
| 朗读与设备 | Windows 中文语音包、麦克风、相机 | 用户选择是否授权，拒绝授权后可使用示例 |

[安卓原生配套端](安卓采集端/README.md) 为选装项。以 SWJ_JDK 和 SWJ_SDK 指定 JDK 17 与 Android SDK 根目录。需要 Platform 35 和 Build Tools 35.0.0。先提供清单里的安卓分段文件和网页整句模型，再执行 python 安卓采集端/build.py。自行生成的密钥只能用于自行构建的应用，无法覆盖其他签名的安装包。源码不包含已有签名、账户数据或 APK。

## 测试与复核

~~~powershell
.\.venv\Scripts\python.exe 声无界\manage.py test tests test_profiles
.\.venv\Scripts\python.exe 声无界\visual_tests.py
node check/sign-rules.cjs
~~~

最后一项需要 Node.js。使用既有 Windows 本机依赖复测通过 9 项接口测试、4 项视觉测试和 23 项手势规则及短语解析。视觉测试采用渲染示例。合成轨迹、模拟器演示不能代表真实用户识别率。请复核整段识别输出，[实验记录](手语训练实验/训练报告.md) 中的独立校准没有替换应用默认模型。请勿将本应用作为紧急报警、精确测绘或专业翻译工具。

## 团队信息

第九届传智杯 AI WEB 网页开发挑战赛 · A 组

| 姓名 | 角色 | 主要工作 | 贡献占比 |
| --- | --- | --- | ---: |
| 张轩博 | 队长 · 系统架构与服务端 | 需求分析、Django 本机服务、账号与会话管理、多设备声音定位和全屋消息同步 | 40% |
| 郭宇桐 | 队员 · AI 模型与交互 | 环境声识别、语音转写、本地语言模型校验、实时字幕和手语数字人 | 40% |
| 冯博 | 队员 · 三维视图与多端 | 三维户型渲染、视频建模、双轨字幕编辑、安卓采集与提醒、多端测试和演示材料 | 20% |

**指导教师**　高飞

## 技术来源与 AI 使用说明

使用 ChatGPT / Codex 辅助设计、代码实现、测试与材料制作。示例包含 AI 生成插画与合成音效。第三方授权和来源见[网页说明](声无界/README.md)、[安卓说明](安卓采集端/README.md)、vendor 及各模型说明。安装依赖后请保留原包许可。此仓库从现有工作目录整理建库，提交时间从建库起记录，早期开发未在此仓库留存。
