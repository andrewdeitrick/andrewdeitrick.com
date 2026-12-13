// Seconds from the hands settling on the keyboard. Text and keys share
// the same clock, including the two distinct presses of Return.
export const keystrokes=[
  ['c',.33],['d',.605],[' ',.76],
  ['p',1.015],['r',1.16],['o',1.315],['j',1.48],['e',1.64],
  ['c',1.925],['t',2.095],['s',2.24],['Enter',2.555],
  ['l',3.11],['s',3.255],['Enter',3.59]
].map(([key,at])=>({key,at}));

export const listAt=keystrokes.at(-1).at+.115;
export const endTime=listAt+.305;
