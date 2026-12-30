import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('用法：node patch-car3d-web.mjs <car3d-web 目录>');
  process.exit(1);
}

function patch(rel, edits) {
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  for (const [oldText, newText, label] of edits) {
    const count = text.split(oldText).length - 1;
    if (count !== 1) {
      throw new Error(`${rel} 中锚点「${label}」出现 ${count} 次，上游版本可能已变化`);
    }
    text = text.replace(oldText, newText);
  }
  fs.writeFileSync(file, text);
  console.log(`已修改 ${rel}`);
}

const BYD_EXPORT = `  /** 导出给 BYD 车道级模型编辑器（bydcar.codereader.cn）用的普通 GLB：
      把调整车模里改过的内容烘进去（隐藏的零件删掉，摆正 / 缩放 / 居中贴地写进根节点）；
      不带 d3car 配置和贴纸图片；量化过的顶点属性还原成 Float32、去掉 KHR_mesh_quantization 和网格压缩扩展，
      只留基础 glTF 2.0，bydcar 的导入器可以直接读取。 */
  function exportBydGlb(rec, opt) {
    opt = opt || {};
    var cfg = opt.cfg || {};
    var g = readGLB(rec.buf), json = g.json, bin = g.bin || new Uint8Array(0);
    var views = (json.bufferViews || []).map(function (v) { return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); });
    // 调整车模里点「隐藏」的零件：bydcar 不认 d3car 配置，直接把对应图元从 GLB 里删掉
    if (opt.d3 && cfg.hide && cfg.hide.length) {
      var hideByMesh = {};
      meshRefs(opt.d3, cfg.hide).forEach(function (o) {
        var gl = o && o.userData && o.userData.gl;
        if (!gl || gl.mesh === undefined) return;
        (hideByMesh[gl.mesh] = hideByMesh[gl.mesh] || []).push(gl.prim === undefined ? -1 : gl.prim);
      });
      Object.keys(hideByMesh).forEach(function (k) {
        var me = json.meshes && json.meshes[+k]; if (!me) return;
        var drop = {};
        hideByMesh[k].forEach(function (p) { drop[p] = 1; });
        me.primitives = drop[-1] ? [] : (me.primitives || []).filter(function (p, i) { return !drop[i]; });
        if (!me.primitives.length) (json.nodes || []).forEach(function (n) { if (n.mesh === +k) delete n.mesh; });
      });
      var keepM = [], rmap = {};
      (json.meshes || []).forEach(function (me, i) { if (me.primitives && me.primitives.length) { rmap[i] = keepM.length; keepM.push(me); } });
      json.meshes = keepM;
      (json.nodes || []).forEach(function (n) {
        if (n.mesh !== undefined) { if (rmap[n.mesh] !== undefined) n.mesh = rmap[n.mesh]; else delete n.mesh; }
      });
    }
    var posUse = {}, jointUse = {};
    (json.meshes || []).forEach(function (m) {
      (m.primitives || []).forEach(function (p) {
        Object.keys(p.attributes || {}).forEach(function (k) {
          if (k === 'POSITION') posUse[p.attributes[k]] = 1;
          if (/^JOINTS_\\d+$/.test(k)) jointUse[p.attributes[k]] = 1;
        });
        (p.targets || []).forEach(function (t) { Object.keys(t || {}).forEach(function (k) { if (k === 'POSITION') posUse[t[k]] = 1; }); });
      });
    });
    var done = {};
    function conv(ai) {
      if (done[ai]) return; done[ai] = 1;
      var a = json.accessors && json.accessors[ai];
      if (!a || a.componentType === 5126 || jointUse[ai] || SIZE[a.type] === undefined || a.bufferView === undefined) return;
      var arr = readAcc(json, views, ai);
      if (!arr) throw err('车模数据异常，无法导出兼容 BYD 的 GLB');
      views.push(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
      json.bufferViews.push({ buffer: 0, byteLength: arr.byteLength, target: 34962 });
      a.bufferView = json.bufferViews.length - 1; a.byteOffset = 0; a.componentType = 5126;
      delete a.normalized; delete a.sparse; delete a.min; delete a.max;
      if (posUse[ai]) {
        var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (var i = 0; i < arr.length; i += 3) for (var j = 0; j < 3; j++) {
          if (arr[i + j] < lo[j]) lo[j] = arr[i + j];
          if (arr[i + j] > hi[j]) hi[j] = arr[i + j];
        }
        if (isFinite(lo[0])) { a.min = lo; a.max = hi; }
      }
    }
    (json.meshes || []).forEach(function (m) {
      (m.primitives || []).forEach(function (p) {
        Object.keys(p.attributes || {}).forEach(function (k) {
          if (k === 'POSITION' || k === 'NORMAL' || k === 'TANGENT' || /^TEXCOORD_\\d+$/.test(k) || /^COLOR_\\d+$/.test(k)) conv(p.attributes[k]);
        });
        (p.targets || []).forEach(function (t) {
          Object.keys(t || {}).forEach(function (k) {
            if (k === 'POSITION' || k === 'NORMAL' || k === 'TANGENT' || /^TEXCOORD_\\d+$/.test(k) || /^COLOR_\\d+$/.test(k)) conv(t[k]);
          });
        });
      });
    });
    ['KHR_mesh_quantization', 'EXT_meshopt_compression', 'KHR_meshopt_compression', 'KHR_draco_mesh_compression'].forEach(function (n) { dropExt(json, n); });
    // d3 车模包专用的配置 / 标记全部去掉（别的内容比如作者署名、材质扩展保留）
    function stripD3(o) {
      if (!o || !o.extras || typeof o.extras !== 'object') return;
      delete o.extras.d3carved; delete o.extras.d3default; delete o.extras.d3wrap;
      if (!Object.keys(o.extras).length) delete o.extras;
    }
    if (json.asset && json.asset.extras) {
      delete json.asset.extras.d3car; delete json.asset.extras.d3fmt; delete json.asset.extras.d3simp;
      if (!Object.keys(json.asset.extras).length) delete json.asset.extras;
    }
    // 贴纸图片只被 d3car 配置引用；没有配置就没人用了，删掉并重排纹理引用
    if (json.images && json.images.length) {
      var used = {};
      (json.textures || []).forEach(function (t) {
        if (t.source !== undefined) used[t.source] = 1;
        Object.keys(t.extensions || {}).forEach(function (k) { var e = t.extensions[k]; if (e && e.source !== undefined) used[e.source] = 1; });
      });
      var re = {}, keep = [];
      json.images.forEach(function (im, i) { if ((im && im.extras && im.extras.d3wrap) && !used[i]) return; re[i] = keep.length; keep.push(im); });
      if (keep.length !== json.images.length) {
        if (keep.length) json.images = keep; else delete json.images;
        (json.textures || []).forEach(function (t) {
          if (t.source !== undefined && re[t.source] !== undefined) t.source = re[t.source];
          Object.keys(t.extensions || {}).forEach(function (k) { var e = t.extensions[k]; if (e && e.source !== undefined && re[e.source] !== undefined) e.source = re[e.source]; });
        });
      }
    }
    (json.nodes || []).forEach(stripD3);
    (json.materials || []).forEach(stripD3);
    (json.images || []).forEach(stripD3);
    // 摆正（rotX/rotY/rotZ）、缩放（scale 或 length）、居中贴地（同 car3d.js 建车时的算法）：包一层根节点写进 GLB
    if (opt.cfg) {
      var I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      var mul4 = function (a, b) {
        var o = new Array(16);
        for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
          o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
        return o;
      };
      var loc4 = function (n) {
        if (n.matrix && n.matrix.length === 16) return n.matrix.slice();
        var t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
        var x = q[0], y = q[1], z = q[2], w = q[3], x2 = x + x, y2 = y + y, z2 = z + z;
        var xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
        return [(1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
          (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
          (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
          t[0], t[1], t[2], 1];
      };
      var pt4 = function (m, p) {
        var x = p[0], y = p[1], z = p[2];
        return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
      };
      var accBox = function (ai) {
        var a = json.accessors && json.accessors[ai]; if (!a) return null;
        if (a.min && a.max && a.min.length === 3 && a.max.length === 3) return { min: a.min, max: a.max };
        var arr = readAcc(json, views, ai); if (!arr) return null;
        var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (var i = 0; i < arr.length; i += 3) for (var j = 0; j < 3; j++) {
          if (arr[i + j] < lo[j]) lo[j] = arr[i + j];
          if (arr[i + j] > hi[j]) hi[j] = arr[i + j];
        }
        return { min: lo, max: hi };
      };
      var wmin = [Infinity, Infinity, Infinity], wmax = [-Infinity, -Infinity, -Infinity];
      var visit = function (ni, pm) {
        var n = json.nodes && json.nodes[ni]; if (!n) return;
        var wm = mul4(pm, loc4(n));
        if (n.mesh !== undefined) {
          var me = json.meshes && json.meshes[n.mesh];
          (me && me.primitives || []).forEach(function (pr) {
            var mm = accBox(pr.attributes && pr.attributes.POSITION); if (!mm) return;
            for (var k = 0; k < 8; k++) {
              var p = pt4(wm, [k & 1 ? mm.max[0] : mm.min[0], k & 2 ? mm.max[1] : mm.min[1], k & 4 ? mm.max[2] : mm.min[2]]);
              for (var j = 0; j < 3; j++) { if (p[j] < wmin[j]) wmin[j] = p[j]; if (p[j] > wmax[j]) wmax[j] = p[j]; }
            }
          });
        }
        (n.children || []).forEach(function (c) { visit(c, wm); });
      };
      var scn0 = json.scenes && json.scenes[json.scene || 0];
      var roots = scn0 && scn0.nodes ? scn0.nodes.slice() : [];
      roots.forEach(function (r) { visit(r, I4); });
      if (isFinite(wmin[0])) {
        var rx = (cfg.rotX || 0) * Math.PI / 180, ry = (cfg.rotY || 0) * Math.PI / 180, rz = (cfg.rotZ || 0) * Math.PI / 180;
        var cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
        var R = [[cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx], [cx * sz, cx * cz, -sx], [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]];
        var rp = function (p) {
          return [R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2], R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2], R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]];
        };
        var b1min = [Infinity, Infinity, Infinity], b1max = [-Infinity, -Infinity, -Infinity];
        for (var k2 = 0; k2 < 8; k2++) {
          var q = rp([k2 & 1 ? wmax[0] : wmin[0], k2 & 2 ? wmax[1] : wmin[1], k2 & 4 ? wmax[2] : wmin[2]]);
          for (var j2 = 0; j2 < 3; j2++) { if (q[j2] < b1min[j2]) b1min[j2] = q[j2]; if (q[j2] > b1max[j2]) b1max[j2] = q[j2]; }
        }
        var sc = cfg.scale || (cfg.length ? cfg.length / Math.max(1e-6, b1max[2] - b1min[2]) : 1);
        var t = [-(b1min[0] + b1max[0]) * sc / 2, -b1min[1] * sc, -(b1min[2] + b1max[2]) * sc / 2];
        var M = [R[0][0] * sc, R[1][0] * sc, R[2][0] * sc, 0, R[0][1] * sc, R[1][1] * sc, R[2][1] * sc, 0, R[0][2] * sc, R[1][2] * sc, R[2][2] * sc, 0, t[0], t[1], t[2], 1];
        json.nodes = json.nodes || [];
        json.scenes = json.scenes || [{}];
        var si = json.scene || 0; if (!json.scenes[si]) json.scenes[si] = {};
        json.scenes[si].nodes = [json.nodes.length];
        json.nodes.push({ name: 'car_root', matrix: M, children: roots });
      }
    }
    var pk = pack(json, views);
    return writeGLB(pk.json, pk.bin);
  }
  function exportBydPack(rec, prog, opt) {
    return Promise.resolve().then(function () {
      if (prog) prog(0);
      var buf = exportBydGlb(rec, opt);
      if (prog) prog(1);
      download(buf, fileName(rec.name) + '-byd.glb', 'model/gltf-binary');
      return buf;
    });
  }
`;

patch('carmodel.js', [
  [
    `  /** 导出为 GLB（车模包）：GLB 里带上配置，原生版导入就是调好的（几何压缩过，见 compress） */
  function exportPack(rec, cfg, prog) { return packed(rec, cfg, prog).then(function (b) { download(b, fileName(rec.name) + '.glb', 'model/gltf-binary'); }); }`,
    `  /** 导出为 GLB（车模包）：GLB 里带上配置，原生版导入就是调好的（几何压缩过，见 compress） */
  function exportPack(rec, cfg, prog) { return packed(rec, cfg, prog).then(function (b) { download(b, fileName(rec.name) + '.glb', 'model/gltf-binary'); }); }
${BYD_EXPORT}`,
    'exportPack',
  ],
  [
    `    exportPack: exportPack, compress: compress, inflate: inflate, withConfig: withConfig, info: info, read: readGLB,`,
    `    exportPack: exportPack, exportBydPack: exportBydPack, compress: compress, inflate: inflate, withConfig: withConfig, info: info, read: readGLB,`,
    'D3Model exports',
  ],
]);

patch('cartune.js', [
  [
    `    h += '<div class="set-group">导出</div>' +
      '<div class="trow-tip"><b>导出为 GLB</b>：得到一个 .glb 文件，车模和这里调好的都在里面。拷到车机上，在 3D 车况（原生）的设置里点「导入车模包」；以后想接着改，在这个网页里导入它就行。</div>';`,
    `    h += '<div class="set-group">导出</div>' +
      '<div class="trow-tip"><b>导出为 GLB</b>：得到一个 .glb 文件，车模和这里调好的都在里面。拷到车机上，在 3D 车况（原生）的设置里点「导入车模包」；以后想接着改，在这个网页里导入它就行。<br><b>导出 BYD 兼容 GLB</b>：去掉车模包配置和网格压缩、量化，得到普通 glTF 2.0 文件，可直接导入 bydcar.codereader.cn 生成 .bydcar（这里的车门、车灯绑定不会带过去）。</div>';`,
    'export tip',
  ],
  [
    `  function exported(go, ok) { // 导出要先压缩几何（大车模要一两秒）：带百分比，压完再说
    if (exporting) return;
    exporting = true;
    D3.toast('正在压缩车模 0%', 60000);
    go(function (f) { D3.toast('正在压缩车模 ' + Math.round(f * 100) + '%', 60000); }).then(function () { exporting = false; D3.toast(onCar ? NOSAVE : ok, 5000); },
      function (e) { exporting = false; D3.toast('导出失败：' + (e && e.message || ''), 4000); console.error(e); });
  }
  $('tuneExport').addEventListener('click', function () { var m = car().model(); exported(function (pr) { return D3Model.exportPack(m.rec, cfg, pr); }, 'GLB 导出好了：拷到车机上，在 3D 车况（原生）的设置里点「导入车模包」'); });`,
    `  function exported(go, ok, busy) { // 导出要先压缩几何（大车模要一两秒）：带百分比，压完再说
    if (exporting) return;
    exporting = true;
    busy = busy || '正在压缩车模';
    D3.toast(busy + ' 0%', 60000);
    go(function (f) { D3.toast(busy + ' ' + Math.round(f * 100) + '%', 60000); }).then(function () { exporting = false; D3.toast(onCar ? NOSAVE : ok, 5000); },
      function (e) { exporting = false; D3.toast('导出失败：' + (e && e.message || ''), 4000); console.error(e); });
  }
  $('tuneExport').addEventListener('click', function () { var m = car().model(); exported(function (pr) { return D3Model.exportPack(m.rec, cfg, pr); }, 'GLB 导出好了：拷到车机上，在 3D 车况（原生）的设置里点「导入车模包」'); });
  $('tuneExportByd').addEventListener('click', function () { var m = car().model(); exported(function (pr) { return D3Model.exportBydPack(m.rec, pr, { cfg: cfg, d3: m.d3 }); }, 'BYD 兼容 GLB 导出好了：可直接导入 bydcar.codereader.cn 生成 .bydcar', '正在整理兼容车模'); });`,
    'exported handler',
  ],
]);

patch('index.html', [
  [
    `      <div class="tune-foot"><button type="button" class="act" id="tuneExport">导出为 GLB</button><button type="button" class="act pri" id="tuneDone">完成</button></div>`,
    `      <div class="tune-foot"><button type="button" class="act" id="tuneExport">导出为 GLB</button><button type="button" class="act" id="tuneExportByd">导出 BYD 兼容 GLB</button><button type="button" class="act pri" id="tuneDone">完成</button></div>`,
    'tune-foot',
  ],
  [
    `调好后在"调整车模"底下点"导出为 GLB"，拷到车机上，在 3D 车况（原生）的设置里点"导入车模包"。下面的车漆颜色、背景、视角这些只影响这个网页，不会导出（原生版在它自己的设置里换）</small></div>`,
    `调好后在"调整车模"底下点"导出为 GLB"，拷到车机上，在 3D 车况（原生）的设置里点"导入车模包"；要给 BYD 车道级地图做车模，点"导出 BYD 兼容 GLB"，得到普通 glTF 2.0 文件，可直接导入 bydcar.codereader.cn。下面的车漆颜色、背景、视角这些只影响这个网页，不会导出（原生版在它自己的设置里换）</small></div>`,
    'set-note',
  ],
  [
    `        <div class="set-row col"><span class="set-lb">新手引导<small>演示怎么导入车模、调整车模、导出为 GLB</small></span>
          <div class="acts"><button type="button" class="act" data-act="guide">重新查看引导</button></div></div>
`,
    '',
    'remove guide settings row',
  ],
  [
    `<script src="guide.js"></script>`,
    `<!-- 新手引导已关闭 -->`,
    'disable guide script',
  ],
]);

patch('README.md', [
  [
    `5. 拷到车机上，在 3D 车况（原生）的设置里点"导入车模包"。

## 打不开时`,
    `5. 拷到车机上，在 3D 车况（原生）的设置里点"导入车模包"。

## 导出兼容 BYD 的 GLB

"调整车模"底下的"导出 BYD 兼容 GLB"会生成一个普通 glTF 2.0 的 .glb 文件（文件名带 -byd）：把调整车模里隐藏的零件删掉、把摆正/缩放/居中贴地烘进根节点；去掉车模包配置和贴纸图片，把量化过的顶点还原成 Float32，并去掉 KHR_mesh_quantization、EXT_meshopt_compression 等扩展，可直接导入 [bydcar.codereader.cn](https://bydcar.codereader.cn/) 生成 .bydcar。

注意：这里调好的车门、车灯、车轮绑定和车漆颜色写在网页配置/设置里，BYD 编辑器不识别，需要到 BYD 编辑器里重新绑定。页面新手引导已关闭。

## 打不开时`,
    'README section',
  ],
]);

console.log('car3d-web BYD 导出补丁已应用');
