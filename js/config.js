'use strict';
/* =============================== 1. CONFIG =============================== */
const CONFIG = {
  gameName: 'Polesitter',
  apiBase: 'https://polesitter-api.vercel.app/api',  // set to your deployed API, for example https://polesitter-api.vercel.app/api
  secondsPerPrompt: 20,                    // keep in step with the server
  animSecondsAtBaseTime: 1.26,             // animation length is proportional to sector time / base time
  storageKey: 'polesitter.v2'
};
const SECTORS = 7;
const RANKS = [                            // names only; the server does the ranking
  ['Pole position'], ['Podium'], ['Points finish'], ['Midfield'], ['Backmarker']
];
