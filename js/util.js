{ globalThis.G ??= {};
G.rng = seed => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
G.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
G.wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a)); }
