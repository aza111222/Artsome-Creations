import fs from 'fs';

const text = fs.readFileSync('STATUS.md', 'utf8');

function count(block) {
  const done = (block.match(/- \[x\]/gi) || []).length;
  const total = (block.match(/- \[[ x/]\]/gi) || []).length;
  return { done, total };
}

const planBlock = text.match(/## Plan[\s\S]*?(?=\n## )/)?.[0] || '';
const taskBlock = text.match(/## Abhi ka kaam[\s\S]*?(?=\n## )/)?.[0] || '';

const plan = count(planBlock);
const task = count(taskBlock);

const pct = (d, t) => (t ? Math.round((d / t) * 100) : 0);
const line = `**Progress:** Task ${task.done}/${task.total} (${pct(task.done, task.total)}%) · Plan ${plan.done}/${plan.total} (${pct(plan.done, plan.total)}%)`;

const updated = text.replace(
  /<!-- progress:auto -->[\s\S]*?<!-- \/progress:auto -->/,
  `<!-- progress:auto -->\n${line}\n<!-- /progress:auto -->`
);

fs.writeFileSync('STATUS.md', updated);
console.log(line);
