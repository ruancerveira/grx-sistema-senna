const fs = require('fs');

let code = fs.readFileSync('src/components/booking/customer-my-plan-tab.tsx', 'utf8');

// Fix 'currentPlan' is possibly null
code = code.replace(/currentPlan\.name/g, 'currentPlan?.name');
code = code.replace(/currentPlan\.custom_price/g, 'currentPlan?.custom_price');

// Fix hasCustomFrequency
code = code.replace(/let hasCustomFrequency;/g, 'let hasCustomFrequency = false;');

fs.writeFileSync('src/components/booking/customer-my-plan-tab.tsx', code);
console.log('Fixed React component errors.');
