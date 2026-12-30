# car3d-web BYD 兼容导出补丁

这个目录存放 `car3d-web` 的补丁脚本，`.github/workflows/deploy-car3d-web.yml` 会在 GitHub Actions 里下载上游 [Cat-bl/car3d-web](https://github.com/Cat-bl/car3d-web) 并打补丁，然后发布到 GitHub Pages。

部署完成后打开：

https://lanrenwanji.github.io/car3d-native/

## 补丁做了什么

在「调整车模」底部新增 **导出 BYD 兼容 GLB** 按钮：

- 生成的 `*-byd.glb` 是普通 glTF 2.0，去掉了 `asset.extras.d3car / d3fmt / d3simp` 和贴纸图片；
- 把 `KHR_mesh_quantization` 量化过的顶点属性还原成 Float32，并去掉 `KHR_mesh_quantization`、`EXT_meshopt_compression`、`KHR_draco_mesh_compression` 等扩展声明；
- 可直接导入 [bydcar.codereader.cn](https://bydcar.codereader.cn/) 生成 `.bydcar`。

原有的「导出为 GLB」（给 3D 车况原生应用用的车模包）保持不变。

## 本地手动运行

```bash
curl -L -o car3d-web.zip https://codeload.github.com/Cat-bl/car3d-web/zip/refs/heads/main
unzip -q car3d-web.zip -d src
cp -r src/car3d-web-main out
node car3d-web-patch/patch-car3d-web.mjs out
# 然后用浏览器打开 out/index.html（或起一个静态服务器）
```
