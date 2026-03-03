import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Clock, Globe } from "lucide-react";

export default function TimeDisplay() {
  const [time, setTime] = useState({
    muscat: { date: "", time: "" },
    utc: { date: "", time: "" }
  });

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      
      // UTC time
      const utcDate = now.toISOString().split('T')[0];
      const utcTime = now.toISOString().split('T')[1].substring(0, 8);
      
      // Muscat time (UTC+4)
      const muscatOffset = 4 * 60 * 60 * 1000;
      const muscatDate = new Date(now.getTime() + muscatOffset);
      const muscatDateStr = muscatDate.toISOString().split('T')[0];
      const muscatTimeStr = muscatDate.toISOString().split('T')[1].substring(0, 8);
      
      setTime({
        muscat: { date: muscatDateStr, time: muscatTimeStr },
        utc: { date: utcDate, time: utcTime }
      });
    };

    // Update immediately
    updateTime();
    
    // Update every second
    const interval = setInterval(updateTime, 1000);
    
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
      {/* Muscat Time */}
      <Card data-testid="muscat-time-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Muscat Time (GMT+4)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl sm:text-3xl font-bold font-mono tracking-wider">
            {time.muscat.time}
          </div>
          <div className="text-sm text-muted-foreground mt-1">
            {time.muscat.date}
          </div>
        </CardContent>
      </Card>

      {/* UTC Time */}
      <Card data-testid="utc-time-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <Globe className="w-4 h-4" />
            UTC Time
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl sm:text-3xl font-bold font-mono tracking-wider">
            {time.utc.time}
          </div>
          <div className="text-sm text-muted-foreground mt-1">
            {time.utc.date}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
