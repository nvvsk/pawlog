// PM2 process definition. Run with: pm2 start ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'pawlog',
      script: 'server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
      },
      // Restart backoff if the app crashes repeatedly
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 2000,
      // Logs land in ~/.pm2/logs/ by default; uncomment to keep them with the project:
      // out_file: './logs/out.log',
      // error_file: './logs/err.log',
      // merge_logs: true,
      time: true,
    },
  ],
};
