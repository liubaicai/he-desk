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
