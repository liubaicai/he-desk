# 公共资源加速

小屋默认从本机读取资源。启用 CDN 后，家庭成员的浏览器按需下载选中的公共文件。家庭服务器仍需能正常访问，负责提供页面、登录、清单、私有业务数据和回退资源。无需把家庭服务器配置成公网源站。

## 首次部署

1. 在与当前服务相同发布版本的项目根目录执行 `npm ci` 和 `npm run export:cdn`，产物为 `dist/he-desk-cdn.zip`。管理员也可以通过 `GET /api/cdn/package` 获取当前服务对应的资源包。
2. 解压并原样上传内部的 `assets/` 和 `app/` 到对象存储的公共只读目录。例如根地址填 `https://static.example.com/desk/` 时，应能访问 `https://static.example.com/desk/assets/…` 和 `https://static.example.com/desk/app/…`。不要上传项目根目录、数据目录、照片、密钥或数据库备份。
3. 在对象存储和 CDN 设置 HTTPS、跨域读取和缓存。确保边缘节点实际返回下列响应头。只对专门存放公共资源的目录开放跨域，家庭服务上的 API 保持原有权限。

```http
Access-Control-Allow-Origin: *
Cache-Control: public, max-age=31536000, immutable
Vary: Accept-Encoding
```

4. 开启 GET 和 HEAD，建议为 GLB、JavaScript、JSON、SVG 开启 gzip 或 Brotli 传输压缩。保持解压后的字节完全一致。关闭自动裁图、WebP 转换、脚本重写以及防盗链跳转。文件名带 SHA-256，可直接长期缓存。建议 `.glb` 使用 `model/gltf-binary`，`.mjs` 使用 `text/javascript`。
5. 使用下方服务端接口配置 HTTPS 根地址和加速范围。根地址会提供给家庭成员，禁止填写账号、密钥、查询参数和片段。仅开发测试允许 `http://localhost` 或 `http://127.0.0.1`。
6. 保存后刷新试穿页，在网络面板确认公共资源请求。若要在 `192.168.*` 等局域网地址验证 CDN，请设置 `lanFirst: false` 和 `strategy: "cdn"`。配置按家庭保存，其他设备刷新获取新配置。

## 服务端配置

本机模式可直接请求小屋服务。家庭登录模式下，使用同源的家庭管理员会话。先用 `GET /api/cdn/settings` 获取当前配置，再向同一地址发送 `Content-Type: application/json` 的 POST 请求。每次更新都需原样带回 GET 响应中的 `actor` 字符串，未提供的配置项维持原值。

以下示例使用 `curl` 和 `jq`，适用于本机模式。将 `site` 和资源地址替换为实际部署地址。

```sh
site=http://127.0.0.1:4173
config=$(curl -fsS "$site/api/cdn/settings") &&
  printf '%s' "$config" | jq '{actor, enabled:true, baseURL:"https://static.example.com/desk/", models:true, images:true, engine:true, strategy:"auto", lanFirst:true}' |
  curl -fsS -H 'Content-Type: application/json' --data-binary @- "$site/api/cdn/settings"
```

`models`、`images`、`engine` 分别控制模型、公共插图和渲染模块。启用时至少选择一类。`strategy` 可选 `auto`（自动测速）、`cdn`（优先 CDN）和 `local`（仅本地）。`lanFirst` 默认为 `true`，匹配局域网地址时直接走本地。停用时重新读取配置，将示例中的 `jq` 表达式换成 `'{actor, enabled:false}'` 后提交。

## 加载与故障处理

- 局域网优先按小屋网址的主机名判断，包括回环、常用私网地址和 `.local`。它无法判断设备实际所处的 Wi-Fi。通过 `100.64.0.0/10` 访问时仍按选择的策略处理。
- 自动模式在当前页面会话中用一个公共样本比较两端耗时，本地更快或相同时走本地。仅启用渲染模块时，本地使用拆分模块，测速只验证 CDN 的独立模块。优先 CDN 会跳过测速。仅使用本地会跳过 CDN 请求。
- 页面不会一直等待配置。清单、测速或模块尚未就绪时部分资源可能先从本机加载。当前加速范围包括 3D 底模、模板、清单、内嵌纹理、独立 Three.js 渲染模块、试穿背景和主要页面的公共插图。部分 CSS 装饰、登录页面、业务脚本及字体仍由本机提供。
- CDN 请求不携带小屋 Cookie 或来源页面地址。服务商仍能看到设备 IP、公共资源名和时间。家庭照片、个人衣物贴图、记录与业务 API 不进入资源包。请勿往工程的公共插图目录放置私人文件。
- 浏览器从小屋获取内容哈希，下载后按长度及 SHA-256 校验，成功后才使用。跨域失败、资源缺失、校验错误或 5.5 秒无下载进展时，改用本地。严格的 CSP 可能阻止 `blob:` 模块或图片，部署时请检查 `connect-src`、`script-src` 和 `img-src`。小屋本身仍须在可信内网或 HTTPS 下使用。
- 升级时按新版本重新打包上传并重启服务。旧文件暂时保留，方便尚未刷新的设备继续使用。若 CDN 命中率低，检查路径前缀、跨域头、资源版本、跳转及图片优化规则。
