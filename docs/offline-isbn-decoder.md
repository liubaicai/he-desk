# 本机 ISBN 条码解码
Chrome 等原生 BarcodeDetector 支持 EAN-13 时仍优先使用原生方法。其他支持图片解码和 Worker 的浏览器由同源 Worker 读取条码；仅在用户明确选图时加载，无 CDN 或识别服务。只读 EAN-13，同步沿用 ISBN 校验和、978/979 规则及排除 979-0 的过滤。图片不会从扫描面板上传。手工录入始终可用。这里的离线指不需访问互联网或识别服务；首次扫码仍须能从当前小屋或本机服务加载同源脚本，不假定网页已安装为断网 PWA。

解码器使用官方 [ZXing JS `@zxing/library` 0.22.0](https://www.npmjs.com/package/@zxing/library/v/0.22.0)，Apache-2.0。项目锁定包版本和 npm 完整性值；安装时可在 `node_modules/@zxing/library/LICENSE` 查看原许可证，浏览器同源路径 `/vendor/isbn-decoder-license.txt` 也提供该文本。没有从运行时向 npm 或上游传输数据。Worker 输入最长边不超过 1440 像素，最多两种 90° 方向和单次超时。多条码相册优先拍清目标条码；本机 Worker 只返回一条候选，不替代人工核对。

浏览器测试禁用原生识别后，使用自建 EAN-13 图像（包含 90° 旋转）确认从真实图片解码；另保留原生回退、无效图像、重新选择和手填号码时序验证。未用真实家庭记录或第三方识别服务；实际 iOS/Android 相机、HEIC、低清和严重倾斜图片不在本次验收内。
