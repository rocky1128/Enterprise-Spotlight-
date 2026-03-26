const { execSync } = require('child_process');
const port = process.env.PORT || 3000;
execSync(`npx next dev -p ${port}`, {
  cwd: __dirname,
  stdio: 'inherit',
  env: { ...process.env, PORT: String(port) }
});
