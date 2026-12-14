import {
  AudioLines,
  Boxes,
  Brush,
  Camera,
  Clapperboard,
  Contrast,
  Eraser,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  Mountain,
  Music,
  Palette,
  Pencil,
  PencilLine,
  PenTool,
  Scissors,
  Shapes,
  Sparkles,
  Type,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { TaskPart } from "@/lib/tasks";

/**
 * The icon library for tasks: only icons that fit the studio's work (drawing, animation, colour, sound, editing).
 * To offer a new icon, import it above and add it here; nothing else changes.
 */
export const TASK_ICONS = {
  sketch: PencilLine,
  draw: Pencil,
  ink: PenTool,
  paint: Brush,
  color: Palette,
  shade: Contrast,
  clean: Eraser,
  frames: Film,
  animate: Clapperboard,
  video: Video,
  cut: Scissors,
  sound: AudioLines,
  music: Music,
  voice: Mic,
  background: Mountain,
  image: ImageIcon,
  layers: Layers,
  shapes: Shapes,
  effects: Sparkles,
  text: Type,
  model: Boxes,
  camera: Camera,
} satisfies Record<string, LucideIcon>;

export type TaskIconKey = keyof typeof TASK_ICONS;

// First match wins: word in the task name, then the icon it gets.
const BY_WORD: [RegExp, TaskIconKey][] = [
  [/sketch|rough sketch|thumbnail|storyboard/i, "sketch"],
  [/ink|line ?art|outline/i, "ink"],
  [/colou?r|palette/i, "color"],
  [/shad|light|render/i, "shade"],
  [/clean/i, "clean"],
  [/sfx|sound|audio|foley/i, "sound"],
  [/music|score/i, "music"],
  [/voice|dub|record/i, "voice"],
  [/vfx|effect|particle|magic/i, "effects"],
  [/edit|cut|trim|compos/i, "cut"],
  [/animat|frame|motion|tween/i, "frames"],
  [/background|bg|environment|scene|layout/i, "background"],
  [/text|title|caption|subtitle|type/i, "text"],
  [/3d|model|rig/i, "model"],
  [/camera|shot/i, "camera"],
  [/paint|brush|texture/i, "paint"],
  [/draw|design|illustrat|character|prop/i, "draw"],
];

const BY_PART: Record<TaskPart, TaskIconKey> = { character: "draw", background: "background", overall: "layers" };

/** The icon of a task: picked from its name, else from its Part. */
export function taskIconKey(name: string, part: TaskPart | undefined): TaskIconKey {
  for (const [word, key] of BY_WORD) if (word.test(name)) return key;
  return part ? BY_PART[part] : "layers";
}

export const isTaskIconKey = (key: string | null | undefined): key is TaskIconKey => key != null && key in TASK_ICONS;

/** The icon of a task: the one the Owner picked, else the default from its name / Part. */
export const taskIcon = (name: string, part: TaskPart | undefined, picked?: string | null): LucideIcon =>
  TASK_ICONS[isTaskIconKey(picked) ? picked : taskIconKey(name, part)];
