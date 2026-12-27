// The recordings of js/audio.js. All are CC0, see CREDITS.md. They are fetched one after another after the first click and never waited for:
// without them (offline, or the page opened as a file) js/audio.js uses what js/soundbank.js makes, or leaves the crowd and the birds out.
{ globalThis.G ??= {};
const NAMES = ['squeal', 'squeal2', 'crash', 'crash2', 'debris', 'gravel', 'crowd', 'cheer', 'scrape', 'wrench', 'birds'], LOOPS = { squeal: .3, squeal2: .3, gravel: .35, scrape: .3, crowd: 1.2, birds: .8 }, got = {}; let going = null;
// The end of a loop is laid over its beginning (n seconds), after cutting off the silence that mp3 adds at both ends
const close = (ctx, b, sec) => { const r = b.sampleRate, cut = Math.round(.06 * r), f = Math.round(sec * r), n = b.length - 2 * cut - f, o = ctx.createBuffer(b.numberOfChannels, n, r); for (let c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(G.SoundBank.join(b.getChannelData(c).slice(cut, cut + n + f), f)); return o; };
G.SoundClips = { got, NAMES, load(ctx, base = 'data/sound/') { return going ||= (async () => { if (globalThis.location?.protocol === 'file:' || !globalThis.fetch) return got; for (const k of NAMES) try { const r = await fetch(base + k + '.mp3', { priority: 'low' }); if (r.ok) { const b = await ctx.decodeAudioData(await r.arrayBuffer()); got[k] = LOOPS[k] ? close(ctx, b, LOOPS[k]) : b; } } catch {} return got; })(); } };
}
