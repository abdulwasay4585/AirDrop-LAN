const fs = require('fs');
const path = require('path');

const walk = (dir) => {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach((file) => {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) {
            results = results.concat(walk(file));
        } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
            results.push(file);
        }
    });
    return results;
};

const replacements = [
    // Backgrounds
    [/bg-slate-950/g, 'bg-base-black'],
    [/bg-slate-900/g, 'bg-deep-navy'],
    [/bg-slate-800/g, 'bg-surface'],
    [/bg-slate-700/g, 'bg-raised'],
    [/bg-slate-50\/50/g, 'bg-page-white'],
    [/bg-slate-50/g, 'bg-page-white'],
    [/bg-white/g, 'bg-surface-l'],
    [/bg-slate-100/g, 'bg-raised-l'],

    // Borders
    [/border-slate-800/g, 'border-border-d'],
    [/border-slate-700/g, 'border-border-d'],
    [/border-slate-200/g, 'border-border-l'],
    [/border-slate-100/g, 'border-border-l'],
    [/border-slate-50/g, 'border-border-l'],

    // Text
    [/text-slate-900/g, 'text-foreground-l'],
    [/text-slate-800/g, 'text-foreground-l'],
    [/text-slate-700/g, 'text-foreground-l'],
    [/text-slate-600/g, 'text-muted-l'],
    [/text-slate-500/g, 'text-muted-l'],
    [/text-slate-400/g, 'text-muted'],
    [/text-slate-300/g, 'text-muted'],
    [/text-slate-200/g, 'text-foreground'],
    [/text-slate-100/g, 'text-foreground'],
    [/text-white/g, 'text-foreground'],
    [/text-black/g, 'text-foreground-l'],

    // Primary Actions (Indigo / Blue / Cyan)
    [/bg-indigo-900/g, 'bg-teal-d900'],
    [/bg-indigo-600/g, 'bg-teal-600'],
    [/bg-indigo-500/g, 'bg-teal-500'],
    [/bg-indigo-100/g, 'bg-teal-100'],
    [/bg-indigo-50/g, 'bg-teal-50'],
    [/bg-cyan-900/g, 'bg-teal-d900'],
    [/bg-cyan-50/g, 'bg-teal-50'],
    [/bg-cyan-400/g, 'bg-teal-400'],
    [/bg-blue-600/g, 'bg-teal-600'],
    [/bg-blue-50/g, 'bg-teal-50'],
    
    [/text-indigo-600/g, 'text-teal-600'],
    [/text-indigo-500/g, 'text-teal-500'],
    [/text-indigo-400/g, 'text-teal-400'],
    [/text-cyan-600/g, 'text-teal-600'],
    [/text-cyan-500/g, 'text-teal-500'],
    [/text-cyan-400/g, 'text-teal-400'],
    [/text-blue-600/g, 'text-teal-600'],

    [/border-indigo-500/g, 'border-teal-500'],
    [/border-indigo-400/g, 'border-teal-400'],
    [/border-indigo-100/g, 'border-teal-100'],
    [/border-blue-200/g, 'border-teal-200'],
    
    [/ring-indigo-500/g, 'ring-teal-500'],
    [/shadow-indigo-500/g, 'shadow-teal-500'],
    [/shadow-indigo-900/g, 'shadow-teal-d900'],
    
    // Gradients
    [/from-blue-600/g, 'from-teal-600'],
    [/to-indigo-600/g, 'to-teal-500'],
    [/from-blue-400/g, 'from-teal-400'],
    [/to-indigo-400/g, 'to-teal-300'],

    // Success (Emerald)
    [/bg-emerald-900/g, 'bg-signal-d800'],
    [/bg-emerald-600/g, 'bg-signal-600'],
    [/bg-emerald-500/g, 'bg-signal-500'],
    [/bg-emerald-400/g, 'bg-signal-400'],
    [/bg-emerald-100/g, 'bg-signal-100'],
    [/bg-emerald-50/g, 'bg-signal-50'],
    [/text-emerald-600/g, 'text-signal-600'],
    [/text-emerald-500/g, 'text-signal-500'],
    [/text-emerald-400/g, 'text-signal-400'],
    [/shadow-emerald-500/g, 'shadow-signal-500'],

    // Warning / Danger (Red / Amber)
    [/bg-red-900/g, 'bg-amber-warn'], // Adjusting red to warn because red doesn't exist
    [/bg-red-500/g, 'bg-amber-warn'],
    [/bg-red-400/g, 'bg-amber-warn-l'],
    [/bg-red-100/g, 'bg-amber-warn-l'],
    [/bg-red-50/g, 'bg-amber-warn-l'],
    [/text-red-600/g, 'text-amber-warn-l'],
    [/text-red-500/g, 'text-amber-warn'],
    [/text-red-400/g, 'text-amber-warn'],
    [/border-red-800/g, 'border-amber-warn-l'],
    [/border-red-500/g, 'border-amber-warn'],
    [/border-red-100/g, 'border-amber-warn-l'],
    [/ring-red-500/g, 'ring-amber-warn'],
    [/text-amber-300/g, 'text-amber-warn'],
];

const files = walk('./client/src');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let original = content;
    replacements.forEach(([regex, replacement]) => {
        content = content.replace(regex, replacement);
    });
    if (content !== original) {
        fs.writeFileSync(file, content);
        console.log(`Updated ${file}`);
    }
});
