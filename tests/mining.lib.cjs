// Loads the pure scripts plus js/mining.js from disk for the mining tests.
const L = require('./race.lib.cjs'), vm = require('vm'), fs = require('fs'), path = require('path');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js/mining.js'), 'utf8'), { filename: 'js/mining.js' });
module.exports = L;
