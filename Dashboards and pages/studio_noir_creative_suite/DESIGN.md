---
name: Studio Noir Creative Suite
colors:
  surface: '#0f131b'
  surface-dim: '#0f131b'
  surface-bright: '#353941'
  surface-container-lowest: '#0a0e15'
  surface-container-low: '#181c23'
  surface-container: '#1c2027'
  surface-container-high: '#262a32'
  surface-container-highest: '#31353d'
  on-surface: '#dfe2ec'
  on-surface-variant: '#cac4d4'
  inverse-surface: '#dfe2ec'
  inverse-on-surface: '#2d3038'
  outline: '#948e9d'
  outline-variant: '#494552'
  surface-tint: '#cebdff'
  primary: '#cebdff'
  on-primary: '#381385'
  primary-container: '#a78bfa'
  on-primary-container: '#3c1989'
  inverse-primary: '#674bb5'
  secondary: '#45dfa4'
  on-secondary: '#003825'
  secondary-container: '#00bd85'
  on-secondary-container: '#00452e'
  tertiary: '#eec200'
  on-tertiary: '#3c2f00'
  tertiary-container: '#bd9900'
  on-tertiary-container: '#413300'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e8ddff'
  primary-fixed-dim: '#cebdff'
  on-primary-fixed: '#21005e'
  on-primary-fixed-variant: '#4f319c'
  secondary-fixed: '#68fcbf'
  secondary-fixed-dim: '#45dfa4'
  on-secondary-fixed: '#002114'
  on-secondary-fixed-variant: '#005137'
  tertiary-fixed: '#ffe083'
  tertiary-fixed-dim: '#eec200'
  on-tertiary-fixed: '#231b00'
  on-tertiary-fixed-variant: '#574500'
  background: '#0f131b'
  on-background: '#dfe2ec'
  surface-variant: '#31353d'
typography:
  display-lg:
    fontFamily: Outfit
    fontSize: 3rem
    fontWeight: '600'
    lineHeight: 3.5rem
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Outfit
    fontSize: 2.25rem
    fontWeight: '600'
    lineHeight: 2.75rem
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Outfit
    fontSize: 2rem
    fontWeight: '600'
    lineHeight: 2.5rem
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Outfit
    fontSize: 1.5rem
    fontWeight: '600'
    lineHeight: 2rem
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Outfit
    fontSize: 1.25rem
    fontWeight: '500'
    lineHeight: 1.75rem
  headline-sm:
    fontFamily: Outfit
    fontSize: 1.125rem
    fontWeight: '500'
    lineHeight: 1.5rem
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 1rem
    fontWeight: '400'
    lineHeight: 1.6rem
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 0.875rem
    fontWeight: '400'
    lineHeight: 1.4rem
  body-sm:
    fontFamily: Hanken Grotesk
    fontSize: 0.75rem
    fontWeight: '400'
    lineHeight: 1.2rem
  label-md:
    fontFamily: Hanken Grotesk
    fontSize: 0.875rem
    fontWeight: '600'
    lineHeight: 1.25rem
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Hanken Grotesk
    fontSize: 0.75rem
    fontWeight: '600'
    lineHeight: 1rem
    letterSpacing: 0.02em
  label-xs:
    fontFamily: Hanken Grotesk
    fontSize: 0.6875rem
    fontWeight: '700'
    lineHeight: 0.875rem
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

## Brand & Style

This design system delivers an elevated, distraction-free digital workplace engineered for high-intensity 2D animation, motion design, and visual storytelling workflows. Built specifically for long production sessions, the aesthetic blends the refined discipline of a precision creative suite with the tactile delight of boutique animation tools.

The visual style unites dark-mode minimalism, atmospheric depth, and controlled electric accents:
- **Atmospheric Charcoal Foundations**: Recessed deep surfaces eliminate eye strain during multi-hour framing and color grading tasks.
- **Architectural Line Work**: Razor-thin structural borders articulate workspace panels without dense shadows or heavy dividers.
- **Vibrant Functional Accents**: Sparing deployment of saturated studio colors—anchored by a core soft lilac identity—guides attention straight to keyframe markers, active tooling, and playback status.
- **Clarity Without Coldness**: Geometric headline typography injects creative confidence while maintaining rigorous ergonomic clarity across dense timelines and inspector panels.

## Colors

The color palette is calibrated around a specialized luminance tiering system designed to preserve color fidelity during media evaluation.

### Core Tonal Hierarchy
- **Canvas Root (`#0F131A`)**: Deepest recessed foundation used for canvas boundaries, letterboxing, and ambient viewports.
- **Surface Layer 1 (`#18202C`)**: Base container color for sidebars, inspector docks, and timeline rails.
- **Surface Layer 2 (`#1F2937`)**: Elevated popovers, cards, context menus, and active tool drawers.
- **Border Subtle (`#263142`)**: Neutral structural stroke providing separation across adjacent containers.

### Accent Roles
- **Primary Accent (`#A78BFA` - Soft Lilac)**: Signifies primary selections, timeline playheads, and active component focus states.
- **Secondary Accent (`#34D399` - Fresh Mint)**: Applied to rendering states, successful asset exports, audio wave highlights, and positive validation.
- **Tertiary Accent (`#FACC15` - Electric Yellow)**: Marks keyframes, in-progress tasks, and warning alerts.
- **Warm Accent (`#F97316` - Warm Orange)**: Reserved for non-destructive critical actions, live streaming indicators, and recording markers.

### Text Contrast Tiers
- **Text High-Contrast (`#F1F5F9`)**: Primary readability standard for frame numbers, tool names, and primary inputs.
- **Text Muted Slate (`#94A3B8`)**: Secondary annotations, hotkey shortcuts, and inactive tab labels.

## Typography

The type system balances expressive display shapes with surgical legibility.

- **Headline Hierarchy (`Outfit`)**: Geometric precision gives project viewports, sequence headers, and modal titles a clean, contemporary presence. Reduced letter tracking at large scales prevents visual drift.
- **Interface & Tool Hierarchy (`Hanken Grotesk`)**: Implements an open aperture and tall x-height, rendering numeric coordinates, timeline markers, and parameter names crisply even at small sizing (`0.75rem` - `0.875rem`).
- **Tabular Alignment**: Numeric layers (timecodes, scrub inputs, frame counts) should enable monospace figure spacing (`font-variant-numeric: tabular-nums`) to avoid layout jitter during active scrubbing and playback.

## Layout & Spacing

The layout model is architected around a fluid studio grid optimized for dynamic multi-pane splitting and modular docking:

### Studio Viewport Grid
- **Desktop (1024px and above)**: 12-column dynamic grid with collapsible inspector rails. Gutter scale expands to `1.5rem`, providing breathability between sequence hierarchies, asset bins, and toolbars.
- **Tablet (768px - 1023px)**: 8-column layout. Inspector palettes fold into slide-over drawers with touch-friendly hit areas.
- **Mobile (< 768px)**: 4-column compact flow. Dedicated to media review, shot approvals, and storyboard viewing with unified bottom-sheet navigation.

### Rhythm and Density
- **Micro Spacing (`space-xs`, `space-sm`)**: Reserved strictly for dense inspector rows, tool icon groups, and timeline ruler notches.
- **Component Spacing (`space-md`, `space-lg`)**: Forms the default padding inside project cards, floating action islands, and modal containers.
- **Macro Spacing (`space-xl`, `space-2xl`)**: Governs structural dashboard partitions and canvas boundaries.

## Elevation & Depth

To preserve color integrity and prevent visual noise over long shifts, this design system rejects heavy dark drop shadows in favor of precise tonal layering and luminous hairpins:

- **Recessed Tier (Level 0)**: `#0F131A` background; native stage viewports and inactive timeline backing.
- **Base Dock Tier (Level 1)**: `#18202C` surface with a continuous `1px` outline of `#263142`. Used for persistent docks, menu bars, and sidebars.
- **Floating Island Tier (Level 2)**: `#1F2937` surface; raised preview cards, popovers, and timeline playhead HUDs. Reinforced by an ambient shadow (`box-shadow: 0 12px 24px -6px rgba(0, 0, 0, 0.45)`).
- **Active Focus & Modals (Level 3)**: Overlay panels featuring `#1F2937` tinted with a `2%` primary lilac overlay and a delicate outer glow (`0 0 0 1px #A78BFA, 0 16px 32px -8px rgba(167, 139, 250, 0.15)`).

## Shapes

The shape system adopts a balanced geometry where structural surfaces maintain disciplined control, while interactive controls invite engagement:

- **Standard Containers (`roundedness: 2` = 0.5rem / 8px)**: Applied to project cards, property inspector modules, color pickers, and tool shelves.
- **Nested Inner Surfaces (`rounded-sm` = 0.25rem / 4px)**: Nested chips, input fills, and timeline keyframe blocks.
- **Pill Shape Overrides (`rounded-full`)**: Strictly reserved for primary interactive triggers, action badges, player controls, and status pills.

## Components

### Buttons & Quick Actions
- **Primary Action**: Pill-shaped (`rounded-full`), filled with `#A78BFA`, paired with dark charcoal text (`#0F131A`) in `label-md`. Active states leverage subtle brightness shifts without size distortion.
- **Secondary Tool**: Bordered with `#263142`, filled with translucent surface `#1F2937`, text colored `#F1F5F9`. Hover activates a `#A78BFA` border stroke.
- **Ghost Transport**: Zero border; transparent fill with muted icon states (`#94A3B8`). On hover, transitions to high-contrast white text with soft `#18202C` background pill.

### Chips & Badges
- **Status Pills**: Fully rounded pill envelopes with a semi-transparent base (`15%` opacity) and high-luminance text. 
  - Ready/Rendered: `#34D399` text on `rgba(52, 211, 153, 0.15)`.
  - In Progress: `#FACC15` text on `rgba(250, 204, 21, 0.15)`.
  - Review / Stage: `#F97316` text on `rgba(249, 115, 22, 0.15)`.

### Cards & Asset Tiles
- **Shot & Asset Cards**: Framed in `#263142` at `0.5rem` radius on `#18202C` base. Thumbnails feature fixed 16:9 aspect ratios with an embedded status badge in the upper right. Hover elevates the card boundary to `#A78BFA` with zero card transform to prevent canvas displacement.

### Input Fields & Scrubbers
- **Numeric Property Inputs**: Compact `0.25rem` roundedness, `#0F131A` inner fill with `#263142` border. Typography is set to `body-sm` using tabular numbers. Active scrub states display an accent track glow in `#A78BFA`.
- **Text Inputs**: Crisp `#F1F5F9` text, `#94A3B8` placeholder. Focus triggers a `1px` crisp ring in `#A78BFA`.

### Checkboxes & Radio Elements
- **Selection Controls**: Formed with `0.25rem` corners for checkboxes and fully circular radios. Inactive border is `#263142`. Selected state applies a solid `#A78BFA` fill with `#0F131A` checkmark/indicator.

### Timeline Rails & Playheads (Studio Specific)
- **Timeline Ruler**: `#0F131A` background with `#263142` tick marks. Keyframe indicators use `0.25rem` diamonds filled with `#FACC15`.
- **Playhead**: Vertical `1px` spine in `#A78BFA` ending in a rounded pill marker showing active frame index.