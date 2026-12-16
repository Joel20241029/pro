/** 村民面板第四版的原始矢量稿。制作时渲染为小图，游戏仅走通用图集，不需要浏览器 Canvas API。 */
const fs = require("node:fs");
const path = require("node:path");
const { createCanvas, Path2D } = require("@napi-rs/canvas");
const out = path.resolve(__dirname, "../../source/rendered2d/production/resident-panel");
fs.mkdirSync(out, { recursive: true });
function save(id, c) {
  fs.writeFileSync(path.join(out, "resident_panel_" + id + ".png"), c.toBuffer("image/png"));
}
function paint(id, w, h, draw) {
  const c = createCanvas(w, h);
  const g = c.getContext("2d");
  const fill = (style, path, stroke, t = 1) => {
    let d = new Path2D(path);
    g.fillStyle = style;
    g.fill(d);
    if (stroke) {
      g.lineWidth = t;
      g.strokeStyle = stroke;
      g.stroke(d);
    }
  };
  const oval = (x, y, r, b, color, angle = 0) => {
    g.beginPath();
    g.ellipse(x, y, r, b, angle, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  const grad = (ys, ye, ...stops) => {
    let q = g.createLinearGradient(0, ys, 0, ye);
    stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s));
    return q;
  };
  const glow = (x, y, w, h, color, edge) => {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    let a = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    a.addColorStop(0, color);
    a.addColorStop(1, edge);
    g.fillStyle = a;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const glint = (x, y, r, ink) => {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    fill(ink, "M0 -1 Q.12 -.1 .8 0 Q.12 .1 0 1 Q-.12 .1 -.8 0 Q-.12 -.1 0 -1");
    g.restore();
  };
  const leaf = (x, y, angle, k, outer, inner, stroke) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(k, k);
    fill(outer, "M 0 0 Q-4 -17 22 -16 Q21 -1 0 0", stroke, 1.8);
    fill(inner, "M0 -1 Q6 -8 22 -16 Q-2 -16 0 -1");
    g.restore();
  };
  draw(g, fill, oval, grad, glow, glint, leaf);
  save(id, c);
}

// 保留原有前后景位置，草叶用固定种子落点，足下阴影与面板的人物锚点配套。
function lawn() {
  const w = 596,
    h = 277,
    c = createCanvas(w, h);
  const g = c.getContext("2d");
  function vgrad(y, H, ...stops) {
    const q = g.createLinearGradient(0, y, 0, y + H);
    stops.forEach((color, i) => q.addColorStop(i / (stops.length - 1), color));
    return q;
  }
  function oval(x, y, r, t, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, r, t, 0, 0, 6.29);
    g.fill();
  }
  function path(str, color) {
    g.fillStyle = color;
    g.fill(new Path2D(str));
  }
  g.beginPath();
  g.roundRect(0, 0, w, h, 18);
  g.clip();
  g.fillStyle = vgrad(0, 108, "#76caee", "#c8f1ed", "#ffefc7");
  g.fillRect(0, 0, w, h);
  {
    for (let [x, y, r] of [
      [165, 40, 0.68],
      [420, 29, 0.9],
      [350, 65, 0.52],
      [42, 38, 0.48],
    ]) {
      g.save();
      g.translate(x, y);
      g.scale(r, r);
      g.globalAlpha = 0.85;
      path("M -56 3 Q-50 -7 -32 -6 C -27 -30 2 -30 11 -13 Q31 -16 36 -5 Q58 -3 57 4 Q24 8 -56 3", "#fffdf0");
      g.restore();
    }
    oval(302, 38, 22, 22, "#fff6bf");
    oval(302, 38, 18, 18, "#fffbe0");
    path("M-5 56 C90 0 128 109 212 62 C283 24 315 139 393 77 Q519 0 610 48 L610 178 L-5 178Z", "#a6cead");
    path("M-5 100 C50 30 102 95 189 92 Q270 121 348 78 Q382 54 435 77 Q559 104 610 67 L610 180 L-5 180Z", "#88b897");
    path("M-5 98 Q103 67 231 102 C363 125 478 74 610 85 L610 173 L-5 173Z", "#b3cf78");
    for (const [x, y, r] of [
      [19, 71, 40],
      [60, 60, 25],
      [90, 93, 27],
      [158, 85, 15],
      [181, 100, 24],
      [197, 92, 13],
      [231, 89, 16],
      [380, 100, 28],
      [433, 84, 19],
      [507, 66, 32],
      [547, 89, 47],
      [574, 55, 45],
      [607, 45, 31],
    ]) {
      oval(x, y + 15, r, r * 1.1, "#86aa63");
      oval(x - r * 0.22, y + 6, r * 0.87, r * 0.88, "#a7c956");
      oval(x - r * 0.38, y - r * 0.37, r * 0.5, r * 0.36, "#bfd968");
    }
  }
  path("M-5 115 Q285 66 605 113 L605 357 L-5 357Z", vgrad(93, h - 90, "#b0ce65", "#dfeb91", "#a7cb5c"));
  path("M-5 153 Q235 90 599 145 L611 337 L-5 337Z", "#d2e87a");
  path("M-10 197 Q260 113 601 181 L621 333 L-10 334Z", vgrad(162, h - 164, "#b7d760", "#90bd44"));
  let seed = 81;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 135; k++) {
    let x = rnd() * w,
      y = 118 + (h - 115) * rnd(),
      r = 1.6 + 3 * rnd();
    oval(x, y, r * 1.5, r * 0.4, k % 4 === 0 ? "#fff79090" : "#709a4533");
    if (k % 3 === 0) oval(x + 9, y - 3, r * 0.74, r * 0.4, "#f7ffb281");
  }
  for (let [x, y, rx, ry] of [
    [98, 211, 71, 15],
    [302, 192, 119, 22],
    [500, 211, 78, 16],
  ]) {
    oval(x, y, rx, ry, "#70944b49");
    oval(x, y - 2, rx * 0.74, ry * 0.72, "#57773442");
  }
  {
    function radiance(x, y, rx, ry, a, b) {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      let q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, a);
      q.addColorStop(1, b);
      g.fillStyle = q;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    radiance(300, 36, 141, 96, "#fff7ab9b", "#fffcce00");
    radiance(301, 37, 44, 44, "#fff5c9a4", "#fffacc00");
    for (let [x, y, k] of [
      [212, 31, 0.83],
      [192, 23, 0.58],
      [438, 52, 0.56],
    ]) {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.lineCap = "round";
      g.lineWidth = 2.2;
      g.strokeStyle = "#78939bba";
      g.stroke(new Path2D("M-8 -3 Q-3 -3 0 1 Q3 -4 8 -4"));
      g.restore();
    }
    g.save();
    g.globalAlpha = 0.43;
    for (let i = 0; i < 40; i++) {
      const x = rnd() * 604,
        y = 71 + Math.sin(0.032 * x) * 7 + rnd() * 15;
      oval(x, y, 13, 8, "#8ec689");
    }
    g.restore();
    for (let i = 0; i < 110; i++) {
      let x = rnd() * 625 - 14,
        y = 87 + Math.sin(0.026 * x) * 9 + Math.cos(0.086 * x) * 5 + rnd() * 22,
        r = 7 + rnd() * 10;
      oval(x, y + 3, r * 1.27, r, "#729f47");
      oval(x - r * 0.1, y - 0.22 * r, r * 1.15, r * 0.67, "#9fbe40");
      oval(x - r * 0.3, y - r * 0.49, r * 0.77, r * 0.43, "#c0d557");
      oval(x - r * 0.58, y - r * 0.67, r * 0.31, r * 0.16, "#ecf69878");
    }
    radiance(306, 130, 299, 96, "#fffaab96", "#fffb8900");
    radiance(0, 169, 174, 85, "#5f8c2a99", "#4c801600");
    radiance(594, 167, 159, 87, "#4c812999", "#4c801600");
    radiance(312, 300, 332, 73, "#5f982a85", "#63931800");
    for (let k = 0; k < 340; k++) {
      let x = rnd() * 603,
        y = 121 + rnd() * 160,
        r = 0.68 + (y - 121) / 180 + rnd() * 0.92;
      let ink = ["#e9f37b7a", "#7d9d1b38", "#ffe86e7a", "#5ca3263f"][k % 4];
      oval(x, y, 4 * r, 1.2 * r, ink);
      if (k % 7 === 0) oval(x + 3 * r, y - 1.6 * r, 3 * r, r * 0.8, ink);
      if (k % 5 === 0) {
        g.save();
        g.translate(x, y);
        g.scale(0.38 * r, 0.38 * r);
        path("M-10 3 Q-10 0 -17 -4 Q-8 -4 -4 0 Q-6 -5 -10 -9 Q-1 -9 1 -1 Q6 -8 11 -7 Q7 -1 7 3Z", ink);
        g.restore();
      }
    }
    for (let [x, y, w] of [
      [94, 207, 61],
      [241, 187, 63],
      [354, 187, 62],
      [496, 211, 66],
    ]) {
      radiance(x, y, w, 15, "#51601e92", "#686d0200");
      radiance(x, y + 2, w * 0.76, 7, "#54341590", "#654c1200");
    }
  }

  save("lawn", c);
}
lawn();

// 左侧麦穗与收益区叶片在场景中水平镜像，减少重复像素。
paint("grain", 84, 57, (g, path, oval, grad, glow, glint, leaf) => {
  path("#ffd48a", "M27 13 Q43 37 76 39 Q79 43 75 42 Q43 40 27 13");
  for (let [x, y, angle, k] of [
    [35, 23, -1.81, 0.67],
    [45, 31, -1.06, 0.62],
    [45, 32, -2.39, 0.6],
    [58, 36, -0.95, 0.62],
    [59, 38, -2.78, 0.59],
  ]) {
    leaf(x, y, angle, k, "#ffce80", "#ffebad");
  }
  glint(12, 33, 5, "#ffe19e");
  oval(66, 21, 2.3, 2.3, "#ffecb6");
});

paint("leaves", 300, 147, (g, path, oval, grad, glow, glint, leaf) => {
  g.beginPath();
  g.roundRect(3, 3, 594, 137, 19);
  g.clip();
  glow(300, 25, 282, 87, "#fffadcaa", "#fffdec00");
  for (let [x, y, ang, k] of [
    [-5, 104, 0.03, 1.47],
    [2, 135, -0.17, 1.7],
    [15, 142, 0.32, 1.5],
    [50, 146, 0.16, 1.1],
    [57, 145, 0.62, 1.13],
  ]) {
    leaf(x, y, ang, k, "#afc87399", "#c3d58b9c");
  }
  glint(33, 29, 7, "#c1d189");
  glint(45, 49, 4, "#b5c978");
});

paint("paid", 126, 115, (g, path, oval, grad, glow, glint, leaf) => {
  glow(65, 89, 52, 9, "#b988485f", "#c8914a00");
  for (let [u, v, theta, k] of [
    [39, 82, -2, 0.97],
    [44, 79, -1.53, 1.04],
    [88, 82, 0.27, 0.93],
    [86, 84, -0.16, 1.06],
  ]) {
    leaf(u, v, theta, k, "#8eaa50", "#c1cc74", "#a4a059");
  }
  oval(64, 58, 33, 33, "#718d4e");
  oval(64, 55, 32, 32, "#d5dfaa");
  oval(64, 55, 29, 29, grad(27, 82, "#bbd87d", "#91bb64"));
  g.lineWidth = 8.2;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = "#6d9649";
  g.stroke(new Path2D("M49 57 L59 67 L79 46"));
  g.strokeStyle = "#fff9d8";
  g.stroke(new Path2D("M49 55 L59 65 L79 44"));
});

paint("pile", 126, 115, (g, path, oval, grad, glow, glint, leaf) => {
  glow(63, 59, 64, 54, "#ffd057aa", "#ffdc6300");
  glow(62, 95, 62, 12, "#af64168c", "#cc933400");
  leaf(41, 85, -2.1, 0.98, "#579d46", "#a2cb5c", "#727931");
  leaf(95, 89, 0.29, 0.95, "#579d46", "#a7ce5c", "#7c7932");
  leaf(100, 88, -0.3, 0.89, "#68aa43", "#c0db57", "#6b7832");
  function stack(cx, cy, r, count) {
    for (let j = 0; j < count; j++) {
      g.save();
      g.translate(cx, cy - j * 9);
      g.scale(r / 25, r / 25);
      path(grad(-6, 9, "#ffce4e", "#ffb020", "#ed790b"), "M-25 -3 L-25 4 C-25 15 25 15 25 4 L25 -3Z", "#99501e", 1.8);
      for (let ix of [-18, -13, -6, 4, 15, 20]) {
        let ih = ix * ix * 0.012;
        g.fillStyle = ix === -13 || ix === -6 ? "#fff485" : "#dc770b";
        g.fillRect(ix, 5 - ih, 2.6, 5);
      }
      g.beginPath();
      g.ellipse(0, -3, 25, 8, 0, 0, 6.29);
      g.fillStyle = "#ffdd59";
      g.fill();
      g.strokeStyle = "#ac5b19";
      g.lineWidth = 1.8;
      g.stroke();
      oval(-1, -3, 20, 5.2, "#f7a22c");
      oval(-1, -2, 18, 4.3, "#ffd348");
      oval(-13, -6, 7, 1.5, "#fff9bd", -0.2);
      g.restore();
    }
  }
  stack(82, 82, 24, 4);
  stack(40, 86, 26, 6);
  glint(82, 22, 11, "#f6ac14");
  glint(82, 22, 6, "#fff8b1");
  glint(112, 44, 5, "#edaa31");
  glint(12, 22, 6, "#f7ae1c");
  glint(30, 46, 8, "#fffbe8");
  glint(97, 58, 7, "#fffbe8");
});

paint("tag", 168, 58, (g, path, oval, grad, glow) => {
  g.lineJoin = "round";
  const w = 168,
    m = w / 2;
  let base =
    "M19 9 H" +
    (m - 9) +
    " l7 -6 q2 -2 4 0 l7 6 H" +
    (w - 19) +
    " q17 0 17 17 v9 q0 17 -17 17 H19 q-17 0 -17 -17 v-9 Q2 9 19 9Z";
  g.save();
  g.translate(0, 3);
  path("#7b522f83", base, "#7b522f83", 2);
  g.restore();
  path(grad(6, 52, "#fffef1", "#fff3cd"), base, "#b58a4b", 2);
});

paint("gloss", 294, 98, (g, path, oval, grad, glow, glint) => {
  const r = 23,
    w = 294,
    h = 98;
  g.beginPath();
  g.roundRect(4, 4, w - 8, h - 15, r);
  g.clip();
  path(grad(1, h * 0.54, "#fff8be8a", "#ffedb428"), "M0 0 H" + w + " V30 Q" + w * 0.51 + " 55 0 34Z");
  g.beginPath();
  g.roundRect(7, 7, w - 14, h - 21, 17);
  g.strokeStyle = grad(6, h - 14, "#fff7b8bd", "#ffe27c22");
  g.lineWidth = 3;
  g.stroke();
});
paint("beam", 128, 98, (g, fill) => {
  const h = 98;
  g.transform(1, 0, -0.51, 1, 52, 0);
  const v = g.createLinearGradient(0, 0, 69, 0);
  v.addColorStop(0, "#fffee400");
  v.addColorStop(0.54, "#fffec880");
  v.addColorStop(0.61, "#ffffde9a");
  v.addColorStop(1, "#ffffcc00");
  g.fillStyle = v;
  g.fillRect(0, 0, 69, h);
  g.fillStyle = "#ffffeb59";
  g.fillRect(59, 0, 6, h);
});

for (const [kind, id] of ["star", "flare", "dust"].entries()) {
  const dim = kind === 2 ? 18 : 52;
  paint(id, dim, dim, (g, path, oval, grad, glow, glint) => {
    let q = dim / 2;
    if (kind === 2) {
      glow(q, q, 9, 9, "#ffe888ee", "#ffb40000");
      oval(q, q, 4, 4, "#ffa016");
      oval(q, q, 2.85, 2.85, "#fffde6");
    } else {
      glow(q, q, q, q, "#fffde1fd", kind ? "#ffd24d00" : "#ffc54c00");
      g.save();
      g.translate(q, q);
      let shape = "M0 -18 Q2.3 -3 15 0 Q2.3 3.2 0 18 Q-2.6 3.2 -15 0 Q-2.4 -3 0 -18";
      g.lineJoin = "round";
      path(grad(-11, 15, "#fffac1", "#fffffc", "#fff183"), shape, kind ? "#ffb512" : "#fff092", kind ? 1.65 : 1.25);
      glint(0, 0, 13, "#fffffc");
      g.restore();
    }
  });
}
