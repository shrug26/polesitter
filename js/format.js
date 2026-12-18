'use strict';
/* Display helpers only. */
const fmt = ms => `${Math.floor(ms/60000)}:${((ms%60000)/1000).toFixed(3).padStart(6,'0')}`;
const fmtS = ms => (ms/1000).toFixed(3);
const LABEL = { P:'Purple sector', G:'Green sector', Y:'Yellow sector', R:'Red sector' };
const EMOJI = { P:'🟪', G:'🟩', Y:'🟨', R:'🟥' };
/* Display only: where an answer sits between common (0) and rare (1). The server does the scoring. */
const rarityOf = share => 1 - Math.min(share / 0.40, 1);
