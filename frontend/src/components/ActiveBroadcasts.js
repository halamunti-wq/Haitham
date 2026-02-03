import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Megaphone, Calendar, User, Loader2, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function ActiveBroadcasts({ token }) {
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(false);

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const fetchBroadcasts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/requests/broadcasts/active`, config);
      setBroadcasts(response.data.broadcasts || []);
    } catch (error) {
      console.error("Error fetching broadcasts:", error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchBroadcasts();
  }, [fetchBroadcasts]);

  if (broadcasts.length === 0 && !loading) {
    return null; // Don't show section if no active broadcasts
  }

  const formatDateRange = (start, end) => {
    if (!start || !end) return "";
    const startDate = new Date(start).toLocaleDateString();
    const endDate = new Date(end).toLocaleDateString();
    return startDate === endDate ? startDate : `${startDate} - ${endDate}`;
  };

  return (
    <Card className="mb-6 border-2 border-yellow-400 bg-yellow-50" data-testid="active-broadcasts-section">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-yellow-600" />
            <CardTitle className="text-lg text-yellow-800">
              Announcements ({broadcasts.length})
            </CardTitle>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={fetchBroadcasts} 
            disabled={loading}
            className="border-yellow-400 hover:bg-yellow-100"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="w-6 h-6 animate-spin text-yellow-600" />
          </div>
        ) : (
          <div className="space-y-3">
            {broadcasts.map((broadcast) => {
              const payload = broadcast.payload || {};
              return (
                <div
                  key={broadcast.id}
                  className="p-4 rounded-lg bg-yellow-100 border border-yellow-300"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-yellow-900 text-lg">
                          {payload.title}
                        </h3>
                        <Badge className="bg-yellow-200 text-yellow-800">
                          Active
                        </Badge>
                      </div>
                      
                      <div className="flex items-center gap-4 text-sm text-yellow-700 mb-2">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {formatDateRange(payload.start_date, payload.end_date)}
                        </span>
                        <span className="flex items-center gap-1">
                          <User className="w-4 h-4" />
                          {broadcast.created_by_username}
                        </span>
                      </div>
                      
                      <p className="text-yellow-800 whitespace-pre-wrap">
                        {payload.body}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
