# 提示词分析器与 NovelAI 生图

按自定义规则分析 AI 绘图提示词的网页工具。支持多套规则（NAI / Krea / MOSS / 自定义），可以只提取需要的分类（比如只要服装、只要动作和环境）。

## 功能

- 规则库：每套规则包含规则文本、分类列表、Prompt 格式、权重语法，可编辑、导入、导出
- 五种模式：分析、只提取、只翻译、优化、转换格式
- API：Anthropic、OpenAI、DeepSeek、任意 OpenAI 兼容接口
- 参考图分析（需要支持图像的模型）
- 历史记录：按日期分组、搜索、筛选、缩略图预览、导出导入

## 使用

[分析提示词](https://chrisjyo114514.github.io/prompt-analyzer/)时，在「API」选择文本服务、填写对应的 Key 和模型，再选择规则和分类。使用支持图片的模型才能分析参考图。点击「送到 NAI 生图」可带入 Base、各角色和负面提示词，确认后再手动生成。

分析用的 Key 在保存或测试时写入浏览器本地存储，并随请求发送到指定的 API 地址。请仅使用可信的设备和服务。

## 使用 NovelAI 生成图片

1. 进入 [NAI 生图](https://chrisjyo114514.github.io/prompt-analyzer/#nai)。直接文生图无需文本模型。
2. 点击「生图 API」，填入 NovelAI 的 [Persistent API Token](https://docs.novelai.net/en/text/usersettings/account/)。生成新的 Token 会让旧的失效。生图 Token 仅保存在页面内存，刷新后需重填。
3. 输入提示词，或用「导入设置」在本地读取 NovelAI 下载的 PNG、WebP 原图或本页导出的 JSON。可分别载入生成参数、提示词和 Seed。图片需要保留元数据。本页只复用设置，不会把原图当作图生图或精准参考输入。
4. 选择 V5 Full 或 Curated，设置角色、分辨率、采样器、引导强度与预设。V5 Full 的 [Medium](https://docs.novelai.net/en/image/effort/) 使用固定步数、采样器和负面预设。Seed 留空时每次随机。
5. 点击「生成 1 张」向 [NovelAI 图片接口](https://image.novelai.net/docs/index.html) 提交，可能消耗订阅额度或 Anlas。停止等待不能保证服务器停止扣费。遇到中断请先核对用量，再决定是否重试。

预览区临时保留最近 8 张。可复用设置、锁定 Seed 或下载原图，刷新前请保存需要的图片。原图可能包含提示词和参数。我的预设保存在当前浏览器，可导出 JSON 换设备使用。预设中不含生图 Token。

## 部署

整个工具只有一个 `index.html`，放到 GitHub Pages 或任何静态托管服务上就能使用。
