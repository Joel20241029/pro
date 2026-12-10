import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// From the approved 3×2 source sheet. Normalize the foot, then feather the art inside the round blast radius.
const source = fileURLToPath(new URL("./cloud-source.png", import.meta.url));
const output = fileURLToPath(new URL("./cloud-cels.png", import.meta.url));
const magick = (args, input) => execFileSync(process.env.VILLAGE_MAGICK || "magick", args, { input });
const cell = 512, width = 275, height = 232, foot = 193, radius = width / .85 / 2;
const anchors = [422, 422, 423, 423, 425, 425];
const frames = anchors.map((anchor, index) => {
    const normalized = magick([source, "-crop", `${cell}x${cell}+${index % 3 * cell}+${Math.floor(index / 3) * cell}`, "+repage",
        "-channel", "A", "-level", "4.5%,100%", "+channel", "-filter", "Lanczos", "-resize", `${width}x${height}!`,
        "-background", "none", "-gravity", "north", "-splice", `0x${foot - Math.round(anchor * height / cell)}`,
        "-extent", `${width}x${height}`, "-depth", "8", "rgba:-"]);
    for (let i = 0; i < width * height; i++) {
        const distance = Math.hypot(i % width - width / 2, Math.floor(i / width) - foot);
        normalized[i * 4 + 3] *= Math.max(0, Math.min(1, (radius - distance) / 6));
    }
    return magick(["-size", `${width}x${height}`, "-depth", "8", "rgba:-", "miff:-"], normalized);
});
magick(["miff:-", "-append", "-strip", `PNG32:${output}`], Buffer.concat(frames));
