// PM2 process definition. Keep values in sync with the variables at the top
// of deploy.sh — these are what the running process actually sees.
const path = require('node:path')

const serverDir = path.join(__dirname, '..')

module.exports = {
  apps: [
    {
      name: 'bookheaven-server',
      script: path.join(serverDir, 'src/index.js'),
      cwd: serverDir,
      // Single instance: the SQLite DB allows one writer process.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      restart_delay: 3000,
      out_file: '/var/log/bookheaven/out.log',
      error_file: '/var/log/bookheaven/error.log',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '4000',
        DATABASE_URL: 'file:/var/lib/bookheaven/prod.db',
        FIREBASE_PROJECT_ID: 'book-heaven-3d973',
        CLIENT_ORIGIN: 'https://ronouk.github.io,https://localhost:5173,http://localhost:5173',
      },
    },
  ],
}
