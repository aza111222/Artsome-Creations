/* eslint-disable @next/next/no-img-element -- small local SVGs need no image optimisation */

export function Logo({ width }: { width: number }) {
  const height = Math.round(width * LOGO_RATIO);
  return (
    <>
      <img className="logo-light" src="/brand/logo-for-light.svg" alt="Artsome Creations" width={width} height={height} />
      <img className="logo-dark" src="/brand/logo-for-dark.svg" alt="Artsome Creations" width={width} height={height} />
    </>
  );
}

// Height divided by width of the logo artwork's viewBox.
const LOGO_RATIO = 316 / 940;

export function BearMark() {
  return <img src="/brand/bear-icon.svg" alt="Artsome Creations" width={40} height={40} />;
}
