"""Assemble the exact plain-text request for AIArt, without sending a job."""
import argparse
import re
from pathlib import Path

references = Path(__file__).resolve().parents[1] / "references"
general = (references / "aiart-brief.md").read_text(encoding="utf-8")
base, task_heading = general.split("## 本次任务")
blocks = (references / "aiart-motion-cards.md").read_text(encoding="utf-8")
cards = {}
for block in re.split(r"^## ", blocks, flags=re.M)[1:]:
    name, content = block.split(" ", 1)
    if name in cards or not content.strip():
        raise ValueError(name)
    cards[name] = "## " + content.strip()

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("task", type=Path, help="本轮已填妥的人物资料、参考图分工、动作时点和验收要求")
parser.add_argument("cards", nargs="+", choices=list(cards), help="只选这张母稿能用到的动作要求")
args = parser.parse_args()
task = args.task.read_text(encoding="utf-8").strip()
if not task or "## 本次任务" in task or task_heading.strip():
    parser.error("任务不能为空，统一文案末尾只保留一个空的本次任务标题，任务文件无需重复标题")
# Static art keeps the shared identity, palette and framing instructions. Animation
# jobs also need the full sequence, timing and register checks from the same brief.
if set(args.cards) <= {"identity", "portrait"}:
    prefix, sequence = base.split("## 逐帧一致性", 1)
    _, shared = sequence.split("## 同批与返修时保持的约束", 1)
    base = prefix + "## 同批与返修时保持的约束" + shared

print("\n\n".join([base.strip(), *(cards[k] for k in dict.fromkeys(args.cards)), "## 本次任务", task]))
