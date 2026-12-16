# 本机封面读字资源（v1）

本目录只含公开的推理模型与许可证，不含家庭照片、账号或推理结果。项目选择到的图片仅经页面内缩图传给同源专用 Web Worker。模型、Worker 与 WASM 都由同一个小屋提供，浏览器不会从第三方 CDN 加载，也不会把图片发送给小屋后端。普通页面和选择照片时不预载读字组件，只有主动点“读封面文字（本机）”才加载约 15 MB 压缩资源。只给可编辑、需确认的 OCR 文字，不识别版本或自动录入。

## 来源和版本

- [PaddleOCR.js 官方浏览器文档](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/inference_deployment/cross_platform/browser.en.md)，npm 锁定 `@paddleocr/paddleocr-js@0.4.2`（Apache-2.0）。应用文档不引入其主线程包；同源 Worker 适配器调用这个固定版本的已发布 Worker 协议，工作器声明自己的资源白名单和同源网络策略。更新依赖或资源时须一起升级适配器并更换缓存版本。
- `onnxruntime-web@1.24.3` 与官方 Worker 的运行时版本一致（MIT，附其 LICENSE 和 ThirdPartyNotices）；OpenCV.js（Apache-2.0）、js-yaml（MIT）、Clipper（Boost 1.0）附许可证。Clipper Copyright (c) Angus Johnson 2010–2017.
- [官方检测模型卡](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det_onnx) 和 [官方识别模型卡](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec_onnx) 均标注 Apache-2.0。以下为官方 SDK 指定的推理 tar，内容不改，只用无文件名和时间戳的 gzip 打包。服务的 HTTP gzip 会解压回原 tar。

| 官方文件 | 解压后 SHA-256 |
| --- | --- |
| [PP-OCRv6_tiny_det](https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/PP-OCRv6_tiny_det_onnx_infer.tar) | `ff6ab415b0a6e0c488550f2fb5d5046f1719848df220b2dc21b56402a65bc05d` |
| [PP-OCRv6_tiny_rec](https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/PP-OCRv6_tiny_rec_onnx_infer.tar) | `1e13b22717b1edd89d4cde4fda272b6c17d5b505c97c2baea99da1a3a2d54b29` |

## 本机核对

默认 `npm test` 保持不变。安装依赖和 Chromium 后，可另外运行 `HE_NATIVE_OCR=1 npm test`；PowerShell 可先执行 `$env:HE_NATIVE_OCR='1'`。这个可选核对在隔离浏览器中用程序绘制两张合成图，启动真实 Worker 与模型，验证尺码与书名候选，不上传图片、不查在线书目。

另外用 320／360／390 宽度 Chromium 和合成中文图片核对：M11 对已保存的标签读出尺码，点击候选只填输入框；M26 从本机文件读到书名，点击只填搜索框。照片、表单和数据库不会因此自动保存。这里不代表已通过实机相机、反光或模糊照片、在线识别、任意衣服字段或图书版本识别的验收。

同样核对了带 EXIF 旋转方向的合成 JPEG：M11 和 M26 的候选正常；M21 选用书名后仍未写入，只有明确「存草稿」才把选中的书名和照片存入草稿，保留 JPEG 原始字节，不增加藏书或账目。

合成的「码数：90码」也用真实本机模型核对过：明确标注的码数可以作为候选；同一张标签上的「胸围 100 厘米」不会列为尺码。
