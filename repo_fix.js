const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repo.ts', 'utf8');
const fixedBlock = fs.readFileSync('repo_fix.txt', 'utf8');

const startMarker = 'export async function listSubscriptions';
const endMarker = 'export async function removeClient';
const startIdx = code.indexOf(startMarker);
const endIdx = code.indexOf(endMarker, startIdx);

if (startIdx !== -1 && endIdx !== -1) {
    code = code.substring(0, startIdx) + fixedBlock + '\n' + code.substring(endIdx);
    fs.writeFileSync('src/lib/db/repo.ts', code);
    console.log('Fixed repo.ts');
} else {
    console.log('Could not find markers');
}
