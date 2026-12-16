// 原画中的坐标只用于分层取样。所有投影、木纹、题字、五金和台阶均取自同一张村口原稿。
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const cwd = fileURLToPath(new URL('../../source/rendered2d/production/cartoon-v1/masters/', import.meta.url));
const magick = (...args) => execFileSync(process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick',
    args.map(String), { cwd });
const source = 'palisade-village-reference.png';
const canvas = '1859x846';
assert.equal(magick('identify', '-format', '%wx%h', source).toString(), canvas);

const mask = (path, bleed = 0, operation = 'DstIn') => [
    '(', '-size', canvas, 'xc:none', '-fill', 'white', '-stroke', bleed ? 'white' : 'none',
    '-strokewidth', bleed, '-draw', `path '${path}'`, ')', '-compose', operation, '-composite'
];
const slice = (name, crop, ...masks) => magick(source, '-alpha', 'on', ...masks.flat(),
    '-crop', crop, '+repage', '-strip', '-depth', '8', `PNG32:palisade-${name}.png`);

// 以门缝为中心，石拱正面、两侧纵深以及门槛都留在 Structure 上。
const arch = `M609 577 L615 539 Q617 526 627 519 L640 462 Q644 445 656 440
    L657 392 L659 388 Q654 384 656 349 Q635 346 641 314
    Q646 288 656 271 Q662 256 682 256 Q694 226 722 205
    Q743 181 769 173 Q776 159 821 146 Q831 136 871 132
    Q873 117 928 117 Q986 117 988 132 Q1028 136 1037 146
    Q1072 154 1087 173 Q1110 181 1135 210 Q1164 230 1174 256
    Q1197 255 1203 275 Q1215 305 1216 323 Q1218 346 1200 349
    L1199 384 L1196 388 Q1201 393 1199 441 Q1214 445 1217 461
    L1229 521 Q1241 527 1244 568 L1247 581 Q1243 596 1217 600
    L1180 602 L1168 599 L1154 605 L1144 601 L1135 604 L1103 601
    Q1101 607 1078 605 L773 605 Q753 605 751 599 L702 603
    L689 600 L675 604 L660 600 L646 602 Q609 600 609 577 Z`;
const opening = `M774 549 L774 393 C781 331 853 293 927 293
    C1005 293 1071 331 1079 393 L1079 549 Q1079 559 1070 559
    L783 559 Q774 559 774 549 Z`;
const body = '652x498+602+110';
slice('gate-closed', body, mask(arch));
slice('gate-frame', body, mask(arch), mask(opening, 0, 'DstOut'));
// GATE.lh 门扇相对门架的矩形为 (61.6,65.22,120,105.1) / (243.2,185.6)。
// 向内拱背面多采样 7 像素，保证门扇关闭时半透明边缘下方也有纹理。
slice('gate-doors', '322x282+767+285', mask(opening, 14));

// 牌底切到原画的柱帽交界处，两幅题字保留各自的原始尺寸和朝向。
slice('wenming', '376x192+160+271', mask(`M179 371 Q157 365 163 343 Q168 321 188 317
    Q198 289 222 289 Q241 290 245 305 L266 304 L312 292 Q316 273 347 273
    Q382 273 386 290 L434 303 L458 304 Q464 288 482 289 Q507 289 512 315
    Q537 321 534 349 Q534 366 517 372 L517 427 Q516 448 489 450
    Q486 460 474 460 L216 460 Q206 460 202 451 Q179 448 179 430 Z`));
slice('friendship', '366x192+1342+271', mask(`M1362 372 Q1343 362 1345 340 Q1347 321 1369 317
    Q1371 293 1397 290 Q1415 289 1422 305 L1442 305 L1491 293 Q1494 273 1525 273
    Q1559 273 1561 291 L1606 304 L1628 306 Q1635 290 1654 290 Q1674 290 1681 317
    Q1703 321 1705 343 Q1707 366 1688 372 L1688 424 Q1688 447 1666 450
    Q1661 461 1650 460 L1397 460 Q1386 460 1382 450 Q1362 445 1362 426 Z`));

// 从西侧取一段无字栏杆，东侧在 Laya 中镜像。保留石基和末段折角。
// 内端伸到石柱背后，不能越过门轴。上沿在牌匾遮住的柱帽位置沿亮边取样。
const fence = `M0 432 L23 420 Q36 415 74 425 Q85 428 84 445 Q119 443 186 457
    L193 450 L201 452 L208 461 L265 461 L264 475 Q341 448 438 474 L438 461
    L480 461 L491 452 L503 448 L511 455 L577 430 Q571 410 585 404
    L615 392 Q626 389 659 402 L659 443 Q646 444 642 464 L631 522
    Q619 527 618 540 L611 576 L577 583 L521 597
    L484 602 L477 599 L451 602 L432 598 L397 600 L355 601 L315 598
    L267 598 L244 594 L190 594 L143 589 L99 584 L62 581 L34 574 L8 577 L0 574 Z`;
const gaps = `M100 482 L117 484 L117 517 L101 514 Z M137 487 L146 489 L146 522 L137 519 Z
    M174 494 L184 497 L186 527 L174 525 Z M260 508 L267 507 L267 530 L260 534 Z
    M287 502 L299 500 L299 530 L287 531 Z M321 499 L336 499 L336 530 L321 530 Z
    M361 499 L375 500 L375 531 L361 530 Z M399 502 L411 504 L411 531 L399 530 Z
    M433 508 L442 510 L442 529 L433 532 Z M510 499 L520 495 L520 523 L510 525 Z
    M544 484 L550 482 L550 515 L544 518 Z M575 473 L580 471 L580 508 L575 510 Z`;
// 牌下缺失的柱帽顶面复用同一张图里最左端的完整柱帽。仅从背后补齐遮挡区。
const cap = 'M0 432 L23 420 Q36 415 74 425 Q85 428 84 445 L76 446 L54 461 L0 458 Z';
const fillCap = x => ['(', source, '-alpha', 'on', ...mask(cap), '-crop', '85x47+0+416',
    '+repage', '-resize', '69x36!', ')', '-geometry', `+${x}+440`, '-compose', 'DstOver', '-composite'];
// 两处花丛各在对应牌匾的左柱下。西段花丛背后的石基取自原图东段未遮挡的对称位置。
const pink = `M131 593 L137 579 L147 582 Q151 564 168 567 Q183 544 195 568
    Q207 564 208 584 L222 581 L238 595 L231 609 L216 611 L197 619 L179 622
    L166 614 L152 615 L133 610 Z`;
const ivory = `M1343 601 L1354 590 L1366 591 L1368 582 L1377 580 L1386 587
    Q1384 566 1401 571 Q1410 554 1424 567 L1436 573 L1457 568 L1451 587
    L1466 592 L1452 609 L1434 613 L1416 626 L1405 620 L1391 623 L1376 614
    L1363 617 Z`;
slice('west-flowers', '130x88+116+545', mask(pink));
slice('east-flowers', '160x88+1324+547', mask(ivory));
slice('stone-wing', '692x244+0+385',
    ['(', source, '-flop', '-alpha', 'on', ...mask(pink, 3), ')', '-compose', 'Over', '-composite'],
    mask(fence), mask(gaps, 0, 'DstOut'), fillCap(190), fillCap(442));
