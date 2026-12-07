/**
 * SVG displacement map used by `.glass-liquid` on Chromium (Android Chrome, Edge, Samsung
 * Internet): the backdrop is bent near the edges like light through a thick glass lens, while
 * the centre stays undistorted (neutral 50% grey in the map). Other browsers ignore it and
 * fall back to the plain frosted blur.
 */
const MAP = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><defs><linearGradient id='r' x2='1'><stop offset='0' stop-color='#000'/><stop offset='1' stop-color='#f00'/></linearGradient><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='#000'/><stop offset='1' stop-color='#0f0'/></linearGradient><filter id='b' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='5'/></filter></defs><rect width='100' height='100' fill='url(#r)'/><rect width='100' height='100' fill='url(#g)' style='mix-blend-mode:screen'/><rect x='9' y='16' width='82' height='68' rx='18' fill='#808000' filter='url(#b)'/></svg>`;

export function LiquidFilter() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} focusable="false">
      <defs>
        <filter id="pipo-liquid" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage href={`data:image/svg+xml;utf8,${encodeURIComponent(MAP)}`} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="16" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Runs before first paint (inlined in <head>) so the page never flashes the wrong style:
 * - `no-glass` when the user turned glass effects off on this device
 * - `liquid-refraction` on Chromium, which can apply SVG filters to backdrops
 */
export const GLASS_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;if(localStorage.getItem('pipo:glass')==='off'){d.classList.add('no-glass');return}var b=navigator.userAgentData&&navigator.userAgentData.brands;if(b&&b.some(function(x){return /Chromium/.test(x.brand)})&&!matchMedia('(prefers-reduced-transparency: reduce)').matches){d.classList.add('liquid-refraction')}}catch(e){}})();`;
