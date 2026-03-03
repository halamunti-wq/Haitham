# ShiftFlow - Shift Worker Management Application

## Health Check & Uptime Monitoring

To keep the preview alive, ping the health endpoint every 5 minutes using any uptime monitoring service (e.g., UptimeRobot, Pingdom, or cron job):

**Health Endpoint:**
```
GET https://employee-shifts-3.preview.emergentagent.com/api/health
```

**Expected Response:**
```json
{
  "ok": true,
  "service": "shiftflow",
  "time": "2026-02-24T10:30:00.000000+00:00"
}
```

**Setup Instructions:**
1. Sign up for a free uptime monitor (e.g., [UptimeRobot](https://uptimerobot.com/))
2. Create a new HTTP(s) monitor
3. Set URL: `https://employee-shifts-3.preview.emergentagent.com/api/health`
4. Set interval: 5 minutes
5. Keep monitoring for 7 days to maintain preview availability

## Credentials

- **Admin:** Nasser / admin123
- **Worker:** HTM / password
