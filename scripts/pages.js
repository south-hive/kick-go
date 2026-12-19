'use strict';

// These pages used to be flat files. Render and Pages support the same old links.
const legacyPages = ['alkkagi', 'battleship', 'flight', 'lobby', 'robots'];
const releasePages = ['index.html', ...legacyPages.map(name => name + '/index.html')];

module.exports = { legacyPages, releasePages };
