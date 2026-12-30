# 3D 车况 · 调整车模：给 3D 车况（原生）做车模包

在线打开：https://cat-bl.github.io/car3d-web/

基于民间 4.5UI 开发，只用来调整车模。[3D 车况（原生）](https://github.com/Cat-bl/car3d-native) 没有"调整车模"，要换成自己的车，就在这里把车模调好、导出车模包，再导进原生版。

## 做车模包

1. 用电脑浏览器（Chrome、Edge）打开上面的网址。第一次打开有一段引导，演示怎么调整车模，右上角随时能关。
2. 点右上角的齿轮，在"车模"里点"导入车模"，选你的车模文件（.glb / .gltf，.gltf 要和它的 .bin、贴图一起选上）。
3. 点"调整车模"，把车门、车窗、引擎盖、尾门、车轮、车漆、各种车灯标出来；需要的话挂上车牌、贴上贴纸。
4. 点"调整车模"底下的"导出为 GLB"，得到一个 .glb 文件。
5. 拷到车机上，在 3D 车况（原生）的设置里点"导入车模包"。

## 导出兼容 BYD 的 GLB

"调整车模"底下的"导出 BYD 兼容 GLB"会生成一个普通 glTF 2.0 的 .glb 文件（文件名带 -byd）：把调整车模里隐藏的零件删掉、把摆正/缩放/居中贴地烘进根节点；去掉车模包配置和贴纸图片，把量化过的顶点还原成 Float32，并去掉 KHR_mesh_quantization、EXT_meshopt_compression 等扩展，可直接导入 [bydcar.codereader.cn](https://bydcar.codereader.cn/) 生成 .bydcar。

注意：这里调好的车门、车灯、车轮绑定和车漆颜色写在网页配置/设置里，BYD 编辑器不识别，需要到 BYD 编辑器里重新绑定。页面新手引导已关闭。

## 打不开时

GitHub 在国内有时连不上。可以换个网络，或者过一会儿再试；也可以把这些文件下载下来（这个页面上的 Code → Download ZIP，或者找能打开的人要一份），解压后用电脑浏览器直接打开里面的 `index.html`，用法一样。

## 许可

- 默认车模 2016 Exotic Rides W70 是 CC BY-NC-SA 4.0：**不能商用**，署名见 `LICENSE-car.txt`。
- three.js：`LICENSE-three.txt`；Draco、meshoptimizer 解码器：`LICENSE-decoders.txt`；字体：`LICENSE-fonts.txt`；影棚环境图：`LICENSE-hdri.txt`。
