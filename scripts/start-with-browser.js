#!/usr/bin/env node
// prevent expo from auto-opening a browser (avoids ENOENT when binary not in PATH)
process.env.BROWSER = process.env.BROWSER || 'none';
const { spawn } = require('child_process');
const sub = spawn('npx', ['expo', 'start', ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: true,
    env: process.env,
});
sub.on('exit', (code) => process.exit(code ?? 0));
