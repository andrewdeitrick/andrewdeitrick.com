function ramp(p,start,end) {
  const t=Math.min(1,Math.max(0,(p-start)/(end-start)));
  return t*t*(3-2*t);
}

// The lid and WebGL keyboard share the hinge as their origin. Measure
// the focal length in case widths so both projections match at any size.
export const focalLength=2.7;
export const lidTop=.33;

export function shot(p) {
  const yaw=Math.PI*(1-ramp(p,.355,.725));
  const seated=yaw===0;
  const arc=yaw===Math.PI ? 0 : Math.sin(yaw);
  const approach=ramp(p,.54,.725);
  // Look down on the keys as we pass the hinge. By the time we sit
  // down the glass is square to the camera and the fingers can enter.
  const pitch=(18*arc*(1-approach)+41*approach)*Math.PI/180;
  return {
    yaw,arc,pitch,approach,seated,
    lift:ramp(p,.035,.315),
    pan:ramp(p,.355,.57),
    hide:ramp(p,.398,.535),
    desk:ramp(p,.14,.29),
    // Give the near corner more room on narrow screens.
    recenter:ramp(p,.525,.62),
    pullout:ramp(p,.44,.6)*(1-ramp(p,.61,.725)),
    reach:seated ? ramp(p,.78,.956) : 0,
    typing:ramp(p,.944,.995)
  };
}
