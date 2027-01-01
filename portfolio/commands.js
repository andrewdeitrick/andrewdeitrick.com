// Seconds from the hands settling on the keyboard. Text and keys share
// the same clock. Half a machine sits down and asks the obvious question.
export const question='whoami';
export const keystrokes=[
  ['w',.36],['h',.58],['o',.75],['a',1.04],['m',1.22],['i',1.38],['Enter',1.9]
].map(([key,at])=>({key,at}));

export const answerAt=keystrokes.at(-1).at+.115;
export const endTime=answerAt+.305;
